//! Duel: pronósticos sobre batallas en curso. El piloto apuesta por sí mismo al abrir la batalla y, durante los
//! primeros 90 segundos, los demás pueden apoyarlo o ir en su contra.
//!
//! - **Sin oráculo.** El resultado lo da Galaxy, que repite la batalla entera antes de aceptar una victoria.
//! - **Sin administrador.** No se puede actualizar ni pausar, y nadie puede mover los fondos fuera de estas reglas. Sí
//!   depende de Galaxy, que se puede actualizar con 24 h de aviso: más que cualquier duelo abierto.
//! - **Bote compartido.** Los que aciertan recuperan lo suyo y se reparten el lado perdedor, menos un 2 % que va a la
//!   tesorería. Si un lado queda vacío se devuelve todo, sin comisión.
//! - **Riesgo acotado.** Un piloto puede dejarse ganar y tener un cómplice en contra. El contrato no lo puede evitar:
//!   lo limita, porque cada lado acepta como mucho lo que el piloto se jugó.
#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token,
    Address, BytesN, Env, String, Vec,
};

const TTL: u32 = 17_280 * 30;
pub const BET_SECONDS: u64 = 90;
/// en unidades mínimas del token (7 decimales)
const MIN: i128 = 1_0000000;
const MAX_STAKE: i128 = 500_0000000;
const FEE_BPS: i128 = 200;
const RECENT: u32 = 10;

/// lo que se usa de Galaxy
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Outcome {
    Open = 0,
    Won = 1,
    Lost = 2,
}

#[contractclient(name = "GalaxyClient")]
pub trait GalaxyInterface {
    fn start(
        env: Env,
        player: Address,
        faction: u32,
        planet: String,
        level: u32,
        initial: u32,
        proof: Vec<BytesN<32>>,
    ) -> u32;
    fn outcome(env: Env, player: Address, seed: u32) -> Outcome;
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Duel {
    pub pilot: Address,
    /// número de duelo del piloto. La llave no puede ser la semilla: sale del azar de la red, así que cambia entre la
    /// simulación y la ejecución, y la transacción tocaría una entrada que no declaró.
    pub id: u32,
    pub seed: u32,
    pub planet: String,
    pub faction: u32,
    pub level: u32,
    pub opened: u64,
    /// lo que el piloto puso por sí mismo
    pub stake: i128,
    /// lo que pusieron los demás a favor y en contra
    pub backed: i128,
    pub against: i128,
    /// queda fijo con el primer cobro
    pub result: Outcome,
    pub pilot_paid: bool,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Bet {
    pub win: i128,
    pub lose: i128,
}

#[contracttype]
#[derive(Clone)]
pub enum Key {
    Galaxy,
    Token,
    Treasury,
    Recent,
    Count(Address),
    Duel(Address, u32),
    Bet(Address, u32, Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// menos del mínimo o más del máximo
    BadAmount = 1,
    NoDuel = 2,
    /// pasaron los 90 segundos o la batalla ya terminó
    BetsClosed = 3,
    /// ese lado ya igualó lo que puso el piloto
    SideFull = 4,
    /// el piloto solo puede apostar por sí mismo, al abrir
    OwnDuel = 5,
    StillOpen = 6,
    NothingToClaim = 7,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Opened {
    #[topic]
    pub pilot: Address,
    pub id: u32,
    pub planet: String,
    pub stake: i128,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Placed {
    #[topic]
    pub pilot: Address,
    #[topic]
    pub bettor: Address,
    pub id: u32,
    pub win: bool,
    pub amount: i128,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Settled {
    #[topic]
    pub pilot: Address,
    pub id: u32,
    pub won: bool,
    pub fee: i128,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Claimed {
    #[topic]
    pub who: Address,
    pub id: u32,
    pub amount: i128,
}

fn address(env: &Env, k: Key) -> Address {
    env.storage().instance().get(&k).unwrap()
}
fn galaxy(env: &Env) -> GalaxyClient<'_> {
    GalaxyClient::new(env, &address(env, Key::Galaxy))
}
fn money(env: &Env) -> token::TokenClient<'_> {
    token::TokenClient::new(env, &address(env, Key::Token))
}
fn save<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, k: &Key, v: &V) {
    env.storage().persistent().set(k, v);
    env.storage().persistent().extend_ttl(k, TTL / 2, TTL);
}

/// lo que cobra quien puso `win` a favor y `lose` en contra, y la comisión total del duelo
fn payout(d: &Duel, win: i128, lose: i128) -> (i128, i128) {
    let (yes, no) = (d.stake + d.backed, d.against);
    if no == 0 {
        return (win + lose, 0);
    }
    let (mine, winners, losers) = if d.result == Outcome::Won {
        (win, yes, no)
    } else {
        (lose, no, yes)
    };
    let fee = losers * FEE_BPS / 10_000;
    (mine + mine * (losers - fee) / winners, fee)
}

#[contract]
pub struct Market;

#[contractimpl]
impl Market {
    pub fn __constructor(env: Env, galaxy: Address, token: Address, treasury: Address) {
        let s = env.storage().instance();
        s.set(&Key::Galaxy, &galaxy);
        s.set(&Key::Token, &token);
        s.set(&Key::Treasury, &treasury);
    }

    /// Abre la batalla en Galaxy y apuesta por uno mismo, en una sola firma. Devuelve el duelo, con la semilla del mapa.
    #[allow(clippy::too_many_arguments)]
    pub fn open(
        env: Env,
        pilot: Address,
        stake: i128,
        faction: u32,
        planet: String,
        level: u32,
        initial: u32,
        proof: Vec<BytesN<32>>,
    ) -> Result<Duel, Error> {
        pilot.require_auth();
        if !(MIN..=MAX_STAKE).contains(&stake) {
            return Err(Error::BadAmount);
        }
        let seed = galaxy(&env).start(&pilot, &faction, &planet, &level, &initial, &proof);
        let ck = Key::Count(pilot.clone());
        let id = env.storage().persistent().get::<_, u32>(&ck).unwrap_or(0) + 1;
        save(&env, &ck, &id);
        let d = Duel {
            pilot: pilot.clone(),
            id,
            seed,
            planet: planet.clone(),
            faction,
            level,
            opened: env.ledger().timestamp(),
            stake,
            backed: 0,
            against: 0,
            result: Outcome::Open,
            pilot_paid: false,
        };
        save(&env, &Key::Duel(pilot.clone(), id), &d);

        // los últimos duelos, para mostrarlos sin indexador
        let mut recent = Self::recent_keys(&env);
        if recent.len() >= RECENT {
            recent.pop_back();
        }
        recent.push_front((pilot.clone(), id));
        env.storage().instance().set(&Key::Recent, &recent);
        env.storage().instance().extend_ttl(TTL / 2, TTL);

        money(&env).transfer(&pilot, env.current_contract_address(), &stake);
        Opened {
            pilot,
            id,
            planet,
            stake,
        }
        .publish(&env);
        Ok(d)
    }

    /// Apuesta a que el piloto gana (`win`) o pierde.
    pub fn bet(
        env: Env,
        bettor: Address,
        pilot: Address,
        id: u32,
        win: bool,
        amount: i128,
    ) -> Result<Duel, Error> {
        bettor.require_auth();
        if amount < MIN {
            return Err(Error::BadAmount);
        }
        if bettor == pilot {
            return Err(Error::OwnDuel);
        }
        let dk = Key::Duel(pilot.clone(), id);
        let mut d: Duel = env.storage().persistent().get(&dk).ok_or(Error::NoDuel)?;
        if env.ledger().timestamp() > d.opened + BET_SECONDS
            || galaxy(&env).outcome(&pilot, &d.seed) != Outcome::Open
        {
            return Err(Error::BetsClosed);
        }
        let side = if win { &mut d.backed } else { &mut d.against };
        if amount > d.stake - *side {
            return Err(Error::SideFull);
        }
        *side += amount;
        save(&env, &dk, &d);

        let bk = Key::Bet(pilot.clone(), id, bettor.clone());
        let mut b: Bet = env
            .storage()
            .persistent()
            .get(&bk)
            .unwrap_or(Bet { win: 0, lose: 0 });
        if win {
            b.win += amount
        } else {
            b.lose += amount
        }
        save(&env, &bk, &b);

        money(&env).transfer(&bettor, env.current_contract_address(), &amount);
        Placed {
            pilot,
            bettor,
            id,
            win,
            amount,
        }
        .publish(&env);
        Ok(d)
    }

    /// Paga a `who` lo que le toca. Cualquiera puede llamarla: el dinero solo puede ir a `who`.
    pub fn claim(env: Env, who: Address, pilot: Address, id: u32) -> Result<i128, Error> {
        let dk = Key::Duel(pilot.clone(), id);
        let mut d: Duel = env.storage().persistent().get(&dk).ok_or(Error::NoDuel)?;
        let first = d.result == Outcome::Open;
        if first {
            d.result = galaxy(&env).outcome(&pilot, &d.seed);
            if d.result == Outcome::Open {
                return Err(Error::StillOpen);
            }
        }
        let bk = Key::Bet(pilot.clone(), id, who.clone());
        let b = if who == pilot {
            if d.pilot_paid {
                return Err(Error::NothingToClaim);
            }
            d.pilot_paid = true;
            Bet {
                win: d.stake,
                lose: 0,
            }
        } else {
            let b: Bet = env
                .storage()
                .persistent()
                .get(&bk)
                .ok_or(Error::NothingToClaim)?;
            env.storage().persistent().remove(&bk);
            b
        };
        save(&env, &dk, &d);

        let (amount, fee) = payout(&d, b.win, b.lose);
        let (here, m) = (env.current_contract_address(), money(&env));
        if first {
            // si la tesorería no puede recibir, la comisión se queda aquí: no puede impedir que cobren los jugadores
            if fee > 0 {
                let _ = m.try_transfer(&here, address(&env, Key::Treasury), &fee);
            }
            Settled {
                pilot,
                id,
                won: d.result == Outcome::Won,
                fee,
            }
            .publish(&env);
        }
        if amount > 0 {
            m.transfer(&here, &who, &amount);
        }
        Claimed { who, id, amount }.publish(&env);
        Ok(amount)
    }

    pub fn duel(env: Env, pilot: Address, id: u32) -> Option<Duel> {
        env.storage().persistent().get(&Key::Duel(pilot, id))
    }
    pub fn bet_of(env: Env, pilot: Address, id: u32, bettor: Address) -> Option<Bet> {
        env.storage().persistent().get(&Key::Bet(pilot, id, bettor))
    }
    /// los últimos diez duelos, del más nuevo al más viejo, con su resultado al día
    pub fn recent(env: Env) -> Vec<Duel> {
        let (g, mut out) = (galaxy(&env), Vec::new(&env));
        for (pilot, id) in Self::recent_keys(&env).iter() {
            if let Some(mut d) = env
                .storage()
                .persistent()
                .get::<_, Duel>(&Key::Duel(pilot, id))
            {
                if d.result == Outcome::Open {
                    d.result = g.outcome(&d.pilot, &d.seed);
                }
                out.push_back(d);
            }
        }
        out
    }
}

impl Market {
    fn recent_keys(env: &Env) -> Vec<(Address, u32)> {
        env.storage()
            .instance()
            .get(&Key::Recent)
            .unwrap_or(Vec::new(env))
    }
}

#[cfg(test)]
mod test;

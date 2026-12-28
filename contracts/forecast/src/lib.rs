//! Forecast: «¿qué bando controlará este planeta a tal hora?».
//!
//! Quien abre el mercado pone un premio. Los demás apuestan por un bando y después pueden ir a pelear por el planeta:
//! aquí influir en el resultado es jugar. Quien acierta recupera lo suyo, el premio y lo que puso el resto.
//!
//! - **Sin oráculo.** El resultado se lee de Galaxy, que solo cambia un dueño tras repetir la batalla entera.
//! - **Sin administrador.** No se puede actualizar ni pausar, y nadie puede mover los fondos fuera de estas reglas.
//! - **La foto es de la hora exacta.** Galaxy solo guarda al último dueño, así que alguien podría conquistar el planeta
//!   después de la hora para torcer el resultado. El contrato lo detecta con la fecha de la conquista y usa la última
//!   observación. Si aun así no se puede saber quién lo tenía, devuelve todo: nunca adivina.
//! - **Cierre temprano.** Se apuesta en la primera mitad y se pelea hasta el final.
//! - Dura menos que las 24 h de aviso que exige Galaxy para cambiar.
#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token,
    Address, Bytes, BytesN, Env, String, Vec,
};

const TTL: u32 = 17_280 * 30;
/// en unidades mínimas del token (7 decimales)
const MIN: i128 = 1_0000000;
const MAX: i128 = 500_0000000;
const FEE_BPS: i128 = 200;
const RECENT: u32 = 10;
pub const MIN_SECONDS: u64 = 600;
pub const MAX_SECONDS: u64 = 23 * 3_600;
/// los tres bandos; con este valor el catálogo marca un planeta libre
const FACTIONS: u32 = 3;
const MAX_SLUG: usize = 96;

/// lo que se usa de Galaxy
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Planet {
    pub faction: u32,
    pub player: Address,
    pub since: u64,
    pub conquests: u32,
}

#[contractclient(name = "GalaxyClient")]
pub trait GalaxyInterface {
    fn planet(env: Env, planet: String) -> Option<Planet>;
    fn catalog(env: Env) -> BytesN<32>;
}

/// quién tenía el planeta la última vez que se miró, y cuántas conquistas llevaba
#[contracttype]
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Seen {
    pub faction: u32,
    pub conquests: u32,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum State {
    Open = 0,
    Paid = 1,
    Refunded = 2,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Forecast {
    pub id: u32,
    pub planet: String,
    pub sponsor: Address,
    pub prize: i128,
    pub opened: u64,
    pub closes: u64,
    pub ends: u64,
    /// lo apostado a cada bando
    pub pots: Vec<i128>,
    pub seen: Seen,
    pub state: State,
    /// el premio ya volvió a quien lo puso (solo si se devuelve todo)
    pub prize_back: bool,
}

#[contracttype]
#[derive(Clone)]
pub enum Key {
    Galaxy,
    Token,
    Treasury,
    Count,
    Recent,
    Forecast(u32),
    Bet(u32, Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    BadAmount = 1,
    NoForecast = 2,
    BetsClosed = 3,
    BadFaction = 4,
    BadDuration = 5,
    StillOpen = 6,
    NothingToClaim = 7,
    /// el planeta no está en el catálogo de Galaxy, o sus datos no coinciden
    NotInCatalog = 8,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Opened {
    #[topic]
    pub planet: String,
    #[topic]
    pub sponsor: Address,
    pub id: u32,
    pub prize: i128,
    pub ends: u64,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Placed {
    #[topic]
    pub id: u32,
    #[topic]
    pub bettor: Address,
    pub faction: u32,
    pub amount: i128,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Settled {
    #[topic]
    pub id: u32,
    pub state: State,
    pub faction: u32,
    pub fee: i128,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Claimed {
    #[topic]
    pub id: u32,
    #[topic]
    pub who: Address,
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
fn load(env: &Env, id: u32) -> Result<Forecast, Error> {
    env.storage()
        .persistent()
        .get(&Key::Forecast(id))
        .ok_or(Error::NoForecast)
}

/// la misma hoja y el mismo árbol que `in_catalog` en Galaxy
fn in_catalog(
    env: &Env,
    root: &BytesN<32>,
    planet: &String,
    level: u32,
    initial: u32,
    proof: &Vec<BytesN<32>>,
) -> bool {
    let n = planet.len() as usize;
    if n == 0 || n > MAX_SLUG || level > 2 || initial > FACTIONS {
        return false;
    }
    let mut leaf = [0u8; MAX_SLUG + 3];
    leaf[1] = level as u8;
    leaf[2] = initial as u8;
    planet.copy_into_slice(&mut leaf[3..3 + n]);
    let mut h = env
        .crypto()
        .sha256(&Bytes::from_slice(env, &leaf[..3 + n]))
        .to_array();
    for p in proof.iter() {
        let p = p.to_array();
        let (x, y) = if h <= p { (h, p) } else { (p, h) };
        let mut buf = [1u8; 65];
        buf[1..33].copy_from_slice(&x);
        buf[33..].copy_from_slice(&y);
        h = env
            .crypto()
            .sha256(&Bytes::from_slice(env, &buf))
            .to_array();
    }
    h == root.to_array()
}

/// Bando que tenía el planeta al llegar la hora `ends`; `None` si no se puede demostrar.
fn holder_at(ends: u64, seen: Seen, now: Option<Planet>) -> Option<u32> {
    match now {
        // nadie lo ha conquistado nunca: sigue como en el catálogo
        None => Some(seen.faction),
        // la última conquista fue a tiempo: el dueño de ahora ya lo era
        Some(p) if p.since <= ends => Some(p.faction),
        // hubo una sola conquista desde la última observación y llegó tarde: vale lo observado
        Some(p) if p.conquests == seen.conquests + 1 => Some(seen.faction),
        // varias conquistas sin observar: alguna pudo ser antes de la hora
        Some(_) => None,
    }
}

/// comisión: solo sobre lo que pierde el resto, nunca sobre el premio
fn fee(f: &Forecast) -> i128 {
    if f.state == State::Paid {
        (f.pots.iter().sum::<i128>() - f.pots.get_unchecked(f.seen.faction)) * FEE_BPS / 10_000
    } else {
        0
    }
}
/// lo que cobra quien apostó `bets` (una cantidad por bando)
fn payout(f: &Forecast, bets: &Vec<i128>) -> i128 {
    if f.state != State::Paid {
        return bets.iter().sum();
    }
    let (mine, winners) = (
        bets.get_unchecked(f.seen.faction),
        f.pots.get_unchecked(f.seen.faction),
    );
    mine + mine * (f.pots.iter().sum::<i128>() - winners - fee(f) + f.prize) / winners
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

    /// Abre un mercado sobre un planeta del catálogo y deposita el premio.
    #[allow(clippy::too_many_arguments)]
    pub fn open(
        env: Env,
        sponsor: Address,
        prize: i128,
        seconds: u64,
        planet: String,
        level: u32,
        initial: u32,
        proof: Vec<BytesN<32>>,
    ) -> Result<Forecast, Error> {
        sponsor.require_auth();
        if !(MIN..=MAX).contains(&prize) {
            return Err(Error::BadAmount);
        }
        if !(MIN_SECONDS..=MAX_SECONDS).contains(&seconds) {
            return Err(Error::BadDuration);
        }
        let g = galaxy(&env);
        if !in_catalog(&env, &g.catalog(), &planet, level, initial, &proof) {
            return Err(Error::NotInCatalog);
        }

        let (s, now) = (env.storage().instance(), env.ledger().timestamp());
        let id = s.get::<_, u32>(&Key::Count).unwrap_or(0) + 1;
        s.set(&Key::Count, &id);
        // los últimos mercados, para mostrarlos sin indexador
        let mut recent = Self::recent_ids(&env);
        if recent.len() >= RECENT {
            recent.pop_back();
        }
        recent.push_front(id);
        s.set(&Key::Recent, &recent);
        s.extend_ttl(TTL / 2, TTL);

        let f = Forecast {
            id,
            planet: planet.clone(),
            sponsor: sponsor.clone(),
            prize,
            opened: now,
            closes: now + seconds / 2,
            ends: now + seconds,
            pots: Vec::from_array(&env, [0; FACTIONS as usize]),
            seen: g.planet(&planet).map_or(
                Seen {
                    faction: initial,
                    conquests: 0,
                },
                |p| Seen {
                    faction: p.faction,
                    conquests: p.conquests,
                },
            ),
            state: State::Open,
            prize_back: false,
        };
        save(&env, &Key::Forecast(id), &f);
        money(&env).transfer(&sponsor, env.current_contract_address(), &prize);
        Opened {
            planet,
            sponsor,
            id,
            prize,
            ends: f.ends,
        }
        .publish(&env);
        Ok(f)
    }

    /// Apuesta a que `faction` controlará el planeta cuando llegue la hora.
    pub fn bet(
        env: Env,
        bettor: Address,
        id: u32,
        faction: u32,
        amount: i128,
    ) -> Result<Forecast, Error> {
        bettor.require_auth();
        if !(MIN..=MAX).contains(&amount) {
            return Err(Error::BadAmount);
        }
        if faction >= FACTIONS {
            return Err(Error::BadFaction);
        }
        let mut f = load(&env, id)?;
        if env.ledger().timestamp() >= f.closes {
            return Err(Error::BetsClosed);
        }
        Self::look(&env, &mut f);
        f.pots.set(faction, f.pots.get_unchecked(faction) + amount);
        save(&env, &Key::Forecast(id), &f);

        let bk = Key::Bet(id, bettor.clone());
        let mut b: Vec<i128> = env
            .storage()
            .persistent()
            .get(&bk)
            .unwrap_or(Vec::from_array(&env, [0; FACTIONS as usize]));
        b.set(faction, b.get_unchecked(faction) + amount);
        save(&env, &bk, &b);

        money(&env).transfer(&bettor, env.current_contract_address(), &amount);
        Placed {
            id,
            bettor,
            faction,
            amount,
        }
        .publish(&env);
        Ok(f)
    }

    /// Anota quién tiene el planeta ahora. Cualquiera puede llamarla, y no cuesta más que la comisión de red.
    pub fn observe(env: Env, id: u32) -> Result<Seen, Error> {
        let mut f = load(&env, id)?;
        if env.ledger().timestamp() > f.ends {
            return Err(Error::BetsClosed);
        }
        Self::look(&env, &mut f);
        save(&env, &Key::Forecast(id), &f);
        Ok(f.seen)
    }

    /// Cierra el mercado pasada la hora. Cualquiera puede llamarla; `claim` también lo hace si hace falta.
    pub fn settle(env: Env, id: u32) -> Result<Forecast, Error> {
        let mut f = load(&env, id)?;
        // estricto: en el mismo segundo de la hora todavía puede entrar una conquista
        if env.ledger().timestamp() <= f.ends {
            return Err(Error::StillOpen);
        }
        if f.state != State::Open {
            return Ok(f);
        }
        let holder = holder_at(f.ends, f.seen, galaxy(&env).planet(&f.planet));
        if let Some(faction) = holder {
            f.seen.faction = faction;
        }
        // sin aciertos, con el planeta libre o sin poder demostrar el dueño, se devuelve todo
        let hit = holder.is_some_and(|x| x < FACTIONS && f.pots.get_unchecked(x) > 0);
        f.state = if hit { State::Paid } else { State::Refunded };
        save(&env, &Key::Forecast(id), &f);
        let cut = fee(&f);
        // si la tesorería no puede recibir, la comisión se queda aquí: no puede impedir que cobren los jugadores
        if cut > 0 {
            let _ = money(&env).try_transfer(
                &env.current_contract_address(),
                address(&env, Key::Treasury),
                &cut,
            );
        }
        Settled {
            id,
            state: f.state,
            faction: f.seen.faction,
            fee: cut,
        }
        .publish(&env);
        Ok(f)
    }

    /// Paga a `who` lo que le toca. Cualquiera puede llamarla: el dinero solo puede ir a `who`.
    pub fn claim(env: Env, who: Address, id: u32) -> Result<i128, Error> {
        let mut f = Self::settle(env.clone(), id)?;
        let bk = Key::Bet(id, who.clone());
        let bets: Option<Vec<i128>> = env.storage().persistent().get(&bk);
        let mut amount = bets.as_ref().map_or(0, |b| payout(&f, b));
        if bets.is_some() {
            env.storage().persistent().remove(&bk);
        }
        if f.state == State::Refunded && who == f.sponsor && !f.prize_back {
            f.prize_back = true;
            amount += f.prize;
            save(&env, &Key::Forecast(id), &f);
        } else if bets.is_none() {
            return Err(Error::NothingToClaim);
        }
        if amount > 0 {
            money(&env).transfer(&env.current_contract_address(), &who, &amount);
        }
        Claimed { id, who, amount }.publish(&env);
        Ok(amount)
    }

    pub fn forecast(env: Env, id: u32) -> Option<Forecast> {
        env.storage().persistent().get(&Key::Forecast(id))
    }
    /// lo que `who` apostó a cada bando y aún no cobra
    pub fn bet_of(env: Env, id: u32, who: Address) -> Option<Vec<i128>> {
        env.storage().persistent().get(&Key::Bet(id, who))
    }
    /// los últimos diez mercados, del más nuevo al más viejo
    pub fn recent(env: Env) -> Vec<Forecast> {
        let mut out = Vec::new(&env);
        for id in Self::recent_ids(&env).iter() {
            if let Some(f) = Self::forecast(env.clone(), id) {
                out.push_back(f);
            }
        }
        out
    }
}

impl Market {
    fn recent_ids(env: &Env) -> Vec<u32> {
        env.storage()
            .instance()
            .get(&Key::Recent)
            .unwrap_or(Vec::new(env))
    }
    fn look(env: &Env, f: &mut Forecast) {
        if let Some(p) = galaxy(env).planet(&f.planet) {
            f.seen = Seen {
                faction: p.faction,
                conquests: p.conquests,
            };
        }
    }
}

#[cfg(test)]
mod test;

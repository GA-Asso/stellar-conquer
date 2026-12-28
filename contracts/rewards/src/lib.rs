//! Rewards: lleva a la wallet lo que se gana jugando y cobra lo que se gasta. Reparte STAR, LMN, MTL y NRG de un fondo
//! propio; no puede emitir monedas y, como no tiene administrador, nadie puede sacar el fondo ni cambiar las reglas.
//!
//! - `win` paga una victoria que Galaxy repitió y dio por buena. Es una prueba: no hace falta creer a nadie.
//! - `cash` paga lo que el juego apunta fuera de la red (visitas, encargos, Guerra total). Eso **no se puede comprobar**, así que
//!   el contrato solo lo limita: hay que haber ganado antes una batalla en Galaxy y hay un tope por jugador y día.
//! - `spend` cobra una compra: la mitad del STAR se quema y el resto vuelve al fondo.
//! - Un tope diario para todos impide que muchas cuentas vacíen el fondo de golpe.
#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token,
    Address, Env, String, Vec,
};

const DAY: u32 = 17_280; // ledgers
const TTL: u32 = DAY * 90;
/// una moneda, en unidades mínimas (7 decimales)
const ONE: i128 = 1_0000000;
/// STAR, LMN, MTL y NRG: siempre en este orden
const COINS: usize = 4;
/// lo que paga cada victoria
const WIN: [i128; COINS] = [10 * ONE, 20 * ONE, 20 * ONE, 10 * ONE];
/// lo más que un jugador cobra al día con `cash`
const PLAYER_DAY: [i128; COINS] = [50 * ONE, 300 * ONE, 300 * ONE, 300 * ONE];
/// lo más que sale del fondo al día entre todos
const POT_DAY: [i128; COINS] = [5_000 * ONE, 20_000 * ONE, 20_000 * ONE, 20_000 * ONE];
const MAX_ITEM: u32 = 64;

/// lo que se usa de Galaxy
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Pilot {
    pub faction: u32,
    pub wins: u32,
}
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
    fn outcome(env: Env, player: Address, seed: u32) -> Outcome;
    fn pilot(env: Env, player: Address) -> Option<Pilot>;
}

#[contracttype]
#[derive(Clone)]
pub enum Key {
    Galaxy,
    Coins,
    /// victoria ya pagada: jugador y semilla
    Paid(Address, u32),
    /// lo cobrado con `cash` por un jugador en un día
    Player(Address, u64),
    /// lo que salió del fondo en un día
    Pot(u64),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// Galaxy no tiene esa victoria
    NotWon = 1,
    AlreadyPaid = 2,
    /// ya se llegó al tope de hoy
    DayFull = 3,
    /// para cobrar con `cash` hace falta una victoria en Galaxy
    NoVictory = 4,
    BadAmount = 5,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Won {
    #[topic]
    pub player: Address,
    pub seed: u32,
    pub amounts: Vec<i128>,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Cashed {
    #[topic]
    pub player: Address,
    pub amounts: Vec<i128>,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Spent {
    #[topic]
    pub player: Address,
    pub item: String,
    pub amounts: Vec<i128>,
    pub burned: i128,
}

#[contract]
pub struct Rewards;

fn galaxy(env: &Env) -> GalaxyClient<'_> {
    GalaxyClient::new(env, &env.storage().instance().get(&Key::Galaxy).unwrap())
}
fn coins(env: &Env) -> Vec<Address> {
    env.storage().instance().get(&Key::Coins).unwrap()
}
fn today(env: &Env) -> u64 {
    env.ledger().timestamp() / 86_400
}
/// los contadores del día se borran solos
fn used(env: &Env, key: &Key) -> [i128; COINS] {
    env.storage()
        .temporary()
        .get::<_, Vec<i128>>(key)
        .map_or([0; COINS], |v| {
            core::array::from_fn(|i| v.get(i as u32).unwrap_or(0))
        })
}
fn note(env: &Env, key: &Key, add: &[i128; COINS]) {
    let before = used(env, key);
    env.storage().temporary().set(
        key,
        &Vec::from_array(
            env,
            core::array::from_fn::<_, COINS, _>(|i| before[i] + add[i]),
        ),
    );
    env.storage().temporary().extend_ttl(key, DAY * 2, DAY * 2);
}
fn amounts(v: &Vec<i128>) -> Result<[i128; COINS], Error> {
    if v.len() as usize != COINS || v.iter().any(|n| n < 0) || v.iter().all(|n| n == 0) {
        return Err(Error::BadAmount);
    }
    Ok(core::array::from_fn(|i| v.get(i as u32).unwrap_or(0)))
}
/// envía del fondo al jugador y lo suma a la cuenta del día
fn pay(env: &Env, to: &Address, amount: &[i128; COINS]) {
    let me = env.current_contract_address();
    for (coin, n) in coins(env).iter().zip(amount) {
        if *n > 0 {
            token::TokenClient::new(env, &coin).transfer(&me, to, n);
        }
    }
    note(env, &Key::Pot(today(env)), amount);
    // solo la instancia: el código lo mantiene vivo `infra/keep-alive.mjs`
    env.deployer()
        .extend_ttl_for_contract_instance(me, TTL / 2, TTL);
}

#[contractimpl]
impl Rewards {
    /// `coins`: los contratos de STAR, LMN, MTL y NRG. El fondo se llena con transferencias normales.
    pub fn __constructor(env: Env, galaxy: Address, coins: Vec<Address>) {
        assert!(coins.len() as usize == COINS);
        env.storage().instance().set(&Key::Galaxy, &galaxy);
        env.storage().instance().set(&Key::Coins, &coins);
    }

    /// Paga una victoria. No pide firma: el premio solo puede ir a quien la ganó.
    pub fn win(env: Env, player: Address, seed: u32) -> Result<Vec<i128>, Error> {
        let key = Key::Paid(player.clone(), seed);
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyPaid);
        }
        if galaxy(&env).outcome(&player, &seed) != Outcome::Won {
            return Err(Error::NotWon);
        }
        let pot = used(&env, &Key::Pot(today(&env)));
        if (0..COINS).any(|i| pot[i] + WIN[i] > POT_DAY[i]) {
            return Err(Error::DayFull);
        }
        env.storage().persistent().set(&key, &true);
        env.storage().persistent().extend_ttl(&key, TTL / 2, TTL);
        pay(&env, &player, &WIN);
        let amounts = Vec::from_array(&env, WIN);
        Won {
            player,
            seed,
            amounts: amounts.clone(),
        }
        .publish(&env);
        Ok(amounts)
    }

    /// Pasa a la wallet lo ganado fuera de la red, hasta el tope del día. Devuelve lo que pagó de verdad.
    pub fn cash(env: Env, player: Address, want: Vec<i128>) -> Result<Vec<i128>, Error> {
        player.require_auth();
        let want = amounts(&want)?;
        if galaxy(&env).pilot(&player).is_none_or(|p| p.wins == 0) {
            return Err(Error::NoVictory);
        }
        let mine = Key::Player(player.clone(), today(&env));
        let (had, pot) = (used(&env, &mine), used(&env, &Key::Pot(today(&env))));
        let give: [i128; COINS] = core::array::from_fn(|i| {
            want[i]
                .min(PLAYER_DAY[i] - had[i])
                .min(POT_DAY[i] - pot[i])
                .max(0)
        });
        if give.iter().all(|n| *n == 0) {
            return Err(Error::DayFull);
        }
        note(&env, &mine, &give);
        pay(&env, &player, &give);
        let amounts = Vec::from_array(&env, give);
        Cashed {
            player,
            amounts: amounts.clone(),
        }
        .publish(&env);
        Ok(amounts)
    }

    /// Cobra una compra o una fabricación. El ítem lo entrega el juego; aquí queda el recibo.
    pub fn spend(env: Env, player: Address, item: String, cost: Vec<i128>) -> Result<(), Error> {
        player.require_auth();
        let cost = amounts(&cost)?;
        if item.len() > MAX_ITEM {
            return Err(Error::BadAmount);
        }
        let (me, burned) = (env.current_contract_address(), cost[0] / 2);
        for (i, coin) in coins(&env).iter().enumerate() {
            let t = token::TokenClient::new(&env, &coin);
            let back = if i == 0 { cost[0] - burned } else { cost[i] };
            if back > 0 {
                t.transfer(&player, &me, &back);
            }
            if i == 0 && burned > 0 {
                t.burn(&player, &burned);
            }
        }
        Spent {
            player,
            item,
            amounts: Vec::from_array(&env, cost),
            burned,
        }
        .publish(&env);
        Ok(())
    }

    /// lo que un jugador puede cobrar todavía hoy con `cash`
    pub fn left(env: Env, player: Address) -> Vec<i128> {
        let (had, pot) = (
            used(&env, &Key::Player(player, today(&env))),
            used(&env, &Key::Pot(today(&env))),
        );
        Vec::from_array(
            &env,
            core::array::from_fn::<_, COINS, _>(|i| {
                (PLAYER_DAY[i] - had[i]).min(POT_DAY[i] - pot[i]).max(0)
            }),
        )
    }
    pub fn paid(env: Env, player: Address, seed: u32) -> bool {
        env.storage().persistent().has(&Key::Paid(player, seed))
    }
}

#[cfg(test)]
mod test;

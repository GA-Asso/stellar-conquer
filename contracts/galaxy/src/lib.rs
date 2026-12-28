//! Galaxy: el mapa compartido de Stellar Conquer. Cada planeta es un proyecto del ecosistema y este contrato
//! guarda qué bando lo controla.
//!
//! No confía en el navegador ni en un servidor: para conquistar un planeta se envían las órdenes de la
//! batalla y el contrato la **juega entera otra vez**, moviendo él mismo al rival. Solo si gana, cambia el dueño.
//!
//! - `start` fija la batalla y saca la semilla del azar de la red: nadie llega con una partida ya resuelta.
//! - `conquer` repite la partida y exige que haya pasado al menos el tiempo que dura.
//! - El catálogo de planetas (defensa y dueño inicial) es una raíz de Merkle: 32 bytes para cientos de proyectos.
//! - El administrador no puede cambiar nada de golpe: código, catálogo y administrador esperan 24 h a la vista de todos.
//!   Una batalla dura como mucho una hora, así que ningún cambio alcanza a un duelo ya abierto.
//! - Cada planeta es una entrada propia: dos jugadores en planetas distintos no se estorban y van en paralelo.
#![no_std]

pub mod sim;

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address,
    Bytes, BytesN, Env, String, Vec,
};

const DAY: u32 = 17_280; // ledgers
const PLANET_TTL: u32 = DAY * 90;
const BATTLE_TTL: u32 = DAY / 12; // 2 h
const BATTLE_SECONDS: u64 = 3_600;
/// el reloj de la red va por ledgers: margen al comprobar la duración
const CLOCK_SLACK: u64 = 10;
const FREE: u32 = 3;
const MAX_ORDERS: u32 = 600;
const MAX_SLUG: usize = 96;
/// espera entre anunciar un cambio y poder aplicarlo
const NOTICE: u64 = 86_400;

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Planet {
    pub faction: u32,
    pub player: Address,
    pub since: u64,
    pub conquests: u32,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Pilot {
    pub faction: u32,
    pub wins: u32,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Battle {
    pub planet: String,
    pub level: u32,
    pub seed: u32,
    pub started: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum Key {
    Admin,
    Catalog,
    Planet(String),
    Pilot(Address),
    Battle(Address),
    /// victoria confirmada: piloto y semilla
    Won(Address, u32),
    /// cambio anunciado por el administrador
    Next,
}

/// lo único que puede cambiar el administrador
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub enum Change {
    Code(BytesN<32>),
    Catalog(BytesN<32>),
    Admin(Address),
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Notice {
    pub change: Change,
    pub ready_at: u64,
}

/// cómo va una batalla abierta con `start`, para que otros contratos se fíen del resultado sin un oráculo
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Outcome {
    Open = 0,
    Won = 1,
    Lost = 2,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    BadFaction = 1,
    /// el planeta, su defensa o su dueño inicial no están en el catálogo
    NotInCatalog = 2,
    AlreadyYours = 3,
    /// no hay batalla abierta o caducó
    NoBattle = 4,
    /// alguna orden no era posible en su momento
    BadOrders = 5,
    /// al repetir la batalla, el jugador no gana
    NotWon = 6,
    /// se envió antes de lo que dura la partida
    TooFast = 7,
    /// el piloto ya juega con otro bando
    OtherFaction = 8,
    /// no hay ningún cambio anunciado
    NoChange = 9,
    /// el cambio anunciado todavía no cumple la espera
    TooSoon = 10,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Started {
    #[topic]
    pub planet: String,
    #[topic]
    pub player: Address,
    pub seed: u32,
    pub level: u32,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Conquered {
    #[topic]
    pub planet: String,
    #[topic]
    pub player: Address,
    pub faction: u32,
    pub ticks: u32,
    /// huella del estado final, para cotejar la partida
    pub fingerprint: u32,
}

/// ganó, pero otro piloto de su bando ya había tomado el planeta: no cambia de manos
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Supported {
    #[topic]
    pub planet: String,
    #[topic]
    pub player: Address,
    pub ticks: u32,
    pub fingerprint: u32,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Announced {
    pub change: Change,
    pub ready_at: u64,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Applied {
    pub change: Change,
}

#[contract]
pub struct Galaxy;

fn node(env: &Env, a: &BytesN<32>, b: &BytesN<32>) -> BytesN<32> {
    let (x, y) = if a.to_array() <= b.to_array() {
        (a, b)
    } else {
        (b, a)
    };
    let mut buf = [1u8; 65];
    buf[1..33].copy_from_slice(&x.to_array());
    buf[33..].copy_from_slice(&y.to_array());
    env.crypto()
        .sha256(&Bytes::from_slice(env, &buf))
        .to_bytes()
}

fn in_catalog(
    env: &Env,
    planet: &String,
    level: u32,
    initial: u32,
    proof: &Vec<BytesN<32>>,
) -> bool {
    let n = planet.len() as usize;
    if n == 0 || n > MAX_SLUG || level > 2 || initial > FREE {
        return false;
    }
    let mut leaf = [0u8; MAX_SLUG + 3];
    leaf[1] = level as u8;
    leaf[2] = initial as u8;
    planet.copy_into_slice(&mut leaf[3..3 + n]);
    let mut h = env
        .crypto()
        .sha256(&Bytes::from_slice(env, &leaf[..3 + n]))
        .to_bytes();
    for p in proof.iter() {
        h = node(env, &h, &p);
    }
    Some(h) == env.storage().instance().get(&Key::Catalog)
}

fn admin(env: &Env) {
    let a: Address = env.storage().instance().get(&Key::Admin).unwrap();
    a.require_auth();
}

#[contractimpl]
impl Galaxy {
    pub fn __constructor(env: Env, admin: Address, catalog: BytesN<32>) {
        env.storage().instance().set(&Key::Admin, &admin);
        env.storage().instance().set(&Key::Catalog, &catalog);
    }

    /// Abre una batalla por un planeta y devuelve la semilla del mapa. La primera vez fija el bando del piloto.
    pub fn start(
        env: Env,
        player: Address,
        faction: u32,
        planet: String,
        level: u32,
        initial: u32,
        proof: Vec<BytesN<32>>,
    ) -> Result<u32, Error> {
        player.require_auth();
        if faction >= FREE {
            return Err(Error::BadFaction);
        }
        if !in_catalog(&env, &planet, level, initial, &proof) {
            return Err(Error::NotInCatalog);
        }
        env.storage()
            .instance()
            .extend_ttl(PLANET_TTL / 2, PLANET_TTL);

        let pk = Key::Pilot(player.clone());
        match env.storage().persistent().get::<_, Pilot>(&pk) {
            Some(p) if p.faction != faction => return Err(Error::OtherFaction),
            Some(_) => {}
            None => env
                .storage()
                .persistent()
                .set(&pk, &Pilot { faction, wins: 0 }),
        }
        env.storage()
            .persistent()
            .extend_ttl(&pk, PLANET_TTL / 2, PLANET_TTL);

        let owner = env
            .storage()
            .persistent()
            .get::<_, Planet>(&Key::Planet(planet.clone()))
            .map_or(initial, |p| p.faction);
        if owner == faction {
            return Err(Error::AlreadyYours);
        }

        let seed: u64 = env.prng().gen();
        let seed = seed as u32;
        let bk = Key::Battle(player.clone());
        env.storage().temporary().set(
            &bk,
            &Battle {
                planet: planet.clone(),
                level,
                seed,
                started: env.ledger().timestamp(),
            },
        );
        env.storage()
            .temporary()
            .extend_ttl(&bk, BATTLE_TTL, BATTLE_TTL);
        Started {
            planet,
            player,
            seed,
            level,
        }
        .publish(&env);
        Ok(seed)
    }

    /// Repite la batalla con las órdenes del jugador (4 bytes cada una). Si gana, el planeta pasa a su bando;
    /// si un aliado lo tomó mientras tanto, la victoria cuenta pero el planeta sigue siendo del aliado.
    pub fn conquer(env: Env, player: Address, orders: Bytes) -> Result<Planet, Error> {
        player.require_auth();
        let now = env.ledger().timestamp();
        let bk = Key::Battle(player.clone());
        let b: Battle = env.storage().temporary().get(&bk).ok_or(Error::NoBattle)?;
        if now > b.started + BATTLE_SECONDS {
            return Err(Error::NoBattle);
        }
        if orders.len() % 4 != 0 || orders.len() / 4 > MAX_ORDERS {
            return Err(Error::BadOrders);
        }

        let mut raw = [0u8; MAX_ORDERS as usize * 4];
        let size = orders.len() as usize;
        orders.copy_into_slice(&mut raw[..size]);
        let mut chunks = raw[..size]
            .chunks_exact(4)
            .map(|c| [c[0], c[1], c[2], c[3]]);
        let end = sim::replay(b.seed, b.level, || chunks.next()).ok_or(Error::BadOrders)?;
        if end.winner != Some(0) {
            return Err(Error::NotWon);
        }
        let ticks = end.tick as u32;
        if now + CLOCK_SLACK < b.started + u64::from(ticks / 10) {
            return Err(Error::TooFast);
        }
        env.storage().temporary().remove(&bk);
        let won = Key::Won(player.clone(), b.seed);
        env.storage().persistent().set(&won, &true);
        env.storage()
            .persistent()
            .extend_ttl(&won, PLANET_TTL / 2, PLANET_TTL);

        let pk = Key::Pilot(player.clone());
        let mut pilot: Pilot = env
            .storage()
            .persistent()
            .get(&pk)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NoBattle));
        pilot.wins += 1;
        env.storage().persistent().set(&pk, &pilot);

        let key = Key::Planet(b.planet.clone());
        let before: Option<Planet> = env.storage().persistent().get(&key);
        if let Some(ally) = before.as_ref().filter(|p| p.faction == pilot.faction) {
            Supported {
                planet: b.planet,
                player,
                ticks,
                fingerprint: end.fingerprint(),
            }
            .publish(&env);
            return Ok(ally.clone());
        }
        let planet = Planet {
            faction: pilot.faction,
            player: player.clone(),
            since: now,
            conquests: before.map_or(0, |p| p.conquests) + 1,
        };
        env.storage().persistent().set(&key, &planet);
        env.storage()
            .persistent()
            .extend_ttl(&key, PLANET_TTL / 2, PLANET_TTL);
        Conquered {
            planet: b.planet,
            player,
            faction: pilot.faction,
            ticks,
            fingerprint: end.fingerprint(),
        }
        .publish(&env);
        Ok(planet)
    }

    /// abandona la batalla abierta: cuenta como perdida sin esperar a que caduque
    pub fn resign(env: Env, player: Address) {
        player.require_auth();
        env.storage().temporary().remove(&Key::Battle(player));
    }

    /// resultado de una batalla que empezó con `start`. Perdida es: abandonada, caducada o sustituida por otra.
    pub fn outcome(env: Env, player: Address, seed: u32) -> Outcome {
        if env
            .storage()
            .persistent()
            .has(&Key::Won(player.clone(), seed))
        {
            return Outcome::Won;
        }
        match env
            .storage()
            .temporary()
            .get::<_, Battle>(&Key::Battle(player))
        {
            Some(b) if b.seed == seed && env.ledger().timestamp() <= b.started + BATTLE_SECONDS => {
                Outcome::Open
            }
            _ => Outcome::Lost,
        }
    }

    /// quién controla un planeta; `None` si nadie lo ha conquistado y sigue como en el catálogo
    pub fn planet(env: Env, planet: String) -> Option<Planet> {
        env.storage().persistent().get(&Key::Planet(planet))
    }
    pub fn pilot(env: Env, player: Address) -> Option<Pilot> {
        env.storage().persistent().get(&Key::Pilot(player))
    }
    pub fn battle(env: Env, player: Address) -> Option<Battle> {
        env.storage().temporary().get(&Key::Battle(player))
    }
    /// cuántos mapas de batalla hay; a cada semilla le toca `semilla % maps`
    pub fn maps() -> u32 {
        sim::MAPS
    }
    pub fn catalog(env: Env) -> BytesN<32> {
        env.storage().instance().get(&Key::Catalog).unwrap()
    }

    /// Anuncia un cambio y devuelve cuándo se podrá aplicar. Sustituye al anuncio anterior y la espera vuelve a empezar.
    pub fn announce(env: Env, change: Change) -> u64 {
        admin(&env);
        let ready_at = env.ledger().timestamp() + NOTICE;
        env.storage().instance().set(
            &Key::Next,
            &Notice {
                change: change.clone(),
                ready_at,
            },
        );
        Announced { change, ready_at }.publish(&env);
        ready_at
    }
    /// aplica el cambio anunciado, pasada la espera
    pub fn apply(env: Env) -> Result<(), Error> {
        admin(&env);
        let n: Notice = env
            .storage()
            .instance()
            .get(&Key::Next)
            .ok_or(Error::NoChange)?;
        if env.ledger().timestamp() < n.ready_at {
            return Err(Error::TooSoon);
        }
        env.storage().instance().remove(&Key::Next);
        match n.change.clone() {
            Change::Code(hash) => env.deployer().update_current_contract_wasm(hash),
            Change::Catalog(root) => env.storage().instance().set(&Key::Catalog, &root),
            Change::Admin(who) => env.storage().instance().set(&Key::Admin, &who),
        }
        Applied { change: n.change }.publish(&env);
        Ok(())
    }
    pub fn cancel(env: Env) {
        admin(&env);
        env.storage().instance().remove(&Key::Next);
    }
    /// el cambio anunciado, para que cualquiera lo vigile
    pub fn notice(env: Env) -> Option<Notice> {
        env.storage().instance().get(&Key::Next)
    }
}

#[cfg(test)]
mod test;

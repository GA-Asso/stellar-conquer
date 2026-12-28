//! Mine: los planetas conquistados producen recursos espaciales, que son activos de Stellar de verdad (en testnet y sin
//! valor: **no representan litio ni satélites del mundo real**, son del juego).
//!
//! - **Nadie los puede imprimir.** Este contrato es el único emisor y solo emite lo que un planeta produjo. No tiene
//!   administrador ni se puede actualizar.
//! - **Sin confiar en nadie.** El dueño y la fecha de conquista los dice Galaxy, que repitió la batalla.
//! - **Construir quema recursos.** El robot minero duplica la producción y el satélite triplica el almacén. Se quedan en
//!   el planeta: quien lo conquiste se los queda.
#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token,
    Address, Bytes, Env, String, Vec,
};

const TTL: u32 = 17_280 * 30;
const MAX_SLUG: usize = 96;
const HOUR: u64 = 3_600;
/// un recurso, en unidades mínimas (7 decimales)
const ONE: i128 = 1_0000000;
/// producción por hora de un planeta sin robot
const RATE: i128 = 10 * ONE;
/// botín de cada conquista, para que se cobre algo nada más ganar
const LOOT: i128 = 25 * ONE;
/// horas de producción que caben sin satélite; después el planeta deja de acumular
const STORE: u64 = 24;
/// lo que se quema para construir: del recurso propio del planeta y del siguiente de la lista. El robot cuesta menos que
/// el botín, para poder construirlo con la primera conquista; el satélite pide un segundo planeta.
const fn cost(craft: Craft) -> (i128, i128) {
    match craft {
        Craft::Robot => (20 * ONE, 0),
        Craft::Satellite => (40 * ONE, 20 * ONE),
    }
}
const KINDS: u32 = 4;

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
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Craft {
    Robot = 0,
    Satellite = 1,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Site {
    /// conquista por la que ya se pagó el botín
    pub looted: u32,
    /// hasta cuándo está cobrada la producción
    pub mined: u64,
    pub robot: bool,
    pub satellite: bool,
}

/// lo que se ve de un planeta sin firmar nada
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Yield {
    pub owner: Address,
    pub kind: u32,
    pub ready: i128,
    pub per_hour: i128,
    pub cap: i128,
    pub robot: bool,
    pub satellite: bool,
}

#[contracttype]
#[derive(Clone)]
pub enum Key {
    Galaxy,
    Resources,
    Site(String),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// nadie lo ha conquistado en Galaxy
    NotConquered = 1,
    NotOwner = 2,
    AlreadyBuilt = 3,
    NothingYet = 4,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Mined {
    #[topic]
    pub planet: String,
    #[topic]
    pub owner: Address,
    pub kind: u32,
    pub amount: i128,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Built {
    #[topic]
    pub planet: String,
    #[topic]
    pub owner: Address,
    pub craft: Craft,
}

#[contract]
pub struct Mine;

fn owner(env: &Env, planet: &String) -> Result<Planet, Error> {
    let g: Address = env.storage().instance().get(&Key::Galaxy).unwrap();
    GalaxyClient::new(env, &g)
        .planet(planet)
        .ok_or(Error::NotConquered)
}
/// qué produce un planeta: sale de su nombre, así que es igual para todos y no cambia
fn kind_of(env: &Env, planet: &String) -> u32 {
    let n = planet.len() as usize;
    let mut raw = [0u8; MAX_SLUG];
    planet.copy_into_slice(&mut raw[..n]);
    u32::from(
        env.crypto()
            .sha256(&Bytes::from_slice(env, &raw[..n]))
            .to_array()[0],
    ) % KINDS
}
fn resource(env: &Env, kind: u32) -> Address {
    let all: Vec<Address> = env.storage().instance().get(&Key::Resources).unwrap();
    all.get(kind % KINDS).unwrap()
}
fn site(env: &Env, planet: &String) -> Site {
    env.storage()
        .persistent()
        .get(&Key::Site(planet.clone()))
        .unwrap_or(Site {
            looted: 0,
            mined: 0,
            robot: false,
            satellite: false,
        })
}
fn save(env: &Env, planet: &String, s: &Site) {
    let k = Key::Site(planet.clone());
    env.storage().persistent().set(&k, s);
    env.storage().persistent().extend_ttl(&k, TTL / 2, TTL);
    // solo la instancia: alargar también el código le costaría al jugador miles de veces más que extraer. El código lo
    // mantiene vivo quien quiera, con `infra/keep-alive.mjs`
    env.deployer()
        .extend_ttl_for_contract_instance(env.current_contract_address(), TTL / 2, TTL);
}
fn per_hour(s: &Site) -> i128 {
    if s.robot {
        RATE * 2
    } else {
        RATE
    }
}
fn store(s: &Site) -> u64 {
    HOUR * if s.satellite { STORE * 3 } else { STORE }
}
/// lo que espera en el planeta. Con un dueño nuevo, la cuenta empieza en su conquista: lo no cobrado antes se pierde.
fn ready(now: u64, p: &Planet, s: &Site) -> i128 {
    let time = now.saturating_sub(p.since.max(s.mined)).min(store(s));
    let loot = if p.conquests > s.looted { LOOT } else { 0 };
    loot + per_hour(s) * i128::from(time) / i128::from(HOUR)
}
/// emite lo pendiente y deja la cuenta a cero
fn collect(env: &Env, planet: &String, p: &Planet, s: &mut Site) -> i128 {
    let (now, kind) = (env.ledger().timestamp(), kind_of(env, planet));
    let amount = ready(now, p, s);
    s.looted = p.conquests;
    s.mined = now;
    if amount > 0 {
        token::StellarAssetClient::new(env, &resource(env, kind)).mint(&p.player, &amount);
        Mined {
            planet: planet.clone(),
            owner: p.player.clone(),
            kind,
            amount,
        }
        .publish(env);
    }
    amount
}

#[contractimpl]
impl Mine {
    /// `resources`: los contratos de los cuatro activos, con este contrato como administrador
    pub fn __constructor(env: Env, galaxy: Address, resources: Vec<Address>) {
        assert!(resources.len() == KINDS);
        env.storage().instance().set(&Key::Galaxy, &galaxy);
        env.storage().instance().set(&Key::Resources, &resources);
    }

    /// Cobra lo que produjo un planeta. No pide firma: los recursos solo pueden ir a su dueño.
    pub fn mine(env: Env, planet: String) -> Result<i128, Error> {
        let (p, mut s) = (owner(&env, &planet)?, site(&env, &planet));
        let amount = collect(&env, &planet, &p, &mut s);
        if amount == 0 {
            return Err(Error::NothingYet);
        }
        save(&env, &planet, &s);
        Ok(amount)
    }

    /// Construye un robot o un satélite quemando recursos del dueño. Antes cobra lo pendiente, a la tarifa anterior.
    pub fn build(env: Env, owner: Address, planet: String, craft: Craft) -> Result<Site, Error> {
        owner.require_auth();
        let (p, mut s) = (self::owner(&env, &planet)?, site(&env, &planet));
        if p.player != owner {
            return Err(Error::NotOwner);
        }
        if match craft {
            Craft::Robot => s.robot,
            Craft::Satellite => s.satellite,
        } {
            return Err(Error::AlreadyBuilt);
        }
        collect(&env, &planet, &p, &mut s);
        match craft {
            Craft::Robot => s.robot = true,
            Craft::Satellite => s.satellite = true,
        }
        save(&env, &planet, &s);
        let kind = kind_of(&env, &planet);
        let (own, next) = cost(craft);
        token::TokenClient::new(&env, &resource(&env, kind)).burn(&owner, &own);
        if next > 0 {
            token::TokenClient::new(&env, &resource(&env, kind + 1)).burn(&owner, &next);
        }
        Built {
            planet,
            owner,
            craft,
        }
        .publish(&env);
        Ok(s)
    }

    /// producción de varios planetas a la vez; los que nadie ha conquistado no salen
    pub fn yields(env: Env, planets: Vec<String>) -> Vec<(String, Yield)> {
        let (now, mut out) = (env.ledger().timestamp(), Vec::new(&env));
        for planet in planets.iter() {
            let (Ok(p), s) = (owner(&env, &planet), site(&env, &planet)) else {
                continue;
            };
            let (ready, kind, cap) = (
                ready(now, &p, &s),
                kind_of(&env, &planet),
                per_hour(&s) * i128::from(store(&s) / HOUR),
            );
            out.push_back((
                planet,
                Yield {
                    owner: p.player,
                    kind,
                    ready,
                    per_hour: per_hour(&s),
                    cap,
                    robot: s.robot,
                    satellite: s.satellite,
                },
            ));
        }
        out
    }
    pub fn kind(env: Env, planet: String) -> u32 {
        kind_of(&env, &planet)
    }
    pub fn resources(env: Env) -> Vec<Address> {
        env.storage().instance().get(&Key::Resources).unwrap()
    }
}

#[cfg(test)]
mod test;

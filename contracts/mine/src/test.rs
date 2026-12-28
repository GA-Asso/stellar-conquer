#![cfg(test)]
extern crate std;
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke};
use soroban_sdk::{vec, IntoVal};

/// Galaxy de mentira: el dueño lo pone la prueba
#[contract]
pub struct Fake;
#[contractimpl]
impl Fake {
    pub fn planet(env: Env, planet: String) -> Option<Planet> {
        env.storage().instance().get(&planet)
    }
    pub fn give(env: Env, planet: String, p: Planet) {
        env.storage().instance().set(&planet, &p);
    }
}

struct T {
    env: Env,
    m: MineClient<'static>,
    g: FakeClient<'static>,
    coins: std::vec::Vec<token::TokenClient<'static>>,
    planet: String,
}
fn setup() -> T {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(100_000);
    let mut list = Vec::new(&env);
    let mut sacs = std::vec::Vec::new();
    for _ in 0..KINDS {
        let sac = env
            .register_stellar_asset_contract_v2(Address::generate(&env))
            .address();
        list.push_back(sac.clone());
        sacs.push(sac);
    }
    let g = env.register(Fake, ());
    let m = env.register(Mine, (&g, &list));
    for s in &sacs {
        token::StellarAssetClient::new(&env, s).set_admin(&m);
    }
    let coins = sacs
        .iter()
        .map(|s| token::TokenClient::new(&env, s))
        .collect();
    // sin firmas simuladas: solo vale lo que el propio contrato puede autorizar
    env.set_auths(&[]);
    T {
        m: MineClient::new(&env, &m),
        g: FakeClient::new(&env, &g),
        coins,
        planet: String::from_str(&env, "blend-capital"),
        env,
    }
}
impl T {
    fn conquer(&self, who: &Address, conquests: u32) {
        self.g.give(
            &self.planet,
            &Planet {
                faction: 0,
                player: who.clone(),
                since: self.env.ledger().timestamp(),
                conquests,
            },
        );
    }
    fn wait(&self, s: u64) {
        self.env
            .ledger()
            .set_timestamp(self.env.ledger().timestamp() + s);
    }
    fn has(&self, who: &Address, extra: u32) -> i128 {
        self.coins[((self.m.kind(&self.planet) + extra) % KINDS) as usize].balance(who)
    }
    fn fund(&self, who: &Address) {
        self.env.mock_all_auths();
        for c in &self.coins {
            token::StellarAssetClient::new(&self.env, &c.address).mint(who, &(100 * ONE));
        }
        self.env.set_auths(&[]);
    }
    fn view(&self) -> Yield {
        self.m
            .yields(&vec![&self.env, self.planet.clone()])
            .get(0)
            .unwrap()
            .1
    }
}

#[test]
fn a_conquered_planet_pays_loot_and_then_by_the_hour() {
    let t = setup();
    let who = Address::generate(&t.env);
    assert_eq!(t.m.try_mine(&t.planet), Err(Ok(Error::NotConquered)));
    t.conquer(&who, 1);
    assert_eq!(t.m.mine(&t.planet), LOOT);
    assert_eq!(t.m.try_mine(&t.planet), Err(Ok(Error::NothingYet)));
    t.wait(HOUR / 2);
    assert_eq!(t.view().ready, RATE / 2);
    assert_eq!(t.m.mine(&t.planet), RATE / 2);
    assert_eq!(t.has(&who, 0), LOOT + RATE / 2);
    assert_eq!(t.has(&who, 1), 0);
}

#[test]
fn the_store_fills_up() {
    let t = setup();
    let who = Address::generate(&t.env);
    t.conquer(&who, 1);
    t.m.mine(&t.planet);
    t.wait(HOUR * 1_000);
    assert_eq!(t.view().ready, t.view().cap);
    assert_eq!(t.m.mine(&t.planet), RATE * 24);
}

#[test]
fn a_new_owner_starts_from_the_conquest() {
    let t = setup();
    let (a, b) = (Address::generate(&t.env), Address::generate(&t.env));
    t.conquer(&a, 1);
    t.wait(HOUR * 5);
    t.conquer(&b, 2);
    t.wait(HOUR);
    assert_eq!(t.m.mine(&t.planet), LOOT + RATE);
    assert_eq!((t.has(&a, 0), t.has(&b, 0)), (0, LOOT + RATE));
}

#[test]
fn crafts_burn_resources_and_stay_with_the_planet() {
    let t = setup();
    let (a, b) = (Address::generate(&t.env), Address::generate(&t.env));
    t.conquer(&a, 1);
    t.fund(&a);
    t.env.mock_all_auths();
    t.m.build(&a, &t.planet, &Craft::Satellite);
    assert_eq!(
        (t.has(&a, 0), t.has(&a, 1), t.has(&a, 2)),
        (85 * ONE, 80 * ONE, 100 * ONE)
    );
    assert_eq!(
        t.m.try_build(&a, &t.planet, &Craft::Satellite),
        Err(Ok(Error::AlreadyBuilt))
    );
    t.m.build(&a, &t.planet, &Craft::Robot);
    assert_eq!((t.has(&a, 0), t.has(&a, 1)), (65 * ONE, 80 * ONE));
    t.env.set_auths(&[]);
    t.conquer(&b, 2);
    t.wait(HOUR * 1_000);
    assert_eq!(t.m.mine(&t.planet), LOOT + 2 * RATE * 72);
}

#[test]
fn building_late_does_not_double_past_production() {
    let t = setup();
    let a = Address::generate(&t.env);
    t.fund(&a);
    t.conquer(&a, 1);
    t.wait(HOUR * 10);
    t.env.mock_all_auths();
    t.m.build(&a, &t.planet, &Craft::Robot);
    assert_eq!(
        t.has(&a, 0),
        100 * ONE + LOOT + 10 * RATE - cost(Craft::Robot).0
    );
    assert_eq!(t.view().ready, 0);
}

#[test]
fn only_the_owner_builds_and_only_with_enough_resources() {
    let t = setup();
    let (a, b) = (Address::generate(&t.env), Address::generate(&t.env));
    t.conquer(&a, 1);
    // sin firma
    assert!(t.m.try_build(&a, &t.planet, &Craft::Robot).is_err());
    t.env.mock_all_auths();
    assert_eq!(
        t.m.try_build(&b, &t.planet, &Craft::Robot),
        Err(Ok(Error::NotOwner))
    );
    // el botín no alcanza para el satélite: se deshace todo, también el cobro
    assert!(t.m.try_build(&a, &t.planet, &Craft::Satellite).is_err());
    assert_eq!(t.has(&a, 0), 0);
    assert!(!t.view().satellite);
    // para el robot sí, con la primera conquista
    t.m.build(&a, &t.planet, &Craft::Robot);
    assert_eq!(t.has(&a, 0), LOOT - cost(Craft::Robot).0);
}

#[test]
fn nobody_else_can_print_resources() {
    let t = setup();
    let thief = Address::generate(&t.env);
    let sac = token::StellarAssetClient::new(&t.env, &t.coins[0].address);
    let auth = MockAuth {
        address: &thief,
        invoke: &MockAuthInvoke {
            contract: &sac.address,
            fn_name: "mint",
            args: (&thief, ONE).into_val(&t.env),
            sub_invokes: &[],
        },
    };
    assert!(sac.mock_auths(&[auth]).try_mint(&thief, &ONE).is_err());
}

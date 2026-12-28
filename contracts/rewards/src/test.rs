#![cfg(test)]
extern crate std;
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::vec;

/// Galaxy de mentira: las victorias las pone la prueba
#[contract]
pub struct Fake;
#[contractimpl]
impl Fake {
    pub fn outcome(env: Env, player: Address, seed: u32) -> Outcome {
        env.storage()
            .instance()
            .get(&(player, seed))
            .unwrap_or(Outcome::Lost)
    }
    pub fn pilot(env: Env, player: Address) -> Option<Pilot> {
        env.storage().instance().get(&player)
    }
    pub fn give(env: Env, player: Address, seed: u32, how: Outcome) {
        env.storage().instance().set(&(player.clone(), seed), &how);
        env.storage().instance().set(
            &player,
            &Pilot {
                faction: 0,
                wins: u32::from(how == Outcome::Won),
            },
        );
    }
}

struct T {
    env: Env,
    r: RewardsClient<'static>,
    g: FakeClient<'static>,
    coins: std::vec::Vec<token::TokenClient<'static>>,
    who: Address,
}
fn setup(pot: i128) -> T {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(86_400 * 1_000);
    let mut list = Vec::new(&env);
    for _ in 0..COINS {
        list.push_back(
            env.register_stellar_asset_contract_v2(Address::generate(&env))
                .address(),
        );
    }
    let g = env.register(Fake, ());
    let r = env.register(Rewards, (&g, &list));
    for c in list.iter() {
        token::StellarAssetClient::new(&env, &c).mint(&r, &(pot * ONE));
    }
    let coins = list
        .iter()
        .map(|c| token::TokenClient::new(&env, &c))
        .collect();
    env.set_auths(&[]); // sin firmas simuladas: lo que sigue solo vale si el contrato puede hacerlo por sí mismo
    T {
        r: RewardsClient::new(&env, &r),
        g: FakeClient::new(&env, &g),
        coins,
        who: Address::generate(&env),
        env,
    }
}
impl T {
    fn has(&self, i: usize) -> i128 {
        self.coins[i].balance(&self.who)
    }
    fn v(&self, a: [i128; 4]) -> Vec<i128> {
        Vec::from_array(&self.env, a.map(|n| n * ONE))
    }
}

#[test]
fn a_victory_pays_once_and_without_a_signature() {
    let t = setup(1_000);
    assert_eq!(t.r.try_win(&t.who, &7), Err(Ok(Error::NotWon)));
    t.g.give(&t.who, &7, &Outcome::Open);
    assert_eq!(t.r.try_win(&t.who, &7), Err(Ok(Error::NotWon)));
    t.g.give(&t.who, &7, &Outcome::Won);
    assert_eq!(t.r.win(&t.who, &7), Vec::from_array(&t.env, WIN));
    for i in 0..COINS {
        assert_eq!(t.has(i), WIN[i]);
    }
    assert!(t.r.paid(&t.who, &7));
    assert_eq!(t.r.try_win(&t.who, &7), Err(Ok(Error::AlreadyPaid)));
    // la victoria de uno no la cobra otro
    assert_eq!(
        t.r.try_win(&Address::generate(&t.env), &7),
        Err(Ok(Error::NotWon))
    );
}

#[test]
fn unproven_earnings_need_a_victory_a_signature_and_respect_the_cap() {
    let t = setup(10_000);
    assert!(t.r.try_cash(&t.who, &t.v([1, 0, 0, 0])).is_err()); // sin firma
    t.env.mock_all_auths();
    assert_eq!(
        t.r.try_cash(&t.who, &t.v([1, 0, 0, 0])),
        Err(Ok(Error::NoVictory))
    );
    t.g.give(&t.who, &7, &Outcome::Won);
    assert_eq!(
        t.r.cash(&t.who, &t.v([30, 100, 0, 0])),
        t.v([30, 100, 0, 0])
    );
    assert_eq!(t.r.left(&t.who), t.v([20, 200, 300, 300]));
    assert_eq!(t.r.cash(&t.who, &t.v([30, 0, 0, 0])), t.v([20, 0, 0, 0]));
    assert_eq!(
        t.r.try_cash(&t.who, &t.v([30, 0, 0, 0])),
        Err(Ok(Error::DayFull))
    );
    // al día siguiente vuelve a haber sitio
    t.env
        .ledger()
        .set_timestamp(t.env.ledger().timestamp() + 86_400);
    assert_eq!(t.r.cash(&t.who, &t.v([30, 0, 0, 0])), t.v([30, 0, 0, 0]));
    assert_eq!(t.has(0), 80 * ONE);
}

#[test]
fn strange_amounts_are_rejected() {
    let t = setup(10_000);
    t.env.mock_all_auths();
    t.g.give(&t.who, &7, &Outcome::Won);
    for bad in [
        vec![&t.env, 1],
        t.v([0, 0, 0, 0]),
        t.v([5, -1, 0, 0]),
        vec![&t.env, 1, 1, 1, 1, 1],
    ] {
        assert_eq!(t.r.try_cash(&t.who, &bad), Err(Ok(Error::BadAmount)));
        assert_eq!(
            t.r.try_spend(&t.who, &String::from_str(&t.env, "x"), &bad),
            Err(Ok(Error::BadAmount))
        );
    }
    assert_eq!(
        t.r.cash(&t.who, &Vec::from_array(&t.env, [i128::MAX; 4])),
        Vec::from_array(&t.env, PLAYER_DAY)
    );
}

#[test]
fn nobody_can_drain_the_pot_in_a_day() {
    let t = setup(1_000_000);
    t.env.mock_all_auths();
    for _ in 0..100 {
        let who = Address::generate(&t.env);
        t.g.give(&who, &1, &Outcome::Won);
        t.r.cash(&who, &Vec::from_array(&t.env, PLAYER_DAY).clone());
        if t.r.left(&who).iter().any(|n| n > 0) && t.r.left(&t.who).get(1).unwrap() == 0 {
            break;
        }
    }
    let gone = |i: usize| 1_000_000 * ONE - t.coins[i].balance(&t.r.address);
    for i in 0..COINS {
        assert!(gone(i) <= POT_DAY[i], "moneda {i}");
    }
    t.g.give(&t.who, &9, &Outcome::Won);
    assert_eq!(t.r.try_win(&t.who, &9), Err(Ok(Error::DayFull)));
    // la victoria no se pierde: se cobra mañana
    t.env
        .ledger()
        .set_timestamp(t.env.ledger().timestamp() + 86_400);
    assert_eq!(t.r.win(&t.who, &9).get(0), Some(WIN[0]));
}

#[test]
fn spending_burns_half_the_star_and_refills_the_pot() {
    let t = setup(1_000);
    let item = String::from_str(&t.env, "casco-cian");
    assert!(t.r.try_spend(&t.who, &item, &t.v([4, 0, 0, 0])).is_err()); // sin firma
    t.g.give(&t.who, &7, &Outcome::Won);
    t.r.win(&t.who, &7);
    let pot = t.coins[0].balance(&t.r.address);
    t.env.mock_all_auths();
    t.r.spend(&t.who, &item, &t.v([4, 0, 5, 0]));
    assert_eq!(
        (t.has(0), t.has(1), t.has(2)),
        (6 * ONE, 20 * ONE, 15 * ONE)
    );
    assert_eq!(t.coins[0].balance(&t.r.address), pot + 2 * ONE);
    assert!(t.r.try_spend(&t.who, &item, &t.v([100, 0, 0, 0])).is_err()); // no alcanza
    assert_eq!(t.has(0), 6 * ONE);
}

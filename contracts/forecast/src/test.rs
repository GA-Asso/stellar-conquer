#![cfg(test)]
extern crate std;
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::token::StellarAssetClient;

/// Galaxy de mentira: el dueño lo pone la prueba y el catálogo tiene un solo planeta
#[contract]
pub struct Fake;
#[contractimpl]
impl Fake {
    pub fn planet(env: Env, planet: String) -> Option<Planet> {
        env.storage().instance().get(&planet)
    }
    pub fn catalog(env: Env) -> BytesN<32> {
        let mut leaf = [0u8; 8];
        leaf[2] = 1;
        leaf[3..].copy_from_slice(b"blend");
        env.crypto()
            .sha256(&Bytes::from_slice(&env, &leaf))
            .to_bytes()
    }
    pub fn take(env: Env, planet: String, faction: u32) {
        let n = Self::planet(env.clone(), planet.clone()).map_or(0, |p| p.conquests);
        env.storage().instance().set(
            &planet,
            &Planet {
                faction,
                player: env.current_contract_address(),
                since: env.ledger().timestamp(),
                conquests: n + 1,
            },
        );
    }
}

const X: i128 = 1_0000000;
const HOUR: u64 = 3_600;
const T0: u64 = 1_000;
struct T {
    env: Env,
    m: MarketClient<'static>,
    g: FakeClient<'static>,
    coin: token::TokenClient<'static>,
    s: Address,
    a: Address,
    b: Address,
    treasury: Address,
}
fn setup() -> T {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(T0);
    let sac = env
        .register_stellar_asset_contract_v2(Address::generate(&env))
        .address();
    let (g, treasury) = (env.register(Fake, ()), Address::generate(&env));
    let m = env.register(Market, (&g, &sac, &treasury));
    let (s, a, b) = (
        Address::generate(&env),
        Address::generate(&env),
        Address::generate(&env),
    );
    for who in [&s, &a, &b] {
        StellarAssetClient::new(&env, &sac).mint(who, &(1000 * X));
    }
    T {
        m: MarketClient::new(&env, &m),
        g: FakeClient::new(&env, &g),
        coin: token::TokenClient::new(&env, &sac),
        s,
        a,
        b,
        treasury,
        env,
    }
}
impl T {
    fn slug(&self) -> String {
        String::from_str(&self.env, "blend")
    }
    /// mercado de una hora; el planeta empieza siendo del bando 1
    fn open(&self, prize: i128) -> u32 {
        self.m
            .open(
                &self.s,
                &prize,
                &HOUR,
                &self.slug(),
                &0,
                &1,
                &Vec::new(&self.env),
            )
            .id
    }
    fn at(&self, after: u64) {
        self.env.ledger().set_timestamp(T0 + after);
    }
    fn take(&self, faction: u32) {
        self.g.take(&self.slug(), &faction);
    }
    fn has(&self, who: &Address) -> i128 {
        self.coin.balance(who)
    }
}

/// lo que vive quien entra solo: apuesta, conquista y cobra el premio sin que nadie apueste en contra
#[test]
fn a_lone_player_wins_the_prize() {
    let t = setup();
    let id = t.open(20 * X);
    t.m.bet(&t.a, &id, &0, &(5 * X));
    t.at(HOUR - 60);
    t.take(0);
    assert_eq!(t.m.try_claim(&t.a, &id), Err(Ok(Error::StillOpen)));
    t.at(HOUR + 1);
    assert_eq!(t.m.claim(&t.a, &id), 25 * X);
    assert_eq!(
        (
            t.has(&t.a),
            t.has(&t.s),
            t.has(&t.treasury),
            t.has(&t.m.address)
        ),
        (1020 * X, 980 * X, 0, 0)
    );
    for who in [&t.a, &t.s] {
        assert_eq!(t.m.try_claim(who, &id), Err(Ok(Error::NothingToClaim)));
    }
}

#[test]
fn winners_share_the_losing_side_and_the_prize() {
    let t = setup();
    let id = t.open(10 * X);
    t.m.bet(&t.a, &id, &1, &(30 * X));
    t.m.bet(&t.s, &id, &1, &(10 * X));
    t.m.bet(&t.b, &id, &2, &(100 * X));
    t.at(HOUR + 1);
    // nadie lo atacó: sigue siendo del bando 1. 100 perdidos, 2 de comisión: 98 + 10 de premio entre 40
    assert_eq!(t.m.claim(&t.a, &id), 111 * X);
    assert_eq!(t.m.claim(&t.s, &id), 37 * X);
    assert_eq!(t.m.claim(&t.b, &id), 0);
    assert_eq!((t.has(&t.treasury), t.has(&t.m.address)), (2 * X, 0));
}

#[test]
fn if_nobody_is_right_everything_goes_back() {
    let t = setup();
    let id = t.open(10 * X);
    t.m.bet(&t.a, &id, &0, &(30 * X));
    t.m.bet(&t.b, &id, &2, &(7 * X));
    t.at(HOUR + 1);
    for who in [&t.a, &t.b, &t.s] {
        t.m.claim(who, &id);
        assert_eq!(t.has(who), 1000 * X);
    }
    assert_eq!(t.m.try_claim(&t.s, &id), Err(Ok(Error::NothingToClaim)));
}

/// el que va perdiendo conquista el planeta después de la hora: no le sirve
#[test]
fn a_late_conquest_changes_nothing() {
    let t = setup();
    let id = t.open(10 * X);
    t.m.bet(&t.a, &id, &1, &(10 * X));
    t.m.bet(&t.b, &id, &2, &(10 * X));
    t.at(HOUR + 1);
    t.take(2);
    let f = t.m.settle(&id);
    assert_eq!((f.state, f.seen.faction), (State::Paid, 1));
    // y una vez cerrado, el resultado ya no se mueve
    t.take(0);
    assert_eq!(t.m.settle(&id), f);
    assert_eq!(t.m.claim(&t.b, &id), 0);
}

/// justo a la hora todavía cuenta
#[test]
fn a_conquest_on_the_dot_counts() {
    let t = setup();
    let id = t.open(10 * X);
    t.m.bet(&t.a, &id, &2, &(10 * X));
    t.at(HOUR);
    t.take(2);
    assert_eq!(t.m.try_settle(&id), Err(Ok(Error::StillOpen)));
    t.at(HOUR + 1);
    assert_eq!(t.m.claim(&t.a, &id), 20 * X);
}

/// una conquista a tiempo y otra tarde sin que nadie mirara: no se puede saber, así que se devuelve
#[test]
fn it_never_guesses() {
    let t = setup();
    let id = t.open(10 * X);
    t.m.bet(&t.a, &id, &1, &(10 * X));
    t.at(HOUR - 5);
    t.take(0);
    t.at(HOUR + 5);
    t.take(2);
    assert_eq!(t.m.settle(&id).state, State::Refunded);
    assert_eq!(
        (t.m.claim(&t.a, &id), t.m.claim(&t.s, &id)),
        (10 * X, 10 * X)
    );
}

/// el mismo caso, pero alguien observó antes de la hora
#[test]
fn an_observation_settles_the_doubt() {
    let t = setup();
    let id = t.open(10 * X);
    t.m.bet(&t.a, &id, &0, &(10 * X));
    t.at(HOUR - 5);
    t.take(0);
    assert_eq!(
        t.m.observe(&id),
        Seen {
            faction: 0,
            conquests: 1
        }
    );
    t.at(HOUR + 5);
    t.take(2);
    assert_eq!(t.m.try_observe(&id), Err(Ok(Error::BetsClosed)));
    assert_eq!(t.m.claim(&t.a, &id), 20 * X);
}

#[test]
fn rules() {
    let t = setup();
    let none = Vec::new(&t.env);
    let open = |prize: i128, secs: u64, name: &str, initial: u32| {
        t.m.try_open(
            &t.s,
            &prize,
            &secs,
            &String::from_str(&t.env, name),
            &0,
            &initial,
            &none,
        )
    };
    assert_eq!(open(X - 1, HOUR, "blend", 1), Err(Ok(Error::BadAmount)));
    assert_eq!(open(501 * X, HOUR, "blend", 1), Err(Ok(Error::BadAmount)));
    for secs in [0, MIN_SECONDS - 1, MAX_SECONDS + 1, u64::MAX] {
        assert_eq!(open(X, secs, "blend", 1), Err(Ok(Error::BadDuration)));
    }
    // no se puede inventar un planeta ni su dueño inicial
    assert_eq!(open(X, HOUR, "pluton", 1), Err(Ok(Error::NotInCatalog)));
    assert_eq!(open(X, HOUR, "blend", 0), Err(Ok(Error::NotInCatalog)));
    let id = t.open(X);
    assert_eq!(t.m.try_bet(&t.a, &id, &3, &X), Err(Ok(Error::BadFaction)));
    assert_eq!(t.m.try_bet(&t.a, &id, &0, &-X), Err(Ok(Error::BadAmount)));
    assert_eq!(t.m.try_bet(&t.a, &99, &0, &X), Err(Ok(Error::NoForecast)));
    t.at(HOUR / 2);
    assert_eq!(t.m.try_bet(&t.a, &id, &0, &X), Err(Ok(Error::BetsClosed)));
}

#[test]
fn moving_money_needs_its_owner() {
    let t = setup();
    let id = t.open(X);
    t.env.set_auths(&[]);
    assert!(t.m.try_bet(&t.a, &id, &0, &X).is_err());
    assert!(t
        .m
        .try_open(&t.s, &X, &HOUR, &t.slug(), &0, &1, &Vec::new(&t.env))
        .is_err());
}

/// si la tesorería no puede recibir, los jugadores cobran igual
#[test]
fn a_broken_treasury_does_not_freeze_the_pot() {
    let t = setup();
    let id = t.open(10 * X);
    t.m.bet(&t.a, &id, &1, &(100 * X));
    t.m.bet(&t.b, &id, &0, &(100 * X));
    let nobody = Address::from_str(
        &t.env,
        "GDK6HLHUELT65WKHUZAZAN5IRNKJZDZP2TSNB4B2I644ZZ4KHUSMICCD",
    );
    t.env.as_contract(&t.m.address, || {
        t.env.storage().instance().set(&Key::Treasury, &nobody)
    });
    t.at(HOUR + 1);
    assert_eq!(t.m.claim(&t.a, &id), 208 * X);
    assert_eq!(t.has(&t.m.address), 2 * X);
}

/// dos mercados a la vez con montos al azar: el dinero siempre cuadra y uno no toca los fondos del otro
#[test]
fn the_money_always_balances() {
    let mut r: u64 = 7;
    let mut next = |max: i128| {
        r = r
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        X + ((r >> 20) as i128) % (max - X + 1)
    };
    for i in 0..60u32 {
        let t = setup();
        let (one, two) = (t.open(next(100 * X)), t.open(next(100 * X)));
        for id in [one, two] {
            for (n, who) in [&t.a, &t.b, &t.s, &t.a].into_iter().enumerate() {
                t.m.bet(who, &id, &((i + n as u32 * id) % 3), &next(200 * X));
            }
        }
        if i % 4 != 0 {
            t.take(i % 3);
        }
        t.at(HOUR + 1);
        for id in [two, one] {
            for who in [&t.b, &t.s, &t.a] {
                let _ = t.m.try_claim(who, &id);
            }
        }
        let left = t.has(&t.m.address);
        assert!((0..6).contains(&left), "sobran {left}");
        assert_eq!(
            left + t.has(&t.a) + t.has(&t.b) + t.has(&t.s) + t.has(&t.treasury),
            3000 * X
        );
    }
}

#[test]
fn recent_keeps_the_last_ten() {
    let t = setup();
    for _ in 0..12 {
        t.open(X);
    }
    let r = t.m.recent();
    assert_eq!(
        (r.len(), r.get(0).unwrap().id, r.get(9).unwrap().id),
        (10, 12, 3)
    );
}

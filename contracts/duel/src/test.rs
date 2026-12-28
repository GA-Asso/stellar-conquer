#![cfg(test)]
extern crate std;
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::token::StellarAssetClient;

/// las semillas no coinciden con el número de duelo, como en la red
const SEED: u32 = 7_000;
/// Galaxy de mentira: el resultado lo pone la prueba
#[contract]
pub struct Fake;
#[contractimpl]
impl Fake {
    pub fn start(
        env: Env,
        player: Address,
        _faction: u32,
        _planet: String,
        _level: u32,
        _initial: u32,
        _proof: Vec<BytesN<32>>,
    ) -> u32 {
        player.require_auth();
        let n: u32 = env.storage().instance().get(&0u32).unwrap_or(0) + 1;
        env.storage().instance().set(&0u32, &n);
        n + SEED
    }
    pub fn outcome(env: Env, _player: Address, seed: u32) -> Outcome {
        env.storage()
            .instance()
            .get(&(seed, 1u32))
            .unwrap_or(Outcome::Open)
    }
    pub fn finish(env: Env, id: u32, o: Outcome) {
        env.storage().instance().set(&(id + SEED, 1u32), &o);
    }
}

const X: i128 = 1_0000000;
struct T {
    env: Env,
    m: MarketClient<'static>,
    g: FakeClient<'static>,
    coin: token::TokenClient<'static>,
    pilot: Address,
    a: Address,
    b: Address,
    treasury: Address,
}
fn setup() -> T {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000);
    let sac = env
        .register_stellar_asset_contract_v2(Address::generate(&env))
        .address();
    let (g, treasury) = (env.register(Fake, ()), Address::generate(&env));
    let m = env.register(Market, (&g, &sac, &treasury));
    let (pilot, a, b) = (
        Address::generate(&env),
        Address::generate(&env),
        Address::generate(&env),
    );
    for who in [&pilot, &a, &b] {
        StellarAssetClient::new(&env, &sac).mint(who, &(1000 * X));
    }
    T {
        m: MarketClient::new(&env, &m),
        g: FakeClient::new(&env, &g),
        coin: token::TokenClient::new(&env, &sac),
        pilot,
        a,
        b,
        treasury,
        env,
    }
}
impl T {
    fn open(&self, stake: i128) -> u32 {
        self.m
            .open(
                &self.pilot,
                &stake,
                &0,
                &String::from_str(&self.env, "blend-capital"),
                &0,
                &1,
                &Vec::new(&self.env),
            )
            .id
    }
    fn has(&self, who: &Address) -> i128 {
        self.coin.balance(who)
    }
}

#[test]
fn pilot_wins_and_the_pot_is_shared() {
    let t = setup();
    let s = t.open(100 * X);
    t.m.bet(&t.a, &t.pilot, &s, &true, &(50 * X));
    t.m.bet(&t.b, &t.pilot, &s, &false, &(90 * X));
    assert_eq!(
        t.m.try_claim(&t.pilot, &t.pilot, &s),
        Err(Ok(Error::StillOpen))
    );
    t.g.finish(&s, &Outcome::Won);
    // 90 en contra, 2 % de comisión: 88,2 a repartir entre 150
    assert_eq!(t.m.claim(&t.pilot, &t.pilot, &s), 158_8000000);
    assert_eq!(t.m.claim(&t.a, &t.pilot, &s), 79_4000000);
    assert_eq!(t.m.claim(&t.b, &t.pilot, &s), 0);
    assert_eq!(t.has(&t.treasury), 1_8000000);
    assert_eq!(t.has(&t.m.address), 0);
    for who in [&t.pilot, &t.a, &t.b] {
        assert_eq!(
            t.m.try_claim(who, &t.pilot, &s),
            Err(Ok(Error::NothingToClaim))
        );
    }
}

#[test]
fn pilot_loses_and_the_other_side_collects() {
    let t = setup();
    let s = t.open(10 * X);
    t.m.bet(&t.b, &t.pilot, &s, &false, &(5 * X));
    t.g.finish(&s, &Outcome::Lost);
    assert_eq!(t.m.claim(&t.b, &t.pilot, &s), 14_8000000);
    assert_eq!(t.m.claim(&t.pilot, &t.pilot, &s), 0);
    assert_eq!(t.has(&t.treasury), 2000000);
}

#[test]
fn without_rivals_everything_is_returned() {
    for end in [Outcome::Won, Outcome::Lost] {
        let t = setup();
        let s = t.open(10 * X);
        t.m.bet(&t.a, &t.pilot, &s, &true, &(4 * X));
        t.g.finish(&s, &end);
        t.m.claim(&t.pilot, &t.pilot, &s);
        t.m.claim(&t.a, &t.pilot, &s);
        assert_eq!(
            (t.has(&t.pilot), t.has(&t.a), t.has(&t.treasury)),
            (1000 * X, 1000 * X, 0)
        );
    }
}

#[test]
fn rules_of_the_bets() {
    let t = setup();
    assert_eq!(
        t.m.try_open(
            &t.pilot,
            &(X - 1),
            &0,
            &String::from_str(&t.env, "x"),
            &0,
            &1,
            &Vec::new(&t.env)
        ),
        Err(Ok(Error::BadAmount))
    );
    assert_eq!(
        t.m.try_open(
            &t.pilot,
            &(501 * X),
            &0,
            &String::from_str(&t.env, "x"),
            &0,
            &1,
            &Vec::new(&t.env)
        ),
        Err(Ok(Error::BadAmount))
    );
    let s = t.open(10 * X);
    assert_eq!(
        t.m.try_bet(&t.pilot, &t.pilot, &s, &false, &X),
        Err(Ok(Error::OwnDuel))
    );
    assert_eq!(
        t.m.try_bet(&t.a, &t.pilot, &s, &false, &-X),
        Err(Ok(Error::BadAmount))
    );
    assert_eq!(
        t.m.try_bet(&t.a, &t.pilot, &s, &false, &(11 * X)),
        Err(Ok(Error::SideFull))
    );
    assert_eq!(
        t.m.try_bet(&t.a, &t.pilot, &99, &false, &X),
        Err(Ok(Error::NoDuel))
    );
    t.env.ledger().set_timestamp(1_000 + BET_SECONDS + 1);
    assert_eq!(
        t.m.try_bet(&t.a, &t.pilot, &s, &false, &X),
        Err(Ok(Error::BetsClosed))
    );
    // con el resultado ya sabido no se apuesta, aunque quede tiempo
    let s = t.open(10 * X);
    t.g.finish(&s, &Outcome::Lost);
    assert_eq!(
        t.m.try_bet(&t.a, &t.pilot, &s, &false, &X),
        Err(Ok(Error::BetsClosed))
    );
}

#[test]
fn betting_needs_the_bettors_signature() {
    let t = setup();
    let s = t.open(10 * X);
    t.env.set_auths(&[]);
    assert!(t.m.try_bet(&t.a, &t.pilot, &s, &true, &X).is_err());
}

/// sin importar los montos, el contrato nunca paga más de lo que recibió y solo se queda con los restos del redondeo
#[test]
fn never_pays_more_than_it_holds() {
    let mut r: u64 = 7;
    let mut next = |max: i128| {
        r = r
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        X + ((r >> 20) as i128) % (max - X + 1)
    };
    for i in 0..60 {
        let t = setup();
        let stake = next(500 * X);
        let s = t.open(stake);
        for (who, win) in [(&t.a, true), (&t.b, false), (&t.a, false)] {
            let _ = t.m.try_bet(who, &t.pilot, &s, &win, &next(stake));
        }
        t.g.finish(
            &s,
            if i % 2 == 0 {
                &Outcome::Won
            } else {
                &Outcome::Lost
            },
        );
        for who in [&t.b, &t.pilot, &t.a] {
            let _ = t.m.try_claim(who, &t.pilot, &s);
        }
        assert!(
            (0..3).contains(&t.has(&t.m.address)),
            "sobran {}",
            t.has(&t.m.address)
        );
        assert_eq!(
            t.has(&t.m.address) + t.has(&t.pilot) + t.has(&t.a) + t.has(&t.b) + t.has(&t.treasury),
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
    t.g.finish(&12, &Outcome::Won);
    let r = t.m.recent();
    assert_eq!(
        (
            r.len(),
            r.get(0).unwrap().id,
            r.get(9).unwrap().id,
            r.get(0).unwrap().result
        ),
        (10, 12, 3, Outcome::Won)
    );
}

/// si la tesorería no puede recibir (cuenta sin trustline o bloqueada), los jugadores cobran igual
#[test]
fn a_broken_treasury_does_not_freeze_the_pot() {
    let t = setup();
    let s = t.open(100 * X);
    t.m.bet(&t.a, &t.pilot, &s, &false, &(100 * X));
    t.g.finish(&s, &Outcome::Won);
    let coin = t.coin.address.clone();
    t.env.as_contract(&t.m.address, || {
        t.env
            .storage()
            .instance()
            .set(&Key::Treasury, &no_trustline(&t.env))
    });
    assert_eq!(t.m.claim(&t.pilot, &t.pilot, &s), 198 * X);
    assert_eq!(
        token::TokenClient::new(&t.env, &coin).balance(&t.m.address),
        2 * X
    );
}
/// una cuenta clásica que no existe: el SAC rechaza la transferencia
fn no_trustline(env: &Env) -> Address {
    Address::from_str(
        env,
        "GDK6HLHUELT65WKHUZAZAN5IRNKJZDZP2TSNB4B2I644ZZ4KHUSMICCD",
    )
}

/// 3.000 duelos al azar: siempre se paga menos o igual que el bote, y lo que sobra es polvo
#[test]
fn the_pot_always_balances() {
    let env = Env::default();
    let mut n = 0x9e37_79b9_u64;
    let mut any = |max: i128| {
        n ^= n << 13;
        n ^= n >> 7;
        n ^= n << 17;
        (n as i128) % max
    };
    for i in 0..3_000 {
        let stake = MIN + any(MAX_STAKE - MIN);
        let (b1, b2, c1, c2) = (
            any(stake / 2 + 1),
            any(stake / 2 + 1),
            any(stake / 2 + 1),
            any(stake / 2 + 1),
        );
        let d = Duel {
            pilot: Address::generate(&env),
            id: 1,
            seed: 1,
            planet: String::from_str(&env, "x"),
            faction: 0,
            level: 0,
            opened: 0,
            stake,
            backed: b1 + b2,
            against: c1 + c2,
            result: if i % 2 == 0 {
                Outcome::Won
            } else {
                Outcome::Lost
            },
            pilot_paid: false,
        };
        let pot = stake + b1 + b2 + c1 + c2;
        let fee = payout(&d, stake, 0).1;
        // uno de los apostadores puso en los dos lados
        let paid: i128 = [(stake, 0), (b1, c1), (b2, 0), (0, c2)]
            .iter()
            .map(|&(w, l)| payout(&d, w, l).0)
            .sum();
        assert!(
            (0..=4).contains(&(pot - fee - paid)),
            "sobran {} de {pot}",
            pot - fee - paid
        );
    }
}

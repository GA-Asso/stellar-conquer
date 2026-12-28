#![cfg(test)]
extern crate std;
use super::*;
use soroban_sdk::{testutils::Address as _, vec};

/// mercado de mentira con la misma comprobación que Soroswap: k no puede bajar una vez descontada la comisión
#[contract]
pub struct Pool;
#[contractimpl]
impl Pool {
    pub fn __constructor(env: Env, a: Address, b: Address) {
        env.storage().instance().set(&0, &(a, b));
        env.storage().instance().set(&1, &(0i128, 0i128));
    }
    pub fn token_0(env: Env) -> Address {
        env.storage()
            .instance()
            .get::<_, (Address, Address)>(&0)
            .unwrap()
            .0
    }
    pub fn token_1(env: Env) -> Address {
        env.storage()
            .instance()
            .get::<_, (Address, Address)>(&0)
            .unwrap()
            .1
    }
    pub fn get_reserves(env: Env) -> (i128, i128) {
        env.storage().instance().get(&1).unwrap()
    }
    pub fn sync(env: Env) {
        let r = Self::held(&env);
        env.storage().instance().set(&1, &r);
    }
    fn held(env: &Env) -> (i128, i128) {
        let me = env.current_contract_address();
        (
            token::TokenClient::new(env, &Self::token_0(env.clone())).balance(&me),
            token::TokenClient::new(env, &Self::token_1(env.clone())).balance(&me),
        )
    }
    pub fn swap(env: Env, amount_0_out: i128, amount_1_out: i128, to: Address) {
        let (me, (r0, r1)) = (
            env.current_contract_address(),
            Self::get_reserves(env.clone()),
        );
        assert!(amount_0_out < r0 && amount_1_out < r1 && amount_0_out + amount_1_out > 0);
        if amount_0_out > 0 {
            token::TokenClient::new(&env, &Self::token_0(env.clone())).transfer(
                &me,
                &to,
                &amount_0_out,
            );
        }
        if amount_1_out > 0 {
            token::TokenClient::new(&env, &Self::token_1(env.clone())).transfer(
                &me,
                &to,
                &amount_1_out,
            );
        }
        let (b0, b1) = Self::held(&env);
        let (i0, i1) = (
            (b0 - (r0 - amount_0_out)).max(0),
            (b1 - (r1 - amount_1_out)).max(0),
        );
        assert!(
            (b0 * 1000 - i0 * 3) * (b1 * 1000 - i1 * 3) >= r0 * r1 * 1_000_000,
            "k"
        );
        env.storage().instance().set(&1, &(b0, b1));
    }
}

struct T {
    env: Env,
    a: AnchorClient<'static>,
    p: PoolClient<'static>,
    coin: token::StellarAssetClient<'static>,
    xlm: token::StellarAssetClient<'static>,
    first: bool,
}
/// `coins` y `xlm` son las reservas del mercado; `own`, las del contrato
fn setup(first: bool, price: i128, coins: i128, xlm: i128, own: (i128, i128)) -> T {
    let env = Env::default();
    env.mock_all_auths();
    let make = || {
        token::StellarAssetClient::new(
            &env,
            &env.register_stellar_asset_contract_v2(Address::generate(&env))
                .address(),
        )
    };
    let (c, x) = (make(), make());
    let p = if first {
        env.register(Pool, (&c.address, &x.address))
    } else {
        env.register(Pool, (&x.address, &c.address))
    };
    c.mint(&p, &(coins * ONE));
    x.mint(&p, &(xlm * ONE));
    let a = env.register(
        Anchor,
        (
            &x.address,
            vec![
                &env,
                (
                    c.address.clone(),
                    Market {
                        pair: p.clone(),
                        price,
                    },
                ),
            ],
        ),
    );
    c.mint(&a, &(own.0 * ONE));
    x.mint(&a, &(own.1 * ONE));
    let p = PoolClient::new(&env, &p);
    p.sync();
    env.set_auths(&[]); // el contrato debe poder solo, sin firmas simuladas
    T {
        a: AnchorClient::new(&env, &a),
        p,
        coin: c,
        xlm: x,
        first,
        env,
    }
}
impl T {
    /// precio del mercado, en diezmilésimas
    fn price(&self) -> i128 {
        let (a, b) = self.p.get_reserves();
        let (c, x) = if self.first { (a, b) } else { (b, a) };
        x * 10_000 / c
    }
    fn own(&self) -> (i128, i128) {
        (
            self.coin.balance(&self.a.address),
            self.xlm.balance(&self.a.address),
        )
    }
}

#[test]
fn a_pumped_market_comes_back_whatever_the_token_order() {
    for first in [true, false] {
        // como quedó STAR el 23 de diciembre: 5,75 XLM cuando el precio es 1
        let t = setup(first, ONE, 834, 4_803, (20_000, 0));
        let (sold, paid, got) = t.a.settle(&t.coin.address);
        assert!(sold && got > paid * 2, "vende caro");
        assert!((9_950..=10_050).contains(&t.price()), "{}", t.price());
        assert_eq!(t.a.try_settle(&t.coin.address), Err(Ok(Error::Steady)));
    }
}

#[test]
fn a_dumped_market_comes_back_too() {
    for first in [true, false] {
        let t = setup(first, ONE / 10, 60_000, 400, (0, 5_000));
        let (sold, paid, got) = t.a.settle(&t.coin.address);
        assert!(!sold && got * (ONE / 10) > paid * ONE, "compra barato");
        assert!((990..=1_010).contains(&t.price()), "{}", t.price());
    }
}

#[test]
fn a_small_reserve_helps_as_far_as_it_goes() {
    let t = setup(true, ONE, 834, 4_803, (100, 0));
    assert_eq!(t.a.settle(&t.coin.address).1, 100 * ONE);
    assert_eq!(t.own().0, 0);
    assert_eq!(t.a.try_settle(&t.coin.address), Err(Ok(Error::Empty)));
    assert_eq!(
        t.a.try_settle(&Address::generate(&t.env)),
        Err(Ok(Error::UnknownCoin))
    );
}

/// alguien mueve el mercado, llama a `settle` y deshace su operación: no puede salir ganando
#[test]
fn pushing_the_price_to_profit_from_it_loses_money() {
    for (buy, size) in [
        (true, 100),
        (true, 2_500),
        (true, 50_000),
        (false, 100),
        (false, 2_500),
        (false, 50_000),
    ] {
        let t = setup(true, ONE, 2_000, 2_000, (200_000, 200_000));
        let who = Address::generate(&t.env);
        t.env.mock_all_auths();
        let trade = |buy: bool, give: i128| {
            let (c, x) = t.p.get_reserves();
            if buy {
                let o = out(give, x, c);
                t.xlm.transfer(&who, &t.p.address, &give);
                t.p.swap(&o, &0, &who);
            } else {
                let o = out(give, c, x);
                t.coin.transfer(&who, &t.p.address, &give);
                t.p.swap(&0, &o, &who);
            }
        };
        if buy {
            t.xlm.mint(&who, &(size * ONE));
        } else {
            t.coin.mint(&who, &(size * ONE));
        }
        let before = t.own();
        trade(buy, size * ONE);
        let _ = t.a.try_settle(&t.coin.address);
        if buy {
            trade(false, t.coin.balance(&who));
        } else {
            trade(true, t.xlm.balance(&who));
        }
        let left = if buy {
            t.xlm.balance(&who)
        } else {
            t.coin.balance(&who)
        };
        assert!(left < size * ONE, "ganó con {size}");
        let after = t.own();
        assert!(
            after.0 + after.1 >= before.0 + before.1,
            "la reserva perdió con {size}"
        );
    }
}

#[test]
fn the_square_root_is_exact() {
    for n in [
        0i128,
        1,
        2,
        3,
        4,
        15,
        16,
        17,
        99_999_999,
        1_000_000_000_000_000_000_000_000_000_000,
    ] {
        let r = sqrt(n);
        assert!(r * r <= n && (r + 1) * (r + 1) > n, "{n}");
    }
}

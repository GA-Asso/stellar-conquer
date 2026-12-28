//! Anchor: mantiene cerca de su valor los mercados de STAR, LMN, MTL y NRG contra XLM en Soroswap.
//!
//! Guarda una reserva propia. Cuando un mercado se aleja más de un 2 % de su precio, cualquiera puede llamar a `settle` y el
//! contrato vende lo que está caro o compra lo que está barato, justo lo necesario para volver al precio. Nunca opera a peor
//! precio que el objetivo, así que mover el mercado a propósito para aprovecharse de él solo hace perder a quien lo mueve.
//!
//! El precio es en XLM, no en dólares, y aguanta mientras dure la reserva. No hay administrador: nadie puede sacar la reserva
//! ni cambiar los precios.
#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token,
    Address, Env, Vec,
};

const DAY: u32 = 17_280; // ledgers
const TTL: u32 = DAY * 90;
/// una moneda, en unidades mínimas (7 decimales)
const ONE: i128 = 1_0000000;
/// cuánto se puede alejar el precio antes de actuar, en diezmilésimas
const BAND: i128 = 200;
/// comisión de Soroswap, en milésimas
const FEE: i128 = 3;
/// más que esto no cabe en las cuentas (dos reservas de 10^17 multiplicadas por ONE desbordan)
const MAX: i128 = 1_000_000_000_000_000;

#[contractclient(name = "PairClient")]
pub trait PairInterface {
    fn token_0(env: Env) -> Address;
    fn token_1(env: Env) -> Address;
    fn get_reserves(env: Env) -> (i128, i128);
    fn swap(env: Env, amount_0_out: i128, amount_1_out: i128, to: Address);
}

/// un mercado de Soroswap y el precio que se defiende: XLM por moneda, con 7 decimales
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Market {
    pub pair: Address,
    pub price: i128,
}

#[contracttype]
#[derive(Clone)]
pub enum Key {
    Xlm,
    Market(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    UnknownCoin = 1,
    /// el precio ya está dentro del margen
    Steady = 2,
    /// la reserva no tiene con qué operar
    Empty = 3,
    /// el mercado está vacío o es demasiado grande
    BadMarket = 4,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Settled {
    #[topic]
    pub coin: Address,
    /** vendió moneda; si no, la compró */
    pub sold: bool,
    pub paid: i128,
    pub got: i128,
}

#[contract]
pub struct Anchor;

/// raíz cuadrada entera hacia abajo
fn sqrt(n: i128) -> i128 {
    if n < 2 {
        return n;
    }
    let mut x = 1i128 << ((128 - n.leading_zeros()).div_ceil(2));
    loop {
        let y = (x + n / x) / 2;
        if y >= x {
            return x;
        }
        x = y;
    }
}
/// lo que entrega Soroswap por `give`, redondeado en contra nuestra para que el mercado siempre lo acepte
fn out(give: i128, r_in: i128, r_out: i128) -> i128 {
    let net = give - (give * FEE + 999) / 1000;
    (net * r_out / (r_in + net) - 1).max(0)
}

#[contractimpl]
impl Anchor {
    /// La reserva se llena con transferencias normales de XLM y de cada moneda.
    pub fn __constructor(env: Env, xlm: Address, coins: Vec<(Address, Market)>) {
        let s = env.storage().instance();
        for (coin, m) in coins.iter() {
            assert!(m.price > 0 && m.price <= 1_000 * ONE);
            let p = PairClient::new(&env, &m.pair);
            let (a, b) = (p.token_0(), p.token_1());
            assert!((a == coin && b == xlm) || (a == xlm && b == coin));
            s.set(&Key::Market(coin), &m);
        }
        s.set(&Key::Xlm, &xlm);
    }

    /// Devuelve un mercado a su precio. La puede llamar cualquiera; no pide firma ni paga a quien la llama.
    /// Responde si vendió la moneda, cuánto entregó y cuánto recibió.
    pub fn settle(env: Env, coin: Address) -> Result<(bool, i128, i128), Error> {
        let s = env.storage().instance();
        let m: Market = s
            .get(&Key::Market(coin.clone()))
            .ok_or(Error::UnknownCoin)?;
        let xlm: Address = s.get(&Key::Xlm).unwrap();
        let (pair, me) = (
            PairClient::new(&env, &m.pair),
            env.current_contract_address(),
        );
        let first = pair.token_0() == coin;
        let (r0, r1) = pair.get_reserves();
        let (c, x) = if first { (r0, r1) } else { (r1, r0) };
        if c <= 0 || x <= 0 || c > MAX || x > MAX {
            return Err(Error::BadMarket);
        }

        // precio actual (x / c) comparado con el objetivo, sin dividir
        let (now, goal) = (x * ONE, c * m.price);
        let sold = now > goal;
        if (now - goal).abs() * 10_000 <= goal * BAND {
            return Err(Error::Steady);
        }
        // con x·y=k, estas son las reservas en las que el precio vuelve a ser el objetivo
        let (token, need, r_in, r_out) = if sold {
            (&coin, sqrt(c * x / m.price * ONE) - c, c, x)
        } else {
            (&xlm, sqrt(c * x / ONE * m.price) - x, x, c)
        };
        let give = need.min(token::TokenClient::new(&env, token).balance(&me));
        let got = if give > 0 { out(give, r_in, r_out) } else { 0 };
        if got <= 0 {
            return Err(Error::Empty);
        }
        // nunca a peor precio que el objetivo
        let fair = if sold {
            got * ONE >= give * m.price
        } else {
            got * m.price >= give * ONE
        };
        if !fair {
            return Err(Error::Steady);
        }

        token::TokenClient::new(&env, token).transfer(&me, &m.pair, &give);
        // sale la moneda contraria a la que entró
        if first == sold {
            pair.swap(&0, &got, &me)
        } else {
            pair.swap(&got, &0, &me)
        }
        env.deployer()
            .extend_ttl_for_contract_instance(me, TTL / 2, TTL);
        Settled {
            coin,
            sold,
            paid: give,
            got,
        }
        .publish(&env);
        Ok((sold, give, got))
    }

    pub fn market(env: Env, coin: Address) -> Option<Market> {
        env.storage().instance().get(&Key::Market(coin))
    }
}

#[cfg(test)]
mod test;

//! Market: mercado de predicciones «¿qué bando controlará este planeta a tal hora?», con libro de órdenes y AMM.
//!
//! Cada mercado tiene tres acciones, una por bando. Al llegar la hora, la del bando que tiene el planeta vale 1 y las otras
//! 0, así que su precio (de 0 a 1) es la probabilidad que le da el mercado. Se compran y se venden hasta el cierre.
//!
//! - **Juegos completos.** Las acciones solo nacen de tres en tres a cambio de 1 moneda (`split`) y se deshacen igual
//!   (`merge`). Por eso lo guardado siempre alcanza para pagar, gane quien gane.
//! - **AMM.** Un pozo de producto constante siempre da precio. Quien aporta liquidez cobra el 1 % de lo que pasa por él, y
//!   puede perder parte de lo aportado si el resultado se aleja del precio inicial.
//! - **Libro de órdenes.** Órdenes límite de 1 a 99 céntimos, por precio y luego por antigüedad.
//! - **La mejor de las dos.** Cada operación va tomando el mejor precio entre el libro y el AMM.
//! - **Sin oráculo ni administrador.** El dueño se lee de Galaxy, que repite cada batalla. Nadie puede actualizar, pausar
//!   ni mover fondos fuera de estas reglas.
//! - **Nunca adivina.** Con el planeta libre, o si no se puede demostrar quién lo tenía a la hora, cada acción vale 1/3.
#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token,
    Address, Bytes, BytesN, Env, String, Vec,
};

const TTL: u32 = 17_280 * 30;
const ONE: i128 = 1_0000000;
const SIDES: u32 = 3;
const RECENT: u32 = 10;
const MAX_SLUG: usize = 96;
pub const MIN_SECONDS: u64 = 600;
/// menos que las 24 h de aviso que exige Galaxy para cambiar
pub const MAX_SECONDS: u64 = 23 * 3_600;
pub const MIN_POOL: i128 = 10 * ONE;
/// tope de monedas en un mercado. Con él, el producto de los tres pozos cabe siempre en un i128
pub const CAP: i128 = 100_000 * ONE;
/// 1 % para quien aporta liquidez (solo en el AMM) y 1 % para la tesorería (solo quien toma; dejar una orden no paga)
const FEE: i128 = 100;
/// órdenes por lado y bando; si está lleno, una mejor saca a la peor y le devuelve lo suyo
pub const DEPTH: u32 = 16;
/// órdenes ajenas que puede tocar una operación, para que siempre quepa en una transacción
const FILLS: u32 = 8;
const SWEEPS: u32 = 4;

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
    /** ganó `seen.faction` */
    Won = 1,
    /** cada acción vale 1/3 */
    Split = 2,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Market {
    pub id: u32,
    pub planet: String,
    pub sponsor: Address,
    pub opened: u64,
    pub closes: u64,
    pub ends: u64,
    /// de quién era al abrir (3 si estaba libre)
    pub start: u32,
    /// acciones de cada bando en el AMM
    pub pool: Vec<i128>,
    /// participaciones de liquidez emitidas
    pub supply: i128,
    /// juegos completos que existen: lo que hay guardado para pagar
    pub sets: i128,
    pub fees: i128,
    pub volume: i128,
    pub orders: u32,
    pub seen: Seen,
    pub state: State,
}

/// `cash` es lo apartado para comprar; en las de venta es 0 y lo apartado son las acciones
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Order {
    pub id: u32,
    pub owner: Address,
    pub price: u32,
    pub shares: i128,
    pub cash: i128,
}
/// la mejor va primero
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Book {
    pub bids: Vec<Order>,
    pub asks: Vec<Order>,
}
/// `cash`: lo cobrado por órdenes que alguien tomó, listo para retirar
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Position {
    pub shares: Vec<i128>,
    pub cash: i128,
    pub lp: i128,
}
/// resultado de una operación. En compras `cash` es lo pagado; en ventas, lo recibido; siempre con la comisión ya contada
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Fill {
    pub shares: i128,
    pub cash: i128,
    pub fee: i128,
    /** la orden que quedó en el libro, o 0 */
    pub order: u32,
}

#[contracttype]
#[derive(Clone)]
pub enum Key {
    Galaxy,
    Token,
    Treasury,
    Count,
    Recent,
    Market(u32),
    Book(u32, u32),
    Position(u32, Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    BadAmount = 1,
    NoMarket = 2,
    Closed = 3,
    BadSide = 4,
    BadDuration = 5,
    StillOpen = 6,
    NothingToClaim = 7,
    /// el planeta no está en el catálogo de Galaxy, o sus datos no coinciden
    NotInCatalog = 8,
    BadPrice = 9,
    /// no tienes tantas acciones o participaciones
    NotEnough = 10,
    /// el precio se movió más de lo que aceptaste, o nadie vende a ese precio
    PriceMoved = 11,
    /// el libro está lleno de órdenes mejores
    BookFull = 12,
    NoOrder = 13,
    /// el mercado llegó a su tope
    TooBig = 14,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Opened {
    #[topic]
    pub planet: String,
    #[topic]
    pub sponsor: Address,
    pub id: u32,
    pub pool: Vec<i128>,
    pub ends: u64,
}
/// una operación y cómo quedó el AMM: con esto se dibuja la historia del precio
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Traded {
    #[topic]
    pub id: u32,
    #[topic]
    pub who: Address,
    pub side: u32,
    pub buy: bool,
    pub shares: i128,
    pub cash: i128,
    pub pool: Vec<i128>,
}
#[contractevent]
#[derive(Clone, Debug, PartialEq)]
pub struct Settled {
    #[topic]
    pub id: u32,
    pub state: State,
    pub faction: u32,
    pub fees: i128,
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
fn receive(env: &Env, from: &Address, n: i128) {
    if n > 0 {
        money(env).transfer(from, env.current_contract_address(), &n);
    }
}
fn send(env: &Env, to: &Address, n: i128) {
    if n > 0 {
        money(env).transfer(&env.current_contract_address(), to, &n);
    }
}
fn save<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, k: &Key, v: &V) {
    env.storage().persistent().set(k, v);
    env.storage().persistent().extend_ttl(k, TTL / 2, TTL);
}
fn load(env: &Env, id: u32) -> Result<Market, Error> {
    env.storage()
        .persistent()
        .get(&Key::Market(id))
        .ok_or(Error::NoMarket)
}
fn zeros(env: &Env) -> Vec<i128> {
    Vec::from_array(env, [0; SIDES as usize])
}
fn book(env: &Env, id: u32, side: u32) -> Book {
    env.storage()
        .persistent()
        .get(&Key::Book(id, side))
        .unwrap_or(Book {
            bids: Vec::new(env),
            asks: Vec::new(env),
        })
}
fn position(env: &Env, id: u32, who: &Address) -> Position {
    env.storage()
        .persistent()
        .get(&Key::Position(id, who.clone()))
        .unwrap_or(Position {
            shares: zeros(env),
            cash: 0,
            lp: 0,
        })
}
fn bump(v: &mut Vec<i128>, side: u32, n: i128) {
    v.set(side, v.get_unchecked(side) + n);
}
/// suma (o quita) acciones y dinero a la posición de alguien. Se guarda al momento: así nadie pisa a nadie aunque una
/// persona tome su propia orden
fn credit(
    env: &Env,
    id: u32,
    who: &Address,
    side: u32,
    shares: i128,
    cash: i128,
) -> Result<(), Error> {
    let mut p = position(env, id, who);
    bump(&mut p.shares, side, shares);
    p.cash += cash;
    if p.shares.get_unchecked(side) < 0 {
        return Err(Error::NotEnough);
    }
    save(env, &Key::Position(id, who.clone()), &p);
    Ok(())
}
/// división hacia arriba, con números positivos
fn up(a: i128, b: i128) -> i128 {
    (a + b - 1) / b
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
    if n == 0 || n > MAX_SLUG || level > 2 || initial > SIDES {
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

// ---- AMM de producto constante ----

/// los pozos con el bando de la operación primero
#[derive(Copy, Clone)]
struct Pool {
    x: i128,
    y: i128,
    z: i128,
}
impl Pool {
    fn of(m: &Market, side: u32) -> Pool {
        let g = |k: u32| m.pool.get_unchecked((side + k) % SIDES);
        Pool {
            x: g(0),
            y: g(1),
            z: g(2),
        }
    }
    fn put(self, m: &mut Market, side: u32) {
        for (k, v) in [self.x, self.y, self.z].into_iter().enumerate() {
            m.pool.set((side + k as u32) % SIDES, v);
        }
    }
    fn live(&self) -> bool {
        self.x > 0 && self.y > 0 && self.z > 0
    }
    /// precio del primero como fracción: (y·z) / (y·z + x·z + x·y)
    fn price(&self) -> (i128, i128) {
        let n = self.y * self.z;
        (n, n + self.x * (self.y + self.z))
    }
    /// comprar cuesta como mucho `cents`, con la comisión del pozo dentro
    fn buys_at(&self, cents: u32) -> bool {
        let (n, d) = self.price();
        n * 10_000 <= (FEE - 1) * cents as i128 * d
    }
    /// vender da al menos `cents`, con la comisión del pozo descontada
    fn sells_at(&self, cents: u32) -> bool {
        let (n, d) = self.price();
        n * (FEE - 1) >= cents as i128 * d
    }
    fn plus(self, n: i128) -> Pool {
        Pool {
            x: self.x + n,
            y: self.y + n,
            z: self.z + n,
        }
    }
    /// entran `n` juegos y salen acciones de x hasta recuperar el producto (redondeado a favor del pozo)
    fn after_buy(self, n: i128) -> Pool {
        let (y, z) = (self.y + n, self.z + n);
        Pool {
            x: up(self.x * self.y * self.z, y * z),
            y,
            z,
        }
    }
    /// salen `n` juegos; x sube lo necesario para mantener el producto
    fn after_sell(self, n: i128) -> Pool {
        let (y, z) = (self.y - n, self.z - n);
        Pool {
            x: up(self.x * self.y * self.z, y * z),
            y,
            z,
        }
    }
}
/// el mayor número de 0 a `max` que cumple `ok`, si `ok` deja de cumplirse una sola vez
fn most(max: i128, ok: impl Fn(i128) -> bool) -> i128 {
    if max <= 0 {
        return 0;
    }
    if ok(max) {
        return max;
    }
    let (mut lo, mut hi) = (0, max);
    while hi - lo > 1 {
        let mid = (lo + hi) / 2;
        if ok(mid) {
            lo = mid
        } else {
            hi = mid
        }
    }
    lo
}
/// compra al AMM con hasta `cash` mientras el precio no pase de `cents`; devuelve (acciones, gastado)
fn amm_buy(m: &mut Market, side: u32, cash: i128, cents: u32) -> (i128, i128) {
    let p = Pool::of(m, side);
    if !p.live() || !p.buys_at(cents) {
        return (0, 0);
    }
    let net = |a: i128| a - up(a, FEE);
    let a = most(cash.min(CAP - m.sets), |a| {
        p.after_buy(net(a)).buys_at(cents)
    });
    let (n, q) = (net(a), p.after_buy(net(a)));
    let out = p.x + n - q.x;
    if out <= 0 {
        return (0, 0);
    }
    q.plus(a - n).put(m, side);
    m.sets += a;
    (out, a)
}
/// vende al AMM hasta `shares` mientras el precio no baje de `cents`; devuelve (acciones, recibido)
fn amm_sell(m: &mut Market, side: u32, shares: i128, cents: u32) -> (i128, i128) {
    let p = Pool::of(m, side);
    if !p.live() || !p.sells_at(cents) {
        return (0, 0);
    }
    let used = |c: i128| p.after_sell(c).x - p.x + c;
    let max = p.y.min(p.z) - 1;
    let c = most(max, |c| {
        let q = p.after_sell(c);
        q.x - p.x + c <= shares && q.sells_at(cents)
    });
    let keep = up(c, FEE);
    if c - keep <= 0 {
        return (0, 0);
    }
    // si no alcanza para una unidad más, esas millonésimas se quedan en el pozo: quien vende todo no acaba con restos
    let sold = if c < max && used(c + 1) > shares {
        shares
    } else {
        used(c)
    };
    let mut q = p.after_sell(c).plus(keep);
    q.x += sold - used(c);
    q.put(m, side);
    m.sets -= c - keep;
    (sold, c - keep)
}

// ---- cruce: la mejor oferta entre el libro y el AMM ----

/// lo que recibe quien había dejado la orden
struct Credit {
    who: Address,
    shares: i128,
    cash: i128,
}
type Credits = [Option<Credit>; FILLS as usize];

/// gasta hasta `cash` sin pagar más de `limit`; devuelve (acciones, gastado)
fn run_buy(
    m: &mut Market,
    b: &mut Book,
    side: u32,
    cash: i128,
    limit: u32,
    owed: &mut Credits,
) -> (i128, i128) {
    let (mut got, mut spent) = (0, 0);
    for slot in 0..=FILLS as usize {
        let ask = b.asks.first().filter(|o| o.price <= limit);
        let (s, c) = amm_buy(
            m,
            side,
            cash - spent,
            ask.as_ref().map_or(limit, |o| o.price),
        );
        got += s;
        spent += c;
        let Some(mut o) = ask else { break };
        let p = o.price as i128;
        let s = o.shares.min((cash - spent) * 100 / p);
        if s <= 0 || slot == FILLS as usize {
            break;
        }
        let c = up(s * p, 100);
        got += s;
        spent += c;
        o.shares -= s;
        owed[slot] = Some(Credit {
            who: o.owner.clone(),
            shares: 0,
            cash: c,
        });
        if o.shares > 0 {
            b.asks.set(0, o);
            break;
        }
        b.asks.pop_front();
    }
    (got, spent)
}
/// vende hasta `shares` sin aceptar menos de `limit`; devuelve (acciones, recibido)
fn run_sell(
    m: &mut Market,
    b: &mut Book,
    side: u32,
    shares: i128,
    limit: u32,
    owed: &mut Credits,
) -> (i128, i128) {
    let (mut sold, mut got) = (0, 0);
    for slot in 0..=FILLS as usize {
        let bid = b.bids.first().filter(|o| o.price >= limit);
        let (s, c) = amm_sell(
            m,
            side,
            shares - sold,
            bid.as_ref().map_or(limit, |o| o.price),
        );
        sold += s;
        got += c;
        let Some(mut o) = bid else { break };
        let s = o.shares.min(shares - sold);
        if s <= 0 || slot == FILLS as usize {
            break;
        }
        let c = s * o.price as i128 / 100;
        sold += s;
        got += c;
        o.shares -= s;
        o.cash -= c;
        // al completarse, lo que sobró del redondeo vuelve a su dueño
        owed[slot] = Some(Credit {
            who: o.owner.clone(),
            shares: s,
            cash: if o.shares > 0 { 0 } else { o.cash },
        });
        if o.shares > 0 {
            b.bids.set(0, o);
            break;
        }
        b.bids.pop_front();
    }
    (sold, got)
}
/// Comprar un bando abarata los otros dos: si con eso una orden que esperaba ya se puede cumplir en el AMM, se cumple.
fn sweep(
    env: &Env,
    m: &mut Market,
    side: u32,
    b: &mut Book,
    left: &mut u32,
) -> Result<bool, Error> {
    let start = *left;
    while *left > 0 {
        let Some(mut o) = b.bids.first() else { break };
        let (s, c) = amm_buy(m, side, o.cash, o.price);
        if s == 0 {
            break;
        }
        *left -= 1;
        o.cash -= c;
        o.shares = o.cash * 100 / o.price as i128;
        let done = o.shares < ONE;
        credit(env, m.id, &o.owner, side, s, if done { o.cash } else { 0 })?;
        if done {
            b.bids.pop_front();
        } else {
            b.bids.set(0, o);
            break;
        }
    }
    while *left > 0 {
        let Some(mut o) = b.asks.first() else { break };
        let (s, c) = amm_sell(m, side, o.shares, o.price);
        if s == 0 {
            break;
        }
        *left -= 1;
        o.shares -= s;
        let done = o.shares < ONE;
        credit(
            env,
            m.id,
            &o.owner,
            side,
            if done { o.shares } else { 0 },
            c,
        )?;
        if done {
            b.asks.pop_front();
        } else {
            b.asks.set(0, o);
            break;
        }
    }
    Ok(*left < start)
}
/// deja la orden en su sitio: por precio y, a igual precio, detrás de las que ya estaban
fn rest(env: &Env, id: u32, side: u32, b: &mut Book, buy: bool, o: Order) -> Result<(), Error> {
    let list = if buy { &mut b.bids } else { &mut b.asks };
    let at = (0..list.len())
        .find(|&i| {
            let p = list.get_unchecked(i).price;
            if buy {
                p < o.price
            } else {
                p > o.price
            }
        })
        .unwrap_or(list.len());
    if at >= DEPTH {
        return Err(Error::BookFull);
    }
    list.insert(at, o);
    if list.len() > DEPTH {
        let out = list.pop_back_unchecked();
        credit(
            env,
            id,
            &out.owner,
            side,
            if buy { 0 } else { out.shares },
            out.cash,
        )?;
    }
    Ok(())
}

#[contract]
pub struct Exchange;

#[contractimpl]
impl Exchange {
    pub fn __constructor(env: Env, galaxy: Address, token: Address, treasury: Address) {
        let s = env.storage().instance();
        s.set(&Key::Galaxy, &galaxy);
        s.set(&Key::Token, &token);
        s.set(&Key::Treasury, &treasury);
    }

    /// Abre un mercado y pone su liquidez. Si el planeta ya tiene dueño, empieza en 60 % para él y 20 % para los demás, y
    /// quien abre se queda las acciones del dueño que sobran. Un planeta libre empieza en partes iguales.
    #[allow(clippy::too_many_arguments)]
    pub fn open(
        env: Env,
        sponsor: Address,
        liquidity: i128,
        seconds: u64,
        planet: String,
        level: u32,
        initial: u32,
        proof: Vec<BytesN<32>>,
    ) -> Result<Market, Error> {
        sponsor.require_auth();
        if !(MIN_POOL..=CAP / 2).contains(&liquidity) {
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

        let seen = g.planet(&planet).map_or(
            Seen {
                faction: initial,
                conquests: 0,
            },
            |p| Seen {
                faction: p.faction,
                conquests: p.conquests,
            },
        );
        let mut pool = Vec::from_array(&env, [liquidity; SIDES as usize]);
        let mut own = Position {
            shares: zeros(&env),
            cash: 0,
            lp: liquidity,
        };
        if seen.faction < SIDES {
            pool.set(seen.faction, liquidity / 3);
            own.shares.set(seen.faction, liquidity - liquidity / 3);
        }
        // se apuesta durante las primeras cuatro quintas partes; al final solo se pelea
        let m = Market {
            id,
            planet: planet.clone(),
            sponsor: sponsor.clone(),
            opened: now,
            closes: now + seconds / 5 * 4,
            ends: now + seconds,
            start: seen.faction,
            pool,
            supply: liquidity,
            sets: liquidity,
            fees: 0,
            volume: 0,
            orders: 0,
            seen,
            state: State::Open,
        };
        save(&env, &Key::Market(id), &m);
        save(&env, &Key::Position(id, sponsor.clone()), &own);
        receive(&env, &sponsor, liquidity);
        Opened {
            planet,
            sponsor,
            id,
            pool: m.pool.clone(),
            ends: m.ends,
        }
        .publish(&env);
        Ok(m)
    }

    /// Compra (`amount` en monedas, comisión incluida) o vende (`amount` en acciones) al mejor precio entre el libro y el AMM.
    /// - `limit`: céntimos, de 1 a 99. No compra más caro ni vende más barato.
    /// - `min_out`: lo mínimo que se acepta recibir al momento, en acciones o monedas.
    /// - `keep`: lo que no se cruce se queda en el libro como orden a ese precio; si no, se devuelve.
    #[allow(clippy::too_many_arguments)]
    pub fn trade(
        env: Env,
        who: Address,
        id: u32,
        side: u32,
        buy: bool,
        amount: i128,
        limit: u32,
        min_out: i128,
        keep: bool,
    ) -> Result<Fill, Error> {
        who.require_auth();
        let mut m = Self::trading(&env, id)?;
        let mut b = Self::check(&env, id, side, amount, limit)?;
        Self::look(&env, &mut m);
        let mut owed: Credits = Default::default();
        let mut f = Self::cross(&mut m, &mut b, side, buy, amount, limit, &mut owed);
        if (if buy { f.shares } else { f.cash }) < min_out {
            return Err(Error::PriceMoved);
        }
        let traded = f.clone();
        if !buy {
            credit(&env, id, &who, side, -amount, 0)?;
        }
        for c in owed.into_iter().flatten() {
            credit(&env, id, &c.who, side, c.shares, c.cash)?;
        }
        if f.shares > 0 && buy {
            credit(&env, id, &who, side, f.shares, 0)?;
        }

        let left = amount - if buy { f.cash } else { f.shares };
        let wants = if buy {
            left * 100 / limit as i128
        } else {
            left
        };
        // una orden que aún se cruza (tocó el máximo de órdenes ajenas) no puede quedarse en el libro
        let crossed = if buy {
            b.asks.first().is_some_and(|o| o.price <= limit)
        } else {
            b.bids.first().is_some_and(|o| o.price >= limit)
        };
        if keep && wants >= ONE && !crossed {
            m.orders += 1;
            f.order = m.orders;
            rest(
                &env,
                id,
                side,
                &mut b,
                buy,
                Order {
                    id: m.orders,
                    owner: who.clone(),
                    price: limit,
                    shares: wants,
                    cash: if buy { left } else { 0 },
                },
            )?;
        } else if !buy && left > 0 {
            credit(&env, id, &who, side, left, 0)?;
        }
        if f.shares == 0 && f.order == 0 {
            return Err(Error::PriceMoved);
        }
        save(&env, &Key::Book(id, side), &b);

        if f.shares > 0 {
            let mut budget = SWEEPS;
            for k in 1..=SIDES {
                let s = (side + k) % SIDES;
                let mut b = book(&env, id, s);
                if sweep(&env, &mut m, s, &mut b, &mut budget)? {
                    save(&env, &Key::Book(id, s), &b);
                }
            }
            Traded {
                id,
                who: who.clone(),
                side,
                buy,
                shares: traded.shares,
                cash: traded.cash,
                pool: m.pool.clone(),
            }
            .publish(&env);
        }
        save(&env, &Key::Market(id), &m);
        if buy {
            receive(&env, &who, if f.order > 0 { amount } else { f.cash });
        } else {
            send(&env, &who, f.cash);
        }
        Ok(f)
    }

    /// lo que daría `trade` ahora mismo, sin mover nada
    pub fn quote(
        env: Env,
        id: u32,
        side: u32,
        buy: bool,
        amount: i128,
        limit: u32,
    ) -> Result<Fill, Error> {
        let mut m = Self::trading(&env, id)?;
        let mut b = Self::check(&env, id, side, amount, limit)?;
        Ok(Self::cross(
            &mut m,
            &mut b,
            side,
            buy,
            amount,
            limit,
            &mut Default::default(),
        ))
    }

    /// Quita una orden del libro. El dinero vuelve a la wallet y las acciones a la posición.
    pub fn cancel(env: Env, who: Address, id: u32, side: u32, order: u32) -> Result<(), Error> {
        who.require_auth();
        let mut b = book(&env, id, side);
        let find = |l: &Vec<Order>| {
            (0..l.len()).find(|&i| {
                let o = l.get_unchecked(i);
                o.id == order && o.owner == who
            })
        };
        let (list, i) = match (find(&b.bids), find(&b.asks)) {
            (Some(i), _) => (&mut b.bids, i),
            (_, Some(i)) => (&mut b.asks, i),
            _ => return Err(Error::NoOrder),
        };
        let o = list.get_unchecked(i);
        list.remove(i);
        save(&env, &Key::Book(id, side), &b);
        if o.cash > 0 {
            send(&env, &who, o.cash);
        } else {
            credit(&env, id, &who, side, o.shares, 0)?;
        }
        Ok(())
    }

    /// Cambia monedas por juegos completos: una acción de cada bando por cada moneda.
    pub fn split(env: Env, who: Address, id: u32, amount: i128) -> Result<(), Error> {
        who.require_auth();
        let mut m = Self::trading(&env, id)?;
        Self::grow(&mut m, amount)?;
        let mut p = position(&env, id, &who);
        for s in 0..SIDES {
            bump(&mut p.shares, s, amount);
        }
        save(&env, &Key::Position(id, who.clone()), &p);
        save(&env, &Key::Market(id), &m);
        receive(&env, &who, amount);
        Ok(())
    }

    /// Lo contrario: devuelve juegos completos y recupera las monedas.
    pub fn merge(env: Env, who: Address, id: u32, amount: i128) -> Result<(), Error> {
        who.require_auth();
        let mut m = Self::unsettled(&env, id)?;
        if amount <= 0 {
            return Err(Error::BadAmount);
        }
        let mut p = position(&env, id, &who);
        if p.shares.iter().min().unwrap_or(0) < amount {
            return Err(Error::NotEnough);
        }
        for s in 0..SIDES {
            bump(&mut p.shares, s, -amount);
        }
        m.sets -= amount;
        save(&env, &Key::Position(id, who.clone()), &p);
        save(&env, &Key::Market(id), &m);
        send(&env, &who, amount);
        Ok(())
    }

    /// Aporta liquidez sin mover el precio; las acciones que sobran quedan en la posición. Devuelve las participaciones.
    pub fn provide(env: Env, who: Address, id: u32, amount: i128) -> Result<i128, Error> {
        who.require_auth();
        let mut m = Self::trading(&env, id)?;
        Self::grow(&mut m, amount)?;
        let top = m.pool.iter().max().unwrap_or(0);
        if m.supply <= 0 || top <= 0 {
            return Err(Error::NotEnough);
        }
        let (mut p, lp) = (position(&env, id, &who), amount * m.supply / top);
        for s in 0..SIDES {
            let add = amount * m.pool.get_unchecked(s) / top;
            bump(&mut m.pool, s, add);
            bump(&mut p.shares, s, amount - add);
        }
        m.supply += lp;
        p.lp += lp;
        save(&env, &Key::Position(id, who.clone()), &p);
        save(&env, &Key::Market(id), &m);
        receive(&env, &who, amount);
        Ok(lp)
    }

    /// Retira liquidez: los juegos completos vuelven como monedas y el resto como acciones. Devuelve las monedas.
    pub fn withdraw(env: Env, who: Address, id: u32, lp: i128) -> Result<i128, Error> {
        who.require_auth();
        let mut m = Self::unsettled(&env, id)?;
        let mut p = position(&env, id, &who);
        if lp <= 0 || lp > p.lp {
            return Err(Error::NotEnough);
        }
        let out = Self::part(&env, &m, lp);
        let cash = out.iter().min().unwrap_or(0);
        for s in 0..SIDES {
            bump(&mut m.pool, s, -out.get_unchecked(s));
            bump(&mut p.shares, s, out.get_unchecked(s) - cash);
        }
        m.supply -= lp;
        p.lp -= lp;
        m.sets -= cash;
        save(&env, &Key::Position(id, who.clone()), &p);
        save(&env, &Key::Market(id), &m);
        send(&env, &who, cash);
        Ok(cash)
    }

    /// Entrega lo cobrado por órdenes que alguien tomó, sin esperar al final. Cualquiera puede llamarla: solo paga a `who`.
    pub fn collect(env: Env, who: Address, id: u32) -> Result<i128, Error> {
        let mut p = position(&env, id, &who);
        let cash = p.cash;
        if cash <= 0 {
            return Err(Error::NothingToClaim);
        }
        p.cash = 0;
        save(&env, &Key::Position(id, who.clone()), &p);
        send(&env, &who, cash);
        Ok(cash)
    }

    /// Anota quién tiene el planeta ahora. Cualquiera puede llamarla, y no cuesta más que la comisión de red.
    pub fn observe(env: Env, id: u32) -> Result<Seen, Error> {
        let mut m = load(&env, id)?;
        if env.ledger().timestamp() > m.ends {
            return Err(Error::Closed);
        }
        Self::look(&env, &mut m);
        save(&env, &Key::Market(id), &m);
        Ok(m.seen)
    }

    /// Decide el resultado pasada la hora. Cualquiera puede llamarla; `claim` también lo hace si hace falta.
    pub fn settle(env: Env, id: u32) -> Result<Market, Error> {
        let mut m = load(&env, id)?;
        // estricto: en el mismo segundo de la hora todavía puede entrar una conquista
        if env.ledger().timestamp() <= m.ends {
            return Err(Error::StillOpen);
        }
        if m.state != State::Open {
            return Ok(m);
        }
        let holder = holder_at(m.ends, m.seen, galaxy(&env).planet(&m.planet));
        if let Some(faction) = holder {
            m.seen.faction = faction;
        }
        m.state = if holder.is_some_and(|f| f < SIDES) {
            State::Won
        } else {
            State::Split
        };
        save(&env, &Key::Market(id), &m);
        // si la tesorería no puede recibir, la comisión se queda aquí: no puede impedir que cobren los jugadores
        if m.fees > 0 {
            let _ = money(&env).try_transfer(
                &env.current_contract_address(),
                address(&env, Key::Treasury),
                &m.fees,
            );
        }
        Settled {
            id,
            state: m.state,
            faction: m.seen.faction,
            fees: m.fees,
        }
        .publish(&env);
        Ok(m)
    }

    /// Paga a `who` todo lo suyo: acciones, liquidez, órdenes sin cumplir y lo que tuviera por cobrar.
    /// Cualquiera puede llamarla: el dinero solo puede ir a `who`.
    pub fn claim(env: Env, who: Address, id: u32) -> Result<i128, Error> {
        let m = Self::settle(env.clone(), id)?;
        let pk = Key::Position(id, who.clone());
        let mut found = env.storage().persistent().has(&pk);
        let mut p = position(&env, id, &who);
        for side in 0..SIDES {
            let (mut b, mut mine) = (book(&env, id, side), false);
            for list in [&mut b.bids, &mut b.asks] {
                for i in (0..list.len()).rev() {
                    let o = list.get_unchecked(i);
                    if o.owner != who {
                        continue;
                    }
                    // en las de compra lo apartado es dinero; en las de venta, acciones
                    if o.cash > 0 {
                        p.cash += o.cash;
                    } else {
                        bump(&mut p.shares, side, o.shares);
                    }
                    list.remove(i);
                    mine = true;
                }
            }
            if mine {
                save(&env, &Key::Book(id, side), &b);
                found = true;
            }
        }
        if !found {
            return Err(Error::NothingToClaim);
        }
        if p.lp > 0 {
            for (s, n) in Self::part(&env, &m, p.lp).iter().enumerate() {
                bump(&mut p.shares, s as u32, n);
            }
        }
        let amount = p.cash
            + if m.state == State::Won {
                p.shares.get_unchecked(m.seen.faction)
            } else {
                p.shares.iter().sum::<i128>() / SIDES as i128
            };
        env.storage().persistent().remove(&pk);
        send(&env, &who, amount);
        Claimed { id, who, amount }.publish(&env);
        Ok(amount)
    }

    pub fn market(env: Env, id: u32) -> Option<Market> {
        env.storage().persistent().get(&Key::Market(id))
    }
    pub fn book(env: Env, id: u32, side: u32) -> Book {
        book(&env, id, side)
    }
    pub fn position(env: Env, id: u32, who: Address) -> Option<Position> {
        env.storage().persistent().get(&Key::Position(id, who))
    }
    /// los últimos diez mercados, del más nuevo al más viejo
    pub fn recent(env: Env) -> Vec<Market> {
        let mut out = Vec::new(&env);
        for id in Self::recent_ids(&env).iter() {
            if let Some(m) = Self::market(env.clone(), id) {
                out.push_back(m);
            }
        }
        out
    }
}

impl Exchange {
    fn recent_ids(env: &Env) -> Vec<u32> {
        env.storage()
            .instance()
            .get(&Key::Recent)
            .unwrap_or(Vec::new(env))
    }
    fn look(env: &Env, m: &mut Market) {
        if let Some(p) = galaxy(env).planet(&m.planet) {
            m.seen = Seen {
                faction: p.faction,
                conquests: p.conquests,
            };
        }
    }
    fn unsettled(env: &Env, id: u32) -> Result<Market, Error> {
        let m = load(env, id)?;
        if m.state == State::Open {
            Ok(m)
        } else {
            Err(Error::Closed)
        }
    }
    fn trading(env: &Env, id: u32) -> Result<Market, Error> {
        let m = load(env, id)?;
        if env.ledger().timestamp() < m.closes {
            Ok(m)
        } else {
            Err(Error::Closed)
        }
    }
    fn check(env: &Env, id: u32, side: u32, amount: i128, limit: u32) -> Result<Book, Error> {
        if side >= SIDES {
            return Err(Error::BadSide);
        }
        if !(1..=99).contains(&limit) {
            return Err(Error::BadPrice);
        }
        if !(ONE / 10..=CAP).contains(&amount) {
            return Err(Error::BadAmount);
        }
        Ok(book(env, id, side))
    }
    fn grow(m: &mut Market, amount: i128) -> Result<(), Error> {
        if amount < ONE || amount > CAP {
            return Err(Error::BadAmount);
        }
        m.sets += amount;
        if m.sets > CAP {
            Err(Error::TooBig)
        } else {
            Ok(())
        }
    }
    /// la parte del AMM que toca a `lp` participaciones
    fn part(env: &Env, m: &Market, lp: i128) -> Vec<i128> {
        let mut out = zeros(env);
        for s in 0..SIDES {
            out.set(s, m.pool.get_unchecked(s) * lp / m.supply);
        }
        out
    }
    /// cruza la operación y cuenta la comisión de la tesorería
    fn cross(
        m: &mut Market,
        b: &mut Book,
        side: u32,
        buy: bool,
        amount: i128,
        limit: u32,
        owed: &mut Credits,
    ) -> Fill {
        let (shares, cash) = if buy {
            run_buy(m, b, side, amount * FEE / (FEE + 1), limit, owed)
        } else {
            run_sell(m, b, side, amount, limit, owed)
        };
        let fee = up(cash, FEE);
        m.fees += fee;
        m.volume += cash;
        Fill {
            shares,
            cash: if buy { cash + fee } else { cash - fee },
            fee,
            order: 0,
        }
    }
}

#[cfg(test)]
mod test;

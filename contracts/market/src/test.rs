#![cfg(test)]
extern crate std;
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::token::StellarAssetClient;

/// Galaxy de mentira: el dueño lo pone la prueba; «blend» empieza siendo del bando 1 y «libre» no es de nadie
#[contract]
pub struct Fake;
#[contractimpl]
impl Fake {
    pub fn planet(env: Env, planet: String) -> Option<Planet> {
        env.storage().instance().get(&planet)
    }
    pub fn catalog(env: Env) -> BytesN<32> {
        let (a, b) = (
            leaf(&env, b"blend", 1).to_array(),
            leaf(&env, b"libre", 3).to_array(),
        );
        let (x, y) = if a <= b { (a, b) } else { (b, a) };
        let mut buf = [1u8; 65];
        buf[1..33].copy_from_slice(&x);
        buf[33..].copy_from_slice(&y);
        env.crypto()
            .sha256(&Bytes::from_slice(&env, &buf))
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
fn leaf(env: &Env, name: &[u8; 5], initial: u8) -> BytesN<32> {
    let mut l = [0u8; 8];
    l[2] = initial;
    l[3..].copy_from_slice(name);
    env.crypto().sha256(&Bytes::from_slice(env, &l)).to_bytes()
}

const X: i128 = ONE;
const HOUR: u64 = 3_600;
const T0: u64 = 1_000;
struct T {
    env: Env,
    m: ExchangeClient<'static>,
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
    let m = env.register(Exchange, (&g, &sac, &treasury));
    let (s, a, b) = (
        Address::generate(&env),
        Address::generate(&env),
        Address::generate(&env),
    );
    for who in [&s, &a, &b] {
        StellarAssetClient::new(&env, &sac).mint(who, &(10_000 * X));
    }
    T {
        m: ExchangeClient::new(&env, &m),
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
    /// mercado de una hora sobre «blend», que es del bando 1
    fn open(&self, n: i128) -> u32 {
        self.m
            .open(
                &self.s,
                &n,
                &HOUR,
                &self.slug(),
                &0,
                &1,
                &Vec::from_array(&self.env, [leaf(&self.env, b"libre", 3)]),
            )
            .id
    }
    fn open_free(&self, n: i128) -> u32 {
        self.m
            .open(
                &self.s,
                &n,
                &HOUR,
                &String::from_str(&self.env, "libre"),
                &0,
                &3,
                &Vec::from_array(&self.env, [leaf(&self.env, b"blend", 1)]),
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
    /// compra a mercado
    fn buy(&self, who: &Address, id: u32, side: u32, cash: i128) -> Fill {
        self.m.trade(who, &id, &side, &true, &cash, &99, &0, &false)
    }
    fn sell(&self, who: &Address, id: u32, side: u32, shares: i128) -> Fill {
        self.m
            .trade(who, &id, &side, &false, &shares, &1, &0, &false)
    }
    /// deja una orden límite
    fn bid(&self, who: &Address, id: u32, side: u32, cash: i128, price: u32) -> Fill {
        self.m
            .trade(who, &id, &side, &true, &cash, &price, &0, &true)
    }
    fn ask(&self, who: &Address, id: u32, side: u32, shares: i128, price: u32) -> Fill {
        self.m
            .trade(who, &id, &side, &false, &shares, &price, &0, &true)
    }
    fn shares(&self, who: &Address, id: u32, side: u32) -> i128 {
        self.m
            .position(&id, who)
            .map_or(0, |p| p.shares.get_unchecked(side))
    }
    /// precio en millonésimas
    fn price(&self, id: u32, side: u32) -> i128 {
        let (n, d) = Pool::of(&self.m.market(&id).unwrap(), side).price();
        n * 1_000_000 / d
    }
    /// las cuentas del mercado: por cada bando hay tantas acciones como juegos, y el dinero guardado es exacto
    fn audit(&self, id: u32, people: &[&Address]) {
        let m = self.m.market(&id).unwrap();
        let mut cash = m.sets + m.fees;
        for side in 0..SIDES {
            let b = self.m.book(&id, &side);
            let held: i128 = people.iter().map(|w| self.shares(w, id, side)).sum();
            assert_eq!(
                m.pool.get_unchecked(side) + held + b.asks.iter().map(|o| o.shares).sum::<i128>(),
                m.sets,
                "bando {side}"
            );
            cash += b.bids.iter().map(|o| o.cash).sum::<i128>();
            for (l, up) in [(&b.bids, false), (&b.asks, true)] {
                for i in 1..l.len() {
                    let (p, q) = (l.get_unchecked(i - 1).price, l.get_unchecked(i).price);
                    assert!(if up { p <= q } else { p >= q });
                }
            }
            if let (Some(x), Some(y)) = (b.bids.first(), b.asks.first()) {
                assert!(x.price < y.price, "libro cruzado");
            }
        }
        cash += people
            .iter()
            .map(|w| self.m.position(&id, w).map_or(0, |p| p.cash))
            .sum::<i128>();
        assert_eq!(self.has(&self.m.address), cash);
    }
}
fn near(a: i128, b: i128, room: i128) {
    assert!((a - b).abs() <= room, "{a} y {b}");
}

#[test]
fn it_opens_leaning_to_the_owner() {
    let t = setup();
    let id = t.open(90 * X);
    assert_eq!(
        (t.price(id, 0), t.price(id, 1), t.price(id, 2)),
        (200_000, 600_000, 200_000)
    );
    assert_eq!(t.shares(&t.s, id, 1), 60 * X);
    t.audit(id, &[&t.s]);
    let free = t.open_free(90 * X);
    assert_eq!(t.price(free, 2), 333_333);
    assert_eq!(
        (
            t.m.market(&id).unwrap().start,
            t.m.market(&free).unwrap().start
        ),
        (1, 3)
    );
}

/// lo que vive quien entra solo: compra su bando, conquista y cobra 1 por acción
#[test]
fn a_lone_player_buys_conquers_and_collects() {
    let t = setup();
    let id = t.open(100 * X);
    let f = t.buy(&t.a, id, 0, 10 * X);
    // al 20 % inicial tocarían 50; el precio sube al comprar y hay comisiones
    assert!(f.shares > 35 * X && f.shares < 49 * X, "{}", f.shares);
    near(t.has(&t.a), 9_990 * X, 2);
    t.at(HOUR - 60);
    t.take(0);
    assert_eq!(t.m.try_claim(&t.a, &id), Err(Ok(Error::StillOpen)));
    t.at(HOUR + 1);
    assert_eq!(t.m.claim(&t.a, &id), f.shares);
    assert_eq!(t.m.try_claim(&t.a, &id), Err(Ok(Error::NothingToClaim)));
    // quien abrió cobra lo que quede en el AMM, y no sobra nada
    t.m.claim(&t.s, &id);
    near(t.has(&t.m.address), 0, 3);
    assert_eq!(t.has(&t.treasury), f.fee);
}

#[test]
fn buying_moves_the_price_and_selling_brings_it_back() {
    let t = setup();
    let id = t.open(100 * X);
    let f = t.buy(&t.a, id, 0, 20 * X);
    let high = t.price(id, 0);
    assert!(high > 300_000 && t.price(id, 1) < 600_000);
    let g = t.sell(&t.a, id, 0, f.shares);
    assert_eq!(g.shares, f.shares);
    near(t.price(id, 0), 200_000, 5_000);
    // ida y vuelta solo cuesta las comisiones: 2 % al entrar y 2 % al salir
    assert!(g.cash < 20 * X && g.cash > 19 * X, "{}", g.cash);
    t.audit(id, &[&t.a, &t.s]);
}

/// el precio que dice el AMM es el del producto constante, calculado a mano
#[test]
fn the_curve_matches_the_formula() {
    let t = setup();
    let id = t.open_free(100 * X);
    // 10,1 = 10 + 1 % de tesorería; de los 10, el 1 % queda en el AMM: 9,9 entran a la curva
    let f = t.buy(&t.a, id, 0, 101 * X / 10);
    let want = 109.9 - 1_000_000.0 / (109.9 * 109.9);
    near(f.shares, (want * 1e7) as i128, 5);
    assert_eq!(f.fee, X / 10);
}

#[test]
fn a_limit_order_waits_and_is_filled() {
    let t = setup();
    let id = t.open(100 * X);
    let f = t.bid(&t.a, id, 0, 15 * X, 15);
    assert_eq!((f.shares, f.order), (0, 1));
    assert_eq!(t.has(&t.a), 9_985 * X);
    t.m.split(&t.b, &id, &(200 * X));
    // vende 50: primero el AMM hasta 15 céntimos y después la orden
    let g = t.sell(&t.b, id, 0, 150 * X);
    assert_eq!(g.shares, 150 * X);
    assert_eq!(t.shares(&t.a, id, 0), 100 * X);
    assert!(t.price(id, 0) * 99 / 100 >= 100_000);
    t.audit(id, &[&t.a, &t.b, &t.s]);
}

#[test]
fn takers_get_the_best_of_book_and_amm() {
    let t = setup();
    let id = t.open(100 * X);
    t.m.split(&t.b, &id, &(100 * X));
    let alone = t.m.quote(&id, &0, &true, &(20 * X), &99);
    t.ask(&t.b, id, 0, 50 * X, 25);
    t.ask(&t.b, id, 0, 50 * X, 30);
    let f = t.buy(&t.a, id, 0, 20 * X);
    assert!(f.shares > alone.shares, "con el libro sale mejor");
    let p = t.m.position(&id, &t.b).unwrap();
    assert!(p.cash >= 50 * X * 25 / 100);
    // lo cobrado se retira cuando se quiera, y solo una vez
    assert_eq!(t.m.collect(&t.b, &id), p.cash);
    assert_eq!(t.m.try_collect(&t.b, &id), Err(Ok(Error::NothingToClaim)));
    t.audit(id, &[&t.a, &t.b, &t.s]);
}

#[test]
fn same_price_goes_by_arrival() {
    let t = setup();
    let id = t.open(100 * X);
    for who in [&t.a, &t.b] {
        t.bid(who, id, 0, 10 * X, 10);
    }
    t.bid(&t.s, id, 0, 11 * X, 11);
    let o = t.m.book(&id, &0).bids;
    assert_eq!(
        (
            o.get_unchecked(0).owner,
            o.get_unchecked(1).owner,
            o.get_unchecked(2).owner
        ),
        (t.s.clone(), t.a.clone(), t.b.clone())
    );
}

#[test]
fn a_market_order_never_pays_more_than_accepted() {
    let t = setup();
    let id = t.open(100 * X);
    // con límite 25 gasta solo hasta ahí y no cobra el resto
    let f = t.m.trade(&t.a, &id, &0, &true, &(500 * X), &25, &0, &false);
    assert!(f.cash < 20 * X && t.price(id, 0) <= 250_000);
    assert_eq!(t.has(&t.a), 10_000 * X - f.cash);
    let q = t.m.quote(&id, &0, &true, &(10 * X), &99);
    assert_eq!(
        t.m.try_trade(
            &t.a,
            &id,
            &0,
            &true,
            &(10 * X),
            &99,
            &(q.shares + 1),
            &false
        ),
        Err(Ok(Error::PriceMoved))
    );
    assert_eq!(
        t.m.trade(&t.a, &id, &0, &true, &(10 * X), &99, &q.shares, &false),
        q
    );
    assert_eq!(
        t.m.try_trade(&t.a, &id, &0, &true, &(10 * X), &5, &0, &false),
        Err(Ok(Error::PriceMoved))
    );
}

/// comprar un bando abarata los otros: la orden que esperaba ese precio se cumple sola
#[test]
fn waiting_orders_are_filled_when_other_sides_move() {
    let t = setup();
    let id = t.open(100 * X);
    t.bid(&t.a, id, 2, 5 * X, 18);
    assert_eq!(t.shares(&t.a, id, 2), 0);
    t.buy(&t.b, id, 0, 60 * X);
    assert!(t.shares(&t.a, id, 2) > 27 * X, "{}", t.shares(&t.a, id, 2));
    assert_eq!(t.m.book(&id, &2).bids.len(), 0);
    t.audit(id, &[&t.a, &t.b, &t.s]);
}

#[test]
fn cancel_gives_back_exactly_what_was_locked() {
    let t = setup();
    let id = t.open(100 * X);
    let one = t.bid(&t.a, id, 0, 7 * X, 13).order;
    t.m.split(&t.a, &id, &(10 * X));
    let two = t.ask(&t.a, id, 0, 4 * X, 90).order;
    assert_eq!(t.shares(&t.a, id, 0), 6 * X);
    assert_eq!(t.m.try_cancel(&t.b, &id, &0, &one), Err(Ok(Error::NoOrder)));
    // también con el mercado cerrado
    t.at(HOUR - 1);
    t.m.cancel(&t.a, &id, &0, &one);
    t.m.cancel(&t.a, &id, &0, &two);
    assert_eq!((t.has(&t.a), t.shares(&t.a, id, 0)), (9_990 * X, 10 * X));
    assert_eq!(t.m.try_cancel(&t.a, &id, &0, &one), Err(Ok(Error::NoOrder)));
    t.audit(id, &[&t.a, &t.s]);
}

/// nadie puede llenar el libro para bloquear a los demás: una orden mejor saca a la peor, que recupera lo suyo
#[test]
fn a_better_order_replaces_the_worst_when_full() {
    let t = setup();
    let id = t.open(100 * X);
    for i in 0..DEPTH {
        t.bid(&t.a, id, 0, X, 2 + i % 2);
    }
    assert_eq!(
        t.m.try_trade(&t.b, &id, &0, &true, &X, &2, &0, &true),
        Err(Ok(Error::BookFull))
    );
    t.bid(&t.b, id, 0, X, 10);
    let b = t.m.book(&id, &0).bids;
    assert_eq!((b.len(), b.first().unwrap().owner), (DEPTH, t.b.clone()));
    assert_eq!(t.m.collect(&t.a, &id), X);
    t.audit(id, &[&t.a, &t.b, &t.s]);
}

/// tomar la propia orden no crea ni destruye nada
#[test]
fn trading_with_yourself_is_harmless() {
    let t = setup();
    let id = t.open(100 * X);
    t.m.split(&t.a, &id, &(50 * X));
    t.ask(&t.a, id, 0, 50 * X, 21);
    t.buy(&t.a, id, 0, 12 * X);
    t.audit(id, &[&t.a, &t.s]);
    t.m.collect(&t.a, &id);
    assert!(t.has(&t.a) < 9_950 * X);
}

#[test]
fn liquidity_earns_fees_and_can_leave() {
    let t = setup();
    let id = t.open_free(100 * X);
    let before = t.price(id, 0);
    let lp = t.m.provide(&t.b, &id, &(100 * X));
    assert_eq!((lp, t.price(id, 0)), (100 * X, before));
    for _ in 0..10 {
        let f = t.buy(&t.a, id, 0, 50 * X);
        t.sell(&t.a, id, 0, f.shares);
    }
    // el precio volvió casi al inicio y el pozo se quedó con las comisiones
    let cash = t.m.withdraw(&t.b, &id, &lp);
    assert!(cash > 103 * X, "{cash}");
    assert_eq!(t.m.try_withdraw(&t.b, &id, &1), Err(Ok(Error::NotEnough)));
    // sin liquidez se puede seguir con el libro
    t.m.withdraw(&t.s, &id, &(100 * X));
    assert_eq!(
        t.m.try_trade(&t.a, &id, &0, &true, &X, &99, &0, &false),
        Err(Ok(Error::PriceMoved))
    );
    t.bid(&t.a, id, 0, 5 * X, 50);
    t.m.split(&t.b, &id, &(10 * X));
    assert_eq!(t.sell(&t.b, id, 0, 10 * X).cash, 495 * X / 100);
    t.audit(id, &[&t.a, &t.b, &t.s]);
}

#[test]
fn merge_undoes_split() {
    let t = setup();
    let id = t.open(100 * X);
    t.m.split(&t.a, &id, &(30 * X));
    t.m.merge(&t.a, &id, &(30 * X));
    assert_eq!(t.has(&t.a), 10_000 * X);
    assert_eq!(t.m.try_merge(&t.a, &id, &1), Err(Ok(Error::NotEnough)));
    assert_eq!(t.m.try_merge(&t.a, &id, &-X), Err(Ok(Error::BadAmount)));
}

#[test]
fn a_late_conquest_changes_nothing() {
    let t = setup();
    let id = t.open(100 * X);
    let f = t.buy(&t.a, id, 1, 10 * X);
    t.buy(&t.b, id, 2, 10 * X);
    t.at(HOUR + 1);
    t.take(2);
    let m = t.m.settle(&id);
    assert_eq!((m.state, m.seen.faction), (State::Won, 1));
    t.take(0);
    assert_eq!(t.m.settle(&id), m);
    assert_eq!((t.m.claim(&t.a, &id), t.m.claim(&t.b, &id)), (f.shares, 0));
}

/// una conquista a tiempo y otra tarde sin que nadie mirara: no se puede saber, así que cada acción vale 1/3
#[test]
fn it_never_guesses() {
    let t = setup();
    let id = t.open(100 * X);
    let f = t.buy(&t.a, id, 1, 10 * X);
    t.at(HOUR - 5);
    t.take(0);
    t.at(HOUR + 5);
    t.take(2);
    assert_eq!(t.m.settle(&id).state, State::Split);
    assert_eq!(t.m.claim(&t.a, &id), f.shares / 3);
}

/// el mismo caso, pero alguien observó antes de la hora
#[test]
fn an_observation_settles_the_doubt() {
    let t = setup();
    let id = t.open(100 * X);
    let f = t.buy(&t.a, id, 0, 10 * X);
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
    assert_eq!(t.m.try_observe(&id), Err(Ok(Error::Closed)));
    assert_eq!(t.m.claim(&t.a, &id), f.shares);
}

#[test]
fn a_free_planet_pays_a_third() {
    let t = setup();
    let id = t.open_free(100 * X);
    let f = t.buy(&t.a, id, 0, 10 * X);
    t.at(HOUR + 1);
    assert_eq!(t.m.claim(&t.a, &id), f.shares / 3);
    near(t.m.claim(&t.s, &id) + f.shares / 3 + f.fee, 110 * X, 5);
}

/// al cobrar vuelven también las órdenes que nadie tomó
#[test]
fn claim_returns_waiting_orders() {
    let t = setup();
    let id = t.open(100 * X);
    t.bid(&t.a, id, 0, 8 * X, 5);
    t.m.split(&t.a, &id, &(20 * X));
    t.ask(&t.a, id, 1, 20 * X, 95);
    t.at(HOUR + 1);
    assert_eq!(t.m.claim(&t.a, &id), 28 * X);
    assert_eq!(t.has(&t.a), 10_000 * X);
    t.m.claim(&t.s, &id);
    assert_eq!(t.has(&t.m.address), 0);
}

#[test]
fn rules() {
    let t = setup();
    let proof = Vec::from_array(&t.env, [leaf(&t.env, b"libre", 3)]);
    let open = |n: i128, secs: u64, name: &str, initial: u32| {
        t.m.try_open(
            &t.s,
            &n,
            &secs,
            &String::from_str(&t.env, name),
            &0,
            &initial,
            &proof,
        )
    };
    for n in [0, -X, MIN_POOL - 1, CAP / 2 + 1, i128::MAX] {
        assert_eq!(open(n, HOUR, "blend", 1), Err(Ok(Error::BadAmount)));
    }
    for secs in [0, MIN_SECONDS - 1, MAX_SECONDS + 1, u64::MAX] {
        assert_eq!(
            open(MIN_POOL, secs, "blend", 1),
            Err(Ok(Error::BadDuration))
        );
    }
    // no se puede inventar un planeta ni su dueño inicial
    for (name, i) in [("pluto", 1), ("blend", 0)] {
        assert_eq!(open(MIN_POOL, HOUR, name, i), Err(Ok(Error::NotInCatalog)));
    }
    let id = t.open(MIN_POOL);
    let go = |id: u32, side: u32, buy: bool, n: i128, limit: u32| {
        t.m.try_trade(&t.a, &id, &side, &buy, &n, &limit, &0, &true)
            .err()
            .map(|e| e.unwrap())
    };
    assert_eq!(go(id, 3, true, X, 50), Some(Error::BadSide));
    assert_eq!(go(id, u32::MAX, true, X, 50), Some(Error::BadSide));
    for p in [0, 100, u32::MAX] {
        assert_eq!(go(id, 0, true, X, p), Some(Error::BadPrice));
    }
    for n in [0, -X, CAP + 1, i128::MAX, i128::MIN] {
        assert_eq!(go(id, 0, true, n, 50), Some(Error::BadAmount));
    }
    assert_eq!(go(99, 0, true, X, 50), Some(Error::NoMarket));
    assert_eq!(go(id, 0, false, X, 50), Some(Error::NotEnough));
    for n in [0, -X, CAP + 1, i128::MAX] {
        assert_eq!(t.m.try_split(&t.a, &id, &n), Err(Ok(Error::BadAmount)));
        assert_eq!(t.m.try_provide(&t.a, &id, &n), Err(Ok(Error::BadAmount)));
    }
    assert_eq!(t.m.try_split(&t.a, &id, &CAP), Err(Ok(Error::TooBig)));
    assert_eq!(t.m.try_withdraw(&t.a, &id, &-1), Err(Ok(Error::NotEnough)));
    t.at(HOUR / 5 * 4);
    assert_eq!(go(id, 0, true, X, 50), Some(Error::Closed));
    assert_eq!(t.m.try_provide(&t.a, &id, &X), Err(Ok(Error::Closed)));
    // decidido el resultado, ya no se toca la liquidez
    t.at(HOUR + 1);
    t.m.settle(&id);
    assert_eq!(t.m.try_withdraw(&t.s, &id, &X), Err(Ok(Error::Closed)));
    assert_eq!(t.m.try_merge(&t.s, &id, &X), Err(Ok(Error::Closed)));
}

#[test]
fn moving_money_needs_its_owner() {
    let t = setup();
    let id = t.open(100 * X);
    let o = t.bid(&t.a, id, 0, X, 5).order;
    t.env.set_auths(&[]);
    assert!(t
        .m
        .try_trade(&t.a, &id, &0, &true, &X, &50, &0, &false)
        .is_err());
    assert!(t.m.try_cancel(&t.a, &id, &0, &o).is_err());
    assert!(t.m.try_split(&t.a, &id, &X).is_err());
    assert!(t.m.try_merge(&t.s, &id, &X).is_err());
    assert!(t.m.try_provide(&t.a, &id, &X).is_err());
    assert!(t.m.try_withdraw(&t.s, &id, &X).is_err());
}

/// si la tesorería no puede recibir, los jugadores cobran igual
#[test]
fn a_broken_treasury_does_not_freeze_the_market() {
    let t = setup();
    let id = t.open(100 * X);
    let f = t.buy(&t.a, id, 1, 50 * X);
    let nobody = Address::from_str(
        &t.env,
        "GDK6HLHUELT65WKHUZAZAN5IRNKJZDZP2TSNB4B2I644ZZ4KHUSMICCD",
    );
    t.env.as_contract(&t.m.address, || {
        t.env.storage().instance().set(&Key::Treasury, &nobody)
    });
    t.at(HOUR + 1);
    assert_eq!(t.m.claim(&t.a, &id), f.shares);
}

/// con el mercado en su tope las cuentas no se desbordan
#[test]
fn the_biggest_market_does_not_overflow() {
    let t = setup();
    for who in [&t.a, &t.s] {
        StellarAssetClient::new(&t.env, &t.coin.address).mint(who, &CAP);
    }
    let id = t.open(CAP / 2);
    let f = t.m.trade(&t.a, &id, &0, &true, &CAP, &99, &0, &false);
    assert!(f.cash <= CAP && t.m.market(&id).unwrap().sets <= CAP);
    t.sell(&t.a, id, 0, f.shares);
    t.audit(id, &[&t.a, &t.s]);
}

/// miles de operaciones al azar en dos mercados a la vez: las cuentas cuadran tras cada una, nadie saca dinero de la nada y
/// al final todos cobran
#[test]
fn the_money_always_balances() {
    let mut r: u64 = 11;
    let mut next = |n: u64| {
        r = r
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        (r >> 33) % n
    };
    for round in 0..25u32 {
        let t = setup();
        t.env.cost_estimate().budget().reset_unlimited();
        let ids = [
            t.open((10 + next(300) as i128) * X),
            t.open_free((10 + next(300) as i128) * X),
        ];
        let all = [&t.a, &t.b, &t.s];
        let mut done = 0;
        for _ in 0..70 {
            let (id, who, side) = (ids[next(2) as usize], all[next(3) as usize], next(3) as u32);
            let (n, limit) = ((1 + next(900_000_000)) as i128, 1 + next(99) as u32);
            let ok = match next(10) {
                0..=3 => {
                    t.m.try_trade(who, &id, &side, &true, &n, &limit, &0, &(next(3) > 0))
                        .is_ok()
                }
                4..=6 => {
                    let has = t.shares(who, id, side);
                    t.m.try_trade(
                        who,
                        &id,
                        &side,
                        &false,
                        &n.min(has),
                        &limit,
                        &0,
                        &(next(3) > 0),
                    )
                    .is_ok()
                }
                7 => t.m.try_split(who, &id, &n).is_ok(),
                8 => {
                    let lp = t.m.position(&id, who).map_or(0, |p| p.lp);
                    if lp > 0 && next(2) == 0 {
                        t.m.try_withdraw(who, &id, &(lp / 2)).is_ok()
                    } else {
                        t.m.try_provide(who, &id, &n).is_ok()
                    }
                }
                _ => {
                    let b = t.m.book(&id, &side);
                    b.bids
                        .first()
                        .or(b.asks.last())
                        .is_some_and(|o| t.m.try_cancel(&o.owner, &id, &side, &o.id).is_ok())
                }
            };
            done += ok as u32;
            let sum: i128 = all.iter().map(|w| t.has(w)).sum::<i128>() + t.has(&t.m.address);
            assert_eq!(sum, 30_000 * X);
        }
        assert!(done > 30, "solo {done} operaciones válidas");
        for id in ids {
            let m = t.m.market(&id).unwrap();
            assert!(m.pool.iter().all(|p| p >= 0) && m.sets <= CAP);
        }
        if round % 3 != 0 {
            t.take(round % 3);
        }
        t.at(HOUR + 1);
        for id in ids {
            for who in all {
                let _ = t.m.try_claim(who, &id);
            }
        }
        let left = t.has(&t.m.address);
        assert!((0..40).contains(&left), "sobran {left}");
    }
}

#[test]
fn every_step_keeps_the_books() {
    let mut r: u64 = 5;
    let mut next = |n: u64| {
        r = r
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        (r >> 33) % n
    };
    for _ in 0..12 {
        let t = setup();
        t.env.cost_estimate().budget().reset_unlimited();
        let id = t.open((10 + next(200) as i128) * X);
        let all = [&t.a, &t.b, &t.s];
        for w in [&t.a, &t.b] {
            t.m.split(w, &id, &(100 * X));
        }
        for _ in 0..50 {
            let (who, side) = (all[next(3) as usize], next(3) as u32);
            let _ = t.m.try_trade(
                who,
                &id,
                &side,
                &(next(2) == 0),
                &((1_000_000 + next(300_000_000)) as i128),
                &(1 + next(99) as u32),
                &0,
                &(next(4) > 0),
            );
            t.audit(id, &all);
        }
    }
}

/// el peor caso (toma 8 órdenes de personas distintas y cumple otras) cabe en una transacción
#[test]
fn the_worst_trade_fits_in_a_transaction() {
    let t = setup();
    let id = t.open(1_000 * X);
    for i in 0..FILLS {
        let w = Address::generate(&t.env);
        StellarAssetClient::new(&t.env, &t.coin.address).mint(&w, &(100 * X));
        t.m.split(&w, &id, &(20 * X));
        t.ask(&w, id, 0, 20 * X, 21 + i);
        for side in [1, 2] {
            t.bid(&w, id, side, 2 * X, 15 - i);
        }
    }
    t.buy(&t.a, id, 0, 900 * X);
    let r = t.env.cost_estimate().resources();
    std::println!(
        "instrucciones {} · lecturas {} · escrituras {} · bytes {}",
        r.instructions,
        r.memory_read_entries + r.disk_read_entries,
        r.write_entries,
        r.write_bytes
    );
    assert!(r.instructions < 60_000_000 && r.write_entries <= 40 && r.write_bytes < 60_000);
}

#[test]
fn recent_keeps_the_last_ten() {
    let t = setup();
    for _ in 0..12 {
        t.open(MIN_POOL);
    }
    let r = t.m.recent();
    assert_eq!(
        (r.len(), r.get(0).unwrap().id, r.get(9).unwrap().id),
        (10, 12, 3)
    );
}

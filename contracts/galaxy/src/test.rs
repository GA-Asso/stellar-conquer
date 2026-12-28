#![cfg(test)]
extern crate std;
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use std::{vec, vec::Vec as V};

/// partidas jugadas por la versión en TypeScript: semilla, nivel, ticks, ganador, huella y órdenes
struct Sample {
    seed: u32,
    level: u32,
    ticks: i32,
    winner: i8,
    print: u32,
    orders: V<u8>,
}
fn samples() -> V<Sample> {
    include_str!("partidas.txt")
        .lines()
        .map(|l| {
            let f: V<&str> = l.split(' ').collect();
            Sample {
                seed: f[0].parse().unwrap(),
                level: f[1].parse().unwrap(),
                ticks: f[2].parse().unwrap(),
                winner: f[3].parse().unwrap(),
                print: u32::from_str_radix(f[4], 16).unwrap(),
                orders: (0..f[5].len() / 2)
                    .map(|i| u8::from_str_radix(&f[5][i * 2..i * 2 + 2], 16).unwrap())
                    .collect(),
            }
        })
        .collect()
}
fn replay(s: &Sample) -> Option<sim::State> {
    let mut c = s.orders.chunks_exact(4).map(|c| [c[0], c[1], c[2], c[3]]);
    sim::replay(s.seed, s.level, || c.next())
}

#[test]
fn same_result_as_the_game() {
    for s in samples() {
        let end = replay(&s).expect("orden inválida");
        assert_eq!(
            (end.tick, end.winner, end.fingerprint()),
            (s.ticks, Some(s.winner), s.print),
            "semilla {}",
            s.seed
        );
    }
}

const SLUG: &str = "blend-capital";
struct Setup {
    env: Env,
    c: GalaxyClient<'static>,
    id: Address,
    player: Address,
    proof: Vec<BytesN<32>>,
}

/// catálogo de dos planetas; el nuestro empieza en manos del bando 1
fn setup(level: u32) -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);
    let leaf = |slug: &str, l: u32, i: u32| {
        let mut b = vec![0u8, l as u8, i as u8];
        b.extend_from_slice(slug.as_bytes());
        env.crypto().sha256(&Bytes::from_slice(&env, &b)).to_bytes()
    };
    let (a, b) = (leaf(SLUG, level, 1), leaf("otro", 0, 3));
    let id = env.register(Galaxy, (Address::generate(&env), node(&env, &a, &b)));
    let c = GalaxyClient::new(&env, &id);
    Setup {
        player: Address::generate(&env),
        proof: Vec::from_array(&env, [b]),
        c,
        id,
        env,
    }
}

impl Setup {
    fn slug(&self) -> String {
        String::from_str(&self.env, SLUG)
    }
    /// abre la batalla y le pone la semilla de una partida ya jugada
    fn open(&self, s: &Sample) {
        self.c
            .start(&self.player, &0, &self.slug(), &s.level, &1, &self.proof);
        self.env.as_contract(&self.id, || {
            let k = Key::Battle(self.player.clone());
            let mut b: Battle = self.env.storage().temporary().get(&k).unwrap();
            b.seed = s.seed;
            self.env.storage().temporary().set(&k, &b);
        });
    }
    fn wait(&self, secs: u64) {
        self.env
            .ledger()
            .set_timestamp(self.env.ledger().timestamp() + secs);
    }
    fn send(&self, orders: &[u8]) -> Result<Planet, Error> {
        match self
            .c
            .try_conquer(&self.player, &Bytes::from_slice(&self.env, orders))
        {
            Ok(p) => Ok(p.unwrap()),
            Err(e) => Err(e.unwrap()),
        }
    }
}
fn won() -> Sample {
    samples()
        .into_iter()
        .filter(|s| s.winner == 0)
        .max_by_key(|s| s.ticks)
        .unwrap()
}

#[test]
fn a_real_victory_changes_the_owner() {
    let s = won();
    let t = setup(s.level);
    t.open(&s);
    t.wait(s.ticks as u64 / 10);
    let p = t.send(&s.orders).unwrap();
    assert_eq!((p.faction, p.conquests, &p.player), (0, 1, &t.player));
    assert_eq!(t.c.planet(&t.slug()), Some(p));
    assert_eq!(
        t.c.pilot(&t.player),
        Some(Pilot {
            faction: 0,
            wins: 1
        })
    );
    // la batalla se consume: no se puede cobrar dos veces ni atacar lo que ya es tuyo
    assert_eq!(t.send(&s.orders), Err(Error::NoBattle));
    assert_eq!(
        t.c.try_start(&t.player, &0, &t.slug(), &s.level, &1, &t.proof),
        Err(Ok(Error::AlreadyYours))
    );
}

#[test]
fn rejects_what_did_not_happen() {
    let s = won();
    let t = setup(s.level);
    t.open(&s);
    assert_eq!(t.send(&s.orders), Err(Error::TooFast));
    t.wait(300);
    assert_eq!(t.send(&[]), Err(Error::NotWon)); // sin jugar no se gana
    assert_eq!(
        t.send(&s.orders[..s.orders.len() - 1]),
        Err(Error::BadOrders)
    );
    assert_eq!(t.send(&[0, 0, 0, 0x10]), Err(Error::BadOrders)); // mandar naves desde el núcleo rival
    assert_eq!(t.send(&[0, 0, 6, 0]), Err(Error::BadOrders)); // comprar sin energía
    assert_eq!(t.c.planet(&t.slug()), None);
    t.wait(4_000);
    assert_eq!(t.send(&s.orders), Err(Error::NoBattle)); // caducó
}

#[test]
fn a_lost_match_does_not_conquer() {
    let s = samples().into_iter().find(|s| s.winner == 1).unwrap();
    let t = setup(s.level);
    t.open(&s);
    t.wait(400);
    assert_eq!(t.send(&s.orders), Err(Error::NotWon));
}

#[test]
fn the_catalog_cannot_be_faked() {
    let t = setup(2);
    let try_with = |level: u32, initial: u32, name: &str| {
        t.c.try_start(
            &t.player,
            &0,
            &String::from_str(&t.env, name),
            &level,
            &initial,
            &t.proof,
        )
    };
    assert_eq!(try_with(0, 1, SLUG), Err(Ok(Error::NotInCatalog))); // rebajar la defensa
    assert_eq!(try_with(2, 3, SLUG), Err(Ok(Error::NotInCatalog)));
    assert_eq!(try_with(2, 1, "inventado"), Err(Ok(Error::NotInCatalog)));
    assert!(try_with(2, 1, SLUG).is_ok());
}

#[test]
fn a_pilot_keeps_one_faction() {
    let t = setup(0);
    t.c.start(&t.player, &0, &t.slug(), &0, &1, &t.proof);
    assert_eq!(
        t.c.try_start(&t.player, &2, &t.slug(), &0, &1, &t.proof),
        Err(Ok(Error::OtherFaction))
    );
    assert_eq!(
        t.c.try_start(&Address::generate(&t.env), &3, &t.slug(), &0, &1, &t.proof),
        Err(Ok(Error::BadFaction))
    );
}

#[test]
fn others_can_trust_the_outcome() {
    let s = won();
    let t = setup(s.level);
    let of = |seed: u32| t.c.outcome(&t.player, &seed);
    assert_eq!(of(s.seed), Outcome::Lost); // nunca empezó
    t.open(&s);
    assert_eq!(of(s.seed), Outcome::Open);
    t.c.resign(&t.player);
    assert_eq!(of(s.seed), Outcome::Lost);
    assert_eq!(t.send(&s.orders), Err(Error::NoBattle)); // rendirse no tiene vuelta atrás

    t.open(&s);
    t.wait(BATTLE_SECONDS + 1);
    assert_eq!(of(s.seed), Outcome::Lost); // caducó
                                           // abrir otra batalla da por perdida la anterior, y ganar la nueva no la arregla
    let old = t.c.start(&t.player, &0, &t.slug(), &s.level, &1, &t.proof);
    t.open(&s);
    t.wait(s.ticks as u64 / 10);
    t.send(&s.orders).unwrap();
    assert_eq!((of(s.seed), of(old)), (Outcome::Won, Outcome::Lost));
    t.wait(1_000_000);
    assert_eq!(of(s.seed), Outcome::Won); // la victoria no caduca
}

/// Coste real del WASM en las partidas de muestra. Hay que compilar antes (`stellar contract build`), así que se
/// pide aparte: cargo test -p galaxy -- --ignored --nocapture
#[test]
#[ignore]
fn the_longest_match_fits_in_a_transaction() {
    let wasm = std::fs::read("../target/wasm32v1-none/release/galaxy.wasm")
        .expect("compila antes el contrato");
    let mut worst = 0;
    for level in 0..3 {
        let mut list: V<Sample> = samples().into_iter().filter(|s| s.level == level).collect();
        list.sort_by_key(|s| -s.ticks);
        for s in list.iter().take(4) {
            let t = setup(level);
            t.env.cost_estimate().budget().reset_unlimited();
            let id = t.env.register(
                wasm.as_slice(),
                (
                    Address::generate(&t.env),
                    t.env.as_contract(&t.id, || {
                        t.env
                            .storage()
                            .instance()
                            .get::<_, BytesN<32>>(&Key::Catalog)
                            .unwrap()
                    }),
                ),
            );
            let t = Setup {
                c: GalaxyClient::new(&t.env, &id),
                id,
                ..t
            };
            t.open(s);
            t.wait(400);
            t.env.cost_estimate().budget().reset_unlimited();
            let r = t.send(&s.orders);
            assert_eq!(r.is_ok(), s.winner == 0);
            let n = t.env.cost_estimate().budget().cpu_instruction_cost();
            worst = worst.max(n);
            std::println!(
                "nivel {level} · {} ticks · {} órdenes · {:.0} M de instrucciones",
                s.ticks,
                s.orders.len() / 4,
                n as f64 / 1e6
            );
        }
    }
    assert!(
        worst < 300_000_000,
        "el límite de la red es 400 M por transacción y hay que dejar margen"
    );
}

/// dos aliados atacan a la vez el mismo planeta: el segundo no se lo quita al primero ni cobra otro botín en Mine
#[test]
fn an_ally_does_not_take_what_is_already_ours() {
    let s = won();
    let mut t = setup(s.level);
    let first = t.player.clone();
    t.open(&s);
    t.player = Address::generate(&t.env);
    t.open(&s);
    t.wait(400);
    let second = core::mem::replace(&mut t.player, first.clone());
    let p = t.send(&s.orders).unwrap();
    t.player = second.clone();
    assert_eq!(t.send(&s.orders).unwrap(), p);
    assert_eq!(
        t.c.planet(&t.slug()).map(|p| (p.player, p.conquests)),
        Some((first, 1))
    );
    // pero su batalla cuenta como ganada: quien apostó por él cobra
    assert_eq!(t.c.outcome(&second, &s.seed), Outcome::Won);
}

#[test]
fn the_admin_cannot_change_anything_without_notice() {
    let t = setup(0);
    let root = BytesN::from_array(&t.env, &[9; 32]);
    let old = t.c.catalog();
    assert_eq!(t.c.try_apply(), Err(Ok(Error::NoChange)));
    t.c.announce(&Change::Catalog(root.clone()));
    t.wait(NOTICE - 1);
    assert_eq!(t.c.try_apply(), Err(Ok(Error::TooSoon)));
    // anunciar otra cosa no hereda la espera ya cumplida
    t.c.announce(&Change::Catalog(root.clone()));
    t.wait(1);
    assert_eq!(t.c.try_apply(), Err(Ok(Error::TooSoon)));
    t.c.cancel();
    t.wait(NOTICE);
    assert_eq!(
        (t.c.try_apply(), t.c.catalog()),
        (Err(Ok(Error::NoChange)), old)
    );
    t.c.announce(&Change::Catalog(root.clone()));
    t.wait(NOTICE);
    t.c.apply();
    assert_eq!((t.c.catalog(), t.c.notice()), (root.clone(), None));
    // y sin la firma del administrador, nada
    t.env.set_auths(&[]);
    assert!(
        t.c.try_announce(&Change::Catalog(root)).is_err()
            && t.c.try_apply().is_err()
            && t.c.try_cancel().is_err()
    );
}

#[test]
fn the_admin_key_can_be_replaced() {
    let t = setup(0);
    let new = Address::generate(&t.env);
    t.c.announce(&Change::Admin(new.clone()));
    t.wait(NOTICE);
    t.c.apply();
    t.c.cancel();
    assert_eq!(t.env.auths()[0].0, new);
}

/// 20.000 envíos basura o partidas buenas con bytes cambiados: el contrato acepta o rechaza, pero nunca se rompe
#[test]
fn hostile_orders_never_break_the_replay() {
    let all = samples();
    let mut n = 0x2545_f491_u32;
    let mut any = |max: usize| {
        n ^= n << 13;
        n ^= n >> 17;
        n ^= n << 5;
        n as usize % max
    };
    for i in 0..20_000 {
        let s = &all[any(all.len())];
        let mut orders = if i % 2 == 0 {
            s.orders.clone()
        } else {
            (0..any(40) * 4).map(|_| any(256) as u8).collect()
        };
        for _ in 0..any(4) {
            if !orders.is_empty() {
                let k = any(orders.len());
                orders[k] = any(256) as u8;
            }
        }
        let mut c = orders.chunks_exact(4).map(|c| [c[0], c[1], c[2], c[3]]);
        if let Some(end) = sim::replay(s.seed ^ any(8) as u32, s.level, || c.next()) {
            assert!(end.winner.is_some() && end.tick <= sim::MAX_TICKS);
        }
    }
}

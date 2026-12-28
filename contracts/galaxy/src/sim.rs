//! Reglas de Conquista: la misma simulación que `game/src/conquest/sim.ts` y su rival `ai.ts`, línea por
//! línea y solo con enteros. Si cambia una, tiene que cambiar la otra: `test.rs` compara partidas reales.

/// sitio para los planetas del mapa más grande; cada partida usa los `n` primeros
pub const N: usize = 14;
pub const LEDGER_TICKS: i32 = 50;
pub const MAX_TICKS: i32 = LEDGER_TICKS * 60;
pub const NEUTRAL: i8 = -1;
const ENERGY: i32 = 100;
const CORE_WALL: i32 = 300;
const FORT_WALL: i32 = 150;
const CRYSTAL_INCOME: i32 = 6;
const GATE_TICKS: i32 = 12;
const FLEETS_PER_SIDE: usize = 32;
const SHIP_COST: i32 = 240;
const SHIP_RATE: [i32; 5] = [0, 9, 13, 18, 22];
const CAP: [i32; 5] = [0, 25, 40, 60, 80];

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum What {
    Mine,
    Yard,
    Shield,
    Bomber,
    Flagship,
}
use What::*;
const fn cost(w: What) -> i32 {
    match w {
        Mine => 40,
        Yard => 50,
        Shield => 40,
        Bomber => 20,
        Flagship => 90,
    }
}

#[derive(Clone, Copy)]
pub enum Cmd {
    Send { from: usize, to: usize, all: bool },
    Buy { planet: usize, what: What },
}

/// lo que tiene de especial un planeta
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Trait {
    None,
    Crystal,
    Fort,
    Gate,
}
use Trait::{Crystal, Fort, Gate};

/// un mapa: tu Núcleo, el planeta del centro (tamaño, rasgo y guarnición) y uno de cada pareja de gemelos
struct Layout {
    core: (i32, i32),
    center: Option<(usize, Trait, i32)>,
    pairs: &'static [(i32, i32, usize, Trait)],
}
/// los mismos números que `game/src/conquest/maps.ts`; el 0 reparte sus planetas al azar
const LAYOUTS: [Layout; 6] = [
    Layout {
        core: (-74, 22),
        center: Some((3, Trait::None, 26)),
        pairs: &[],
    },
    Layout {
        core: (-74, 0),
        center: Some((3, Crystal, 32)),
        pairs: &[
            (-48, -24, 2, Trait::None),
            (-48, 24, 1, Trait::None),
            (-38, 0, 1, Trait::None),
            (-18, -29, 2, Trait::None),
        ],
    },
    Layout {
        core: (-74, 0),
        center: Some((2, Trait::None, 12)),
        pairs: &[
            (-46, -28, 1, Trait::None),
            (-46, 28, 1, Trait::None),
            (-30, 0, 2, Fort),
            (-13, -28, 2, Trait::None),
            (-13, 28, 1, Crystal),
        ],
    },
    Layout {
        core: (-74, 20),
        center: None,
        pairs: &[
            (-60, -8, 1, Trait::None),
            (-46, 27, 1, Trait::None),
            (-38, 5, 1, Trait::None),
            (-44, -29, 1, Trait::None),
            (-17, 22, 2, Trait::None),
            (-14, -15, 1, Crystal),
        ],
    },
    Layout {
        core: (-74, -18),
        center: Some((3, Trait::None, 28)),
        pairs: &[
            (-50, 26, 2, Gate),
            (-46, -26, 1, Trait::None),
            (-40, 2, 1, Trait::None),
            (-16, -26, 2, Trait::None),
            (-20, 22, 1, Trait::None),
        ],
    },
    Layout {
        core: (-70, 28),
        center: Some((3, Fort, 26)),
        pairs: &[
            (-42, 22, 1, Trait::None),
            (-56, -8, 2, Trait::None),
            (-34, -20, 2, Trait::None),
            (-6, 29, 1, Crystal),
        ],
    },
];
pub const MAPS: u32 = LAYOUTS.len() as u32;

#[derive(Clone, Copy, Default)]
pub struct Ships {
    pub fighters: i32,
    pub bombers: i32,
    pub flagships: i32,
}
impl Ships {
    fn total(&self) -> i32 {
        self.fighters + self.bombers + self.flagships
    }
    fn attack(&self, shielded: bool) -> i32 {
        let soft = self.fighters * 10 + self.flagships * 200;
        (if shielded { soft / 2 } else { soft }) + self.bombers * 40
    }
    fn scale(&self, num: i32, den: i32) -> Ships {
        Ships {
            fighters: self.fighters * num / den,
            bombers: self.bombers * num / den,
            flagships: self.flagships * num / den,
        }
    }
}

#[derive(Clone, Copy)]
pub struct Planet {
    pub x: i32,
    pub z: i32,
    pub size: usize,
    pub core: bool,
    pub owner: i8,
    pub special: Trait,
    pub building: Option<What>,
    pub progress: i32,
    pub ships: Ships,
}
impl Planet {
    fn cap(&self) -> i32 {
        CAP[self.size]
            * (if self.building == Some(Yard) {
                150
            } else {
                100
            })
            / 100
    }
    fn defense(&self) -> i32 {
        self.ships.fighters * 10
            + self.ships.bombers * 10
            + self.ships.flagships * 200
            + if self.core {
                CORE_WALL
            } else if self.special == Fort {
                FORT_WALL
            } else {
                0
            }
    }
}

#[derive(Clone, Copy, Default)]
pub struct Fleet {
    side: i8,
    from: usize,
    to: usize,
    arrive: i32,
    ships: Ships,
}

pub struct State {
    pub seed: u32,
    pub tick: i32,
    pub planets: [Planet; N],
    pub n: usize,
    pub energy: [i32; 2],
    pub winner: Option<i8>,
    fleets: [Fleet; FLEETS_PER_SIDE * 2],
    flying: usize,
    /// ticks de viaje entre cada par de planetas, calculados una vez
    travel: [[i32; N]; N],
}

fn isqrt(n: i32) -> i32 {
    if n < 2 {
        return n;
    }
    let (mut x, mut y) = (n, (n + 1) / 2);
    while y < x {
        x = y;
        y = (x + n / x) / 2;
    }
    x
}

struct Random(u32);
impl Random {
    fn range(&mut self, min: i32, max: i32) -> i32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        min + (self.0 % (max - min + 1) as u32) as i32
    }
}

const fn planet(x: i32, z: i32, size: usize, owner: i8, fighters: i32, special: Trait) -> Planet {
    Planet {
        x,
        z,
        size,
        core: size == 4,
        owner,
        special,
        building: None,
        progress: 0,
        ships: Ships {
            fighters,
            bombers: 0,
            flagships: 0,
        },
    }
}

impl State {
    pub fn new(seed: u32) -> State {
        let mut rnd = Random(if seed == 0 { 0x9e37_79b9 } else { seed });
        let (map, none) = ((seed % MAPS) as usize, Trait::None);
        let Layout {
            core,
            center,
            pairs,
        } = &LAYOUTS[map];
        let flip = if map > 0 && rnd.range(0, 1) == 1 {
            -1
        } else {
            1
        };
        let mut planets = [planet(0, 0, 1, NEUTRAL, 0, none); N];
        planets[0] = planet(core.0, core.1 * flip, 4, 0, 20, none);
        planets[1] = planet(-core.0, -core.1 * flip, 4, 1, 20, none);
        let mut n = 2;
        if let Some((size, special, guard)) = *center {
            planets[n] = planet(0, 0, size, NEUTRAL, guard, special);
            n += 1;
        }
        for &(px, pz, size, special) in pairs.iter() {
            let (x, z) = (px + rnd.range(-2, 2), (pz + rnd.range(-2, 2)) * flip);
            let guard = size as i32 * 5 + rnd.range(0, 4);
            planets[n] = planet(x, z, size, NEUTRAL, guard, special);
            planets[n + 1] = planet(-x, -z, size, NEUTRAL, guard, special);
            n += 2;
        }
        for &size in if map == 0 {
            &[1usize, 2, 3, 2][..]
        } else {
            &[]
        } {
            let (mut best, mut best_gap) = ((0, 0), -1);
            for _ in 0..60 {
                let (x, z) = (rnd.range(-76, -4), rnd.range(-36, 36));
                let mut gap = 4 * (x * x + z * z);
                for p in &planets[..n] {
                    let (dx, dz) = (p.x - x, p.z - z);
                    gap = gap.min((dx * dx + dz * dz) * (if p.core { 62 } else { 100 }) / 100);
                }
                if gap > best_gap {
                    best_gap = gap;
                    best = (x, z);
                }
                if gap >= 27 * 27 {
                    break;
                }
            }
            let guard = size as i32 * 5 + rnd.range(0, 4);
            planets[n] = planet(best.0, best.1, size, NEUTRAL, guard, none);
            planets[n + 1] = planet(-best.0, -best.1, size, NEUTRAL, guard, none);
            n += 2;
        }
        let mut travel = [[0; N]; N];
        for a in 0..n {
            for b in 0..a {
                let (dx, dz) = (planets[a].x - planets[b].x, planets[a].z - planets[b].z);
                let gates = planets[a].special == Gate && planets[b].special == Gate;
                let t = if gates {
                    GATE_TICKS
                } else {
                    (isqrt((dx * dx + dz * dz) * 100) / 13).max(8)
                };
                travel[a][b] = t;
                travel[b][a] = t;
            }
        }
        State {
            seed,
            tick: 0,
            planets,
            n,
            energy: [40 * ENERGY; 2],
            winner: None,
            fleets: [Fleet::default(); FLEETS_PER_SIDE * 2],
            flying: 0,
            travel,
        }
    }

    fn afford(&self, side: i8, w: What) -> bool {
        self.energy[side as usize] >= cost(w) * ENERGY
    }

    /// aplica una orden; `false` (sin cambiar nada) si no es válida
    pub fn apply(&mut self, side: i8, cmd: Cmd) -> bool {
        if self.winner.is_some() {
            return false;
        }
        match cmd {
            Cmd::Send { from, to, all } => {
                if from >= self.n || to >= self.n || from == to || self.planets[from].owner != side
                {
                    return false;
                }
                if self.fleets[..self.flying]
                    .iter()
                    .filter(|f| f.side == side)
                    .count()
                    >= FLEETS_PER_SIDE
                {
                    return false;
                }
                let s = &mut self.planets[from].ships;
                let fighters = if all {
                    s.fighters
                } else {
                    (s.fighters + 1) / 2
                };
                let ships = Ships {
                    fighters,
                    bombers: s.bombers,
                    flagships: s.flagships,
                };
                if ships.total() == 0 {
                    return false;
                }
                s.fighters -= fighters;
                s.bombers = 0;
                s.flagships = 0;
                self.fleets[self.flying] = Fleet {
                    side,
                    from,
                    to,
                    arrive: self.tick + self.travel[from][to],
                    ships,
                };
                self.flying += 1;
            }
            Cmd::Buy { planet, what } => {
                if planet >= self.n
                    || self.planets[planet].owner != side
                    || !self.afford(side, what)
                {
                    return false;
                }
                let p = &mut self.planets[planet];
                match what {
                    Bomber => p.ships.bombers += 1,
                    Flagship => p.ships.flagships += 1,
                    b => {
                        if p.building == Some(b) {
                            return false;
                        }
                        p.building = Some(b);
                    }
                }
                self.energy[side as usize] -= cost(what) * ENERGY;
            }
        }
        true
    }

    fn land(&mut self, f: Fleet) {
        let p = &mut self.planets[f.to];
        if p.owner == f.side {
            p.ships.fighters += f.ships.fighters;
            p.ships.bombers += f.ships.bombers;
            p.ships.flagships += f.ships.flagships;
            return;
        }
        let (atk, def) = (f.ships.attack(p.building == Some(Shield)), p.defense());
        if atk > def {
            let mut left = f.ships.scale(atk - def, atk);
            if left.total() == 0 {
                left.fighters = 1;
            }
            p.ships = left;
            p.owner = f.side;
            p.progress = 0;
            if p.core {
                self.winner = Some(f.side);
            }
        } else if def > 0 {
            p.ships = p.ships.scale(def - atk, def);
        }
    }

    pub fn step(&mut self) {
        if self.winner.is_some() {
            return;
        }
        self.tick += 1;
        for p in self.planets[..self.n].iter_mut() {
            if p.owner == NEUTRAL {
                continue;
            }
            self.energy[p.owner as usize] += 2
                + if p.building == Some(Mine) { 10 } else { 0 }
                + if p.special == Crystal {
                    CRYSTAL_INCOME
                } else {
                    0
                };
            if p.ships.fighters >= p.cap() {
                p.progress = 0;
                continue;
            }
            p.progress +=
                SHIP_RATE[p.size] * (if p.building == Some(Yard) { 180 } else { 100 }) / 100;
            if p.progress >= SHIP_COST {
                p.progress -= SHIP_COST;
                p.ships.fighters += 1;
            }
        }
        let mut kept = 0;
        for i in 0..self.flying {
            let f = self.fleets[i];
            if f.arrive <= self.tick {
                if self.winner.is_none() {
                    self.land(f);
                }
            } else {
                self.fleets[kept] = f;
                kept += 1;
            }
        }
        self.flying = kept;
        if self.winner.is_none() && self.tick >= MAX_TICKS {
            let (a, b) = (self.score(0), self.score(1));
            self.winner = Some(if a == b {
                NEUTRAL
            } else if a > b {
                0
            } else {
                1
            });
        }
    }

    fn score(&self, side: i8) -> i32 {
        self.planets[..self.n]
            .iter()
            .filter(|p| p.owner == side)
            .map(|p| 10_000 + p.ships.total())
            .sum::<i32>()
            + self.fleets[..self.flying]
                .iter()
                .filter(|f| f.side == side)
                .map(|f| f.ships.total())
                .sum::<i32>()
    }

    // ---------- rival ----------

    fn incoming(&self, to: usize, side: i8) -> i32 {
        self.fleets[..self.flying]
            .iter()
            .filter(|f| f.to == to && f.side == side)
            .map(|f| f.ships.attack(false))
            .sum()
    }

    /// decide y aplica las órdenes del rival (lado 1). `level`: 0 fácil, 1 normal, 2 difícil
    pub fn think(&mut self, level: u32) {
        let (every, margin, spend, wait) = match level {
            0 => (70, 170, false, 150),
            1 => (35, 135, true, 60),
            _ => (14, 115, true, 0),
        };
        if self.tick < wait || self.tick % every != 0 {
            return;
        }
        let (side, rival) = (1i8, 0i8);
        if spend {
            if let Some(c) = self.spend(side) {
                self.apply(side, c);
            }
        }
        // lo que va en camino a cada planeta no cambia mientras decide
        let mut ours = [0; N];
        let mut theirs = [0; N];
        for i in 0..self.n {
            ours[i] = self.incoming(i, side);
            theirs[i] = self.incoming(i, rival);
        }
        let mut best: Option<(Cmd, i32)> = None;
        let mut pick = |cmd: Cmd, score: i32| {
            if best.is_none_or(|b| score > b.1) {
                best = Some((cmd, score));
            }
        };
        for from in 0..self.n {
            let a = &self.planets[from];
            if a.owner != side {
                continue;
            }
            if theirs[from] > 0 && theirs[from] >= a.defense() {
                continue;
            }
            let half = Ships {
                fighters: (a.ships.fighters + 1) / 2,
                ..a.ships
            };
            for to in 0..self.n {
                if to == from {
                    continue;
                }
                let (b, ticks) = (&self.planets[to], self.travel[from][to]);
                if b.owner == side {
                    if theirs[to] - b.defense() - ours[to] > 0 && a.ships.fighters > 8 {
                        pick(
                            Cmd::Send {
                                from,
                                to,
                                all: false,
                            },
                            900 - ticks,
                        );
                    }
                    continue;
                }
                let need =
                    b.defense() + (if b.owner == rival { ticks / 14 * 10 } else { 0 }) - ours[to];
                if need <= 0 {
                    continue;
                }
                let shielded = b.building == Some(Shield);
                let all = half.attack(shielded) * 100 < need * margin;
                if all && a.ships.attack(shielded) * 100 < need * margin {
                    continue;
                }
                if a.core && !b.core && all {
                    continue;
                }
                let value = b.size as i32 * 60
                    + (if b.owner == rival { 80 } else { 0 })
                    + if b.core { 400 } else { 0 }
                    + if b.special == Crystal { 90 } else { 0 };
                pick(
                    Cmd::Send { from, to, all },
                    value * 4 - ticks * 4 - need / 4,
                );
            }
            if a.ships.fighters >= a.cap() {
                if let Some(goal) =
                    (0..self.n).find(|&i| self.planets[i].core && self.planets[i].owner == rival)
                {
                    let mut front = N;
                    for i in 0..self.n {
                        if self.planets[i].owner != side {
                            continue;
                        }
                        if front == N || self.reach(i, goal) < self.reach(front, goal) {
                            front = i;
                        }
                    }
                    if front != from {
                        pick(
                            Cmd::Send {
                                from,
                                to: front,
                                all: false,
                            },
                            1,
                        );
                    }
                }
            }
        }
        if let Some((cmd, _)) = best {
            self.apply(side, cmd);
        }
    }

    fn reach(&self, a: usize, b: usize) -> i32 {
        if a == b {
            8
        } else {
            self.travel[a][b]
        }
    }

    fn spend(&self, side: i8) -> Option<Cmd> {
        let (mut mines, mut yards) = (0, 0);
        // primero y último de los planetas sin edificio, ordenados de mayor a menor y por número
        let (mut first, mut last, mut strongest) = (N, N, N);
        for (i, p) in self.planets[..self.n].iter().enumerate() {
            if p.owner != side {
                continue;
            }
            match p.building {
                Some(Mine) => mines += 1,
                Some(Yard) => yards += 1,
                _ => {}
            }
            if p.building.is_none() {
                if first == N || p.size > self.planets[first].size {
                    first = i;
                }
                if last == N || p.size <= self.planets[last].size {
                    last = i;
                }
            }
            if strongest == N || p.ships.fighters > self.planets[strongest].ships.fighters {
                strongest = i;
            }
        }
        if first != N {
            if mines <= yards && self.afford(side, Mine) {
                return Some(Cmd::Buy {
                    planet: last,
                    what: Mine,
                });
            }
            if mines > yards && self.afford(side, Yard) {
                return Some(Cmd::Buy {
                    planet: first,
                    what: Yard,
                });
            }
            if mines + yards < 4 {
                return None;
            }
        }
        if strongest == N {
            return None;
        }
        if self.planets[..self.n]
            .iter()
            .any(|p| p.owner != side && p.building == Some(Shield))
            && self.afford(side, Bomber)
        {
            return Some(Cmd::Buy {
                planet: strongest,
                what: Bomber,
            });
        }
        if self.afford(side, Flagship) {
            return Some(Cmd::Buy {
                planet: strongest,
                what: Flagship,
            });
        }
        None
    }

    /// huella FNV-1a, igual que `fingerprint` en TypeScript: sirve para comparar las dos versiones
    pub fn fingerprint(&self) -> u32 {
        let mut h: u32 = 0x811c_9dc5;
        let mut mix = |n: i32| {
            for b in (n as u32).to_le_bytes() {
                h = (h ^ b as u32).wrapping_mul(0x0100_0193);
            }
        };
        mix(self.seed as i32);
        mix(self.tick);
        mix(self.energy[0]);
        mix(self.energy[1]);
        mix(self.winner.map_or(9, |w| w as i32));
        for p in &self.planets[..self.n] {
            let b = match p.building {
                None => 0,
                Some(Mine) => 1,
                Some(Yard) => 2,
                Some(Shield) => 3,
                _ => 9,
            };
            for n in [
                p.x,
                p.z,
                p.owner as i32,
                p.ships.fighters,
                p.ships.bombers,
                p.ships.flagships,
                p.progress,
                b,
            ] {
                mix(n);
            }
        }
        for f in &self.fleets[..self.flying] {
            for n in [
                f.from as i32,
                f.to as i32,
                f.side as i32,
                f.arrive,
                f.ships.fighters,
                f.ships.bombers,
                f.ships.flagships,
            ] {
                mix(n);
            }
        }
        h
    }
}

/// orden del jugador en 4 bytes: tick (2, big endian), tipo y planetas (`origen << 4 | destino`)
pub fn decode(b: [u8; 4]) -> Option<(i32, Cmd)> {
    let (hi, lo) = ((b[3] >> 4) as usize, (b[3] & 15) as usize);
    let cmd = match b[2] {
        0 => Cmd::Send {
            from: hi,
            to: lo,
            all: false,
        },
        1 => Cmd::Send {
            from: hi,
            to: lo,
            all: true,
        },
        2 => Cmd::Buy {
            planet: hi,
            what: Mine,
        },
        3 => Cmd::Buy {
            planet: hi,
            what: Yard,
        },
        4 => Cmd::Buy {
            planet: hi,
            what: Shield,
        },
        5 => Cmd::Buy {
            planet: hi,
            what: Bomber,
        },
        6 => Cmd::Buy {
            planet: hi,
            what: Flagship,
        },
        _ => return None,
    };
    Some((i32::from(b[0]) << 8 | i32::from(b[1]), cmd))
}

/// juega la partida entera con las órdenes del jugador; `None` si alguna no era posible en su momento
pub fn replay(seed: u32, level: u32, mut next: impl FnMut() -> Option<[u8; 4]>) -> Option<State> {
    let mut s = State::new(seed);
    let read = |raw: Option<[u8; 4]>| match raw {
        None => Some(None),
        Some(b) => decode(b).map(Some),
    };
    let mut pending = read(next())?;
    while s.winner.is_none() {
        while let Some((tick, cmd)) = pending {
            if tick > s.tick {
                break;
            }
            if tick < s.tick || !s.apply(0, cmd) {
                return None;
            }
            pending = read(next())?;
        }
        s.think(level);
        s.step();
    }
    if pending.is_some() {
        return None;
    }
    Some(s)
}

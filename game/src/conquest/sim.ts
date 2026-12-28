import { tr } from '../i18n';
import { LAYOUTS, MAPS, type Trait } from './maps';
// Conquista: reglas de la partida corta. Solo usa enteros (sin coma flotante ni trigonometría), así que
// la misma semilla y los mismos comandos dan el mismo resultado en cualquier navegador y en el contrato
// `contracts/galaxy`, que repite la partida entera. Si cambias una regla aquí o en ai.ts, cámbiala también en
// contracts/galaxy/src/sim.rs: las pruebas comparan las dos versiones.

export type Side = 0 | 1;
export type Owner = Side | -1;
export type Building = 'mine' | 'yard' | 'shield';
export type Special = 'bomber' | 'flagship';

export const TICK_HZ = 10;
export const LEDGER_TICKS = 50; // un ledger de Stellar: 5 s
export const MATCH_LEDGERS = 60; // 5 minutos
export const MAX_TICKS = LEDGER_TICKS * MATCH_LEDGERS;
/** órdenes del jugador que admite Galaxy en una batalla */
export const MAX_ORDERS = 600;
export const MAP = { x: 80, z: 36 };
export const NEUTRAL: Owner = -1;

/** flotas de un lado que pueden ir en vuelo a la vez (el contrato reserva sitio fijo para ellas) */
export const FLEETS_PER_SIDE = 32;

/** la energía se guarda en centésimas */
export const ENERGY = 100;
export const COST: Record<Building | Special, number> = { mine: 40, yard: 50, shield: 40, bomber: 20, flagship: 90 };

const SHIP_COST = 240;
/** avance de fabricación por tick según el tamaño del planeta (1 a 3; 4 = núcleo) */
const SHIP_RATE = [0, 9, 13, 18, 22];
const CAP = [0, 25, 40, 60, 80];
const YARD_PCT = 180;
const BASE_INCOME = 2;
const MINE_INCOME = 10;
/** distancia recorrida por tick, en décimas */
const SPEED = 13;

/** valor de combate: con escudo, solo el bombardero conserva toda su fuerza */
const ATTACK = { fighters: 10, bombers: 40, flagships: 200 };
/** los muros del núcleo resisten siempre: evita que un ataque relámpago decida la partida */
export const CORE_WALL = 300;
/** muros de un planeta fortaleza, energía extra del de cristal y ticks para cruzar entre los dos portales */
const FORT_WALL = 150,
  CRYSTAL_INCOME = 6,
  GATE_TICKS = 12;
const DEFENSE = { fighters: 10, bombers: 10, flagships: 200 };

export interface Ships {
  fighters: number;
  bombers: number;
  flagships: number;
}
export interface Planet extends Ships {
  id: number;
  x: number;
  z: number;
  size: 1 | 2 | 3 | 4;
  core: boolean;
  owner: Owner;
  building: Building | null;
  progress: number;
  trait?: Trait;
}
export interface Fleet extends Ships {
  id: number;
  side: Side;
  from: number;
  to: number;
  start: number;
  arrive: number;
}

export type Command =
  | { kind: 'send'; from: number; to: number; percent: 50 | 100 }
  | { kind: 'build'; planet: number; building: Building }
  | { kind: 'train'; planet: number; unit: Special };
export interface LoggedCommand {
  tick: number;
  side: Side;
  cmd: Command;
}

export type GameEvent =
  | { kind: 'launch'; fleet: number }
  | { kind: 'reinforce'; planet: number; side: Side }
  | { kind: 'repelled'; planet: number; side: Side; losses: number; shielded: boolean }
  | { kind: 'captured'; planet: number; side: Side; previous: Owner; losses: number }
  | { kind: 'built'; planet: number; side: Side; building: Building }
  | { kind: 'trained'; planet: number; side: Side; unit: Special };

export interface State {
  /** número de mapa (maps.ts); las partidas guardadas antes de que hubiera varios no lo llevan */
  map?: number;
  seed: number;
  tick: number;
  nextFleet: number;
  planets: Planet[];
  fleets: Fleet[];
  energy: [number, number];
  winner: Owner | null;
  reason: '' | 'core' | 'time';
  events: GameEvent[];
  log: LoggedCommand[];
}

const div = (a: number, b: number) => Math.floor(a / b);

/** raíz cuadrada entera (Newton) */
export function isqrt(n: number): number {
  if (n < 2) return n;
  let x = n,
    y = div(x + 1, 2);
  while (y < x) {
    x = y;
    y = div(x + div(n, x), 2);
  }
  return x;
}

/** xorshift32: aleatorio entero con semilla */
function randomizer(seed: number) {
  let s = seed >>> 0 || 0x9e3779b9;
  return (min: number, max: number) => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return min + (s % (max - min + 1));
  };
}

export const total = (s: Ships) => s.fighters + s.bombers + s.flagships;
export const capOf = (p: Planet) => div(CAP[p.size] * (p.building === 'yard' ? 150 : 100), 100);
export const travelTicks = (a: Planet, b: Planet) =>
  a.trait === 'gate' && b.trait === 'gate'
    ? GATE_TICKS
    : Math.max(8, div(isqrt(((a.x - b.x) ** 2 + (a.z - b.z) ** 2) * 100), SPEED));
export const defensePower = (p: Planet) =>
  p.fighters * DEFENSE.fighters +
  p.bombers * DEFENSE.bombers +
  p.flagships * DEFENSE.flagships +
  (p.core ? CORE_WALL : p.trait === 'fort' ? FORT_WALL : 0);
export function attackPower(f: Ships, shielded: boolean) {
  const soft = f.fighters * ATTACK.fighters + f.flagships * ATTACK.flagships;
  return (shielded ? div(soft, 2) : soft) + f.bombers * ATTACK.bombers;
}

/** mapa que le toca a una semilla */
export const mapOf = (seed: number) => (seed >>> 0) % MAPS;

export function createState(seed: number, map = 0): State {
  const { core, center, pairs } = LAYOUTS[map];
  const rnd = randomizer(seed);
  const planets: Planet[] = [];
  const add = (x: number, z: number, size: Planet['size'], owner: Owner, fighters: number, trait?: Trait) =>
    planets.push({
      id: planets.length,
      x: x + 0,
      z: z + 0,
      size,
      core: size === 4,
      owner,
      fighters,
      bombers: 0,
      flagships: 0,
      building: null,
      progress: 0,
      ...(trait && { trait }),
    });
  const flip = map && rnd(0, 1) ? -1 : 1; // media de las veces, reflejado
  add(core[0], core[1] * flip, 4, 0, 20);
  add(-core[0], -core[1] * flip, 4, 1, 20);
  if (center) add(0, 0, center.size, NEUTRAL, center.guard, center.trait);
  for (const [px, pz, size, trait] of pairs) {
    const x = px + rnd(-2, 2),
      z = (pz + rnd(-2, 2)) * flip,
      guard = size * 5 + rnd(0, 4);
    add(x, z, size, NEUTRAL, guard, trait);
    add(-x, -z, size, NEUTRAL, guard, trait);
  }
  // en el mapa 0, cada planeta tiene su gemelo, así ningún bando sale con ventaja
  const sizes: Planet['size'][] = map ? [] : [1, 2, 3, 2];
  for (const size of sizes) {
    let best: [number, number] = [0, 0],
      bestGap = -1;
    for (let i = 0; i < 60; i++) {
      const x = rnd(-MAP.x + 4, -4),
        z = rnd(-MAP.z, MAP.z);
      let gap = 4 * (x * x + z * z); // distancia a su propio gemelo
      // los núcleos llevan un anillo orbital: piden más sitio alrededor
      for (const p of planets) gap = Math.min(gap, div(((p.x - x) ** 2 + (p.z - z) ** 2) * (p.core ? 62 : 100), 100));
      if (gap > bestGap) {
        bestGap = gap;
        best = [x, z];
      }
      if (gap >= 27 * 27) break;
    }
    const guard = size * 5 + rnd(0, 4);
    add(best[0], best[1], size, NEUTRAL, guard);
    add(-best[0], -best[1], size, NEUTRAL, guard);
  }
  return {
    map,
    seed,
    tick: 0,
    nextFleet: 1,
    planets,
    fleets: [],
    energy: [40 * ENERGY, 40 * ENERGY],
    winner: null,
    reason: '',
    events: [],
    log: [],
  };
}

export const canAfford = (s: State, side: Side, what: Building | Special) => s.energy[side] >= COST[what] * ENERGY;

/** aplica un comando; devuelve false (sin cambiar nada) si no es válido */
export function apply(s: State, side: Side, cmd: Command): boolean {
  if (s.winner !== null) return false;
  // el contrato no acepta más: pasarse dejaría una victoria sin poder registrarse
  if (side === 0 && s.log.length >= MAX_ORDERS && s.log.filter(l => l.side === 0).length >= MAX_ORDERS) return false;
  if (cmd.kind === 'send') {
    const a = s.planets[cmd.from],
      b = s.planets[cmd.to];
    if (!a || !b || a === b || a.owner !== side) return false;
    const fighters = cmd.percent === 100 ? a.fighters : div(a.fighters + 1, 2);
    const f: Fleet = {
      id: s.nextFleet,
      side,
      from: a.id,
      to: b.id,
      start: s.tick,
      arrive: s.tick + travelTicks(a, b),
      fighters,
      bombers: a.bombers,
      flagships: a.flagships,
    };
    if (total(f) === 0 || s.fleets.filter(x => x.side === side).length >= FLEETS_PER_SIDE) return false;
    a.fighters -= fighters;
    a.bombers = 0;
    a.flagships = 0;
    s.nextFleet++;
    s.fleets.push(f);
    s.events.push({ kind: 'launch', fleet: f.id });
  } else {
    const p = s.planets[cmd.planet];
    const what = cmd.kind === 'build' ? cmd.building : cmd.unit;
    if (!p || p.owner !== side || !canAfford(s, side, what)) return false;
    if (cmd.kind === 'build') {
      if (p.building === cmd.building) return false;
      p.building = cmd.building;
      s.events.push({ kind: 'built', planet: p.id, side, building: cmd.building });
    } else {
      if (cmd.unit === 'bomber') p.bombers++;
      else p.flagships++;
      s.events.push({ kind: 'trained', planet: p.id, side, unit: cmd.unit });
    }
    s.energy[side] -= COST[what] * ENERGY;
  }
  s.log.push({ tick: s.tick, side, cmd });
  return true;
}

const scale = (f: Ships, num: number, den: number): Ships => ({
  fighters: div(f.fighters * num, den),
  bombers: div(f.bombers * num, den),
  flagships: div(f.flagships * num, den),
});

function land(s: State, f: Fleet) {
  const p = s.planets[f.to];
  if (p.owner === f.side) {
    p.fighters += f.fighters;
    p.bombers += f.bombers;
    p.flagships += f.flagships;
    s.events.push({ kind: 'reinforce', planet: p.id, side: f.side });
    return;
  }
  const shielded = p.building === 'shield';
  const atk = attackPower(f, shielded),
    def = defensePower(p);
  const before = total(f) + total(p);
  if (atk > def) {
    const left = scale(f, atk - def, atk);
    if (total(left) === 0) left.fighters = 1;
    const previous = p.owner;
    Object.assign(p, left, { owner: f.side, progress: 0 });
    s.events.push({ kind: 'captured', planet: p.id, side: f.side, previous, losses: before - total(p) });
    if (p.core) {
      s.winner = f.side;
      s.reason = 'core';
    }
  } else {
    if (def > 0) Object.assign(p, scale(p, def - atk, def));
    s.events.push({ kind: 'repelled', planet: p.id, side: f.side, losses: before - total(p), shielded });
  }
}

export function step(s: State) {
  s.events = [];
  if (s.winner !== null) return;
  s.tick++;
  for (const p of s.planets) {
    if (p.owner === NEUTRAL) continue;
    s.energy[p.owner as Side] +=
      BASE_INCOME + (p.building === 'mine' ? MINE_INCOME : 0) + (p.trait === 'crystal' ? CRYSTAL_INCOME : 0);
    if (p.fighters >= capOf(p)) {
      p.progress = 0;
      continue;
    }
    p.progress += div(SHIP_RATE[p.size] * (p.building === 'yard' ? YARD_PCT : 100), 100);
    if (p.progress >= SHIP_COST) {
      p.progress -= SHIP_COST;
      p.fighters++;
    }
  }
  for (const f of s.fleets) if (f.arrive <= s.tick && s.winner === null) land(s, f);
  s.fleets = s.fleets.filter(f => f.arrive > s.tick);
  if (s.winner === null && s.tick >= MAX_TICKS) {
    const [a, b] = [score(s, 0), score(s, 1)];
    s.winner = a === b ? NEUTRAL : a > b ? 0 : 1;
    s.reason = 'time';
  }
}

/** desempate por tiempo: primero planetas, después naves */
export function score(s: State, side: Side): number {
  let n = 0;
  for (const p of s.planets) if (p.owner === side) n += 10_000 + total(p);
  for (const f of s.fleets) if (f.side === side) n += total(f);
  return n;
}

/** repite una partida completa a partir de la semilla y los comandos guardados */
export function replay(seed: number, log: LoggedCommand[], untilTick: number, map = 0): State {
  const s = createState(seed, map);
  let i = 0;
  while (s.winner === null && s.tick < untilTick) {
    while (i < log.length && log[i].tick === s.tick) {
      if (!apply(s, log[i].side, log[i].cmd)) throw new Error(`${tr('Comando inválido en el tick {0}', s.tick)}`);
      i++;
    }
    step(s);
  }
  while (i < log.length && log[i].tick === s.tick && s.winner === null) {
    apply(s, log[i].side, log[i].cmd);
    i++;
  }
  return s;
}

/** huella del estado (FNV-1a de 32 bits) para comparar repeticiones; no es una firma criptográfica */
export function fingerprint(s: State): string {
  let h = 0x811c9dc5;
  const mix = (n: number) => {
    for (let i = 0; i < 4; i++) h = Math.imul(h ^ ((n >>> (i * 8)) & 255), 0x01000193) >>> 0;
  };
  [s.seed, s.tick, s.energy[0], s.energy[1], s.winner ?? 9].forEach(mix);
  const code = { mine: 1, yard: 2, shield: 3 };
  for (const p of s.planets)
    [p.x, p.z, p.owner, p.fighters, p.bombers, p.flagships, p.progress, p.building ? code[p.building] : 0].forEach(mix);
  for (const f of s.fleets) [f.from, f.to, f.side, f.arrive, f.fighters, f.bombers, f.flagships].forEach(mix);
  return h.toString(16).padStart(8, '0');
}

/** órdenes del jugador para el contrato (como mucho `MAX_ORDERS`), 4 bytes cada una: tick (2), tipo y planetas (origen << 4 | destino) */
export function encodeOrders(log: LoggedCommand[]): Uint8Array {
  const mine = log.filter(l => l.side === 0),
    out = new Uint8Array(mine.length * 4);
  const buy = { mine: 2, yard: 3, shield: 4, bomber: 5, flagship: 6 };
  mine.forEach(({ tick, cmd }, i) => {
    const [kind, where] =
      cmd.kind === 'send'
        ? [cmd.percent === 100 ? 1 : 0, (cmd.from << 4) | cmd.to]
        : [buy[cmd.kind === 'build' ? cmd.building : cmd.unit], cmd.planet << 4];
    out.set([tick >> 8, tick & 255, kind, where], i * 4);
  });
  return out;
}

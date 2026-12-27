// Los planetas giran alrededor del centro de su galaxia. Se reparten en órbitas con sitio propio, cada una con su
// inclinación: las de dentro van más rápido y, aun así, ningún planeta toca nunca a otro.
import type { Spiral, Star } from './atlas';

/** hueco mínimo entre dos planetas, en la misma órbita o en la de al lado */
export const GAP = 16;
/** alto máximo de una órbita sobre el plano de las estaciones, y por debajo */
export const SWING = 210;
/** la corona de planetas ocupa este ancho, en veces el del reparto original */
export const WIDE = 3;
export const widen = (s: Spiral): Spiral => ({ ...s, R: s.r0 + (s.R - s.r0) * WIDE });
const MOST = 8;
/** velocidad de una órbita de radio 150, y la mayor que se permite (unidades por segundo) */
const PACE = 7, FASTEST = 8;

export interface Orbit { galaxy: string; cx: number; cz: number; r: number; /** cuánto sube y dónde cruza el plano */ tilt: number; node: number; /** radianes por segundo, con signo */ spin: number }
interface Seat { star: Star; orbit: Orbit; a: number }

const roll = (g: string, i: number) => { let h = 2166136261 ^ i; for (let k = 0; k < g.length; k++) h = Math.imul(h ^ g.charCodeAt(k), 16777619); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const lift = (o: Orbit, a: number) => o.tilt * Math.sin(a - o.node);
/** ángulo que ocupan dos planetas seguidos de una órbita sin tocarse */
const need = (a: Star, b: Star, r: number) => 2 * Math.asin(Math.min(1, (a.size + b.size + GAP) / (2 * r)));

/** reparte la lista, de dentro afuera, en `n` órbitas según lo que cabe en cada una; null si no hay sitio */
function split(list: Star[], n: number, r0: number, R: number): { r: number; stars: Star[] }[] | null {
  const mids = Array.from({ length: n }, (_, i) => r0 + ((i + 0.5) / n) * (R - r0)), all = mids.reduce((s, r) => s + r, 0), groups: Star[][] = [];
  let sum = 0, from = 0;
  for (const r of mids) { sum += r; const to = Math.round((sum / all) * list.length); groups.push(list.slice(from, to)); from = to; }
  if (groups.some(g => g.length < 3)) return null;
  const big = groups.map(g => Math.max(...g.map(s => s.size))), first = r0 + big[0] * 0.5, last = R + 10;
  const spare = last - first - big.slice(0, -1).reduce((s, b, i) => s + b + big[i + 1] + GAP, 0);
  if (spare < 0) return null;
  let r = first;
  const out = groups.map((stars, i) => { if (i) r += big[i - 1] + big[i] + GAP + spare / (n - 1); return { r, stars }; });
  return out.every(o => o.stars.reduce((s, x, i) => s + need(x, o.stars[(i + 1) % o.stars.length], o.r), 0) < Math.PI * 2) ? out : null;
}

export class Orbits {
  readonly orbits: Orbit[] = [];
  private seats: Seat[] = [];
  /** `at`: segundos de giro ya transcurridos */
  /** `spiral`: el reparto original, ya ensanchado con `widen` */
  constructor(stars: readonly Star[], centers: Record<string, readonly [number, number]>, spiral: Record<string, Spiral>, public at = 0) {
    const groups = new Map<string, Star[]>();
    for (const s of stars) if (spiral[s.galaxy] && centers[s.galaxy]) (groups.get(s.galaxy) ?? groups.set(s.galaxy, []).get(s.galaxy)!).push(s);
    for (const [g, list] of groups) {
      const [cx, cz] = centers[g], { r0, R } = spiral[g], off = (s: Star) => Math.hypot(s.x - cx, s.z - cz), way = roll(g, 1) < 0.5 ? -1 : 1;
      list.sort((a, b) => off(a) - off(b) || a.index - b.index);
      let rings: ReturnType<typeof split> = null;
      for (let n = MOST; n > 0 && !rings; n--) rings = split(list, n, r0, R);
      // tan pocos que no llenan una órbita, o sin sitio: se quedan donde estaban
      for (const [i, ring] of (rings ?? []).entries()) {
        const { r } = ring, orbit: Orbit = { galaxy: g, cx, cz, r, tilt: Math.min(SWING, r * 0.6) * (0.4 + 0.6 * roll(g, 20 + i)), node: roll(g, 40 + i) * Math.PI * 2, spin: way * Math.min(FASTEST, PACE * Math.sqrt(150 / r)) / r };
        this.orbits.push(orbit);
        // siguen en el orden en que estaban; el hueco que sobra se reparte a lo irregular
        const turn = (s: Star) => Math.atan2(s.z - cz, s.x - cx), row = [...ring.stars].sort((a, b) => turn(a) - turn(b)), tight = row.map((s, k) => need(s, row[(k + 1) % row.length], r));
        const free = Math.PI * 2 - tight.reduce((s, x) => s + x, 0), luck = row.map((s, k) => 0.35 + roll(g + i, 100 + k)), lot = luck.reduce((s, x) => s + x, 0);
        let a = turn(row[0]);
        row.forEach((star, k) => { this.seats.push({ star, orbit, a }); a += tight[k] + free * luck[k] / lot; });
      }
    }
    this.advance(0);
  }

  /** mueve los planetas: cambia la posición de cada astro, que es la que usa todo lo demás */
  advance(dt: number) {
    this.at += dt;
    for (const { star, orbit: o, a } of this.seats) {
      const t = a + o.spin * this.at;
      star.x = o.cx + Math.cos(t) * o.r; star.z = o.cz + Math.sin(t) * o.r; star.y = lift(o, t);
    }
  }
  /** giro medio de una galaxia, para que su gas acompañe a los planetas */
  drift(galaxy: string): number { const l = this.orbits.filter(o => o.galaxy === galaxy); return l.reduce((s, o) => s + o.spin, 0) / (l.length || 1); }
}

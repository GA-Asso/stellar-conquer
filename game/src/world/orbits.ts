// Los planetas giran alrededor del centro de su galaxia. Cada órbita es un círculo con su propio tamaño y su propia
// inclinación, de casi plana a casi vertical, así que la galaxia llena una esfera. Como todas comparten centro, dos
// planetas de órbitas distintas nunca están más cerca que la diferencia de sus radios: no pueden tocarse.
import type { Spiral, Star } from './atlas';

/** hueco mínimo entre dos planetas, en la misma órbita o en la de al lado */
export const GAP = 48;
/** la corona de planetas ocupa este ancho, en veces el del reparto original */
export const WIDE = 5.4;
/** `clear`: radio libre que hace falta en el centro, si es mayor que el original */
export const widen = (s: Spiral, clear = 0): Spiral => {
  const r0 = Math.max(s.r0, clear);
  return { ...s, r0, R: r0 + (s.R - s.r0) * WIDE };
};
const MOST = 9;
/** velocidad de una órbita de radio 150, y la mayor que se permite (unidades por segundo) */
const PACE = 7,
  FASTEST = 8;

type Spot = readonly [number, number, number];
export interface Orbit {
  galaxy: string;
  c: Spot;
  r: number;
  /** ejes del plano de la órbita, de largo 1 */ u: Spot;
  v: Spot;
  /** radianes por segundo, con signo */ spin: number;
}
interface Seat {
  star: Star;
  orbit: Orbit;
  a: number;
}

const roll = (g: string, i: number) => {
  let h = 2166136261 ^ i;
  for (let k = 0; k < g.length; k++) h = Math.imul(h ^ g.charCodeAt(k), 16777619);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** punto de una órbita en el ángulo `a` */
export const spot = ({ c, r, u, v }: Orbit, a: number): [number, number, number] => {
  const x = Math.cos(a) * r,
    y = Math.sin(a) * r;
  return [c[0] + u[0] * x + v[0] * y, c[1] + u[1] * x + v[1] * y, c[2] + u[2] * x + v[2] * y];
};
/** ángulo que ocupan dos planetas seguidos de una órbita sin tocarse */
const need = (a: Star, b: Star, r: number) => 2 * Math.asin(Math.min(1, (a.size + b.size + GAP) / (2 * r)));

/** reparte la lista, de dentro afuera, en `n` órbitas según lo que cabe en cada una; null si no hay sitio */
function split(list: Star[], n: number, r0: number, R: number): { r: number; stars: Star[] }[] | null {
  const mids = Array.from({ length: n }, (_, i) => r0 + ((i + 0.5) / n) * (R - r0)),
    all = mids.reduce((s, r) => s + r, 0),
    groups: Star[][] = [];
  let sum = 0,
    from = 0;
  for (const r of mids) {
    sum += r;
    const to = Math.round((sum / all) * list.length);
    groups.push(list.slice(from, to));
    from = to;
  }
  if (groups.some(g => g.length < 3)) return null;
  const big = groups.map(g => Math.max(...g.map(s => s.size))),
    first = r0 + big[0] * 0.5,
    last = R + 10;
  const spare = last - first - big.slice(0, -1).reduce((s, b, i) => s + b + big[i + 1] + GAP, 0);
  if (spare < 0) return null;
  let r = first;
  const out = groups.map((stars, i) => {
    if (i) r += big[i - 1] + big[i] + GAP + spare / (n - 1);
    return { r, stars };
  });
  return out.every(
    o => o.stars.reduce((s, x, i) => s + need(x, o.stars[(i + 1) % o.stars.length], o.r), 0) < Math.PI * 2,
  )
    ? out
    : null;
}

export class Orbits {
  readonly orbits: Orbit[] = [];
  private seats: Seat[] = [];
  /** `at`: segundos de giro ya transcurridos */
  /** `spiral`: el reparto original, ya ensanchado con `widen` */
  constructor(
    stars: readonly Star[],
    centers: Record<string, Spot>,
    spiral: Record<string, Spiral>,
    public at = 0,
  ) {
    const groups = new Map<string, Star[]>();
    for (const s of stars)
      if (spiral[s.galaxy] && centers[s.galaxy])
        (groups.get(s.galaxy) ?? groups.set(s.galaxy, []).get(s.galaxy)!).push(s);
    for (const [g, list] of groups) {
      const c = centers[g],
        [cx, cy, cz] = c,
        { r0, R } = spiral[g],
        off = (s: Star) => Math.hypot(s.x - cx, s.z - cz),
        way = roll(g, 1) < 0.5 ? -1 : 1;
      for (const s of list) s.y += cy;
      list.sort((a, b) => off(a) - off(b) || a.index - b.index);
      let rings: ReturnType<typeof split> = null;
      // con pocos planetas, la primera órbita se abre hasta que quepan
      for (let n = Math.min(MOST, Math.floor(list.length / 4)); n > 0 && !rings; n--)
        for (let k = 0; k < 6 && !rings; k++) rings = split(list, n, r0 + (R - r0) * k * 0.1, R);
      // tan pocos que no llenan una órbita, o sin sitio: se quedan donde estaban
      for (const [i, ring] of (rings ?? []).entries()) {
        // inclinaciones repartidas por igual sobre la esfera y barajadas; el giro áureo evita que dos seguidas se parezcan
        const n = rings!.length,
          up = (((i * 5 + 2) % n) + 0.2 + 0.6 * roll(g, 20 + i)) / n,
          side = Math.sqrt(1 - up * up),
          node = (i * 2.4 + roll(g, 40)) % (Math.PI * 2);
        const { r } = ring,
          orbit: Orbit = {
            galaxy: g,
            c,
            r,
            u: [Math.cos(node), 0, Math.sin(node)],
            v: [-Math.sin(node) * up, side, Math.cos(node) * up],
            spin: (way * Math.min(FASTEST, PACE * Math.sqrt(150 / r))) / r,
          };
        this.orbits.push(orbit);
        // siguen en el orden en que estaban; el hueco que sobra se reparte a lo irregular
        const turn = (s: Star) => Math.atan2(s.z - cz, s.x - cx),
          row = [...ring.stars].sort((a, b) => turn(a) - turn(b)),
          tight = row.map((s, k) => need(s, row[(k + 1) % row.length], r));
        const free = Math.PI * 2 - tight.reduce((s, x) => s + x, 0),
          luck = row.map((s, k) => 0.35 + roll(g + i, 100 + k)),
          lot = luck.reduce((s, x) => s + x, 0);
        let a = turn(row[0]);
        row.forEach((star, k) => {
          this.seats.push({ star, orbit, a });
          a += tight[k] + (free * luck[k]) / lot;
        });
      }
    }
    this.advance(0);
  }

  /** mueve los planetas: cambia la posición de cada astro, que es la que usa todo lo demás */
  advance(dt: number) {
    this.at += dt;
    for (const { star, orbit: o, a } of this.seats) {
      [star.x, star.y, star.z] = spot(o, a + o.spin * this.at);
    }
  }
  /** giro medio de una galaxia, para que su gas acompañe a los planetas */
  drift(galaxy: string): number {
    const l = this.orbits.filter(o => o.galaxy === galaxy);
    return l.reduce((s, o) => s + o.spin, 0) / (l.length || 1);
  }
}

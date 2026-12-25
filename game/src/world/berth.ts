// Que la nave no atraviese planetas: dónde detenerse junto a uno y cuánto elevarse al pasar por encima de los demás.
export interface Body { x: number; z: number; size: number }
/** medio largo de la nave, con un poco de aire */
export const HULL = 11;

const room = (x: number, z: number, all: readonly Body[]) => all.reduce((m, b) => Math.min(m, Math.hypot(b.x - x, b.z - z) - b.size - HULL), Infinity);

/** punto a `stop` del destino, del lado por el que se llega; si ahí hay otro planeta, el hueco libre más cercano */
export function berth(to: { x: number; z: number }, from: { x: number; z: number }, stop: number, all: readonly Body[]): { x: number; z: number } {
  const start = Math.atan2(from.x - to.x, from.z - to.z), near = all.filter(b => Math.hypot(b.x - to.x, b.z - to.z) < stop + b.size + HULL);
  let best = { x: 0, z: 0 }, most = -Infinity;
  for (let i = 0; i < 24; i++) {
    const a = start + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 12), p = { x: to.x + Math.sin(a) * stop, z: to.z + Math.cos(a) * stop }, free = room(p.x, p.z, near);
    if (free >= 0) return p;
    if (free > most) { most = free; best = p; }
  }
  return best;
}

/** altura mínima para pasar por encima de los planetas cercanos; 0 si no hay ninguno debajo */
export function lift(x: number, z: number, all: readonly Body[], hull = HULL): number {
  let y = 0;
  for (const b of all) {
    const r = b.size + hull, d = Math.abs(b.x - x) < r && Math.abs(b.z - z) < r ? Math.hypot(b.x - x, b.z - z) : r;
    if (d < r) y = Math.max(y, Math.sqrt(r * r - d * d));
  }
  return y;
}

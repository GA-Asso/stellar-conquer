// Que la nave no atraviese planetas: dónde detenerse junto a uno y por dónde rodear a los demás.
export interface Body { x: number; z: number; /** altura; sin ella, está en el plano del mapa */ y?: number; size: number }
/** medio largo de la nave, con un poco de aire */
export const HULL = 11;

const room = (x: number, y: number, z: number, all: readonly Body[]) => all.reduce((m, b) => Math.min(m, Math.hypot(b.x - x, (b.y ?? 0) - y, b.z - z) - b.size - HULL), Infinity);

/** punto a `stop` del destino, del lado por el que se llega; si ahí hay otro planeta, el hueco libre más cercano */
export function berth(to: { x: number; y?: number; z: number }, from: { x: number; z: number }, stop: number, all: readonly Body[]): { x: number; z: number } {
  const start = Math.atan2(from.x - to.x, from.z - to.z), near = all.filter(b => Math.hypot(b.x - to.x, b.z - to.z) < stop + b.size + HULL);
  let best = { x: 0, z: 0 }, most = -Infinity;
  for (let i = 0; i < 24; i++) {
    const a = start + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 12), p = { x: to.x + Math.sin(a) * stop, z: to.z + Math.cos(a) * stop }, free = room(p.x, to.y ?? 0, p.z, near);
    if (free >= 0) return p;
    if (free > most) { most = free; best = p; }
  }
  return best;
}

/** saca un punto de lo que no se puede atravesar volando (estaciones); `nx, nz` es hacia dónde lo empuja */
export function shove(x: number, z: number, posts: readonly Body[], hull: number): { x: number; z: number; nx: number; nz: number } | null {
  for (const b of posts) {
    const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz), r = b.size + hull;
    if (d >= r) continue;
    const nx = d > 1e-3 ? dx / d : 1, nz = d > 1e-3 ? dz / d : 0;
    return { x: b.x + nx * r, z: b.z + nz * r, nx, nz };
  }
  return null;
}

/** cuánto subir (o bajar, si es negativo) para no atravesar el planeta que hay en el camino. `side`: por dónde lo está
 * rodeando ya; no se cambia de lado a medias, o la nave cruzaría por dentro */
export function dodge(x: number, y: number, z: number, all: readonly Body[], hull = HULL, side = 0): number {
  let off = 0;
  for (const b of all) {
    const r = b.size + hull, dx = Math.abs(b.x - x), dz = Math.abs(b.z - z);
    if (dx >= r || dz >= r) continue;
    const d = Math.hypot(dx, dz), up = y - (b.y ?? 0);
    if (d >= r) continue;
    const h = Math.sqrt(r * r - d * d), to = (side || (up >= 0 ? 1 : -1)) * h - up;
    // solo si estorba: por encima (o por debajo) de todo no hay nada que esquivar
    if (Math.abs(up) < h && Math.abs(to) > Math.abs(off)) off = to;
  }
  return off;
}

/** choque con un planeta: deja el punto en su superficie y devuelve hacia dónde lo empuja. De frente resbala por arriba */
export function bump(p: { x: number; y: number; z: number }, all: readonly Body[], hull: number): { x: number; y: number; z: number } | null {
  for (const b of all) {
    const r = b.size + hull, dx = p.x - b.x, dz = p.z - b.z, dy = p.y - (b.y ?? 0);
    if (Math.abs(dx) >= r || Math.abs(dz) >= r || Math.abs(dy) >= r) continue;
    const d = Math.hypot(dx, dy, dz);
    if (d >= r) continue;
    const ny = dy / (d || 1) + (dy >= 0 ? 0.06 : -0.06), k = Math.hypot(dx / (d || 1), ny, dz / (d || 1)) || 1;
    const n = { x: dx / (d || 1) / k, y: ny / k, z: dz / (d || 1) / k };
    p.x = b.x + n.x * r; p.y = (b.y ?? 0) + n.y * r; p.z = b.z + n.z * r;
    return n;
  }
  return null;
}

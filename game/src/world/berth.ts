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
export function shove(x: number, z: number, posts: readonly Body[], hull: number, y?: number): { x: number; z: number; nx: number; nz: number } | null {
  for (const b of posts) {
    if (y !== undefined && Math.abs(y - (b.y ?? 0)) > 36) continue; // pasa por encima o por debajo
    const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz), r = b.size + hull;
    if (d >= r) continue;
    const nx = d > 1e-3 ? dx / d : 1, nz = d > 1e-3 ? dz / d : 0;
    return { x: b.x + nx * r, z: b.z + nz * r, nx, nz };
  }
  return null;
}

type Point = { x: number; y: number; z: number };
/** rumbo que rodea lo que hay delante por el lado más corto, sea arriba, abajo o de costado. `dir` mide 1 y se cambia;
 * `reach`: hasta dónde se mira. Lo que envuelve al propio destino no se rodea */
export function around(p: Point, dir: Point, reach: number, all: readonly Body[], goal: Point, hull = HULL): Point {
  for (let pass = 0; pass < 3; pass++) {
    let first: Body | null = null, near = Infinity;
    for (const b of all) {
      const r = b.size + hull, x = b.x - p.x, y = (b.y ?? 0) - p.y, z = b.z - p.z, along = x * dir.x + y * dir.y + z * dir.z;
      if (along <= 0 || along - r > reach || along >= near) continue;
      if (x * x + y * y + z * z - along * along >= r * r || Math.hypot(b.x - goal.x, (b.y ?? 0) - goal.y, b.z - goal.z) < r) continue;
      first = b; near = along;
    }
    if (!first) break;
    const r = (first.size + hull) * 1.04, x = first.x - p.x, y = (first.y ?? 0) - p.y, z = first.z - p.z, d = Math.hypot(x, y, z) || 1;
    // por dónde pasa el rumbo respecto al centro; si va derecho a él, se aparta de costado
    let nx = dir.x * near - x, ny = dir.y * near - y, nz = dir.z * near - z, n = Math.hypot(nx, ny, nz);
    if (n < 0.5) { nx = -dir.z; ny = 0.35; nz = dir.x; n = Math.hypot(nx, ny, nz) || 1; }
    // la tangente a su alrededor; ya dentro de su hueco, sale mientras avanza
    const sin = Math.min(1, r / d), cos = Math.sqrt(1 - sin * sin), ux = x / d, uy = y / d, uz = z / d, in_ = (nx * ux + ny * uy + nz * uz) / n;
    let sx = nx / n - ux * in_, sy = ny / n - uy * in_, sz = nz / n - uz * in_; const m = Math.hypot(sx, sy, sz) || 1; sx /= m; sy /= m; sz /= m;
    dir.x = ux * cos + sx * sin; dir.y = uy * cos + sy * sin; dir.z = uz * cos + sz * sin;
  }
  return dir;
}

/** quieta: hacia dónde y cuánto apartarse, sin prisa, de lo que se le acerca demasiado */
export function yieldTo(p: Point, all: readonly Body[], hull = HULL): Point {
  const out = { x: 0, y: 0, z: 0 };
  for (const b of all) {
    const r = b.size + hull, x = p.x - b.x, y = p.y - (b.y ?? 0), z = p.z - b.z;
    if (Math.abs(x) >= r || Math.abs(y) >= r || Math.abs(z) >= r) continue;
    const d = Math.hypot(x, y, z) || 1;
    if (d < r) { const k = (r - d) / d; out.x += x * k; out.y += y * k; out.z += z * k; }
  }
  return out;
}

/** choque con un planeta: deja el punto en su superficie y devuelve hacia dónde lo empuja. De frente resbala por arriba */
export function bump(p: { x: number; y: number; z: number }, all: readonly Body[], hull: number): { x: number; y: number; z: number } | null {
  for (const b of all) {
    const r = b.size + hull, dx = p.x - b.x, dz = p.z - b.z, dy = p.y - (b.y ?? 0);
    if (Math.abs(dx) >= r || Math.abs(dz) >= r || Math.abs(dy) >= r) continue;
    const d = Math.hypot(dx, dy, dz);
    if (d >= r) continue;
    const ny = dy / (d || 1) + (dy >= 0 ? 0.02 : -0.02), k = Math.hypot(dx / (d || 1), ny, dz / (d || 1)) || 1;
    const n = { x: dx / (d || 1) / k, y: ny / k, z: dz / (d || 1) / k };
    p.x = b.x + n.x * r; p.y = (b.y ?? 0) + n.y * r; p.z = b.z + n.z * r;
    return n;
  }
  return null;
}

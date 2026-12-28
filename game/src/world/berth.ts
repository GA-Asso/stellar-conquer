// Que la nave no atraviese planetas: dónde detenerse junto a uno y por dónde rodear a los demás.
export interface Body {
  x: number;
  z: number;
  /** altura; sin ella, está en el plano del mapa */ y?: number;
  size: number;
}
/** medio largo de la nave, con un poco de aire */
export const HULL = 11;

const room = (x: number, y: number, z: number, all: readonly Body[]) =>
  all.reduce((m, b) => Math.min(m, Math.hypot(b.x - x, (b.y ?? 0) - y, b.z - z) - b.size - HULL), Infinity);

/** punto a `stop` del destino, del lado por el que se llega; si ahí hay otro planeta, el hueco libre más cercano */
export function berth(
  to: { x: number; y?: number; z: number },
  from: { x: number; z: number },
  stop: number,
  all: readonly Body[],
): { x: number; z: number } {
  const start = Math.atan2(from.x - to.x, from.z - to.z),
    near = all.filter(b => Math.hypot(b.x - to.x, b.z - to.z) < stop + b.size + HULL);
  let best = { x: 0, z: 0 },
    most = -Infinity;
  for (let i = 0; i < 24; i++) {
    const a = start + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 12),
      p = { x: to.x + Math.sin(a) * stop, z: to.z + Math.cos(a) * stop },
      free = room(p.x, to.y ?? 0, p.z, near);
    if (free >= 0) return p;
    if (free > most) {
      most = free;
      best = p;
    }
  }
  return best;
}

/** por dónde entrar en órbita: el punto en que el rumbo roza el círculo de radio `r`, del lado hacia el que ya se mueve la nave */
export function entry(to: Point, from: Point, vel: Point, r: number, all: readonly Body[]): Point {
  const x = from.x - to.x,
    y = from.y - to.y,
    z = from.z - to.z,
    d = Math.hypot(x, y, z) || 1,
    flat = Math.hypot(x, z);
  if (d <= r) return { ...from };
  const wx = flat > 0.01 ? z / flat : 1,
    wz = flat > 0.01 ? -x / flat : 0,
    cos = r / d,
    sin = Math.sqrt(1 - cos * cos),
    side = vel.x * wx + vel.z * wz < 0 ? -1 : 1;
  const near = all.filter(b => Math.hypot(b.x - to.x, (b.y ?? 0) - to.y, b.z - to.z) > 1),
    at = (s: number) => ({
      x: to.x + r * ((x / d) * cos + wx * sin * s),
      y: to.y + ((r * y) / d) * cos,
      z: to.z + r * ((z / d) * cos + wz * sin * s),
    });
  const a = at(side),
    b = at(-side),
    free = (p: Point) => room(p.x, p.y, p.z, near);
  return free(a) < 0 && free(b) > free(a) ? b : a;
}

/** lo que gira la nave por segundo una vez asentada, y cuánto se inclina su vuelta */
const SPIN = 0.25,
  LEAN = 0.12;
/** vuelta alrededor de un cuerpo. Empieza con la posición, la velocidad y el plano con que se llega, y se va asentando en una órbita tranquila */
export class Orbit {
  /** velocidad a lo largo de la vuelta */
  v: number;
  private n: Point;
  private lean: Point;
  /** `rel`: la nave vista desde el centro */
  constructor(rel: Point, vel: Point) {
    const n = { x: rel.y * vel.z - rel.z * vel.y, y: rel.z * vel.x - rel.x * vel.z, z: rel.x * vel.y - rel.y * vel.x },
      m = Math.hypot(n.x, n.y, n.z),
      d = Math.hypot(rel.x, rel.y, rel.z) || 1,
      flat = Math.hypot(rel.x, rel.z) || 1;
    this.v = m / d;
    this.n = this.v > 0.5 ? { x: n.x / m, y: n.y / m, z: n.z / m } : { x: 0, y: 1, z: 0 };
    const s = this.n.y < 0 ? -1 : 1,
      k = Math.hypot(1, LEAN);
    this.lean = { x: ((rel.z / flat) * LEAN) / k, y: s / k, z: ((-rel.x / flat) * LEAN) / k };
  }
  /** 1 si da la vuelta en el sentido en que crece `rotation.y`, -1 al revés */
  get side() {
    return this.lean.y < 0 ? -1 : 1;
  }
  /** avanza y cambia `rel`; devuelve hacia dónde apunta el morro (mide 1) */
  step(rel: Point, r: number, dt: number): Point {
    const n = this.n,
      k = 1 - Math.exp(-dt * 0.5);
    n.x += (this.lean.x - n.x) * k;
    n.y += (this.lean.y - n.y) * k;
    n.z += (this.lean.z - n.z) * k;
    const m = Math.hypot(n.x, n.y, n.z) || 1;
    n.x /= m;
    n.y /= m;
    n.z /= m;
    this.v += (SPIN * r - this.v) * (1 - Math.exp(-dt * 0.8));
    // al plano de la vuelta y a su radio, poco a poco
    const off = (rel.x * n.x + rel.y * n.y + rel.z * n.z) * (1 - Math.exp(-dt * 1.5));
    rel.x -= n.x * off;
    rel.y -= n.y * off;
    rel.z -= n.z * off;
    const d = Math.hypot(rel.x, rel.y, rel.z) || 1,
      out = (d + (r - d) * (1 - Math.exp(-dt * 1.2))) / d,
      a = (this.v / r) * dt,
      c = Math.cos(a),
      s = Math.sin(a),
      h = (rel.x * n.x + rel.y * n.y + rel.z * n.z) * (1 - c);
    const x = rel.x * c + (n.y * rel.z - n.z * rel.y) * s + n.x * h,
      y = rel.y * c + (n.z * rel.x - n.x * rel.z) * s + n.y * h,
      z = rel.z * c + (n.x * rel.y - n.y * rel.x) * s + n.z * h;
    rel.x = x * out;
    rel.y = y * out;
    rel.z = z * out;
    const t = { x: n.y * rel.z - n.z * rel.y, y: n.z * rel.x - n.x * rel.z, z: n.x * rel.y - n.y * rel.x },
      q = Math.hypot(t.x, t.y, t.z) || 1;
    return { x: t.x / q, y: t.y / q, z: t.z / q };
  }
}

/** saca un punto de lo que no se puede atravesar volando (estaciones); `nx, nz` es hacia dónde lo empuja */
export function shove(
  x: number,
  z: number,
  posts: readonly Body[],
  hull: number,
  y?: number,
): { x: number; z: number; nx: number; nz: number } | null {
  for (const b of posts) {
    if (y !== undefined && Math.abs(y - (b.y ?? 0)) > 36) continue; // pasa por encima o por debajo
    const dx = x - b.x,
      dz = z - b.z,
      d = Math.hypot(dx, dz),
      r = b.size + hull;
    if (d >= r) continue;
    const nx = d > 1e-3 ? dx / d : 1,
      nz = d > 1e-3 ? dz / d : 0;
    return { x: b.x + nx * r, z: b.z + nz * r, nx, nz };
  }
  return null;
}

type Point = { x: number; y: number; z: number };
/** rumbo que rodea lo que hay delante por el lado más corto, sea arriba, abajo o de costado. `dir` mide 1 y se cambia;
 * `reach`: hasta dónde se mira. Lo que envuelve al propio destino no se rodea */
export function around(p: Point, dir: Point, reach: number, all: readonly Body[], goal: Point, hull = HULL): Point {
  for (let pass = 0; pass < 3; pass++) {
    let first: Body | null = null,
      near = Infinity;
    for (const b of all) {
      const r = b.size + hull,
        x = b.x - p.x,
        y = (b.y ?? 0) - p.y,
        z = b.z - p.z,
        along = x * dir.x + y * dir.y + z * dir.z;
      if (along <= 0 || along - r > reach || along >= near) continue;
      if (
        x * x + y * y + z * z - along * along >= r * r ||
        Math.hypot(b.x - goal.x, (b.y ?? 0) - goal.y, b.z - goal.z) < r
      )
        continue;
      first = b;
      near = along;
    }
    if (!first) break;
    const r = (first.size + hull) * 1.04,
      x = first.x - p.x,
      y = (first.y ?? 0) - p.y,
      z = first.z - p.z,
      d = Math.hypot(x, y, z) || 1;
    // por dónde pasa el rumbo respecto al centro; si va derecho a él, se aparta de costado
    let nx = dir.x * near - x,
      ny = dir.y * near - y,
      nz = dir.z * near - z,
      n = Math.hypot(nx, ny, nz);
    if (n < 0.5) {
      nx = -dir.z;
      ny = 0.35;
      nz = dir.x;
      n = Math.hypot(nx, ny, nz) || 1;
    }
    // la tangente a su alrededor; ya dentro de su hueco, sale mientras avanza
    const sin = Math.min(1, r / d),
      cos = Math.sqrt(1 - sin * sin),
      ux = x / d,
      uy = y / d,
      uz = z / d,
      in_ = (nx * ux + ny * uy + nz * uz) / n;
    let sx = nx / n - ux * in_,
      sy = ny / n - uy * in_,
      sz = nz / n - uz * in_;
    const m = Math.hypot(sx, sy, sz) || 1;
    sx /= m;
    sy /= m;
    sz /= m;
    dir.x = ux * cos + sx * sin;
    dir.y = uy * cos + sy * sin;
    dir.z = uz * cos + sz * sin;
  }
  return dir;
}

/** quieta: hacia dónde y cuánto apartarse, sin prisa, de lo que se le acerca demasiado */
export function yieldTo(p: Point, all: readonly Body[], hull = HULL): Point {
  const out = { x: 0, y: 0, z: 0 };
  for (const b of all) {
    const r = b.size + hull,
      x = p.x - b.x,
      y = p.y - (b.y ?? 0),
      z = p.z - b.z;
    if (Math.abs(x) >= r || Math.abs(y) >= r || Math.abs(z) >= r) continue;
    const d = Math.hypot(x, y, z) || 1;
    if (d < r) {
      const k = (r - d) / d;
      out.x += x * k;
      out.y += y * k;
      out.z += z * k;
    }
  }
  return out;
}

/** choque con un planeta: deja el punto en su superficie y devuelve hacia dónde lo empuja. De frente resbala por arriba */
export function bump(
  p: { x: number; y: number; z: number },
  all: readonly Body[],
  hull: number,
): { x: number; y: number; z: number } | null {
  for (const b of all) {
    const r = b.size + hull,
      dx = p.x - b.x,
      dz = p.z - b.z,
      dy = p.y - (b.y ?? 0);
    if (Math.abs(dx) >= r || Math.abs(dz) >= r || Math.abs(dy) >= r) continue;
    const d = Math.hypot(dx, dy, dz);
    if (d >= r) continue;
    const ny = dy / (d || 1) + (dy >= 0 ? 0.02 : -0.02),
      k = Math.hypot(dx / (d || 1), ny, dz / (d || 1)) || 1;
    const n = { x: dx / (d || 1) / k, y: ny / k, z: dz / (d || 1) / k };
    p.x = b.x + n.x * r;
    p.y = (b.y ?? 0) + n.y * r;
    p.z = b.z + n.z * r;
    return n;
  }
  return null;
}

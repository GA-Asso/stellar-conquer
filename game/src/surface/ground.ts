// La forma del terreno y el reparto de las torres. Lógica pura: la usan la malla, los pies del robot y las pruebas.

export interface Terrain {
  seed: number;
  /** altura y frecuencia de las lomas, altura de las crestas y altura de cada terraza (0 = sin terrazas) */
  amp: number;
  freq: number;
  ridge: number;
  step: number;
  /** nivel del agua, si la hay */
  sea?: number;
  /** claros llanos para lo propio de este mundo */
  sites?: (Spot & {
    r: number;
    /** hasta dónde no crecen árboles ni piedras, para que nada tape la vista */ bare?: number;
  })[];
}
export interface Spot {
  x: number;
  z: number;
}
/** hasta dónde se puede caminar; más allá suben las montañas que cierran el horizonte */
export const EDGE = 135;
/** la malla del suelo es un cuadrado de este medio lado */
export const HALF = 200;
/** alrededor de una actividad no crece nada hasta aquí: se llega por cualquier lado y la cámara va detrás del robot */
const SIGHT = 32;
export const CENTER: Spot = { x: 0, z: 0 };
/** donde se posa la nave */
export const PAD: Spot = { x: 0, z: 98 };

const smooth = (v: number, a: number, b: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const cell = (x: number, z: number, s: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(s, 974634777)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function noise(x: number, z: number, s: number): number {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = smooth(x - i, 0, 1),
    v = smooth(z - j, 0, 1);
  const a = cell(i, j, s),
    b = cell(i + 1, j, s),
    c = cell(i, j + 1, s),
    d = cell(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, z: number, s: number, n: number): number {
  let v = 0,
    a = 0.5,
    sum = 0;
  for (let i = 0; i < n; i++) {
    v += a * noise(x, z, s + i);
    sum += a;
    a *= 0.5;
    x = x * 2.03 + 17;
    z = z * 2.03 + 31;
  }
  return v / sum;
}
/** números repetibles para colocar cosas */
export function dice(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** dónde va cada torre: `result[i]` es el sitio del paso i. Van alrededor del centro, mezcladas para que el orden no se adivine */
export function towerSpots(seed: number, n: number): Spot[] {
  const r = dice(seed * 31),
    slots = Array.from({ length: n }, (_, i) => {
      // dejan libre el lado por el que llega la nave
      const a = Math.PI / 2 + 0.75 + ((i + 0.5 + (r() - 0.5) * 0.4) / n) * (Math.PI * 2 - 1.5),
        d = 58 + r() * 34;
      return { x: Math.cos(a) * d, z: Math.sin(a) * d };
    });
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  // si salieran en orden alrededor del centro no habría nada que descubrir
  if (slots.every((s, i) => !i || turn(s) > turn(slots[i - 1]))) [slots[1], slots[2]] = [slots[2], slots[1]];
  return slots;
}
const turn = (s: Spot) => (Math.atan2(s.z, s.x) - Math.PI / 2 + Math.PI * 4) % (Math.PI * 2);

export interface Ground {
  height(x: number, z: number): number;
  towers: Spot[];
  /** cuánto mide lo despejado alrededor de un punto: 0 = libre para plantar */ busy(x: number, z: number): boolean;
}

export function makeGround(t: Terrain, towers: number): Ground {
  const spots = towerSpots(t.seed, towers),
    sea = t.sea ?? -Infinity;
  const raw = (x: number, z: number) => {
    const n = fbm(x * t.freq, z * t.freq, t.seed, 4),
      k = 1 - Math.abs(2 * noise(x * t.freq * 1.7 + 9, z * t.freq * 1.7, t.seed + 40) - 1);
    let h = (n - 0.42) * t.amp * 1.6 + k * k * k * t.ridge;
    // terrazas: llanos con un borde corto entre uno y otro
    if (t.step) {
      const s = h / t.step,
        f = Math.floor(s);
      h = (f + smooth(s - f, 0.62, 0.98)) * t.step * 0.88 + h * 0.12;
    }
    const r = Math.hypot(x, z);
    return h + smooth(r, EDGE - 4, EDGE + 42) * (16 + 46 * fbm(x * 0.022, z * 0.022, t.seed + 80, 3));
  };
  // claros llanos: el centro, la pista y las torres
  const flats = [{ ...CENTER, r: 17 }, { ...PAD, r: 15 }, ...spots.map(s => ({ ...s, r: 6 })), ...(t.sites ?? [])].map(
    (f: Spot & { r: number; bare?: number }) => ({ ...f, y: Math.max(raw(f.x, f.z), sea + 1.4) }),
  );
  // el paso de la pista al centro va llano y baja o sube solo al final: ninguna loma tapa a los robots al bajar ni el centro al llegar, y el centro queda casi a la altura de la pista
  const pad = flats[1].y,
    core = (flats[0].y = Math.max(sea + 1.4, Math.min(pad + 2.5, Math.max(pad - 2.5, flats[0].y))));
  const lane = (x: number, z: number, h: number) => {
    const top = core + (pad - core) * smooth(z, 18, 38),
      k = (1 - smooth(Math.abs(x), 14, 30)) * smooth(z, 12, 24) * (1 - smooth(z, PAD.z + 6, PAD.z + 20));
    return h + (top - h) * k;
  };
  return {
    towers: spots,
    height(x, z) {
      let h = raw(x, z);
      for (const f of flats) {
        const d = Math.hypot(x - f.x, z - f.z);
        if (d < f.r + 16) h += (f.y - h) * (1 - smooth(d, f.r, f.r + 16));
      }
      return lane(x, z, h);
    },
    busy: (x, z) => flats.some(f => Math.hypot(x - f.x, z - f.z) < (f.bare ? Math.max(f.bare, SIGHT) : f.r + 3)),
  };
}

/** cuánto levantan los tres escalones de ocho lados que rodean el centro (los dibuja `plinth` en game.ts). Cada borde sube en medio paso, para que el pie no dé un salto */
export function stairs(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r > 14) return 0;
  // distancia hasta el lado del octágono que toca, medida como radio de sus esquinas
  const a = (((Math.atan2(x, z) % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4)) - Math.PI / 8,
    q = (r * Math.cos(a)) / Math.cos(Math.PI / 8);
  const up = (edge: number) => Math.min(1, Math.max(0, (edge + 0.3 - q) / 0.5));
  return 0.45 * up(13) + 0.6 * up(11.6) + 0.55 * up(10.2);
}

/** distancia hasta un cilindro situado en (x, z) avanzando en la dirección (dx, dz); infinito si no se cruza */
export function clearance(x: number, z: number, dx: number, dz: number, r: number): number {
  const along = x * dx + z * dz,
    off = x * x + z * z - along * along;
  return along <= 0 || off >= r * r ? Infinity : Math.max(0, along - Math.sqrt(r * r - off));
}

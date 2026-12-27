// Construcciones del Universo: cada nodo es una estación cuya forma dice qué hace. Todas salen de las mismas piezas
// (perfiles torneados, celosías, alas solares, antenas) fundidas en una malla por material, con ventanas pequeñas y
// placas del mismo tamaño en todas: así se lee que son enormes. Ninguna superficie clara: el sol las quemaría.
import * as THREE from 'three';
import { bomber, Kit, panels, relief, plate, type V3 } from '../conquest/models';
import { nodeWorldPos, nodeY, type WorldNode } from './ecosystem';

export interface Structure { obj: THREE.Group; core: THREE.Mesh; ring: THREE.Mesh; tick(t: number): void }

// ---------- materiales ----------

export type Slot = 'hull' | 'dark' | 'gold' | 'win' | 'lamp' | 'red' | 'solar' | 'accent' | 'c0' | 'c1' | 'c2' | 'c3';

/** textura pintada en un lienzo, que se repite */
function paint(n: number, repeat: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(repeat); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeMats() {
  let s = 77;
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 >>> 0) / 4294967296);
  // ventanas: filas de luces cálidas, muchas apagadas
  const windows = paint(256, 2.6, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    for (let y = 6; y < 256; y += 16) for (let x = 3; x < 256; x += 8) if (rnd() > 0.38) { g.fillStyle = `rgba(255,${200 + rnd() * 45},${130 + rnd() * 90},${0.45 + rnd() * 0.55})`; g.fillRect(x, y, 4, 6); }
  });
  const cells = paint(128, 6, g => {
    g.fillStyle = '#1b3f96'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#0f2562'; for (let x = 0; x < 128; x += 32) for (let y = 0; y < 128; y += 32) if ((x + y) / 32 % 2) g.fillRect(x, y, 32, 32);
    g.strokeStyle = '#7f9ad6'; g.lineWidth = 1.5; for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); }
  });
  const metal = (color: number, metalness: number, roughness: number) => new THREE.MeshStandardMaterial({ ...panels(), color, metalness, roughness, normalScale: relief(0.6) });
  return {
    hull: metal(0x9aa5bd, 0.78, 0.72), dark: metal(0x4a546e, 0.88, 0.68),
    gold: new THREE.MeshStandardMaterial({ color: 0xb98a26, metalness: 0.85, roughness: 0.38, emissive: 0x4a3200, emissiveIntensity: 0.35 }),
    win: new THREE.MeshStandardMaterial({ color: 0x222a3c, metalness: 0.5, roughness: 0.5, emissive: 0xffffff, emissiveMap: windows, emissiveIntensity: 0.95 }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.45, 1.3) }), red: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.3, 0.26) }),
    solar: new THREE.MeshStandardMaterial({ map: cells, metalness: 0.65, roughness: 0.32, emissive: 0x0b1c55, emissiveIntensity: 0.35 }),
    c0: metal(0x9c4a2a, 0.3, 0.9), c1: metal(0x2f6684, 0.3, 0.9), c2: metal(0x96772a, 0.3, 0.9), c3: metal(0x55587a, 0.3, 0.9),
  };
}
let mats: ReturnType<typeof makeMats> | null = null;
export const stationMats = () => (mats ??= makeMats());

// ---------- piezas ----------

export type Parts = Partial<Record<Slot, THREE.BufferGeometry>>;
export const kit = (uv = 0.05) => new Kit<Slot>(uv);
export const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
export const ball = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const can = (a: number, b: number, h: number, seg = 16) => new THREE.CylinderGeometry(a, b, h, seg);
const polar = (a: number, r: number, y = 0): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
/** cuerpo torneado: perfil [radio, altura] de abajo arriba; con pocos lados queda facetado */
export const turn = (pts: [number, number][], seg = 32, start = 0, arc = TAU) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, start, arc);
/** aro de sección rectangular con las esquinas cortadas */
export const hoop = (r0: number, r1: number, h: number, seg = 72, start = 0, arc = TAU) => { const c = Math.min(r1 - r0, h) * 0.28; return turn([[r0, -h / 2 + c], [r0 + c, -h / 2], [r1 - c, -h / 2], [r1, -h / 2 + c], [r1, h / 2 - c], [r1 - c, h / 2], [r0 + c, h / 2], [r0, h / 2 - c], [r0, -h / 2 + c]], seg, start, arc); };
export function strut(k: Kit<Slot>, slot: Slot, a: V3, b: V3, r: number, seg = 5) {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), len = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
  const m = p.addScaledVector(d, 0.5);
  k.add(slot, can(r, r, len, seg), [m.x, m.y, m.z], [e.x, e.y, e.z]);
}
/** celosía de cuatro largueros con diagonales */
export function truss(k: Kit<Slot>, a: V3, b: V3, w: number, slot: Slot = 'dark') {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), len = d.length(); d.normalize();
  const u = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize(), v = new THREE.Vector3().crossVectors(d, u), n = Math.max(1, Math.round(len / (w * 1.5)));
  const at = (i: number, c: number): V3 => { const q = p.clone().addScaledVector(d, len * i / n).addScaledVector(u, (c === 0 || c === 3 ? -1 : 1) * w / 2).addScaledVector(v, (c < 2 ? -1 : 1) * w / 2); return [q.x, q.y, q.z]; };
  for (let c = 0; c < 4; c++) {
    strut(k, slot, at(0, c), at(n, c), w * 0.075);
    for (let i = 0; i < n; i++) strut(k, slot, at(i, c), at(i + 1, (c + 1) % 4), w * 0.045, 4);
  }
}
/** dos alas solares a los lados de un mástil */
function wings(k: Kit<Slot>, span: number, chord: number, y: number, from = 2, panes = 3) {
  strut(k, 'dark', [-span - from, y, 0], [span + from, y, 0], 0.16, 6);
  const w = span / panes;
  for (const s of [-1, 1]) for (let i = 0; i < panes; i++) {
    const x = s * (from + w * (i + 0.5));
    k.add('solar', new THREE.BoxGeometry(w - 0.24, 0.07, chord), [x, y, 0]);
    for (const z of [-1, 1]) k.add('hull', new THREE.BoxGeometry(w - 0.1, 0.16, 0.12), [x, y, z * chord / 2]);
    k.add('hull', new THREE.BoxGeometry(0.12, 0.16, chord), [x + s * (w - 0.1) / 2, y, 0]);
  }
}
/** antena parabólica con grosor, costillas por detrás y trípode; mira hacia +y con el vértice en el origen */
export function dish(R: number): Kit<Slot> {
  const k = kit(0.05 * 12 / R), f = R * 0.52, y = (r: number) => r * r / (4 * f), t = R * 0.022, n = 7;
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) pts.push([R * i / n, y(R * i / n) - t]);
  for (let i = n; i >= 0; i--) pts.push([R * i / n, y(R * i / n)]);
  k.add('hull', turn(pts, 48));
  k.add('gold', new THREE.TorusGeometry(R, R * 0.014, 6, 64).rotateX(Math.PI / 2), [0, y(R), 0]);
  for (const q of [0.45, 0.78]) k.add('dark', new THREE.TorusGeometry(R * q, R * 0.018, 5, 48).rotateX(Math.PI / 2), [0, y(R * q) - t * 2.4, 0]);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; for (const [p, q] of [[0.12, 0.45], [0.45, 0.78], [0.78, 0.97]]) strut(k, 'dark', polar(a, R * p, y(R * p) - t * (p < 0.2 ? 5 : 2.6)), polar(a, R * q, y(R * q) - t * 2.4), R * 0.013, 4); }
  for (let i = 0; i < 3; i++) strut(k, 'dark', polar(i / 3 * TAU, R * 0.72, y(R * 0.72)), polar(i / 3 * TAU, R * 0.05, f), R * 0.012);
  k.add('dark', can(R * 0.07, R * 0.045, R * 0.13, 12), [0, f, 0]).add('dark', turn([[R * 0.08, -t * 7], [R * 0.2, -t * 5], [R * 0.24, -t]], 16));
  return k;
}
/** garra que sostiene el núcleo de energía */
function claw(k: Kit<Slot>, y: number, r: number, prongs = 3) {
  k.add('dark', turn([[r * 0.5, y - r * 1.9], [r * 0.95, y - r * 1.5], [r * 0.8, y - r * 1.15], [0, y - r * 1.05]], 12));
  for (let i = 0; i < prongs; i++) {
    const a = i / prongs * TAU;
    for (const [p, q] of [[[0.7, -1.4], [1.35, -0.5]], [[1.35, -0.5], [1.3, 0.5]], [[1.3, 0.5], [0.75, 1.15]]] as const) strut(k, 'hull', polar(a, r * p[0], y + r * p[1]), polar(a, r * q[0], y + r * q[1]), r * 0.12, 6);
  }
  k.add('gold', new THREE.TorusGeometry(r * 1.34, r * 0.07, 6, 40).rotateX(Math.PI / 2), [0, y, 0]);
}
/** pila de contenedores, con huecos para que no sea un bloque */
function cargo(k: Kit<Slot>, at: V3, turnY: number, nx: number, ny: number, nz: number, seed: number) {
  const c = Math.cos(turnY), s = Math.sin(turnY);
  for (let i = 0; i < nx * ny * nz; i++) {
    const h = Math.imul(seed * 31 + i, 2654435761) >>> 0;
    if (h % 5 === 0) continue;
    const x = (i % nx - (nx - 1) / 2) * 1.15, y = Math.floor(i / nx) % ny * 1.05, z = (Math.floor(i / nx / ny) - (nz - 1) / 2) * 2.5, slot = (['c0', 'c1', 'c2', 'c3'] as const)[(h >>> 8) % 4], p: V3 = [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c];
    k.add(slot, new THREE.BoxGeometry(1.05, 0.96, 2.3), p, [0, turnY, 0]);
    k.add('dark', new THREE.BoxGeometry(1.09, 1, 0.1), [p[0] + s * 1.1, p[1], p[2] + c * 1.1], [0, turnY, 0]).add('dark', new THREE.BoxGeometry(1.09, 1, 0.1), [p[0] - s * 1.1, p[1], p[2] - c * 1.1], [0, turnY, 0]);
  }
}

// ---------- montaje ----------

/** la geometría de cada tipo se hace una vez: hay 26 nodos de información y cinco formas */
const cache = new Map<string, Parts>();
const once = (id: string, make: () => Kit<Slot>): Parts => { if (!cache.has(id)) cache.set(id, make().build()); return cache.get(id)!; };
export function assemble(parts: Parts, accent: THREE.Material, y = 0): THREE.Group {
  const g = new THREE.Group(), m = stationMats();
  for (const [slot, geo] of Object.entries(parts) as [Slot, THREE.BufferGeometry][]) g.add(new THREE.Mesh(geo, slot === 'accent' ? accent : m[slot]));
  g.position.y = y;
  return g;
}
interface Ctx { g: THREE.Group; core: THREE.Mesh; ring: THREE.Mesh; tint: THREE.MeshStandardMaterial; beacons: THREE.Object3D[] }
/** luces rojas de posición, en una malla que parpadea entera */
function beacons(c: Ctx, id: string, points: V3[], r = 0.32) { const b = assemble(once(`${id}-luces`, () => { const k = kit(); for (const p of points) k.add('red', ball(r, 8, 6), p); return k; }), c.tint); c.g.add(b); c.beacons.push(b); }

/** DEX: una rueda habitada que gira alrededor de un eje, con otra menor en sentido contrario */
function exchange(c: Ctx) {
  c.g.add(assemble(once('dex', () => {
    const k = kit();
    k.add('hull', turn([[0, -9], [1.2, -8.6], [1.6, -6], [3.4, -4.6], [3.4, 0.4], [2.6, 1.4], [2.6, 7], [3.6, 8], [3.6, 9.6], [2, 11], [0, 11]], 24));
    k.add('win', turn([[3.46, -3.8], [3.46, -0.4]], 24)).add('win', turn([[2.66, 2.6], [2.66, 6]], 24)).add('gold', hoop(3.3, 3.9, 0.5, 32), [0, 0.6, 0]).add('dark', hoop(2.5, 4.4, 0.8, 32), [0, 8.8, 0]);
    wings(k, 13, 4.6, -7, 2.4, 4);
    claw(k, 14.4, 1.7);
    strut(k, 'dark', [3.2, 9, 0], [3.2, 19, 0], 0.09);
    return k;
  }), c.tint));
  const wheel = assemble(once('dex-rueda', () => {
    const k = kit();
    k.add('hull', hoop(15, 19.2, 3.6, 96)).add('win', turn([[19.26, -0.85], [19.26, 0.85]], 96)).add('win', turn([[14.95, 0.7], [14.95, -0.7]], 96)).add('gold', hoop(16.2, 18, 0.3, 96), [0, 1.85, 0]);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; k.add('dark', new THREE.BoxGeometry(4.9, 4.1, 1.5), polar(a, 17.1), [0, -a, 0]); if (i % 2) k.add('dark', can(0.7, 0.9, 1.6, 10).rotateZ(Math.PI / 2), polar(a, 20.2), [0, -a, 0]).add('accent', can(0.5, 0.5, 0.2, 10).rotateZ(Math.PI / 2), polar(a, 21.05), [0, -a, 0]); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; truss(k, polar(a, 3), polar(a, 15), 1.3); }
    return k;
  }), c.tint, 2.6), small = assemble(once('dex-aro', () => {
    const k = kit();
    k.add('dark', hoop(8, 9.6, 1.5, 64)).add('win', turn([[9.65, -0.4], [9.65, 0.4]], 64));
    for (let i = 0; i < 4; i++) strut(k, 'hull', polar(i / 4 * TAU, 3), polar(i / 4 * TAU, 8), 0.28, 8);
    return k;
  }), c.tint, 8.8);
  c.g.add(wheel, small);
  c.core.position.y = 14.4; c.core.scale.setScalar(0.6);
  c.ring.scale.setScalar(2.35); c.ring.position.y = 2.6;
  beacons(c, 'dex', [[3.2, 19.2, 0], [0, -9.4, 0]], 0.4);
  return (t: number) => { wheel.rotation.y = t * 0.16; small.rotation.y = -t * 0.24; };
}

/** Mercado: muelles apilados en una espina, cargados de contenedores */
function bazaar(c: Ctx) {
  const stack = assemble(once('bazar', () => {
    const k = kit();
    truss(k, [0, -9, 0], [0, 21, 0], 2.2, 'hull');
    for (let i = 0; i < 4; i++) {
      const y = -5 + i * 6.4, R = 5 - (i % 2) * 0.7;
      k.add(i % 2 ? 'dark' : 'hull', turn([[0, y - 1.5], [R - 1.2, y - 1.5], [R, y - 0.7], [R, y + 0.9], [R - 0.8, y + 1.5], [0, y + 1.5]], 24)).add('win', turn([[R + 0.05, y - 0.5], [R + 0.05, y + 0.7]], 24)).add('gold', hoop(R - 0.9, R - 0.4, 0.3, 32), [0, y + 1.6, 0]);
      for (let j = 0; j < 5; j++) {
        const a = (j / 5) * TAU + i * 0.6, reach = 8.6 + (j + i) % 2 * 1.2;
        truss(k, polar(a, R, y), polar(a, reach - 1.6, y), 0.8);
        k.add('dark', new THREE.BoxGeometry(5.2, 0.24, 4), polar(a, reach + 0.4, y - 0.75), [0, -a, 0]).add('accent', new THREE.BoxGeometry(0.16, 0.3, 3.2), polar(a, reach + 3.05, y - 0.75), [0, -a, 0]);
        cargo(k, polar(a, reach + 0.4, y - 0.1), -a + Math.PI / 2, 3, 2, 2, i * 7 + j);
      }
    }
    return k;
  }), c.tint);
  c.g.add(stack, assemble(once('bazar-alas', () => { const k = kit(); wings(k, 12, 4.4, 20, 1.6, 4); claw(k, 25, 1.8); strut(k, 'dark', [0, 20, 0], [0, 22.4, 0], 0.7, 8); return k; }), c.tint));
  c.core.position.y = 25; c.core.scale.setScalar(0.65);
  c.ring.scale.setScalar(1.55); c.ring.position.y = -8;
  beacons(c, 'bazar', [[0, -9.6, 0], [14, 20, 0], [-14, 20, 0]]);
  return (t: number) => { stack.rotation.y = t * 0.1; };
}

/** Puerto: plataforma con cuatro muelles, torre de control y cargueros amarrados */
function port(c: Ctx) {
  c.g.add(assemble(once('puerto', () => {
    const k = kit();
    k.add('dark', turn([[0, -4.6], [4, -4.6], [6, -3], [13.4, -1.2], [14, -0.4], [14, 0.6], [13, 1.1], [0, 1.1]], 6)).add('win', turn([[14.06, -0.25], [14.06, 0.45]], 6)).add('hull', turn([[0, 1.1], [9.4, 1.1], [9, 1.7], [0, 1.7]], 6));
    k.add('hull', turn([[3.4, 1.6], [2.5, 3.4], [1.9, 9], [1.9, 10.4], [4, 11.6], [4.3, 13.2], [3, 14.2], [0, 14.2]], 16)).add('win', turn([[2.2, 5.4], [1.96, 9.2]], 16)).add('win', turn([[4.1, 11.8], [4.36, 13.1]], 16)).add('gold', hoop(3.9, 4.6, 0.3, 24), [0, 11.4, 0]);
    claw(k, 17.4, 1.6); strut(k, 'dark', [2.4, 14, 0], [2.4, 21, 0], 0.09);
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU + Math.PI / 4;
      truss(k, polar(a, 12, 0), polar(a, 24, 0), 1.8, 'hull');
      k.add('dark', new THREE.BoxGeometry(13, 0.3, 3.4), polar(a, 19, 1.2), [0, -a, 0]).add('dark', turn([[1.8, -1.2], [2.3, -0.6], [2.3, 1], [1.7, 1.5], [0, 1.5]], 8), polar(a, 25.2)).add('gold', hoop(1.4, 1.8, 0.2, 20), polar(a, 25.2, 1.6));
      for (let j = 0; j < 5; j++) for (const s of [-1, 1]) k.add('lamp', new THREE.BoxGeometry(0.5, 0.1, 0.12), [Math.cos(a) * (14 + j * 2.4) - Math.sin(a) * s * 1.5, 1.4, Math.sin(a) * (14 + j * 2.4) + Math.cos(a) * s * 1.5], [0, -a, 0]);
      cargo(k, polar(a + 0.78, 7.6, 2.2), -a, 3, 2 + i % 2, 1, 90 + i);
    }
    return k;
  }), c.tint));
  const m = stationMats(), model = bomber(), ships = [0, 2].map(i => {
    const a = i / 4 * TAU + Math.PI / 4 + 0.32, s = new THREE.Group();
    for (const [slot, geo] of Object.entries(model)) s.add(new THREE.Mesh(geo, slot === 'hull' ? m.hull : slot === 'gold' ? m.gold : slot === 'team' ? m.c1 : slot === 'glow' || slot === 'engine' ? m.lamp : m.dark));
    s.scale.setScalar(2.3); s.position.set(...polar(a, 21, 3)); s.rotation.y = -a + Math.PI / 2;
    c.g.add(s);
    return s;
  });
  c.core.position.y = 17.4; c.core.scale.setScalar(0.55);
  c.ring.scale.setScalar(2.9); c.ring.position.y = -0.4;
  beacons(c, 'puerto', [[2.4, 21.2, 0], ...[0, 1, 2, 3].map(i => polar(i / 4 * TAU + Math.PI / 4, 27.7, 0.4))]);
  return (t: number) => ships.forEach((s, i) => { s.position.y = 3 + Math.sin(t * 1.1 + i * 2) * 0.35; });
}

/** Observatorio Raven: un gran radiotelescopio sobre horquilla y tres antenas menores unidas por celosías */
function observatory(c: Ctx) {
  const SPOTS = [0, 1, 2].map(i => i / 3 * TAU + 0.6);
  c.g.add(assemble(once('raven', () => {
    const k = kit(0.045);
    k.add('dark', turn([[0, -2.6], [5.4, -2.6], [8.2, -1.6], [8.8, -1], [8.8, 0], [7.8, 0.6], [0, 0.6]], 12)).add('win', turn([[8.86, -0.9], [8.86, -0.15]], 12)).add('hull', turn([[7.2, 0.6], [6.4, 1.3], [4.4, 1.5], [4.2, 2.3], [0, 2.3]], 12)).add('gold', hoop(6.5, 7, 0.24, 48), [0, 1.15, 0]);
    // columna que baja hasta el hangar
    k.add('hull', turn([[2.6, -5.6], [2.6, -4.6], [3.6, -3.6], [3.6, -2.5]], 12)).add('win', turn([[2.66, -5.4], [2.66, -4.7]], 12));
    for (const a of SPOTS) {
      truss(k, polar(a, 8.2, -0.6), polar(a, 13.6, -0.6), 1.3, 'hull');
      k.add('dark', turn([[0, -2.2], [1.4, -1.8], [2, -0.8], [2, 0.1], [1.2, 0.6], [0.8, 1.6], [0, 1.6]], 10), polar(a, 15)).add('win', turn([[2.05, -0.7], [2.05, 0]], 10), polar(a, 15));
    }
    for (let i = 0; i < 6; i++) k.add('hull', new THREE.BoxGeometry(1.8, 0.9, 1.3), polar(i / 6 * TAU, 5.6, 1.7), [0, -i / 6 * TAU, 0]);
    return k;
  }), c.tint));
  const head = new THREE.Group(), tilt = new THREE.Group();
  head.position.y = 2.3;
  head.add(assemble(once('raven-horquilla', () => {
    const k = kit(0.06), side = plate([[0, -2.5], [2.2, -2.2], [7.4, -1], [8, 0], [7.4, 1], [2.2, 2.2], [0, 2.5]], 0.8);
    k.add('dark', turn([[0, 0], [3.8, 0], [3.8, 0.7], [0, 0.7]], 24));
    for (const s of [-1, 1]) k.add('hull', side, [s * 2.9, 0.5, 0], [0, 0, Math.PI / 2]).add('gold', can(0.8, 0.8, 0.5, 20).rotateZ(Math.PI / 2), [s * 3.45, 7.2, 0]);
    return k;
  }), c.tint));
  tilt.position.y = 7.2; tilt.rotation.x = -0.62;
  tilt.add(assemble(once('raven-plato', () => dish(12)), c.tint, 1.4), assemble(once('raven-eje', () => { const k = kit(0.06); k.add('dark', can(1, 1, 5.4, 16).rotateZ(Math.PI / 2)).add('hull', new THREE.BoxGeometry(3.4, 2.4, 2.6)).add('dark', new THREE.BoxGeometry(2.6, 2.6, 2), [0, -2.2, 0]).add('gold', new THREE.BoxGeometry(2.7, 0.2, 2.1), [0, -2.4, 0]); return k; }), c.tint));
  c.core.scale.setScalar(0.42); c.core.position.set(0, 1.4 + 12 * 0.52 + 1.9, 0);
  tilt.add(c.core); head.add(tilt); c.g.add(head);
  const minis = SPOTS.map((a, i) => {
    const m = new THREE.Group(), d = assemble(once('raven-menor', () => dish(4.2)), c.tint);
    d.rotation.x = -0.7; d.position.y = 0.5; m.add(d); m.position.set(...polar(a, 15, 1.7)); m.rotation.y = i * 2; c.g.add(m);
    return m;
  });
  c.ring.scale.setScalar(1.85); c.ring.position.y = -0.6;
  beacons(c, 'raven', SPOTS.map(a => polar(a, 17.3, -0.3)), 0.22);
  return (t: number) => { head.rotation.y = t * 0.07; minis.forEach((m, i) => { m.rotation.y = t * 0.12 + i * 2; }); };
}

/** Frontera: fortaleza orbital con seis baluartes artillados; el cristal, las franjas y el escudo llevan el color del dueño */
function fortress(c: Ctx) {
  c.g.add(assemble(once('fortaleza', () => {
    const k = kit(0.055);
    k.add('dark', turn([[0, -6.4], [2, -6], [3.4, -4.4], [8.6, -2.2], [11.4, -0.4], [11.4, 1.2], [10.2, 2], [0, 2]], 6)).add('win', turn([[11.46, -0.2], [11.46, 0.9]], 6));
    k.add('hull', turn([[7, 2], [6.4, 4.2], [4.6, 5], [4.6, 6.4], [3.6, 7], [0, 7]], 6)).add('win', turn([[6.95, 2.5], [6.5, 4]], 6)).add('accent', turn([[4.66, 5.4], [4.66, 6]], 6));
    for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) / 6 * TAU, r: V3 = [0, -a, 0];
      k.add('hull', plate([[8.5, -3.4], [14.6, -2.3], [18.4, -0.5], [18.4, 0.5], [14.6, 2.3], [8.5, 3.4]], 1.7, 0.3), [0, 0.4, 0], r).add('dark', plate([[9, -2.2], [14.4, -1.4], [16.4, 0], [14.4, 1.4], [9, 2.2]], 2.6, 0.2), [0, 0.4, 0], r);
      k.add('accent', plate([[15.2, -0.22], [18.1, -0.16], [18.1, 0.16], [15.2, 0.22]], 2.3, 0.02), [0, 0.4, 0], r);
      // torreta doble que apunta hacia fuera
      k.add('dark', turn([[1.7, 0], [1.7, 0.5], [1.3, 1.3], [0.7, 1.6], [0, 1.6]], 12), polar(a, 12.4, 1.8));
      for (const s of [-0.45, 0.45]) k.add('hull', can(0.16, 0.22, 4, 8).rotateZ(-Math.PI / 2), [Math.cos(a) * 14.6 - Math.sin(a) * s, 2.7, Math.sin(a) * 14.6 + Math.cos(a) * s], r);
      k.add('hull', hoop(13.4, 14.4, 1.9, 6, i / 6 * TAU + 0.18, TAU / 6 - 0.36), [0, 0.3, 0]).add('gold', hoop(13.7, 14.1, 0.2, 6, i / 6 * TAU + 0.2, TAU / 6 - 0.4), [0, 1.35, 0]);
      // brazos que rodean el cristal
      if (i % 2) k.add('hull', plate([[0, -0.6], [1.6, -0.5], [5.2, -0.16], [5.2, 0.16], [1.6, 0.5], [0, 0.6]], 0.7), polar(a, 3.6, 6.6), [0, -a, Math.PI / 2 - 0.12]);
    }
    return k;
  }), c.tint));
  c.core.geometry.dispose();
  c.core.geometry = new THREE.OctahedronGeometry(2.5).scale(1, 1.6, 1);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(20.5, 48, 32), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: c.tint.color }, uT: { value: 0 } },
    vertexShader: 'varying vec3 vN, vV, vP; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); vP = position / 20.5; gl_Position = projectionMatrix * m; }',
    // solo se ve el contorno, y una onda que lo recorre
    fragmentShader: `varying vec3 vN, vV, vP; uniform vec3 uC; uniform float uT;
      void main() { float f = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))), 3.2); float w = smoothstep(0.93, 1.0, sin(vP.y * 5.0 - uT * 0.9)); gl_FragColor = vec4(uC * (f * 0.38 + w * 0.05), 1.0); }`,
  }));
  c.g.add(shield);
  c.ring.scale.setScalar(2.2); c.ring.position.y = 0.3;
  beacons(c, 'fortaleza', [0, 1, 2, 3, 4, 5].map(i => polar((i + 0.5) / 6 * TAU, 18.9, 0.4)), 0.26);
  return (t: number) => { c.core.rotation.y = t * 0.6; c.core.position.y = 11.6 + Math.sin(t * 1.3) * 0.4; shield.material.uniforms.uT.value = t; };
}

/** nodos de información: la forma depende de la galaxia */
function satellite(galaxy: string, c: Ctx) {
  const body = (id: string, make: (k: Kit<Slot>) => void) => c.g.add(assemble(once(id, () => { const k = kit(0.08); make(k); return k; }), c.tint));
  const part = (id: string, y: number, make: (k: Kit<Slot>) => void) => { const p = assemble(once(id, () => { const k = kit(0.08); make(k); return k; }), c.tint, y); c.g.add(p); return p; };
  switch (galaxy) {
    case 'nucleo': { // nodo validador: torre de módulos iguales, uno por ledger, con radiadores
      body('validador', k => {
        k.add('dark', turn([[0, -4], [1, -4], [1.8, -2.6], [3.2, -1.8], [3.2, -1.2], [0, -1.2]], 6)).add('dark', can(1.7, 1.7, 13, 6), [0, 4.8, 0]);
        for (let i = 0; i < 4; i++) { const y = i * 3.1; k.add('hull', turn([[2.3, y - 1.15], [3, y - 0.75], [3, y + 0.75], [2.3, y + 1.15]], 6)).add('win', turn([[3.05, y - 0.45], [3.05, y + 0.45]], 6)).add('accent', can(2, 2, 0.3, 6), [0, y + 1.5, 0]); }
        for (let i = 0; i < 3; i++) { const a = (i + 0.5) / 3 * TAU; k.add('dark', new THREE.BoxGeometry(2.2, 9.4, 0.16), polar(a, 4.3, 4.6), [0, -a, 0]).add('gold', new THREE.BoxGeometry(0.14, 9.6, 0.26), polar(a, 5.45, 4.6), [0, -a, 0]); strut(k, 'dark', polar(a, 2, 11), polar(a, 2, 15.5), 0.06); }
        claw(k, 14, 1.35);
      });
      const orbit = part('validador-sonda', 5, k => { k.add('hull', turn([[0, -0.7], [0.6, -0.5], [0.6, 0.5], [0, 0.7]], 8), [9, 0, 0]); for (const s of [-1, 1]) k.add('solar', new THREE.BoxGeometry(0.06, 0.9, 1.8), [9, 0, s * 1.7]); });
      c.core.position.y = 14; c.core.scale.setScalar(0.5);
      return (t: number) => { orbit.rotation.y = t * 0.5; };
    }
    case 'wallets': { // bóveda: tambor blindado con puerta y volante
      body('boveda', k => {
        const drum = (pts: [number, number][], seg = 32) => turn(pts, seg).rotateX(Math.PI / 2);
        k.add('hull', drum([[0, -4], [4, -4], [5.2, -3], [5.2, 2.4], [4.6, 3], [0, 3]]), [0, 4, 0]).add('win', drum([[5.26, -2.4], [5.26, -1.4]]), [0, 4, 0]).add('gold', drum([[5.2, -0.6], [5.45, -0.4], [5.45, 0.4], [5.2, 0.6]]), [0, 4, 0]);
        k.add('dark', drum([[0, 3], [4, 3], [4, 3.7], [3.5, 4.1], [0, 4.1]]), [0, 4, 0]).add('accent', new THREE.TorusGeometry(4.25, 0.1, 6, 48), [0, 4, 3.2]);
        for (let i = 0; i < 8; i++) k.add('gold', can(0.3, 0.3, 0.5, 10).rotateX(Math.PI / 2), [Math.cos(i / 8 * TAU) * 3.2, 4 + Math.sin(i / 8 * TAU) * 3.2, 4.1]);
        for (const s of [-1, 1]) k.add('dark', new THREE.BoxGeometry(1, 2.4, 5), [s * 5.4, 4, -0.6]);
        wings(k, 6, 2.8, 4, 6, 2); claw(k, 11.6, 1.3); strut(k, 'dark', [0, 9, 0], [0, 10, 0], 0.5, 8);
      });
      const wheel = part('boveda-volante', 4, k => { k.add('gold', new THREE.TorusGeometry(1.7, 0.16, 8, 32), [0, 0, 4.9]); for (let i = 0; i < 3; i++) k.add('hull', new THREE.BoxGeometry(3.5, 0.22, 0.22), [0, 0, 4.9], [0, 0, i / 3 * Math.PI]); k.add('hull', can(0.45, 0.45, 1.2, 12).rotateX(Math.PI / 2), [0, 0, 4.6]); });
      c.core.position.y = 11.6; c.core.scale.setScalar(0.48);
      return (t: number) => { wheel.rotation.z = Math.sin(t * 0.4) * 2.4; };
    }
    case 'defi': { // reactor: energía contenida en tres aros de cardán
      body('reactor', k => {
        k.add('dark', turn([[0, -4.4], [1.2, -4], [2, -2.6], [5, -1.6], [5.4, -0.8], [4.6, -0.2], [2.4, 0], [1.2, 1.2], [1, 2.6], [0, 2.6]], 24)).add('win', turn([[5, -1.55], [5.42, -0.85]], 24));
        for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; k.add('hull', new THREE.BoxGeometry(1.6, 1.4, 1.4), polar(a, 4.4, 0.2), [0, -a, 0]).add('accent', new THREE.BoxGeometry(0.2, 0.7, 0.9), polar(a, 5.25, 0.2), [0, -a, 0]); }
      });
      const rings = [4.4, 5.9, 7.4].map((r, i) => part(`reactor-${i}`, 7.4, k => { k.add(i === 1 ? 'gold' : 'hull', hoop(r, r + 0.62, 0.9, 64)); for (let j = 0; j < 4; j++) k.add('dark', new THREE.BoxGeometry(1, 1.5, 1.7), polar(j / 4 * TAU, r + 0.3), [0, -j / 4 * TAU, 0]); }));
      c.core.position.y = 7.4;
      return (t: number) => rings.forEach((r, i) => r.rotation.set(i * 1.1 + (i === 0 ? t * 0.5 : 0), i === 1 ? t * 0.4 : 0, i * 0.7 + (i === 2 ? t * 0.35 : 0)));
    }
    case 'soroban': { // forja: horno abierto, lingotes al rojo y una grúa que gira
      body('forja', k => {
        k.add('dark', turn([[0, -3.6], [2.6, -3.4], [6.4, -1.4], [7.2, -0.8], [7.2, 0.2], [6.6, 0.7], [0, 0.7]], 6)).add('win', turn([[7.26, -0.65], [7.26, 0.05]], 6));
        k.add('hull', turn([[3.8, 0.7], [3.4, 2.6], [2.5, 4.2], [2.8, 5.2], [3.2, 5.6], [2.7, 5.8], [2.2, 5.1], [0, 4.8]], 12)).add('gold', hoop(3.1, 3.4, 0.3, 24), [0, 5.6, 0]);
        for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; k.add('accent', new THREE.BoxGeometry(0.2, 1.5, 0.5), polar(a, 3.45, 2.1), [0, -a, 0.2]).add('dark', new THREE.BoxGeometry(1.5, 0.5, 0.9), polar(a, 5.7, 0.9), [0, -a, 0]).add('accent', new THREE.BoxGeometry(1, 0.24, 0.5), polar(a, 5.7, 1.25), [0, -a, 0]); }
      });
      const crane = part('forja-grua', 0.7, k => { k.add('dark', new THREE.BoxGeometry(1.8, 1, 1.8), [6, 0.4, 0]); truss(k, [6, 0.8, 0], [6, 11, 0], 0.9, 'gold'); truss(k, [7.6, 11, 0], [-2.2, 11, 0], 0.9, 'gold'); k.add('dark', new THREE.BoxGeometry(1.6, 1.4, 1.4), [7.8, 11, 0]).add('dark', new THREE.BoxGeometry(0.9, 0.5, 0.9), [-1.4, 10.4, 0]).add('hull', new THREE.BoxGeometry(1.5, 0.8, 1.1), [-1.4, 8, 0]); strut(k, 'dark', [-1.4, 10.4, 0], [-1.4, 8.3, 0], 0.05); });
      c.core.position.y = 5.6; c.core.scale.setScalar(0.72);
      return (t: number) => { crane.rotation.y = t * 0.22; };
    }
    default: { // satélite de comunicaciones
      body('comsat', k => {
        k.add('hull', turn([[0, -3.2], [1.9, -3.2], [2.5, -2.4], [2.5, 2.4], [1.9, 3.2], [0, 3.2]], 8), [0, 4, 0]).add('gold', turn([[2.56, -1.9], [2.56, -0.4]], 8), [0, 4, 0]).add('win', turn([[2.55, 0.5], [2.55, 1.7]], 8), [0, 4, 0]).add('dark', turn([[0.9, -1.2], [1.4, 0], [0.8, 0.5]], 16), [0, 0.4, 0]).add('accent', hoop(2.3, 2.75, 0.24, 8), [0, 4.1, 0]);
        wings(k, 9, 3.2, 4, 2.6, 3); claw(k, 9.6, 1.1); strut(k, 'dark', [1.2, 7, 0.8], [1.2, 13, 0.8], 0.06); strut(k, 'dark', [0, 4, 2], [0, 4, 4], 0.3, 8);
      });
      const d = assemble(once('comsat-plato', () => dish(2.6)), c.tint); d.position.set(0, 4, 4); d.rotation.x = 1.1; c.g.add(d);
      c.core.position.y = 9.6; c.core.scale.setScalar(0.4);
      return () => {};
    }
  }
}

export function buildStructure(n: WorldNode, color: string): Structure {
  const col = new THREE.Color(color), service = n.kind !== 'info', g = new THREE.Group();
  const tint = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.1 });
  // el centro mira de frente y brilla más; el borde se apaga, y así se lee como una esfera de energía y no como un disco
  tint.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= mix(0.3, 1.5, pow(clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.0)); diffuseColor.rgb *= 0.55;'); };
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6, 3), tint);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(10, service ? 0.07 : 0.09, 8, 96), new THREE.MeshBasicMaterial({ color: service ? new THREE.Color('#d9b32a') : col, transparent: true, opacity: 0.55 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 4;
  g.add(core, ring);
  const c: Ctx = { g, core, ring, tint, beacons: [] };
  const move = n.kind === 'dex' ? exchange(c) : n.kind === 'market' ? bazaar(c) : n.kind === 'trade' ? port(c) : n.kind === 'atlas' ? observatory(c) : n.kind === 'frontier' ? fortress(c) : satellite(n.galaxy, c);
  const [x, z] = nodeWorldPos(n), phase = (Math.abs(x * 7 + z * 13) % 10) / 10;
  g.position.set(x, nodeY(n), z);
  // el Observatorio es el centro del mapa y se reconoce desde lejos
  g.scale.setScalar(n.kind === 'atlas' ? 3.1 : service ? 1.4 : 1.25);
  if (!service) g.rotation.y = phase * TAU;
  return { obj: g, core, ring, tick: t => { move(t); const on = (t * 0.7 + phase) % 1 < 0.5; for (const b of c.beacons) b.visible = on; } };
}

/** socios: estaciones pequeñas en forma de diamante, dibujadas por instancias. Miden 1 de radio */
export function partnerMeshes(count: number): THREE.InstancedMesh[] {
  const k = kit(0.32);
  k.add('hull', turn([[0, -1.7], [0.16, -1.5], [0.86, -0.22], [0.86, 0.22], [0.16, 1.5], [0, 1.7]], 6)).add('win', turn([[0.875, -0.17], [0.875, 0.17]], 6)).add('dark', hoop(1.16, 1.34, 0.2, 40)).add('gold', hoop(1.35, 1.4, 0.08, 40));
  for (let i = 0; i < 3; i++) { const a = (i + 0.5) / 3 * TAU; strut(k, 'dark', polar(a, 0.8), polar(a, 1.2), 0.05); k.add('solar', new THREE.BoxGeometry(1.1, 0.03, 0.6), polar(a, 2), [0, -a, 0]).add('hull', new THREE.BoxGeometry(1.16, 0.05, 0.05), polar(a, 2), [0, -a, 0]); }
  k.add('lamp', ball(0.06, 8, 6), [0, 1.74, 0]);
  const m = stationMats();
  return (Object.entries(k.build()) as [Exclude<Slot, 'accent'>, THREE.BufferGeometry][]).map(([slot, geo]) => new THREE.InstancedMesh(geo, m[slot], count));
}

/** puerta de salto: aro blindado con abrazaderas y un remolino de luz dentro */
export function jumpGate(color: THREE.Color): { obj: THREE.Group; tick(t: number): void } {
  const g = new THREE.Group(), tint = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.15) });
  const frame = assemble(once('puerta', () => {
    const k = kit(0.06), up = (geo: THREE.BufferGeometry) => geo.rotateX(Math.PI / 2);
    k.add('dark', up(hoop(12, 14.2, 2.6, 80))).add('accent', up(turn([[11.94, 0.35], [11.94, -0.35]], 80))).add('win', up(turn([[14.26, -0.5], [14.26, 0.5]], 80)));
    const clamp = up(plate([[11.2, -1.5], [15.4, -2.3], [16.2, -1.3], [16.2, 1.3], [15.4, 2.3], [11.2, 1.5]], 3.6, 0.25));
    for (let i = 0; i < 8; i++) k.add('hull', clamp, [0, 0, 0], [0, 0, i / 8 * TAU]);
    return k;
  }), tint, 15);
  const portal = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: color }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy / 12.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform vec3 uC; uniform float uT;
      void main() { float r = min(1.0, length(vP)), a = atan(vP.y, vP.x + 1e-5); float s = 0.5 + 0.5 * sin(a * 3.0 + (1.0 - r) * 9.0 - uT * 1.6), q = 0.5 + 0.5 * sin(a * 7.0 - r * 14.0 + uT * 1.1);
        gl_FragColor = vec4(uC * ((s * 0.3 + q * 0.12) * smoothstep(0.05, 0.9, r) + smoothstep(0.75, 1.0, r) * 0.35), 1.0); }`,
  }));
  portal.position.y = 15;
  g.add(frame, portal);
  return { obj: g, tick: t => { portal.material.uniforms.uT.value = t; } };
}

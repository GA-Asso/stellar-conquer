// Los centros de los mundos sin taller: cada uno cuenta con una máquina propia lo que hace su proyecto y cobra vida torre a torre.
// Todo es diseño nuestro; el logo de cada proyecto solo aparece, sin tocar, en el letrero de la entrada (`sign.ts`).
import * as THREE from 'three';
import type { Effects } from '../conquest/fx';
import type { BlendCoin } from '../world/blendCoins';
import { buildCoins } from './coins';
import type { Extra, ExtraContext } from './extras';
import { buildKit, glows } from './kit';
import { buildStream } from './stream';

const WHITE = '#ffffff', at3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Tick = (t: number, dt: number, fx: Effects) => void;
interface Stage { group: THREE.Group; kit: ReturnType<typeof buildKit>; base: number; paint(color: string, o?: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial; stone: THREE.Material; metal: THREE.Material; /** torres encendidas, de 0 a 1; sube poco a poco */ now(): number; /** segundos de fiesta que quedan al completar el mundo */ party(): number; /** ya se completó: lo que se abrió se queda abierto */ open(): number }

/** lo común: suelo, materiales, ritmo y fiesta. `make` pone la máquina y devuelve su reloj */
function monument({ floor }: ExtraContext, look: { stone: string; metal: string; wall: number }, make: (s: Stage) => Tick): Extra {
  const group = new THREE.Group(), clock = { value: 0 }, stone = new THREE.MeshStandardMaterial({ color: look.stone, roughness: 0.8, flatShading: true }), metal = new THREE.MeshStandardMaterial({ color: look.metal, roughness: 0.28, metalness: 0.7 });
  let want = 0, k = 0, party = 0, done = false, open = 0;
  const kit = buildKit(group, floor, clock, stone, metal);
  const run = make({ group, kit, stone, metal, base: floor(0, 0) + 1.6, now: () => k, party: () => party, open: () => open, paint: (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.15, ...o }) });
  return { group, pois: [], wall: look.wall, power(x) { want = x; if (!x) done = false; }, solved() { party = 7; done = true; },
    tick(t, dt, _me, fx) { clock.value = t; k += (want - k) * Math.min(1, dt * 2); open += ((done ? 1 : 0) - open) * Math.min(1, dt * 1.6); party = Math.max(0, party - dt); kit.tick(dt); run(t, dt, fx); } };
}
/** marca un ritmo: cierto una vez cada `every` segundos */
const beat = () => { let left = 0; return (dt: number, every: number) => (left -= dt) < 0 ? (left = every, true) : false; };
/** un billete de papel, sin moneda ni país */
const NOTE = new THREE.BoxGeometry(1.7, 0.07, 0.85);

/** Varial: la llave baja a su cerradura de hielo, rodeada por las doce palabras de recuperación */
export const buildKeys = (c: ExtraContext) => monument(c, { stone: '#7fa6c8', metal: '#dff2ff', wall: 7.6 }, ({ group, kit: { add, burst }, base, stone, metal, paint, now, party, open }) => {
  const ice = paint('#a9e4ff', { roughness: 0.08, transparent: true, opacity: 0.55, depthWrite: false, emissive: '#3aa8ff', emissiveIntensity: 0.25, envMapIntensity: 2.6 }), gold = paint('#ffd76a', { roughness: 0.22, metalness: 0.85, emissive: '#a86a10', emissiveIntensity: 0.25 }), dark = paint('#17304e', { roughness: 0.5 });
  add(group, new THREE.CylinderGeometry(6, 6.8, 1, 10), stone, 0, base + 0.4);
  const lock = new THREE.Group(); lock.position.y = base + 0.9; group.add(lock); add(lock, new THREE.CylinderGeometry(2.6, 3.1, 4.4, 12), metal, 0, 2.2); add(lock, new THREE.CylinderGeometry(1.5, 1.5, 0.12, 32), dark, 0, 4.42);
  // seis pétalos de hielo guardan la cerradura y se abren al final
  const petals = Array.from({ length: 6 }, (_, i) => { const g = new THREE.Group(), a = i / 6 * Math.PI * 2; g.rotation.y = -a; const hinge = new THREE.Group(); hinge.position.set(4.2, 0, 0); g.add(hinge); lock.add(g); const m = add(hinge, new THREE.ConeGeometry(1.7, 7.6, 5).translate(0, 3.8, 0), ice); m.scale.z = 0.5; m.castShadow = false; m.renderOrder = 2; return hinge; });
  const key = new THREE.Group(); key.scale.setScalar(0.76); group.add(key); add(key, new THREE.CylinderGeometry(0.62, 0.62, 9.4, 20), gold, 0, 4.7); add(key, new THREE.TorusGeometry(2.3, 0.6, 14, 48), gold, 0, 11.6); add(key, new THREE.TorusGeometry(1.2, 0.16, 10, 40), glows('#6fe0ff', 1.3), 0, 11.6).castShadow = false; for (const h of [8.4, 9.1]) add(key, new THREE.TorusGeometry(0.75, 0.2, 10, 28), gold, 0, h).rotation.x = Math.PI / 2;
  const teeth = [0.7, 1.9, 3.1, 4.3].map((h, i) => { const m = paint('#ffd76a', { roughness: 0.25, metalness: 0.7, emissive: '#4fe0ff', emissiveIntensity: 0 }); add(key, new THREE.BoxGeometry(1.5 + (i % 2) * 0.6, 0.62, 0.55), m, 1.1 + (i % 2) * 0.3, h); return m; });
  const words = Array.from({ length: 12 }, (_, i) => { const m = add(group, new THREE.BoxGeometry(2.1, 1.15, 0.24), paint('#e9f7ff', { roughness: 0.3, emissive: '#4fc8ff', emissiveIntensity: 0.15 }), 0, 0); add(m, new THREE.BoxGeometry(0.9 + (i * 5 % 4) * 0.22, 0.17, 0.3), glows('#2f8fe0', 1), 0, 0).castShadow = false; return m; });
  let was = 0;
  return (t, _dt, fx) => {
    const k = now(), o = open(); key.position.y = base + 6.4 - k * 0.6 - o * 3.6 + Math.sin(t * 1.1) * 0.25 * (1 - o); key.rotation.y = o > 0.5 ? (o - 0.5) * Math.PI * 2 : Math.sin(t * 0.5) * 0.5 * (1 - o);
    teeth.forEach((m, i) => { m.emissiveIntensity = Math.max(0, Math.min(1, k * 4 - i)) * (1 + Math.sin(t * 3 + i) * 0.2); });
    for (const p of petals) p.rotation.z = -0.02 - o * 0.95 - k * 0.12;
    words.forEach((m, i) => { const a = i / 12 * Math.PI * 2 + t * 0.16; m.position.set(Math.cos(a) * 9.2, base + 8 + Math.sin(a * 3 + t) * 0.8, Math.sin(a) * 9.4); m.rotation.y = Math.PI / 2 - a; });
    if (party() > 0 && was <= 0) burst(fx, at3(0, base + 7, 0), '#8fe6ff', 50); was = party();
  };
});

/** MoneyGram: una ventanilla donde los billetes entran por un lado y salen dólares digitales por el otro, bajo un globo con envíos */
export const buildCounter = (c: ExtraContext) => monument(c, { stone: '#d9c3a0', metal: '#fff4ea', wall: 8 }, ({ group, kit: { add, burst }, base, stone, metal, paint, now, party }) => {
  const red = paint('#e8372c'), cream = paint('#fff6ea'), inside = paint('#ffd9a0', { emissive: '#ffb45a', emissiveIntensity: 0.9 });
  add(group, new THREE.BoxGeometry(12.6, 0.8, 8), stone, 0, base + 0.4); add(group, new THREE.BoxGeometry(10.4, 3, 5.4), red, 0, base + 2.3); add(group, new THREE.BoxGeometry(11.4, 0.4, 6.6), metal, 0, base + 3.9);
  add(group, new THREE.BoxGeometry(10, 4.6, 0.3), inside, 0, base + 6.3, -1.9).castShadow = false; for (const s of [-1, 1]) { add(group, new THREE.BoxGeometry(0.7, 5, 5), cream, s * 4.9, base + 6.4); add(group, new THREE.CylinderGeometry(1.15, 1.15, 2.6, 24, 1, true), metal, s * 6.4, base + 5.2).rotation.z = Math.PI / 2; }
  // toldo a rayas
  for (let i = 0; i < 9; i++) { const m = add(group, new THREE.BoxGeometry(1.32, 0.22, 4.6), i % 2 ? cream : red, (i - 4) * 1.32, base + 8.9, 1.6); m.rotation.x = 0.36; const lip = add(group, new THREE.CylinderGeometry(0.66, 0.66, 0.22, 20, 1, false, 0, Math.PI), i % 2 ? cream : red, (i - 4) * 1.32, base + 8.06, 3.76); lip.rotation.set(Math.PI / 2, Math.PI / 2, 0); }
  add(group, new THREE.BoxGeometry(12, 0.5, 6), cream, 0, base + 9.8, -0.6);
  // el globo y tres rutas de envío
  const globe = new THREE.Group(); globe.position.y = base + 14.6; globe.rotation.z = 0.35; group.add(globe); const ball = new THREE.Group(); globe.add(ball); add(ball, new THREE.SphereGeometry(3.5, 40, 28), paint('#2f8fb8', { roughness: 0.3, emissive: '#0f5a80', emissiveIntensity: 0.35 }));
  for (let i = 0; i < 6; i++) add(ball, new THREE.TorusGeometry(3.53, 0.045, 6, 64), cream).rotation.y = i / 6 * Math.PI; for (const h of [-0.5, 0, 0.5]) { const m = add(ball, new THREE.TorusGeometry(3.53 * Math.cos(h * 1.3), 0.045, 6, 64), cream, 0, 3.53 * Math.sin(h * 1.3)); m.rotation.x = Math.PI / 2; }
  const pin = (la: number, lo: number, r = 3.5) => at3(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), r * Math.cos(la) * Math.sin(lo));
  const sends = [[0.6, 0.2, 0.1, 1.5], [-0.3, 2.2, 0.7, 3.4], [0.2, 4.1, -0.5, 5.4], [0.8, 5, -0.2, 0.4]].map(([a, b, x, y]) => { const p = pin(a, b), q = pin(x, y), mid = p.clone().add(q).setLength(5.6), curve = new THREE.QuadraticBezierCurve3(p, mid, q); for (const e of [p, q]) add(ball, new THREE.SphereGeometry(0.24, 12, 10), glows('#ff6a5a', 1.4), e.x, e.y, e.z); add(ball, new THREE.TubeGeometry(curve, 24, 0.05, 6), glows('#ff9a8a', 1.1)).castShadow = false; const dot = add(ball, new THREE.SphereGeometry(0.2, 10, 8), glows('#fff0c0', 1.8)); return { curve, dot }; });
  const notes = buildStream(NOTE, 24, true, paint('#7fc98a', { emissive: '#3f8f50', emissiveIntensity: 0.35 })); group.add(notes.mesh); const { cash, tick } = buildCoins<BlendCoin>(group, ['USDC']), step = beat();
  return (t, dt, fx) => {
    const k = now(), busy = party() > 0; ball.rotation.y = t * 0.22; notes.tick(dt); tick(dt);
    sends.forEach(({ curve, dot }, i) => { const live = k * 4 > i + 0.5 || busy; dot.visible = live; if (live) curve.getPoint((t * 0.32 + i * 0.27) % 1, dot.position); });
    if (step(dt, busy ? 0.16 : 1.5 - k * 0.9)) { const y = base + 5.2; notes.send(at3(-12.5, y - 1.5, 1.5), at3(-6.6, y, 0), WHITE, { n: 1, lift: 2.6, span: 1.3 }); cash.USDC.send(at3(6.6, y, 0), at3(12.5, y - 1.8, 1.5), WHITE, { n: 1, lift: 2.6, span: 1.3, wait: 1.5, size: 1.1 }); }
    if (busy && step(dt, 0.4)) burst(fx, at3(0, base + 14, 0), '#ff8a7a', 8);
  };
});

/** USDC: por cada dólar que entra en la reserva de vidrio, una moneda salta de la fuente */
export const buildMint = (c: ExtraContext) => monument(c, { stone: '#8fb0c0', metal: '#eaf6ff', wall: 9.2 }, ({ group, kit: { add, burst }, base, stone, metal, paint, now, party }) => {
  const blue = paint('#2775ca', { roughness: 0.25, metalness: 0.3, emissive: '#174f9a', emissiveIntensity: 0.35 }), glass = paint('#d8efff', { roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 3 });
  add(group, new THREE.LatheGeometry(([[8.4, 0], [8.7, 1.5], [8, 1.8], [7.5, 1.3], [7.2, 0.4], [0, 0.4]] as const).map(([r, h]) => new THREE.Vector2(r, h)), 56), blue, 0, base);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(7.5, 48), new THREE.MeshStandardMaterial({ color: '#4fc0ff', roughness: 0.08, metalness: 0.1, emissive: '#1f7fd0', emissiveIntensity: 0.5 })); pool.rotation.x = -Math.PI / 2; pool.position.y = base + 1.15; group.add(pool);
  // la reserva: fajos de billetes que se apilan torre a torre
  const H = 8.6, bank = add(group, new THREE.CylinderGeometry(3.1, 3.1, H, 40, 1, true), glass, 0, base + 1.4 + H / 2); bank.renderOrder = 2; bank.castShadow = false; for (const h of [0, 1]) add(group, new THREE.TorusGeometry(3.1, 0.24, 10, 48), metal, 0, base + 1.4 + h * H).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(group, new THREE.CylinderGeometry(0.13, 0.13, H, 8), metal, Math.cos(a) * 3.15, base + 1.4 + H / 2, Math.sin(a) * 3.15); }
  const paper = paint('#8fd6a0', { roughness: 0.7, emissive: '#2f7f4a', emissiveIntensity: 0.25 }), band = paint('#fff7e0'), ROWS = 12;
  const stacks = Array.from({ length: ROWS * 3 }, (_, i) => { const row = Math.floor(i / 3), g = new THREE.Group(), a = i % 3 / 3 * Math.PI * 2 + row * 0.5; g.position.set(Math.cos(a) * 1.35, base + 1.8 + row * 0.66, Math.sin(a) * 1.35); g.rotation.y = -a + 0.3; add(g, new THREE.BoxGeometry(2.1, 0.58, 1.15), paper); add(g, new THREE.BoxGeometry(0.5, 0.61, 1.18), band); group.add(g); return g; });
  add(group, new THREE.LatheGeometry(([[0.6, 0], [0.9, 1.2], [3.6, 2.2], [3.8, 2.7], [3.3, 2.6], [0, 1.9]] as const).map(([r, h]) => new THREE.Vector2(r, h)), 48), blue, 0, base + 1.4 + H);
  const { metal: face, cash, tick } = buildCoins<BlendCoin>(group, ['USDC']), big = add(group, new THREE.CylinderGeometry(2.4, 2.4, 0.5, 56), face.USDC, 0, base + 16.4); big.rotation.x = Math.PI / 2;
  const spin = new THREE.Group(); spin.position.copy(big.position); big.position.set(0, 0, 0); group.add(spin); spin.add(big); const notes = buildStream(NOTE, 12, true, paper); group.add(notes.mesh); const step = beat(); let n = 0;
  return (t, dt, fx) => {
    const k = now(), busy = party() > 0, top = base + 1.4 + H + 2.6; spin.rotation.y = t * 0.8; spin.position.y = base + 16.4 + Math.sin(t * 1.2) * 0.25; notes.tick(dt); tick(dt);
    stacks.forEach((g, i) => { const s = Math.max(0, Math.min(1, (0.22 + k * 0.78) * stacks.length - i)); g.visible = s > 0.01; g.scale.setScalar(Math.max(0.01, s)); });
    // uno entra, uno nace
    if (step(dt, busy ? 0.09 : 0.8 - k * 0.5)) { const a = n++ * 2.4, x = Math.cos(a), z = Math.sin(a); if (!busy) notes.send(at3(-x * 10.5, base + 3, -z * 10.5), at3(-x * 2, base + 9.6, -z * 2), WHITE, { n: 1, lift: 3, span: 1.2, size: 0.8 }); cash.USDC.send(at3(x * 0.6, top, z * 0.6), at3(x * 6, base + 1.2, z * 6), WHITE, { n: 1, lift: 3.4, span: 1.5, size: busy ? 1.4 : 1.1, wait: busy ? 0 : 0.9 }); }
    if (busy && Math.random() < dt * 3) burst(fx, at3(0, top, 0), '#6fc0ff', 8);
  };
});

/** una hoja de bono sin fin: orlas, sello y renglones, dibujados aquí */
function bondSheet() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d')!; x.fillStyle = '#fff3d6'; x.fillRect(0, 0, 256, 512);
  for (const y of [0, 256]) { x.strokeStyle = '#c24d7f'; x.lineWidth = 7; x.strokeRect(16, y + 14, 224, 228); x.lineWidth = 2; x.strokeRect(27, y + 25, 202, 206); x.fillStyle = '#d98a3a'; for (let i = 0; i < 4; i++) x.fillRect(46, y + 128 + i * 20, 150 - (i % 2) * 40, 7); x.strokeStyle = '#2f8f86'; for (let i = 0; i < 12; i++) { x.beginPath(); x.ellipse(128, y + 78, 44, 15, i / 12 * Math.PI, 0, 7); x.stroke(); } x.fillStyle = '#e0559a'; x.beginPath(); x.arc(200, y + 205, 15, 0, 7); x.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8; return map;
}
/** Etherfuse: una imprenta por la que pasa el bono de papel y de la que saltan sus versiones digitales */
export const buildPress = (c: ExtraContext) => monument(c, { stone: '#8a4a34', metal: '#ffdca0', wall: 8.4 }, ({ group, kit: { add, burst }, base, stone, metal, paint, now, party }) => {
  const iron = paint('#3c2a3a', { roughness: 0.4, metalness: 0.6 }), brass = paint('#f2b04a', { roughness: 0.25, metalness: 0.8, emissive: '#7a4a10', emissiveIntensity: 0.3 });
  add(group, new THREE.BoxGeometry(13, 1, 9.4), stone, 0, base + 0.5); for (const s of [-1, 1]) { add(group, new THREE.BoxGeometry(1, 11, 3.4), iron, s * 5, base + 6); add(group, new THREE.BoxGeometry(1.3, 0.8, 5.4), brass, s * 5, base + 1.3); } add(group, new THREE.BoxGeometry(11.4, 1.3, 3.8), iron, 0, base + 11.9); add(group, new THREE.BoxGeometry(11.8, 0.25, 4.1), brass, 0, base + 11.2);
  const rolls = ([[8.6, 0, 1.75], [5, 0, 1.75], [2.3, 3.1, 0.7], [10.2, -2.7, 0.7]] as const).map(([y, z, r]) => { const g = new THREE.Group(); g.position.set(0, base + y, z); group.add(g); add(g, new THREE.CylinderGeometry(r, r, 8.6, 36), r > 1 ? metal : brass).rotation.z = Math.PI / 2; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(g, new THREE.BoxGeometry(8.4, 0.1, 0.1), brass, 0, Math.cos(a) * r, Math.sin(a) * r); } return { g, r }; });
  const wheel = add(group, new THREE.TorusGeometry(2.3, 0.28, 10, 40), brass, 6.4, base + 7); wheel.rotation.y = Math.PI / 2; for (let i = 0; i < 3; i++) add(wheel, new THREE.BoxGeometry(4.5, 0.24, 0.24), brass).rotation.z = i / 3 * Math.PI;
  // el papel baja, pasa entre los rodillos y sale hacia quien llega
  const map = bondSheet(), path = new THREE.CatmullRomCurve3([at3(0, 14.6, -5.4), at3(0, 11.2, -3), at3(0, 8.4, -1.2), at3(0, 6.8, 0), at3(0, 4.6, 1.8), at3(0, 3.1, 3.4), at3(0, 2.7, 6), at3(0, 1.2, 8.4)]), geo = new THREE.PlaneGeometry(1, 1, 1, 48), pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) { const k = 1 - uv.getY(i), p = path.getPointAt(k); pos.setXYZ(i, (uv.getX(i) - 0.5) * 6.6, base + p.y, p.z); uv.setY(i, -k * 1.6); } geo.computeVertexNormals();
  const sheet = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.28 })); sheet.castShadow = true; group.add(sheet);
  const lamps = Array.from({ length: 4 }, (_, i) => { const m = new THREE.MeshBasicMaterial(); add(group, new THREE.SphereGeometry(0.42, 14, 10), m, (i - 1.5) * 1.9, base + 12, 1.95).castShadow = false; return m; });
  const { cash, tick } = buildCoins<BlendCoin>(group, ['CETES', 'TESOURO']), step = beat(); let roll = 0, n = 0;
  return (_t, dt, fx) => {
    const k = now(), busy = party() > 0, speed = 0.35 + k * 1.1 + (busy ? 1.6 : 0); roll += dt * speed; tick(dt); map.offset.y = roll * 0.16;
    rolls.forEach(({ g, r }, i) => { g.rotation.x = roll * 1.6 / r * (i % 2 ? -1 : 1); }); wheel.rotation.z = roll * 0.9;
    lamps.forEach((m, i) => { const on = Math.max(0, Math.min(1, k * 4 - i)); m.color.setRGB(0.25 + on * 1.5, 0.12 + on * 1.05, 0.08 + on * 0.25); });
    if (step(dt, busy ? 0.14 : 1.7 - k)) { const c = n++ % 3 ? 'CETES' : 'TESOURO', s = n % 2 ? 1 : -1; cash[c].send(at3(s * 1.4, base + 3.4, 5), at3(s * (6 + n % 3), base + 0.2, 9.5), WHITE, { n: 1, lift: 5, span: 1.5, size: 1.35 }); if (busy) burst(fx, at3(0, base + 8, 2), '#ffd28a', 5); }
  };
});

/** Benji: el edificio de un fondo de siempre; por el tejado sale su registro, bloque a bloque */
export const buildHall = (c: ExtraContext) => monument(c, { stone: '#d8c6ac', metal: '#fff2d8', wall: 9.6 }, ({ group, kit: { add, burst }, base, stone, paint, now, party }) => {
  const marble = paint('#f4ead8', { roughness: 0.5 }), slate = paint('#4a5f9a', { roughness: 0.4 }), inside = paint('#ffe0a0', { emissive: '#ffb84a', emissiveIntensity: 0.5 });
  [[15.4, 11.4, 0.5], [14.4, 10.4, 1.1], [13.4, 9.4, 1.7]].forEach(([w, d, y]) => add(group, new THREE.BoxGeometry(w, 0.62, d), stone, 0, base + y - 0.2));
  add(group, new THREE.BoxGeometry(9.4, 6.6, 5.6), marble, 0, base + 5.2, -0.6); const door = add(group, new THREE.BoxGeometry(2.6, 4.8, 0.2), inside, 0, base + 4.3, 2.26); door.castShadow = false;
  // seis columnas al frente; las cuatro del medio se encienden con las torres
  const fluted = new THREE.CylinderGeometry(0.58, 0.68, 6.2, 14), lit = Array.from({ length: 6 }, (_, i) => { const x = (i - 2.5) * 2.28, m = paint('#fbf3e4', { roughness: 0.45, emissive: '#8fb0ff', emissiveIntensity: 0 }); add(group, fluted, m, x, base + 5, 3.7); add(group, fluted, marble, x, base + 5, -4); for (const z of [3.7, -4]) for (const [y, s] of [[1.95, 1.7], [8.2, 1.75]]) add(group, new THREE.BoxGeometry(s, 0.36, s), marble, x, base + y, z); return m; });
  add(group, new THREE.BoxGeometry(13.8, 1.1, 9.6), marble, 0, base + 8.9); add(group, new THREE.BoxGeometry(14.4, 0.3, 10.2), stone, 0, base + 9.55);
  const roof = new THREE.Shape([[-7.2, 0], [7.2, 0], [0, 3.1]].map(([x, y]) => new THREE.Vector2(x, y))), top = new THREE.ExtrudeGeometry(roof, { depth: 9.8, bevelEnabled: false }).translate(0, 0, -4.9); add(group, top, [marble, slate], 0, base + 9.7);
  const seal = add(group, new THREE.CylinderGeometry(0.95, 0.95, 0.2, 32), glows('#ffd98a', 1), 0, base + 10.9, 4.95); seal.rotation.x = Math.PI / 2; seal.castShadow = false;
  // el registro público: hojas selladas que suben enlazadas en espiral
  const N = 14, pages = Array.from({ length: N }, (_, i) => { const m = paint('#dfe8ff', { roughness: 0.25, emissive: '#6f93ff', emissiveIntensity: 0.5 }), g = add(group, new THREE.BoxGeometry(2.3, 0.5, 1.5), m); add(g, new THREE.BoxGeometry(1.5, 0.54, 0.16), glows('#ffffff', 1), 0, 0, 0.3).castShadow = false; add(g, new THREE.BoxGeometry(1 + i % 3 * 0.25, 0.54, 0.16), glows('#ffffff', 1), -0.15, 0, -0.15).castShadow = false; return g; });
  const links = pages.slice(1).map(() => add(group, new THREE.CylinderGeometry(0.09, 0.09, 1, 6), glows('#8fb0ff', 1.1))), up = at3(0, 1, 0), d = at3(0, 0, 0); let was = 0;
  return (t, _dt, fx) => {
    const k = now(), shown = 3 + k * (N - 3), busy = party() > 0; inside.emissiveIntensity = 0.4 + k * 1.1; lit.forEach((m, i) => { m.emissiveIntensity = i > 0 && i < 5 ? Math.max(0, Math.min(1, k * 4 - i + 1)) * 0.75 : 0; });
    pages.forEach((g, i) => { const a = i * 0.62 + t * (busy ? 0.9 : 0.22), s = Math.max(0, Math.min(1, shown - i)); g.visible = s > 0.02; g.scale.setScalar(Math.max(0.01, s)); g.position.set(Math.cos(a) * (3 + i * 0.16), base + 13.6 + i * 0.62, Math.sin(a) * (3 + i * 0.16)); g.rotation.y = -a + Math.PI / 2; });
    links.forEach((m, i) => { const a = pages[i], b = pages[i + 1]; m.visible = b.visible; if (!b.visible) return; d.subVectors(b.position, a.position); m.scale.y = d.length(); m.position.copy(a.position).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(up, d.normalize()); });
    if (busy && was <= 0) burst(fx, at3(0, base + 16, 0), '#a9c0ff', 50); was = party();
  };
});

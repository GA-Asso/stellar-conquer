// Naves y estructuras de Conquista. Los cascos se forman por secciones (loft) y las alas y placas se
// extruyen con bisel, con una textura de paneles y desgaste pintada en código. Cada modelo se funde en una
// geometría por material para dibujar cientos de naves con pocas llamadas.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Building, Side } from './sim';

export const TEAM: Record<Side, THREE.Color> = { 0: new THREE.Color('#19b8ff'), 1: new THREE.Color('#ff3b5c') };
export const NEUTRAL_COLOR = new THREE.Color('#aab2c8');
export const GOLD = new THREE.Color('#fdda24');

export type Slot = 'hull' | 'dark' | 'team' | 'glow' | 'glass' | 'gold' | 'engine';
export type Model = Partial<Record<Slot, THREE.BufferGeometry>>;

// ---------- piel de metal ----------

/** planchas largas en la dirección de `v`, con juntas finas. El metal lo dan los reflejos: el dibujo apenas cambia de tono */
function panelTextures() {
  const N = 1024;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    return c;
  };
  const color = make(),
    bump = make(),
    rough = make();
  const [g, b, r] = [color, bump, rough].map(c => c.getContext('2d')!);
  let s = 4217;
  const rnd = () => (s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 4294967296;
  const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;
  g.fillStyle = '#dadde3';
  g.fillRect(0, 0, N, N);
  b.fillStyle = grey(128);
  b.fillRect(0, 0, N, N);
  r.fillStyle = grey(140);
  r.fillRect(0, 0, N, N);
  const groove = (x: number, y: number, w: number, h: number, k = 1) => {
    g.strokeStyle = `rgba(34,40,54,${0.55 * k})`;
    g.lineWidth = 1.5;
    g.strokeRect(x, y, w, h);
    b.strokeStyle = grey(70, k);
    b.lineWidth = 2.2;
    b.strokeRect(x, y, w, h);
    r.strokeStyle = grey(215, 0.8 * k);
    r.lineWidth = 2;
    r.strokeRect(x, y, w, h);
  };
  const plank = (x: number, y: number, w: number, h: number) => {
    const v = 214 + rnd() * 14,
      t = rnd();
    g.fillStyle = t < 0.09 ? `rgb(${v * 0.8},${v * 0.83},${v * 0.89})` : `rgb(${v * 0.985},${v * 0.992},${v})`;
    g.fillRect(x, y, w, h);
    r.fillStyle = grey(118 + rnd() * 44);
    r.fillRect(x, y, w, h);
    groove(x, y, w, h);
    const d = rnd(),
      m = Math.min(w, h);
    if (d < 0.2 && m > 70) {
      // registro atornillado, apenas hundido
      const iw = w * (0.4 + rnd() * 0.2),
        ih = Math.min(h * 0.4, iw * (0.8 + rnd() * 0.8)),
        ix = x + (w - iw) / 2,
        iy = y + h * (0.12 + rnd() * 0.4);
      b.fillStyle = grey(118);
      b.fillRect(ix, iy, iw, ih);
      r.fillStyle = grey(105);
      r.fillRect(ix, iy, iw, ih);
      groove(ix, iy, iw, ih, 0.8);
      g.fillStyle = 'rgba(40,46,60,0.6)';
      for (const [px, py] of [
        [6, 6],
        [iw - 6, 6],
        [6, ih - 6],
        [iw - 6, ih - 6],
      ]) {
        g.beginPath();
        g.arc(ix + px, iy + py, 1.3, 0, 7);
        g.fill();
      }
    } else if (d < 0.27 && m > 80) {
      // branquias de ventilación
      for (let i = 0; i < 7; i++) {
        const q = y + h * 0.3 + i * 7;
        g.fillStyle = 'rgba(24,28,38,0.85)';
        g.fillRect(x + w * 0.3, q, w * 0.4, 2.6);
        b.fillStyle = grey(50);
        b.fillRect(x + w * 0.3, q, w * 0.4, 2.6);
      }
    } else if (d < 0.4 && h > 150) {
      // rótulo diminuto, como los de mantenimiento
      g.fillStyle = 'rgba(48,56,74,0.62)';
      for (let i = 0; i < 3; i++) g.fillRect(x + w * 0.16, y + h * 0.8 + i * 5, w * (0.18 + rnd() * 0.24), 1.8);
      if (rnd() < 0.4) {
        g.fillStyle = 'rgba(214,148,40,0.7)';
        g.fillRect(x + w * 0.16, y + h * 0.8 - 8, 14, 3.5);
      }
    }
  };
  // columnas de distinto ancho, cada una cortada a su altura: ninguna junta cruza el casco entero salvo las largas
  for (let x = 0; x < N;) {
    let w = 88 + rnd() * 132;
    if (N - x - w < 88) w = N - x;
    const y0 = rnd() * 200;
    for (let y = y0; y < N + y0;) {
      let h = 170 + rnd() * 330;
      if (N + y0 - y - h < 170) h = N + y0 - y;
      plank(x, y, w, h);
      if (y + h > N) plank0(x, y - N, w, h);
      y += h;
    }
    x += w;
  }
  // la plancha que se sale por abajo entra por arriba: el dibujo se repite sin corte
  function plank0(x: number, y: number, w: number, h: number) {
    g.fillStyle = '#dadde3';
    g.fillRect(x, 0, w, y + h);
    r.fillStyle = grey(136);
    r.fillRect(x, 0, w, y + h);
    b.fillStyle = grey(128);
    b.fillRect(x, 0, w, y + h);
    groove(x, y, w, h);
  }
  // remaches: una hilera casi invisible junto a algunas juntas
  for (let i = 0; i < 9; i++) {
    const x = rnd() * N;
    for (let y = 0; y < N; y += 11) {
      g.fillStyle = 'rgba(50,58,74,0.22)';
      g.fillRect(x, y, 1.6, 1.6);
      b.fillStyle = grey(165);
      b.fillRect(x, y, 2, 2);
    }
  }
  // cepillado a lo largo, roces que brillan distinto y tizne suave
  for (let i = 0; i < 2600; i++) {
    r.fillStyle = grey(rnd() < 0.5 ? 60 : 220, 0.05 + rnd() * 0.07);
    r.fillRect(rnd() * N, rnd() * N, 0.8 + rnd(), 40 + rnd() * 260);
  }
  for (let i = 0; i < 46; i++) {
    const x = rnd() * N,
      y = rnd() * N,
      q = 50 + rnd() * 150,
      k = rnd() < 0.5 ? 210 : 70,
      spot = r.createRadialGradient(x, y, 0, x, y, q);
    spot.addColorStop(0, grey(k, 0.2));
    spot.addColorStop(1, grey(k, 0));
    r.fillStyle = spot;
    r.fillRect(x - q, y - q, q * 2, q * 2);
  }
  for (let i = 0; i < 70; i++) {
    const x = rnd() * N,
      y = rnd() * N,
      l = 60 + rnd() * 240,
      grd = g.createLinearGradient(0, y, 0, y + l);
    grd.addColorStop(0, `rgba(44,42,48,${0.03 + rnd() * 0.07})`);
    grd.addColorStop(1, 'rgba(44,42,48,0)');
    g.fillStyle = grd;
    g.fillRect(x, y, 3 + rnd() * 16, l);
  }
  const tex = (c: HTMLCanvasElement, srgb = false) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  // del dibujo de alturas salen el mapa de normales y, comparando cada punto con su entorno, la sombra de las juntas. La
  // sombra va en el canal rojo y la rugosidad en el verde: así las dos caben en una textura
  const soft = make(),
    sx = soft.getContext('2d')!;
  sx.filter = 'blur(7px)';
  sx.drawImage(bump, 0, 0);
  const h = b.getImageData(0, 0, N, N).data,
    wide = sx.getImageData(0, 0, N, N).data,
    ro = r.getImageData(0, 0, N, N);
  const normal = make(),
    nx = normal.getContext('2d')!,
    out = nx.createImageData(N, N),
    M = N - 1;
  const at = (x: number, y: number) => h[((y & M) * N + (x & M)) * 4];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4,
        dx = (at(x - 1, y) - at(x + 1, y)) / 90,
        dy = (at(x, y + 1) - at(x, y - 1)) / 90,
        l = 127.5 / Math.hypot(dx, dy, 1);
      out.data[i] = 127.5 + dx * l;
      out.data[i + 1] = 127.5 + dy * l;
      out.data[i + 2] = 127.5 + l;
      out.data[i + 3] = 255;
      ro.data[i] = 255 - Math.max(0, wide[i] - h[i]) * 1.9;
    }
  nx.putImageData(out, 0, 0);
  r.putImageData(ro, 0, 0);
  const packed = tex(rough);
  return { map: tex(color, true), normalMap: tex(normal), roughnessMap: packed, aoMap: packed };
}

/** fuerza del relieve de los paneles */
export const relief = (k: number) => new THREE.Vector2(k, k);

let shared: ReturnType<typeof panelTextures> | null = null;
export const panels = () => (shared ??= panelTextures());
/** cambia los colores de los dos lados; hay que llamarla antes de crear la vista */
export function setTeamColors(me: string, foe: string) {
  TEAM[0].set(me);
  TEAM[1].set(foe);
}

export const materials = (side: Side | -1) => materialsFor(side === -1 ? NEUTRAL_COLOR : TEAM[side], side === -1);
export function materialsFor(c: THREE.Color, neutral = false): Record<Slot, THREE.Material> {
  shared ??= panelTextures();
  return {
    // el casco lleva un velo del color del bando: de lejos se distingue de quién es cada nave
    hull: new THREE.MeshStandardMaterial({
      ...shared,
      color: new THREE.Color(0xe6e9f2).lerp(c, neutral ? 0.1 : 0.34),
      metalness: 0.72,
      roughness: 0.72,
      normalScale: relief(0.8),
    }),
    dark: new THREE.MeshStandardMaterial({
      ...shared,
      color: 0x59617a,
      metalness: 0.88,
      roughness: 0.7,
      normalScale: relief(0.9),
    }),
    team: new THREE.MeshStandardMaterial({
      ...shared,
      color: c,
      metalness: 0.5,
      roughness: 0.55,
      normalScale: relief(0.6),
      emissive: c,
      emissiveIntensity: 0.22,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xf0c02c,
      metalness: 0.9,
      roughness: 0.28,
      emissive: 0x6a4700,
      emissiveIntensity: 0.4,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x0b1a30,
      metalness: 0.9,
      roughness: 0.08,
      emissive: c,
      emissiveIntensity: 0.18,
    }),
    glow: new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(2.4) }),
    engine: new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color('#ffffff'), 0.55).multiplyScalar(3) }),
  };
}

// ---------- herramientas de modelado ----------

export type V3 = [number, number, number];
/** sección del casco: [z, media anchura, media altura, elevación, cuadratura (2 = elipse, más = caja)] */
type Section = [number, number, number, number?, number?];

export function loft(sections: Section[], seg = 20): THREE.BufferGeometry {
  const pos: number[] = [],
    idx: number[] = [];
  const spow = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;
  for (const [z, w, h, y = 0, sq = 2.6] of sections)
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(spow(Math.cos(a), 2 / sq) * w, y + spow(Math.sin(a), 2 / sq) * h, z);
    }
  for (let s = 0; s < sections.length - 1; s++)
    for (let i = 0; i < seg; i++) {
      const a = s * seg + i,
        b = s * seg + ((i + 1) % seg),
        c = a + seg,
        d = b + seg;
      idx.push(a, b, c, b, d, c);
    }
  // tapas
  const cap = (s: number, flip: boolean) => {
    const c = pos.length / 3;
    pos.push(0, sections[s][3] ?? 0, sections[s][0]);
    for (let i = 0; i < seg; i++) {
      const a = s * seg + i,
        b = s * seg + ((i + 1) % seg);
      if (flip) idx.push(c, a, b);
      else idx.push(c, b, a);
    }
  };
  cap(0, false);
  cap(sections.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const size = sections.map(([, w, h]) => Math.PI * (w + h)),
    run = [0];
  for (let i = 1; i < sections.length; i++)
    run.push(run[i - 1] + Math.hypot(sections[i][0] - sections[i - 1][0], sections[i][1] - sections[i - 1][1]));
  return skinned(g, seg, size, run);
}

/** Cómo se reparte la piel en un cuerpo hecho de anillos: vuelta de cada anillo y distancia recorrida hasta él */
interface Skin {
  size: number[];
  run: number[];
  until: number;
}
/** la anota en una geometría de anillos seguidos de `seg` puntos (el casco de una nave, una campana) */
export function skinned(g: THREE.BufferGeometry, seg: number, size: number[], run: number[]) {
  const n = g.attributes.position.count,
    uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    uv[i * 2] = (i % seg) / seg;
    uv[i * 2 + 1] = Math.floor(i / seg);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.userData.skin = { size, run, until: (size.length - 1) * seg * 6 } satisfies Skin;
  return g;
}
/** la piel de una pieza redonda: la suya o la que se deduce de cómo la hizo Three.js. En `uv` queda [vuelta 0..1, anillo] */
function skinOf(
  geo: THREE.BufferGeometry,
  uv: ArrayLike<number> | undefined,
): (Skin & { uv: Float32Array; swap?: boolean }) | null {
  if (!uv) return null;
  if (geo.userData.skin) return { ...(geo.userData.skin as Skin), uv: Float32Array.from(uv) };
  const p = (geo as unknown as { parameters?: Record<string, number> & { points?: THREE.Vector2[] } }).parameters,
    all = uv.length / 2;
  const rings = (n: number, k: (v: number) => number) => {
    const out = Float32Array.from(uv);
    for (let i = 1; i < out.length; i += 2) out[i] = Math.round(out[i] * n * 1000) / 1000;
    return { out, list: Array.from({ length: n + 1 }, (_, i) => k(i / n)) };
  };
  if (geo.type === 'CylinderGeometry' && p) {
    const { out, list } = rings(
      p.heightSegments,
      v => (p.radiusBottom + (p.radiusTop - p.radiusBottom) * v) * p.thetaLength,
    );
    return {
      uv: out,
      size: list,
      run: list.map((_, i) => (p.height * i) / p.heightSegments),
      until: geo.groups[0]?.count ?? all,
    };
  }
  if (geo.type === 'LatheGeometry' && p?.points) {
    const pts = p.points,
      { out } = rings(pts.length - 1, () => 0),
      run = [0];
    for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + pts[i].distanceTo(pts[i - 1]));
    return { uv: out, size: pts.map(q => q.x * p.phiLength), run, until: all };
  }
  if (geo.type === 'TorusGeometry' && p) {
    // las planchas corren a lo largo del aro
    const out = Float32Array.from(uv);
    for (let i = 0; i < out.length; i += 2) [out[i], out[i + 1]] = [out[i + 1], out[i]];
    return { uv: out, size: [Math.PI * 2 * p.tube, Math.PI * 2 * p.tube], run: [0, p.radius * p.arc], until: all };
  }
  return null;
}

/** Una caja con los cantos cortados: el bisel recoge la luz y deja de parecer un bloque. Si está girada, se queda como está */
function chamfer(geo: THREE.BufferGeometry, most: number): THREE.BufferGeometry {
  const q = (geo as THREE.BoxGeometry).parameters;
  geo.computeBoundingBox();
  const d = geo.boundingBox!.getSize(new THREE.Vector3()),
    o = geo.boundingBox!.getCenter(new THREE.Vector3());
  const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-3 * (1 + v)),
    sort = (a: number[]) => [...a].sort((x, y) => x - y);
  if (
    q.widthSegments * q.heightSegments * q.depthSegments > 1 ||
    !near(sort([d.x, d.y, d.z]), sort([q.width, q.height, q.depth]))
  )
    return geo;
  const h = [d.x / 2, d.y / 2, d.z / 2],
    c = Math.min(Math.min(...h) * 0.3, most),
    pos: number[] = [],
    S = [-1, 1];
  /** punto de la esquina (sx, sy, sz) sobre la cara del eje `n` */
  const at = (n: number, s: number[]) => s.map((v, i) => v * (i === n ? h[i] : h[i] - c));
  const face = (pts: number[][]) => {
    // el orden se corrige solo: la cara siempre mira hacia fuera
    const [a, b, e] = pts.map(v => new THREE.Vector3(...(v as V3))),
      out = b.clone().sub(a).cross(e.clone().sub(a)).dot(a.clone().add(b).add(e)) > 0,
      list = out ? pts : [...pts].reverse();
    for (let i = 1; i < list.length - 1; i++) pos.push(...list[0], ...list[i], ...list[i + 1]);
  };
  for (let n = 0; n < 3; n++) {
    const u = (n + 1) % 3,
      w = (n + 2) % 3,
      P = (a: number, b: number, e: number) => {
        const s = [0, 0, 0];
        s[n] = a;
        s[u] = b;
        s[w] = e;
        return s;
      };
    for (const s of S) face([at(n, P(s, -1, -1)), at(n, P(s, 1, -1)), at(n, P(s, 1, 1)), at(n, P(s, -1, 1))]);
    for (const a of S)
      for (const b of S) {
        const p = P(-1, a, b),
          e = P(1, a, b);
        face([at(u, p), at(u, e), at(w, e), at(w, p)]);
      }
  }
  for (const x of S) for (const y of S) for (const z of S) face([0, 1, 2].map(n => at(n, [x, y, z])));
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    .translate(o.x, o.y, o.z);
}

/** placa: contorno visto desde arriba (x, z) con grosor y bisel */
export function plate(points: [number, number][], thick: number, bevel = thick * 0.35): THREE.BufferGeometry {
  const sh = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: thick,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 6,
  });
  g.rotateX(Math.PI / 2);
  g.translate(0, thick / 2, 0);
  return g;
}
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a: number, b: number, h: number, seg = 16) => new THREE.CylinderGeometry(a, b, h, seg);
/** cilindro a lo largo de z */
export const tube = (a: number, b: number, l: number, seg = 16) => cyl(a, b, l, seg).rotateX(Math.PI / 2);
export const ring = (r: number, t: number, arc = Math.PI * 2, seg = 64) =>
  new THREE.TorusGeometry(r, t, 8, seg, arc).rotateX(Math.PI / 2);

/** junta piezas por material. `S` son los materiales que admite (los de Conquista por defecto) */
export class Kit<S extends string = Slot> {
  private parts = new Map<S, THREE.BufferGeometry[]>();
  constructor(private uv = 0.2) {}
  add(slot: S, geo: THREE.BufferGeometry, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...scale),
    );
    this.push(slot, geo, m);
    return this;
  }
  /** la pieza y su espejo al otro lado de la nave */
  pair(slot: S, geo: THREE.BufferGeometry, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(1, 1, 1),
    );
    this.push(slot, geo, m);
    this.push(slot, geo, new THREE.Matrix4().makeScale(-1, 1, 1).multiply(m));
    return this;
  }
  private push(slot: S, geo: THREE.BufferGeometry, m: THREE.Matrix4) {
    if (geo.type === 'BoxGeometry') geo = chamfer(geo, 0.05 / this.uv);
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    const skin = skinOf(geo, g.attributes.uv?.array);
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    g.applyMatrix4(m);
    const p = g.attributes.position;
    if (m.determinant() < 0)
      for (let i = 0; i < p.count; i += 3) {
        // el espejo invierte las caras
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1));
        p.setXYZ(i + 1, x, y, z);
        if (skin)
          for (const k of [0, 1]) {
            const v = skin.uv[i * 2 + k];
            skin.uv[i * 2 + k] = skin.uv[i * 2 + 2 + k];
            skin.uv[i * 2 + 2 + k] = v;
          }
      }
    g = toCreasedNormals(g, 0.55);
    // en lo redondo las planchas rodean la pieza y siguen su largo; en lo demás se proyectan por la cara dominante. En los dos
    // casos miden lo mismo en toda la nave
    const pos = g.attributes.position,
      uv = new Float32Array(pos.count * 2);
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      if (skin && i < skin.until) {
        const turn = [0, 1, 2].map(k => skin.uv[(i + k) * 2]),
          row = [0, 1, 2].map(k => skin.uv[(i + k) * 2 + 1]),
          low = Math.floor(Math.min(...row) + 1e-3),
          last = skin.size.length - 1;
        if (Math.max(...turn) - Math.min(...turn) > 0.5)
          turn.forEach((v, k) => {
            if (v < 0.5) turn[k] = v + 1;
          }); // la vuelta se cierra
        const wide = (skin.size[Math.min(low, last)] + skin.size[Math.min(low + 1, last)]) / 2;
        for (let k = 0; k < 3; k++) {
          const f = Math.floor(row[k] + 1e-3),
            q = Math.max(0, row[k] - f),
            far = skin.run[Math.min(f, last)];
          uv[(i + k) * 2] = turn[k] * wide * this.uv + 0.13;
          uv[(i + k) * 2 + 1] = (far + ((skin.run[f + 1] ?? far) - far) * q) * this.uv + 0.37;
        }
        continue;
      }
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
      [a, b, c].forEach((v, k) => {
        const [s, t] = y >= x && y >= z ? [v.x, v.z] : x >= z ? [v.z, v.y] : [v.x, v.y];
        uv[(i + k) * 2] = s * this.uv + 0.13;
        uv[(i + k) * 2 + 1] = t * this.uv + 0.37;
      });
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (!this.parts.has(slot)) this.parts.set(slot, []);
    this.parts.get(slot)!.push(g);
  }
  build(): Partial<Record<S, THREE.BufferGeometry>> {
    const out: Partial<Record<S, THREE.BufferGeometry>> = {};
    for (const [slot, list] of this.parts) out[slot] = mergeGeometries(list)!;
    return out;
  }
}

// ---------- naves (la proa mira a +z) ----------

/** Caza: flecha de alas invertidas, dos motores y morro fino */
export function fighter(): Model {
  const k = new Kit(0.42);
  k.add(
    'hull',
    loft([
      [-1.5, 0.3, 0.24],
      [-1.1, 0.46, 0.36],
      [-0.2, 0.44, 0.36, 0.02],
      [0.7, 0.3, 0.25],
      [1.6, 0.15, 0.13, -0.04],
      [2.3, 0.03, 0.03, -0.07],
    ]),
  );
  k.add(
    'glass',
    loft(
      [
        [-0.35, 0.05, 0.03, 0.34],
        [0, 0.2, 0.19, 0.34],
        [0.45, 0.18, 0.15, 0.27],
        [0.98, 0.03, 0.03, 0.18],
      ],
      14,
    ),
  );
  // alas hacia delante: es la silueta que la distingue
  k.pair(
    'hull',
    plate(
      [
        [0.3, -0.9],
        [0.3, 0.35],
        [1.95, 1.35],
        [2.05, 0.95],
        [1.1, -0.75],
      ],
      0.09,
    ),
    [0, -0.02, 0],
    [0, 0, -0.07],
  );
  k.pair(
    'team',
    plate(
      [
        [0.95, -0.55],
        [0.95, 0.52],
        [1.6, 0.93],
        [1.62, 0.25],
      ],
      0.13,
    ),
    [0, 0.0, 0],
    [0, 0, -0.07],
  );
  k.pair('dark', tube(0.055, 0.075, 1.5, 8), [1.98, -0.14, 1.25]);
  k.pair('glow', tube(0.05, 0.05, 0.12, 8), [1.98, -0.14, 2.03]);
  k.pair(
    'dark',
    loft(
      [
        [-1.75, 0.2, 0.2],
        [-1.4, 0.27, 0.27],
        [-0.4, 0.23, 0.23],
        [0.1, 0.1, 0.13],
      ],
      14,
    ),
    [0.52, 0.03, 0],
  );
  k.pair('engine', tube(0.15, 0.15, 0.08, 14), [0.52, 0.03, -1.76]);
  k.pair(
    'team',
    plate(
      [
        [0, -0.5],
        [0, 0.35],
        [0.62, -0.32],
        [0.62, -0.62],
      ],
      0.06,
    ),
    [0.5, 0.22, -1.05],
    [0, 0, 1.2],
  );
  return k.build();
}

/** Bombardero: ala ancha y pesada con bahías de bombas a la vista y cuatro motores */
export function bomber(): Model {
  const k = new Kit(0.3);
  k.add(
    'hull',
    loft(
      [
        [-1.9, 0.6, 0.3],
        [-1.3, 1.0, 0.62],
        [0, 1.1, 0.72],
        [1.2, 0.85, 0.6, -0.05],
        [2.0, 0.5, 0.36, -0.12],
        [2.35, 0.2, 0.16, -0.16],
      ],
      22,
    ),
  );
  k.pair(
    'hull',
    plate(
      [
        [0.7, -1.5],
        [0.7, 1.25],
        [2.2, 0.75],
        [3.5, -0.75],
        [3.5, -1.5],
        [2.5, -1.2],
      ],
      0.3,
    ),
    [0, 0, 0],
    [0, 0, 0.05],
  );
  k.pair(
    'team',
    plate(
      [
        [2.55, -0.95],
        [2.55, 0.22],
        [3.38, -0.72],
        [3.38, -1.32],
      ],
      0.36,
    ),
    [0, 0, 0],
    [0, 0, 0.05],
  );
  k.add(
    'team',
    plate(
      [
        [-0.34, -1.5],
        [-0.34, 0.6],
        [0.34, 0.6],
        [0.34, -1.5],
      ],
      0.14,
    ),
    [0, 0.69, 0],
  );
  k.add(
    'glass',
    loft(
      [
        [1.15, 0.35, 0.1, 0.42],
        [1.5, 0.45, 0.2, 0.28],
        [2.05, 0.3, 0.13, 0.06],
      ],
      14,
    ),
  );
  for (const x of [1.3, 1.95]) {
    k.pair(
      'dark',
      loft(
        [
          [-2.2, 0.24, 0.22],
          [-1.8, 0.31, 0.29],
          [-0.6, 0.27, 0.24],
          [-0.1, 0.12, 0.1],
        ],
        14,
      ),
      [x, 0.22, 0],
    );
    k.pair('engine', tube(0.19, 0.19, 0.08, 14), [x, 0.22, -2.21]);
  }
  // bombas de plasma colgadas bajo las alas
  for (const x of [1.25, 1.85, 2.45]) {
    k.pair(
      'dark',
      loft(
        [
          [-0.65, 0.12, 0.12],
          [-0.4, 0.2, 0.2],
          [0.45, 0.2, 0.2],
          [0.8, 0.05, 0.05],
        ],
        10,
      ),
      [x, -0.38, 0.2],
    );
    k.pair('gold', tube(0.215, 0.215, 0.2, 12), [x, -0.38, 0.38]);
  }
  k.pair(
    'dark',
    plate(
      [
        [0, -0.6],
        [0, 0.35],
        [1, -0.4],
        [1, -0.75],
      ],
      0.09,
    ),
    [0.7, 0.4, -1.15],
    [0, 0, 1.25],
  );
  return k.build();
}

/** Nave insignia: ciudad de guerra alargada, con puente alto, hangares, baterías y anillo dorado */
export function flagship(): Model {
  const k = new Kit(0.17);
  k.add(
    'hull',
    loft(
      [
        [-5.6, 1.1, 0.7],
        [-4.8, 1.6, 1.0],
        [-1.5, 1.7, 1.05],
        [1.5, 1.25, 0.85],
        [4.6, 0.75, 0.5, -0.08],
        [6.9, 0.16, 0.12, -0.2],
      ],
      24,
    ),
  );
  // cubierta en capas
  k.add(
    'dark',
    plate(
      [
        [-1.05, -4.5],
        [-1.15, 0.6],
        [-0.35, 4.3],
        [0.35, 4.3],
        [1.15, 0.6],
        [1.05, -4.5],
      ],
      0.3,
    ),
    [0, 0.95, 0],
  );
  k.add(
    'hull',
    plate(
      [
        [-0.75, -4],
        [-0.8, 0],
        [-0.25, 2.6],
        [0.25, 2.6],
        [0.8, 0],
        [0.75, -4],
      ],
      0.35,
    ),
    [0, 1.27, 0],
  );
  k.add(
    'team',
    plate(
      [
        [-0.2, 0.2],
        [-0.13, 4],
        [0.13, 4],
        [0.2, 0.2],
      ],
      0.12,
    ),
    [0, 1.53, 0],
  );
  // puente
  k.add(
    'hull',
    loft(
      [
        [-3.7, 0.6, 0.5],
        [-3.2, 0.75, 0.75],
        [-2.2, 0.62, 0.6],
        [-1.6, 0.3, 0.25],
      ],
      14,
    ),
    [0, 2.0, 0],
  );
  k.add(
    'glass',
    loft(
      [
        [-2.9, 0.6, 0.2],
        [-2.3, 0.62, 0.22],
        [-1.85, 0.4, 0.14],
      ],
      14,
    ),
    [0, 2.45, 0.05],
  );
  k.add('dark', cyl(0.05, 0.1, 1.6, 8), [0, 3.3, -3.1]);
  k.add('glow', new THREE.SphereGeometry(0.11, 10, 8), [0, 4.12, -3.1]);
  k.pair('dark', box(0.9, 0.06, 0.2), [0.35, 3.4, -3.1]);
  // costados blindados con hangares iluminados
  k.pair(
    'hull',
    loft(
      [
        [-4.9, 0.5, 0.45],
        [-4.2, 0.72, 0.68],
        [-0.2, 0.68, 0.62],
        [1.7, 0.3, 0.3],
      ],
      14,
    ),
    [2.05, -0.1, 0],
  );
  k.pair(
    'team',
    plate(
      [
        [-0.3, -3.8],
        [-0.3, 0],
        [0.12, 1.2],
        [0.32, 0],
        [0.32, -3.8],
      ],
      0.12,
    ),
    [2.05, 0.58, 0],
  );
  for (const z of [-3.4, -2.3, -1.2]) k.pair('glow', box(0.06, 0.28, 0.7), [2.75, -0.12, z]);
  // aletas
  k.pair(
    'hull',
    plate(
      [
        [0, -1.6],
        [0, 1.2],
        [2.3, -0.9],
        [2.3, -1.9],
      ],
      0.16,
    ),
    [2.4, -0.05, -3.2],
    [0, 0, -0.16],
  );
  k.pair('glow', box(0.07, 0.07, 0.95), [4.68, -0.42, -4.6]);
  // baterías dobles
  for (const [z, y] of [
    [1.2, 1.55],
    [2.6, 1.2],
    [-0.6, 1.6],
  ] as const) {
    k.pair('dark', cyl(0.26, 0.32, 0.26, 12), [0.62, y, z]);
    k.pair('dark', tube(0.055, 0.07, 1.15, 8), [0.53, y + 0.12, z + 0.65]);
    k.pair('dark', tube(0.055, 0.07, 1.15, 8), [0.71, y + 0.12, z + 0.65]);
  }
  // anillo dorado: la marca de Stellar
  k.add('gold', new THREE.TorusGeometry(2.55, 0.11, 10, 56), [0, 0.35, -0.5]);
  k.add('gold', new THREE.TorusGeometry(2.55, 0.05, 8, 56), [0, 0.35, -0.95]);
  k.pair('dark', box(0.9, 0.14, 0.3), [2.05, 0.75, -0.5], [0, 0, 0.35]);
  // motores
  for (const [x, y, r] of [
    [0, 0.1, 0.62],
    [1.15, -0.05, 0.42],
    [2.05, -0.1, 0.42],
  ] as const) {
    const bell = tube(r * 0.85, r * 1.12, 0.8, 20),
      core = tube(r * 0.88, r * 0.88, 0.08, 20);
    if (x === 0) {
      k.add('dark', bell, [x, y, -5.8]);
      k.add('engine', core, [x, y, -6.2]);
    } else {
      k.pair('dark', bell, [x, y, -5.2]);
      k.pair('engine', core, [x, y, -5.62]);
    }
  }
  return k.build();
}

// ---------- estructuras (se apoyan en y = 0, sobre la superficie) ----------

/** Mina: torre perforadora con silos de energía dorada */
function mine(): Model {
  const k = new Kit(0.4);
  k.add('dark', cyl(2.1, 2.5, 0.5, 8), [0, 0.1, 0]);
  k.add('team', ring(2.15, 0.09, Math.PI * 2, 8), [0, 0.37, 0], [0, Math.PI / 8, 0]);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    k.add(
      'hull',
      box(0.22, 4.3, 0.22),
      [Math.cos(a) * 0.72, 2.3, Math.sin(a) * 0.72],
      [-Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2],
    );
    k.add('dark', cyl(0.5, 0.55, 1.25, 12), [Math.cos(a) * 1.55, 0.95, Math.sin(a) * 1.55]);
    k.add('gold', new THREE.SphereGeometry(0.5, 14, 8, 0, 7, 0, 1.6), [Math.cos(a) * 1.55, 1.57, Math.sin(a) * 1.55]);
  }
  for (const [y, r] of [
    [1.5, 0.92],
    [2.8, 0.68],
  ])
    k.add('dark', ring(r, 0.09, Math.PI * 2, 4), [0, y, 0], [0, 0, 0]);
  k.add('hull', cyl(0.75, 0.6, 0.6, 8), [0, 4.45, 0]);
  k.add('gold', new THREE.OctahedronGeometry(0.62), [0, 5.35, 0], [0, 0, 0], [0.8, 1.35, 0.8]);
  k.add('engine', cyl(0.14, 0.14, 4, 8), [0, 2.2, 0]);
  return k.build();
}

/** Astillero: dique con pórticos, grúa y un caza a medio armar */
function yard(): Model {
  const k = new Kit(0.4);
  k.add(
    'dark',
    plate(
      [
        [-2.4, -2.9],
        [-2.4, 2.4],
        [-1.5, 3.2],
        [1.5, 3.2],
        [2.4, 2.4],
        [2.4, -2.9],
      ],
      0.45,
    ),
    [0, 0.2, 0],
  );
  k.pair('glow', box(0.1, 0.08, 5), [1.3, 0.5, 0]);
  for (const z of [-2, 0, 2]) {
    k.pair('hull', box(0.34, 2.9, 0.45), [2.05, 1.8, z], [0, 0, 0.12]);
    k.add('hull', box(3.95, 0.36, 0.5), [0, 3.25, z]);
    k.pair('team', box(0.5, 0.42, 0.56), [1.45, 3.27, z]);
  }
  k.pair('dark', box(0.2, 0.2, 5), [1.5, 3.5, 0]);
  k.add('gold', box(0.75, 0.5, 0.9), [0.2, 3.72, 0.9]);
  k.add('dark', cyl(0.05, 0.05, 1.2, 6), [0.2, 2.9, 0.9]);
  k.add(
    'hull',
    loft(
      [
        [-1.6, 0.4, 0.3],
        [-0.6, 0.6, 0.45],
        [0.8, 0.45, 0.35],
        [2.2, 0.06, 0.06],
      ],
      14,
    ),
    [0, 1.35, 0],
  );
  k.pair(
    'team',
    plate(
      [
        [0.3, -1],
        [0.3, 0.4],
        [1.3, -0.2],
        [1.3, -0.9],
      ],
      0.1,
    ),
    [0, 1.35, 0],
  );
  k.add('engine', tube(0.24, 0.24, 0.1, 12), [0, 1.35, -1.65]);
  return k.build();
}

/** Escudo: proyector de tres garras alrededor de un núcleo de luz */
function shield(): Model {
  const k = new Kit(0.4);
  k.add('dark', cyl(1.9, 2.4, 0.6, 6), [0, 0.2, 0]);
  k.add('hull', cyl(1.15, 1.6, 0.7, 6), [0, 0.8, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3,
      rot: V3 = [0, -a + Math.PI / 2, 0];
    const arm = (slot: Slot, w: number, r: number, t: number) =>
      k.add(
        slot,
        new THREE.TorusGeometry(r, t, 6, 14, 2.1)
          .rotateZ(-1.15)
          .scale(1, 1, w)
          .rotateY(-Math.PI / 2),
        [Math.cos(a) * 0.5, 2.6, Math.sin(a) * 0.5],
        rot,
      );
    arm('hull', 1.6, 1.9, 0.24);
    arm('team', 0.8, 2.1, 0.13);
  }
  k.add('engine', new THREE.IcosahedronGeometry(0.72, 2), [0, 2.75, 0]);
  k.add('gold', ring(1.12, 0.07), [0, 2.75, 0], [0.35, 0, 0.2]);
  return k.build();
}

export const BUILDING_MODEL: Record<Building, () => Model> = { mine, yard, shield };

/** Fortaleza orbital que rodea al Núcleo: anillo habitado con torres y muelles */
export function citadel(r: number): Model {
  const k = new Kit(0.22);
  const seg = 12;
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      rot: V3 = [0, -a, 0];
    const len = (2 * Math.PI * r) / seg;
    k.add(i % 3 ? 'hull' : 'dark', box(2.3, 1.1, len * 0.94), [c * r, 0, s * r], rot);
    k.add('dark', box(1.5, 0.5, len * 0.98), [c * r, 0.7, s * r], rot);
    k.add('glow', box(0.08, 0.16, len * 0.72), [c * (r + 1.17), 0.1, s * (r + 1.17)], rot);
    if (i % 3 === 0) {
      k.add('hull', cyl(0.55, 1.05, 3.4, 8), [c * r, 2.3, s * r], rot);
      k.add('team', cyl(0.85, 0.7, 0.5, 8), [c * r, 4.1, s * r], rot);
      k.add('gold', cyl(0.04, 0.32, 1.7, 8), [c * r, 5.2, s * r], rot);
      k.add('dark', box(3.4, 0.45, 1.1), [c * (r + 2), -0.1, s * (r + 2)], rot);
      k.add('glow', box(0.3, 0.12, 0.9), [c * (r + 3.5), 0.18, s * (r + 3.5)], rot);
    } else if (i % 3 === 1) {
      k.add('team', box(1.55, 0.18, len * 0.5), [c * r, 1.02, s * r], rot);
      k.add('dark', cyl(0.38, 0.45, 0.5, 10), [c * r, 1.3, s * r], rot);
      k.add('dark', cyl(0.07, 0.09, 1.7, 8), [c * (r + 0.7), 1.65, s * (r + 0.7)], [0, -a, -1.2]);
    }
  }
  k.add('gold', ring(r - 1.35, 0.1), [0, 0.35, 0]);
  return k.build();
}

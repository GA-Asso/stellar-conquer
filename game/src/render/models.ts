// Modelos procedurales: todo se arma con primitivas de Three.js, sin archivos externos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AsteroidKind, ModuleType, Owner, UnitType } from '../sim/types';
import { unitDesign } from './army';
import { connectorDesign, moduleDesign } from './base';
import { assemble, SIDE_COLORS, sideKey, type Spin } from './forge';

export { SIDE_COLORS, type Spin };

interface Mats {
  hull: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  glow: THREE.MeshBasicMaterial;
  glass: THREE.MeshStandardMaterial;
  panel: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  windows: THREE.MeshBasicMaterial;
  furnace: THREE.MeshBasicMaterial;
  portal: THREE.MeshBasicMaterial;
  gunmetal: THREE.MeshStandardMaterial;
  pad: THREE.MeshBasicMaterial;
  // placas oscuras de las unidades: no llegan al negro, para que no se lean como huecos desde arriba
  plating: THREE.MeshStandardMaterial;
  exhaust: THREE.MeshBasicMaterial;
  joint: THREE.MeshStandardMaterial;
}

const matCache = new Map<string, Mats>();
export function mats(side: Owner): Mats {
  let m = matCache.get(sideKey(side));
  if (m) return m;
  const c = SIDE_COLORS[side];
  m = {
    hull: new THREE.MeshStandardMaterial({ color: 0xdfe3ec, metalness: 0.3, roughness: 0.55 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1b1f2e, metalness: 0.7, roughness: 0.4 }),
    trim: new THREE.MeshStandardMaterial({ color: c, metalness: 0.4, roughness: 0.3, emissive: c, emissiveIntensity: 0.15 }),
    // color > 1 para que el bloom lo haga brillar
    glow: new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.15) }),
    glass: new THREE.MeshStandardMaterial({ color: 0x7fd8ff, metalness: 0.1, roughness: 0.05, emissive: 0x2a6aff, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x14204a, metalness: 0.6, roughness: 0.35, emissive: 0x0b1f6b, emissiveIntensity: 0.5 }),
    deck: new THREE.MeshStandardMaterial({ color: 0x2a3042, metalness: 0.4, roughness: 0.7 }),
    windows: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.85, 0.6) }),
    furnace: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.9, 0.25) }),
    gunmetal: new THREE.MeshStandardMaterial({ color: 0x4a5163, metalness: 0.45, roughness: 0.55 }),
    plating: new THREE.MeshStandardMaterial({ color: 0x3b4256, metalness: 0.55, roughness: 0.45, emissive: c, emissiveIntensity: 0.04 }),
    exhaust: new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color('#ffffff'), 0.25).multiplyScalar(1.7), vertexColors: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
    joint: new THREE.MeshStandardMaterial({ color: 0x262b3a, metalness: 0.7, roughness: 0.35, emissive: c, emissiveIntensity: 0.12 }),
    pad: new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(0.8), transparent: true, opacity: 0.18, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    portal: new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.3), transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
  matCache.set(sideKey(side), m);
  return m;
}

const sphere = (r: number, m: THREE.Material, w = 24, h = 16) => new THREE.Mesh(new THREE.SphereGeometry(r, w, h), m);
const torus = (r: number, t: number, m: THREE.Material, seg = 48) => new THREE.Mesh(new THREE.TorusGeometry(r, t, 10, seg), m);

function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T { o.position.set(x, y, z); return o; }

export interface ModuleModel { group: THREE.Group; spins: Spin[]; tick?: (t: number) => void }

export function buildModule(type: ModuleType, side: Owner): ModuleModel {
  const d = moduleDesign(type), spins: Spin[] = [], group = assemble(d.parts, side, spins);
  return { group, spins, tick: d.tick && (t => d.tick!(group, t)) };
}

let trailGeo: THREE.BufferGeometry | null = null;
// cono unitario abierto que apunta hacia -z desde el origen
function trailGeometry(): THREE.BufferGeometry {
  if (trailGeo) return trailGeo;
  trailGeo = new THREE.ConeGeometry(0.5, 1, 12, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
  // se apaga hacia la punta: con mezcla aditiva, negro es transparente
  const z = trailGeo.attributes.position, fade = new Float32Array(z.count * 3);
  for (let i = 0; i < z.count; i++) fade.fill(Math.max(0, 1 + z.getZ(i)) ** 2.2, i * 3, i * 3 + 3);
  trailGeo.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  return trailGeo;
}

// sombra de color del equipo bajo cada unidad: la ubica sobre el plano y la distingue del fondo
let shadowTex: THREE.Texture | null = null;
export function unitShadow(side: Owner, radius: number): THREE.Mesh {
  if (!shadowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.7)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: shadowTex, color: SIDE_COLORS[side].clone().multiplyScalar(0.55), transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  mesh.scale.setScalar(radius * 3.2);
  mesh.name = 'shadow';
  return mesh;
}

// disco de levitación bajo los robots: marca que van en la capa baja, sobre el plano
function hoverPad(m: Mats, r: number): THREE.Group {
  const g = new THREE.Group();
  const ring = torus(r, r * 0.07, m.glow, 32);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r * 0.95, 32), m.pad);
  disc.rotation.x = -Math.PI / 2;
  g.add(disc);
  return g;
}

export function buildUnit(type: UnitType, side: Owner): { group: THREE.Group; spins: Spin[]; engines: THREE.Object3D[] } {
  const m = mats(side), d = unitDesign(type), spins: Spin[] = [], engines: THREE.Object3D[] = [];
  const g = assemble(d.parts, side, spins);
  for (const [x, y, z, r] of d.engines) {
    const e = at(sphere(r * 0.9, m.glow, 10, 8), x, y, z);
    e.scale.z = 1.6;
    // estela: cono aditivo que nace en la tobera y se desvanece hacia atrás
    const trail = new THREE.Mesh(trailGeometry(), m.exhaust);
    trail.scale.set(r * 1.8, r * 1.8, r * 7);
    trail.userData.noThumb = true;
    e.add(trail);
    g.add(e);
    engines.push(e);
  }
  // los robots llevan su disco de sustentación bajo los pies
  if (type === 'mecha') g.add(at(hoverPad(m, 1.7), 0, -1.45, 0));
  if (type === 'titan') g.add(at(hoverPad(m, 2.9), 0, -1.75, 0));
  g.scale.setScalar(d.scale ?? 1);
  return { group: g, spins, engines };
}

// asteroides: roca de superficie suave (ruido 3D, no vértices al azar) y mate.
// Lumen: roca pizarra con una geoda de prismas hexagonales dorados que brillan por dentro.
// Metal: roca gris parda con pepitas de mineral cobrizo incrustadas.
const ASTEROID_MATS = {
  lumenRock: new THREE.MeshStandardMaterial({ color: 0x3b3550, roughness: 0.95, metalness: 0, flatShading: true }),
  crystal: new THREE.MeshStandardMaterial({
    color: 0xffd84a, emissive: new THREE.Color('#fdda24'), emissiveIntensity: 0.55, roughness: 0.25, metalness: 0,
    transparent: true, opacity: 0.92, flatShading: true,
  }),
  metalRock: new THREE.MeshStandardMaterial({ color: 0x5b524c, roughness: 0.95, metalness: 0, flatShading: true }),
  ore: new THREE.MeshStandardMaterial({ color: 0xc8804c, roughness: 0.45, metalness: 0.55, flatShading: true }),
  // energía: cristal violeta casi translúcido sobre un zócalo de roca oscura
  energyRock: new THREE.MeshStandardMaterial({ color: 0x1e1a33, roughness: 0.9, metalness: 0.1, flatShading: true }),
  energy: new THREE.MeshStandardMaterial({
    color: 0xb9a4ff, emissive: new THREE.Color('#7d5cff'), emissiveIntensity: 1.1, roughness: 0.15, metalness: 0,
    transparent: true, opacity: 0.88, flatShading: true,
  }),
  energyCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 3.2) }),
};

let haloTex: THREE.Texture | null = null;
function halo(color: string, size: number): THREE.Sprite {
  if (!haloTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.25)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    haloTex = new THREE.CanvasTexture(c);
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTex, color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  sp.scale.setScalar(size);
  return sp;
}

function valueNoise(seed: number) {
  const h = (x: number, y: number, z: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 13.13) * 43758.5453;
    return n - Math.floor(n);
  };
  return (x: number, y: number, z: number) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = x - ix, fy = y - iy, fz = z - iz;
    const u = (t: number) => t * t * (3 - 2 * t);
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const c = (dx: number, dy: number, dz: number) => h(ix + dx, iy + dy, iz + dz);
    return lerp(
      lerp(lerp(c(0, 0, 0), c(1, 0, 0), u(fx)), lerp(c(0, 1, 0), c(1, 1, 0), u(fx)), u(fy)),
      lerp(lerp(c(0, 0, 1), c(1, 0, 1), u(fx)), lerp(c(0, 1, 1), c(1, 1, 1), u(fx)), u(fy)), u(fz));
  };
}

function rockGeometry(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const n = valueNoise(seed);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k = 0.78 + 0.32 * n(v.x * 1.6 + 5, v.y * 1.6, v.z * 1.6) + 0.1 * n(v.x * 4.5, v.y * 4.5 + 9, v.z * 4.5);
    p.setXYZ(i, v.x * radius * k, v.y * radius * k * 0.72, v.z * radius * k);
  }
  geo.computeVertexNormals();
  return geo;
}

function crystal(h: number, r: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, h, 6), ASTEROID_MATS.crystal);
  body.position.y = h / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(r, r * 1.8, 6), ASTEROID_MATS.crystal);
  tip.position.y = h + r * 0.9;
  g.add(body, tip);
  return g;
}

/** funde las piezas fijas de un grupo en una malla por material: hay cientos de rocas y cada malla es un dibujo */
function bake(g: THREE.Group): THREE.Group {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), by = new Map<THREE.Material, THREE.BufferGeometry[]>(), rest: [THREE.Object3D, THREE.Matrix4][] = [];
  g.traverse(o => {
    if (o === g) return;
    const m = inv.clone().multiply(o.matrixWorld);
    if (!(o instanceof THREE.Mesh)) { if (o instanceof THREE.Sprite) rest.push([o, m]); return; }
    const geo = (o.geometry as THREE.BufferGeometry).index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    geo.applyMatrix4(m);
    o.geometry.dispose();
    by.set(o.material as THREE.Material, [...(by.get(o.material as THREE.Material) ?? []), geo]);
  });
  g.clear();
  for (const [mat, list] of by) g.add(new THREE.Mesh(mergeGeometries(list)!, mat));
  for (const [o, m] of rest) { o.position.setFromMatrixPosition(m); g.add(o); }
  return g;
}

export function buildAsteroid(kind: AsteroidKind, radius: number, seed: number): THREE.Group {
  let st = seed * 9301 + 49297;
  const rnd = () => { st = (st * 16807) % 2147483647; return st / 2147483647; };
  const g = new THREE.Group();
  if (kind === 'energy') {
    // zócalo bajo de roca y un cristal bipiramidal que flota encima, con esquirlas en órbita
    const base = new THREE.Mesh(rockGeometry(radius * 0.8, seed), ASTEROID_MATS.energyRock);
    base.scale.y = 0.55;
    g.add(base);
    const gem = new THREE.Group();
    gem.name = 'gem';
    gem.position.y = radius * 1.25;
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.75, 0), ASTEROID_MATS.energy);
    body.scale.y = 1.7;
    gem.add(body);
    gem.add(new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.28, 0), ASTEROID_MATS.energyCore));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + rnd();
      const sh = new THREE.Mesh(new THREE.TetrahedronGeometry(radius * (0.14 + rnd() * 0.1), 0), ASTEROID_MATS.energy);
      sh.position.set(Math.cos(a) * radius * 1.15, (rnd() - 0.5) * radius * 0.9, Math.sin(a) * radius * 1.15);
      sh.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      gem.add(sh);
    }
    gem.add(halo('#7d5cff', radius * 4.2));
    const y = gem.position.y;
    gem.position.y = 0;
    bake(gem).position.y = y;
    g.add(gem);
    return g;
  }
  g.add(new THREE.Mesh(rockGeometry(radius, seed), kind === 'lumen' ? ASTEROID_MATS.lumenRock : ASTEROID_MATS.metalRock));
  if (kind === 'lumen') {
    // geoda: un racimo de prismas que nacen de un mismo punto en la cara superior
    const cluster = new THREE.Group();
    cluster.position.set((rnd() - 0.5) * radius * 0.5, radius * 0.45, (rnd() - 0.5) * radius * 0.5);
    const n = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const c = crystal(radius * (0.5 + rnd() * 0.7), radius * (0.13 + rnd() * 0.08));
      const a = (i / n) * Math.PI * 2 + rnd() * 0.6;
      const tilt = i === 0 ? 0 : 0.35 + rnd() * 0.45;
      c.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
      cluster.add(c);
    }
    cluster.add(at(halo('#fdda24', radius * 3.2), 0, radius * 0.5, 0));
    g.add(cluster);
  } else {
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * (0.16 + rnd() * 0.14), 0), ASTEROID_MATS.ore);
      const a = rnd() * Math.PI * 2, e = rnd() * 0.9 - 0.2;
      const d = radius * 0.78;
      c.position.set(Math.cos(a) * d * Math.cos(e), Math.sin(e) * d * 0.72, Math.sin(a) * d * Math.cos(e));
      c.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      g.add(c);
    }
  }
  bake(g);
  g.rotation.set((rnd() - 0.5) * 0.3, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.3);
  return g;
}

const planetVert = /* glsl */ `
varying vec3 vN; varying vec3 vP; varying vec3 vW;
void main() {
  vN = normalize(normalMatrix * normal);
  vP = position;
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const planetFrag = /* glsl */ `
varying vec3 vN; varying vec3 vP; varying vec3 vW;
uniform vec3 uA; uniform vec3 uB; uniform vec3 uOwner; uniform float uSeed; uniform float uTime; uniform vec3 uSun; uniform float uDamage;
float hash(vec3 p) { p = fract(p * 0.3183099 + uSeed); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.1; a *= 0.5; } return v; }
void main() {
  vec3 p = normalize(vP);
  float bands = fbm(vec3(p.x * 2.0, p.y * 7.0 + fbm(p * 3.0 + uTime * 0.02) * 2.0, p.z * 2.0));
  vec3 col = mix(uA, uB, smoothstep(0.3, 0.75, bands));
  float light = max(dot(vN, normalize(uSun)), 0.0) * 0.9 + 0.12;
  col *= light;
  // ciudades del dueño en el lado nocturno
  float city = step(0.78, fbm(p * 18.0)) * (1.0 - smoothstep(0.0, 0.25, light));
  col += uOwner * city * 2.5;
  // borde atmosférico
  float rim = pow(1.0 - max(dot(vN, normalize(cameraPosition - vW)), 0.0), 3.0);
  col += mix(vec3(0.4, 0.6, 1.0), uOwner, 0.6) * rim * 1.2;
  // daño: la corteza se oscurece y se abren grietas de magma que laten, más anchas cuanto más roto está
  if (uDamage > 0.02) {
    float vein = 1.0 - abs(fbm(p * 4.5 + 11.0) - 0.5) * 2.0;
    float crack = smoothstep(0.97 - uDamage * 0.14, 0.995, vein);
    float beat = 0.75 + 0.25 * sin(uTime * (3.0 + uDamage * 6.0));
    col *= 1.0 - uDamage * 0.45;
    col += vec3(2.6, 0.9, 0.25) * crack * beat * smoothstep(0.0, 0.25, uDamage);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const PLANET_PALETTES: [string, string][] = [
  ['#2c1f5e', '#c9a0ff'], ['#0f3b57', '#6fe3ff'], ['#5a3212', '#ffc46b'], ['#123d2a', '#8cff9e'], ['#4b1030', '#ff8fb8'],
];

/** halo de atmósfera: una esfera algo mayor, por dentro, que brilla en el borde (efecto Fresnel) */
function atmosphere(radius: number, color: string): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color).multiplyScalar(1.6) } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; varying vec3 vN; varying vec3 vV;
      void main() { float f = pow(clamp(0.72 + dot(vN, vV), 0.0, 1.0), 4.0); gl_FragColor = vec4(uColor * f, f); }`,
    side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius * 1.16, 48, 32), mat);
}

export function buildPlanet(index: number, radius: number): { group: THREE.Group; material: THREE.ShaderMaterial; ring: THREE.Mesh } {
  const [a, b] = PLANET_PALETTES[index % PLANET_PALETTES.length];
  const material = new THREE.ShaderMaterial({
    vertexShader: planetVert, fragmentShader: planetFrag,
    uniforms: {
      uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uOwner: { value: new THREE.Color(0x222233) },
      uSeed: { value: 0.1 + index * 0.137 }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(-0.5, 0.7, 0.4) }, uDamage: { value: 0 },
    },
  });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), material));
  g.add(atmosphere(radius, b));
  // anillo de captura: se tiñe del color del dueño y crece con el progreso
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 1.35, radius * 1.5, 96),
    new THREE.MeshBasicMaterial({ color: 0x9aa3c7, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2 + 0.25;
  g.add(ring);
  if (index % 2 === 0) {
    const belt = new THREE.Mesh(
      new THREE.RingGeometry(radius * 1.7, radius * 2.3, 96),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(b).multiplyScalar(0.7), transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }),
    );
    belt.rotation.x = -Math.PI / 2 + 0.25;
    g.add(belt);
  }
  return { group: g, material, ring };
}

// pasillo que une un módulo con el módulo al que se acopló
export function buildConnector(side: Owner, length: number): THREE.Group {
  return assemble(connectorDesign(length), side, []);
}

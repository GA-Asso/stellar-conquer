// El aspecto de cada mapa de Conquista: color del cielo, luz del sol, rocas y ruinas bajo el plano de juego, y los
// modelos de los planetas especiales. Nada de esto toca las reglas.
import * as THREE from 'three';
import type { SkyColors } from '../render/scene';
import type { Trait } from './maps';
import { box, cyl, Kit, ring, type Model, type Slot, type V3 } from './models';

interface Theme {
  sky: SkyColors;
  sun: number;
  power: number;
  fill: number;
  rock: number;
  accent: string;
}
/** uno por mapa, en el orden de maps.ts */
export const THEMES: Theme[] = [
  {
    sky: { blue: '#16336f', violet: '#6a35b8', vein: '#fdd924', shift: 31.7 },
    sun: 0xfff0dc,
    power: 3.4,
    fill: 0x7a8cff,
    rock: 0x24222c,
    accent: '#fdda24',
  },
  {
    sky: { blue: '#0a5f86', violet: '#1c9aa6', vein: '#b9fff4', shift: 17.3 },
    sun: 0xe4fbff,
    power: 3.2,
    fill: 0x35c9d8,
    rock: 0x1d3038,
    accent: '#6ff5e6',
  },
  {
    sky: { blue: '#7a3114', violet: '#c65a22', vein: '#ffc06a', shift: 43.1 },
    sun: 0xffd2a0,
    power: 3.7,
    fill: 0xb0603c,
    rock: 0x3a2820,
    accent: '#ffab4d',
  },
  {
    sky: { blue: '#1a5c3c', violet: '#4a9a48', vein: '#e2ff8a', shift: 23.9 },
    sun: 0xf6ffd8,
    power: 3.2,
    fill: 0x59b57c,
    rock: 0x283026,
    accent: '#b6f36a',
  },
  {
    sky: { blue: '#38136a', violet: '#b83ab0', vein: '#ff9df0', shift: 57.7 },
    sun: 0xffe2f6,
    power: 3.2,
    fill: 0x9b5cff,
    rock: 0x2c2036,
    accent: '#e58bff',
  },
  {
    sky: { blue: '#651a26', violet: '#b5303a', vein: '#ff8a5c', shift: 37.3 },
    sun: 0xffd9c8,
    power: 3.6,
    fill: 0x8a4a68,
    rock: 0x2c2326,
    accent: '#ff7a5c',
  },
];

/** piedra facetada, con golpes */
function rock(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 2),
    pos = g.attributes.position,
    v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = 0.72 + 0.4 * Math.abs(Math.sin(v.x * 5.1 + v.y * 3.7) * Math.cos(v.z * 4.3 - v.x * 2));
    pos.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}
/** punta de cristal de seis caras, con la base en el origen */
const shard = (r: number, h: number) => {
  const top = cyl(0, r, h * 0.32, 6).translate(0, h * 0.84, 0),
    body = cyl(r, r * 0.62, h * 0.68, 6).translate(0, h * 0.34, 0);
  return [top, body];
};

const crystalMat = (c: string) =>
  new THREE.MeshStandardMaterial({
    color: c,
    emissive: c,
    emissiveIntensity: 0.55,
    metalness: 0.15,
    roughness: 0.12,
    flatShading: true,
  });

type Place = (i: number, out: { p: THREE.Vector3; s: number }) => void;
const wide = () => Math.random() + Math.random() - 1;
/** dónde flotan las rocas de cada mapa, siempre por debajo del plano de juego */
const BELTS: { n: number; at: Place }[] = [
  {
    n: 260,
    at: (i, o) => {
      const u = (i / 260) * 2 - 1;
      o.p.set(u * 150, -34 - Math.random() * 30, Math.sin(u * 2.4) * 34 + wide() * 26);
      o.s = 0.3 + Math.random() ** 5 * 3;
    },
  },
  // un anillo ancho alrededor del centro
  {
    n: 300,
    at: (i, o) => {
      const a = (i / 300) * Math.PI * 2,
        r = 58 + wide() * 13;
      o.p.set(Math.cos(a) * r, -26 - Math.random() * 12, Math.sin(a) * r * 0.9);
      o.s = 0.3 + Math.random() ** 4 * 2.4;
    },
  },
  // dos muros de escombros que separan las tres rutas
  {
    n: 320,
    at: (i, o) => {
      const side = i % 2 ? 1 : -1;
      o.p.set((Math.random() * 2 - 1) * 58, -9 - Math.random() * 9, side * 14.5 + wide() * 3.4);
      o.s = 0.4 + Math.random() ** 3 * 2.3;
    },
  },
  // rocas por todas partes, de muchos tamaños
  {
    n: 420,
    at: (_, o) => {
      o.p.set((Math.random() * 2 - 1) * 125, -20 - Math.random() * 44, (Math.random() * 2 - 1) * 78);
      o.s = 0.35 + Math.random() ** 6 * 6;
    },
  },
  // dos corrientes que caen en espiral hacia el centro
  {
    n: 280,
    at: (i, o) => {
      const k = i / 280,
        a = k * 5 + (i % 2) * Math.PI,
        r = 14 + k * 92 + wide() * 7;
      o.p.set(Math.cos(a) * r, -42 + k * 18 - Math.random() * 6, Math.sin(a) * r * 0.75);
      o.s = 0.3 + Math.random() ** 5 * 2.4;
    },
  },
  {
    n: 220,
    at: (_, o) => {
      const a = Math.random() * 7,
        r = 30 + Math.random() * 90;
      o.p.set(Math.cos(a) * r, -30 - Math.random() * 26, Math.sin(a) * r * 0.7);
      o.s = 0.3 + Math.random() ** 4 * 2.6;
    },
  },
];

/** decorado bajo el plano de juego; `spin` es lo que gira despacio */
export function buildScenery(map: number): { group: THREE.Group; spin: THREE.Object3D[] } {
  const group = new THREE.Group(),
    spin: THREE.Object3D[] = [],
    theme = THEMES[map],
    belt = BELTS[map];
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    sc = new THREE.Vector3(),
    o = { p: new THREE.Vector3(), s: 1 };
  const rocks = new THREE.InstancedMesh(
    rock(),
    new THREE.MeshStandardMaterial({ color: theme.rock, roughness: 0.95, metalness: 0.1, flatShading: true }),
    belt.n,
  );
  for (let i = 0; i < belt.n; i++) {
    belt.at(i, o);
    rocks.setMatrixAt(i, m.compose(o.p, q.random(), sc.setScalar(o.s)));
  }
  group.add(rocks);

  if (map === 1 || map === 3) {
    // cristales sueltos entre las rocas
    const k = new Kit(0.3),
      n = map === 1 ? 46 : 26;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        r = map === 1 ? 54 + wide() * 12 : 20 + Math.random() * 70,
        at: V3 = [Math.cos(a) * r, -24 - Math.random() * 8, Math.sin(a) * r * 0.85],
        rot: V3 = [wide() * 1.3, a, wide() * 1.3],
        h = 2 + Math.random() ** 2 * 7;
      for (const g of shard(h * 0.17, h)) k.add('glow', g, at, rot);
    }
    group.add(new THREE.Mesh(k.build().glow!, crystalMat(theme.accent)));
  }
  if (map === 5 || map === 2) group.add(ruin(map === 5 ? 40 : 26, map === 5 ? -24 : -40, spin));
  return { group, spin };
}

/** anillo de una estación gigantesca, partido en trozos */
function ruin(r: number, y: number, spin: THREE.Object3D[]): THREE.Object3D {
  const k = new Kit(0.1),
    seg = 26;
  for (let i = 0; i < seg; i++) {
    if ([4, 5, 11, 12, 13, 20].includes(i)) continue; // lo que falta
    const a = (i / seg) * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      rot: V3 = [wide() * 0.05, -a, wide() * 0.05],
      len = (Math.PI * 2 * r) / seg;
    k.add('hull', box(5.6, 2.2, len * 0.93), [c * r, 0, s * r], rot);
    k.add('dark', box(3.2, 1.2, len * 0.97), [c * r, 1.6, s * r], rot);
    if (i % 3 === 0) k.add('dark', cyl(0.5, 1.2, 5, 8), [c * r, 4, s * r], rot);
    if (i % 4 === 1) k.add('hull', box(9, 0.8, 1.6), [c * (r - 6), 0, s * (r - 6)], rot);
  }
  const model = k.build(),
    g = new THREE.Group();
  g.add(
    new THREE.Mesh(model.hull, new THREE.MeshStandardMaterial({ color: 0x5a5058, roughness: 0.8, metalness: 0.5 })),
    new THREE.Mesh(model.dark, new THREE.MeshStandardMaterial({ color: 0x2c2930, roughness: 0.85, metalness: 0.5 })),
  );
  g.position.y = y;
  g.rotation.set(0.1, 0, -0.07);
  spin.push(g);
  return g;
}

// ---------- planetas especiales ----------

/** fortaleza: muralla de bastiones con cañones; lleva el color de su dueño */
export function fortress(r: number): Model {
  const k = new Kit(0.3),
    seg = 8;
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      rot: V3 = [0, -a, 0],
      len = (Math.PI * 2 * r) / seg;
    k.add('hull', box(1.1, 2.1, len * 0.8), [c * r, 0, s * r], rot);
    k.add('dark', box(1.5, 0.5, len * 0.84), [c * r, 1.1, s * r], rot);
    k.add('glow', box(0.08, 0.2, len * 0.55), [c * (r + 0.58), 0.1, s * (r + 0.58)], rot);
    const b = a + Math.PI / seg,
      bc = Math.cos(b),
      bs = Math.sin(b);
    k.add('dark', cyl(0.95, 1.25, 3, 6), [bc * r, 0.3, bs * r], [0, -b, 0]);
    k.add('team', cyl(1.1, 0.95, 0.5, 6), [bc * r, 2, bs * r], [0, -b, 0]);
    k.add('hull', cyl(0.13, 0.16, 2.6, 8), [bc * (r + 1.3), 2.4, bs * (r + 1.3)], [0, -b, -1.25]);
  }
  return k.build();
}

/** portal: aro de metal con un remolino de luz dentro */
function gate(r: number, color: string) {
  const g = new THREE.Group(),
    k = new Kit(0.3),
    seg = 10;
  k.add('dark' as Slot, ring(r, r * 0.09), [0, 0, 0]);
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    k.add(i % 5 ? 'hull' : 'gold', box(r * 0.3, r * 0.2, r * 0.3), [Math.cos(a) * r, 0, Math.sin(a) * r], [0, -a, 0]);
  }
  const model = k.build();
  g.add(
    new THREE.Mesh(model.dark, new THREE.MeshStandardMaterial({ color: 0x4b4560, roughness: 0.6, metalness: 0.7 })),
    new THREE.Mesh(model.hull, new THREE.MeshStandardMaterial({ color: 0xb9b4cf, roughness: 0.5, metalness: 0.6 })),
    new THREE.Mesh(model.gold, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.8) })),
  );
  const swirl = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(color) } },
      vertexShader:
        'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vU; uniform float uT; uniform vec3 uC;
      void main() { float r = length(vU); if (r > 1.0) discard; float a = atan(vU.y, vU.x);
        float arms = 0.5 + 0.5 * sin(a * 3.0 + 9.0 * log(max(r, 0.04)) + uT * 2.6), fine = 0.5 + 0.5 * sin(a * 7.0 + 15.0 * log(max(r, 0.04)) + uT * 3.7);
        float v = (arms * arms * 0.7 + fine * 0.2) * smoothstep(1.0, 0.8, r) * smoothstep(0.0, 0.35, r) + smoothstep(0.3, 0.0, r) * 1.1;
        gl_FragColor = vec4(mix(uC, vec3(1.0), smoothstep(0.35, 0.0, r) * 0.7) * v, 1.0); }`,
    }),
  );
  g.add(swirl);
  return {
    g,
    tick: (t: number) => {
      swirl.material.uniforms.uT.value = t;
    },
  };
}

/** lo que se añade alrededor de un planeta especial; la fortaleza la monta la vista porque cambia de color */
export function dressTrait(
  trait: Trait,
  r: number,
  seed: number,
  accent: string,
): { group: THREE.Group; tick?: (t: number) => void } | null {
  if (trait === 'crystal') {
    const k = new Kit(0.3),
      group = new THREE.Group(),
      up = new THREE.Vector3(0, 1, 0),
      n = new THREE.Vector3(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler();
    // racimos repartidos por toda la esfera, con más puntas en el medio de cada uno
    for (let i = 0; i < 13; i++) {
      const y = 1 - (i + 0.5) / 6.5,
        a = i * 2.39996 + seed,
        w = Math.sqrt(Math.max(0, 1 - y * y));
      for (let j = 0; j < 4; j++) {
        n.set(
          Math.cos(a) * w + Math.sin(j * 9 + i) * 0.16,
          y + Math.sin(j * 5 + i * 3) * 0.16,
          Math.sin(a) * w + Math.cos(j * 7 + i) * 0.16,
        ).normalize();
        e.setFromQuaternion(q.setFromUnitVectors(up, n));
        const h = r * (j ? 0.3 : 0.52),
          at = n.clone().multiplyScalar(r * 0.94);
        for (const g of shard(h * 0.2, h)) k.add('glow', g, at.toArray(), [e.x, e.y, e.z]);
      }
    }
    const mesh = new THREE.Mesh(k.build().glow!, crystalMat('#7ffbe8'));
    mesh.castShadow = true;
    group.add(mesh);
    return {
      group,
      tick: t => {
        group.rotation.y = t * 0.07;
      },
    };
  }
  if (trait === 'gate') {
    const { g, tick } = gate(r * 1.05, accent),
      group = new THREE.Group();
    g.position.set(0, r * 1.55, -r * 0.9);
    g.rotation.x = 0.75;
    group.add(g);
    return { group, tick };
  }
  return null;
}

/** hilo de luz entre los dos portales, por debajo de los planetas */
export function gateLink(
  a: THREE.Vector3,
  b: THREE.Vector3,
  color: string,
): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const d = b.clone().sub(a),
    g = new THREE.PlaneGeometry(d.length(), 3).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(color) } },
      vertexShader:
        'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vU; uniform float uT; uniform vec3 uC; void main() { float x = abs(vU.y - 0.5) * 2.0;
      float dash = smoothstep(0.5, 0.9, fract(vU.x * 26.0 - uT * 0.9)) + smoothstep(0.5, 0.9, fract(-vU.x * 26.0 - uT * 0.9));
      gl_FragColor = vec4(uC * (0.12 + 0.35 * dash) * smoothstep(1.0, 0.0, x), 1.0); }`,
    }),
  );
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.position.y = -9;
  m.rotation.y = -Math.atan2(d.z, d.x);
  return m;
}

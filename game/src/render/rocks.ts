// Yacimientos: roca con cráteres, polvo y vetas del mineral que esconde, calculados en la GPU, y cristales con luz
// interior. Lumen: racimos de prismas dorados. Metal: vetas de cobre pulido. Energía: cristal violeta que flota.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE } from '../conquest/planet';
import type { AsteroidKind } from '../sim/types';

interface Look {
  base: string;
  dust: string;
  vein: string;
  glow: number;
  metal: number;
}
const LOOK: Record<AsteroidKind | 'moon', Look> = {
  lumen: { base: '#2b2734', dust: '#6d6672', vein: '#ffc21f', glow: 1.5, metal: 0 },
  metal: { base: '#38302c', dust: '#84766b', vein: '#d98a52', glow: 0.05, metal: 0.95 },
  energy: { base: '#1d1a2e', dust: '#4b4668', vein: '#8a63ff', glow: 1.7, metal: 0 },
  moon: { base: '#4c4e55', dust: '#a5a49f', vein: '#4c4e55', glow: 0, metal: 0 },
};

const rockCache = new Map<string, THREE.MeshStandardMaterial>();
/** roca procedural: el relieve fino sale del mismo ruido que pinta el polvo y las vetas */
export function rockMaterial(kind: keyof typeof LOOK): THREE.MeshStandardMaterial {
  let m = rockCache.get(kind);
  if (m) return m;
  const l = LOOK[kind],
    c = (hex: string) => ({ value: new THREE.Color(hex) });
  m = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, {
      uBase: c(l.base),
      uDust: c(l.dust),
      uVein: c(l.vein),
      uGlow: { value: l.glow },
      uMetal: { value: l.metal },
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRk;')
      // cada roca muestrea el ruido en otro sitio: ninguna repite la cara de otra
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRk = position + fract(modelMatrix[3].xyz * 0.173) * 40.0;',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 vRk; uniform vec3 uBase, uDust, uVein; uniform float uGlow, uMetal;
      ${NOISE}
      float crater(vec3 p) {
        vec3 i = floor(p), f = fract(p); float h = 0.0;
        for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) for (int z = 0; z < 2; z++) {
          vec3 g = vec3(float(x), float(y), float(z)), o = 0.25 + 0.5 * vec3(h31(i + g), h31(i + g + 3.1), h31(i + g + 7.7));
          float r = 0.16 + 0.26 * h31(i + g + 1.7), d = length(g + o - f) / r;
          h += d < 1.25 ? (smoothstep(0.75, 1.0, d) * smoothstep(1.25, 1.0, d) * 0.5 - smoothstep(0.95, 0.2, d)) * r : 0.0;
        }
        return h;
      }
      float relief, vein;`,
      )
      .replace(
        '#include <color_fragment>',
        `
        float grain = fbm(vRk * 1.5, 5), pits = crater(vRk * 0.55) + crater(vRk * 1.3 + 9.0) * 0.45;
        float crackle = 1.0 - abs(2.0 * fbm(vRk * 0.62 + 5.0, 4) - 1.0);
        vein = smoothstep(${kind === 'metal' ? '0.9, 0.97' : '0.955, 0.99'}, crackle) * smoothstep(0.35, 0.6, vn(vRk * 0.5 + 20.0));
        relief = grain * 0.55 + pits * 1.5 - vein * 0.12;
        diffuseColor.rgb = mix(uBase, uDust, smoothstep(0.3, 0.72, grain + pits * 0.5)) * (0.72 + 0.5 * vn(vRk * 6.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, uVein, vein * max(uMetal, 0.6));`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, vein * uMetal);',
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vein * uMetal;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        { vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1); vec3 grad = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2);
          normal = normalize(abs(det) * normal + grad * 0.9); }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uVein * vein * uGlow;',
      );
  };
  m.defines!.PLAIN = '';
  m.customProgramCacheKey = () => `rock-${kind}`;
  rockCache.set(kind, m);
  return m;
}

/** cristal: cuerpo oscuro y saturado, aristas claras y luz que sube por dentro */
function crystalMaterial(deep: string, bright: string, power: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: deep,
    roughness: 0.12,
    metalness: 0.1,
    flatShading: true,
    envMapIntensity: 1.6,
  });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uBright: { value: new THREE.Color(bright) }, uPower: { value: power } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRk = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vRk; uniform vec3 uBright; uniform float uPower;\n${NOISE}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
        float inner = fbm(vec3(vRk.x * 1.8, vRk.y * 0.55, vRk.z * 1.8) + 3.0, 4);
        totalEmissiveRadiance += uBright * uPower * (0.1 + edge * 0.85 + smoothstep(0.5, 0.78, inner) * 0.9);`,
      );
  };
  m.defines!.PLAIN = '';
  m.customProgramCacheKey = () => 'crystal';
  return m;
}
const CRYSTAL = {
  lumen: crystalMaterial('#b36a00', '#ffb71a', 0.75),
  energy: crystalMaterial('#3a1aa8', '#9a78ff', 0.95),
};

let haloTex: THREE.Texture | null = null;
function halo(color: string, size: number, opacity: number): THREE.Sprite {
  if (!haloTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!,
      gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i++) gr.addColorStop(i / 10, `rgba(255,255,255,${(1 - i / 10) ** 2.6})`);
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 128);
    haloTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTex,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  s.scale.setScalar(size);
  return s;
}

function valueNoise(seed: number) {
  const h = (x: number, y: number, z: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 13.13) * 43758.5453;
    return n - Math.floor(n);
  };
  const u = (t: number) => t * t * (3 - 2 * t),
    lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return (x: number, y: number, z: number) => {
    const ix = Math.floor(x),
      iy = Math.floor(y),
      iz = Math.floor(z),
      fx = u(x - ix),
      fy = u(y - iy),
      fz = u(z - iz);
    const c = (dx: number, dy: number, dz: number) => h(ix + dx, iy + dy, iz + dz);
    return lerp(
      lerp(lerp(c(0, 0, 0), c(1, 0, 0), fx), lerp(c(0, 1, 0), c(1, 1, 0), fx), fy),
      lerp(lerp(c(0, 0, 1), c(1, 0, 1), fx), lerp(c(0, 1, 1), c(1, 1, 1), fx), fy),
      fz,
    );
  };
}

/** pedazo de roca: bultos grandes y dos o tres golpes que aplanan una cara */
export function rockGeometry(radius: number, seed: number, detail = 7, flat = 0.78): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo);
  const n = valueNoise(seed),
    p = geo.attributes.position,
    v = new THREE.Vector3();
  const cuts = [0, 1, 2].map(i =>
    new THREE.Vector3(n(seed, i, 1) - 0.5, n(seed, i, 2) - 0.5, n(seed, i, 3) - 0.5).normalize(),
  );
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let k = 0.72 + 0.46 * n(v.x * 1.5 + 5, v.y * 1.5, v.z * 1.5) + 0.16 * n(v.x * 4 + 2, v.y * 4 + 9, v.z * 4);
    for (const c of cuts) {
      const d = v.dot(c);
      if (d > 0.62) k = Math.min(k, (0.7 / d) * 0.98 + 0.06 * n(v.x * 7, v.y * 7, v.z * 7));
    }
    p.setXYZ(i, v.x * radius * k, v.y * radius * k * flat, v.z * radius * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/** prisma hexagonal rematado en punta desviada, como el cuarzo */
function crystal(h: number, r: number, lean: number): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(r, r * 0.82, h, 6, 1, true).translate(0, h / 2, 0);
  const tip = new THREE.ConeGeometry(r, r * 2.1, 6, 1, true).translate(0, h + r * 1.05, 0);
  const p = tip.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > h + 0.01) p.setX(i, p.getX(i) + lean * r);
  return mergeGeometries([body, tip])!;
}

const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
/** funde las piezas: hay cientos de yacimientos y cada malla es un dibujo */
const fuse = (list: THREE.BufferGeometry[], mat: THREE.Material) => {
  const clean = list.map(g => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    return n;
  });
  return new THREE.Mesh(mergeGeometries(clean)!, mat);
};

export function buildAsteroid(kind: AsteroidKind, radius: number, seed: number): THREE.Group {
  let st = seed * 9301 + 49297;
  const rnd = () => {
    st = (st * 16807) % 2147483647;
    return st / 2147483647;
  };
  const g = new THREE.Group(),
    rocks: THREE.BufferGeometry[] = [],
    gems: THREE.BufferGeometry[] = [];
  rocks.push(kind === 'energy' ? rockGeometry(radius * 0.9, seed, 7, 0.5) : rockGeometry(radius * 1.08, seed));
  // esquirlas sueltas alrededor
  for (let i = 0; i < 5; i++) {
    const a = rnd() * 6.283,
      d = radius * (1.25 + rnd() * 0.75);
    rocks.push(
      place(
        rockGeometry(radius * (0.07 + rnd() * 0.15), seed + i * 7 + 1, 2),
        Math.cos(a) * d,
        (rnd() - 0.5) * radius * 1.1,
        Math.sin(a) * d,
      ),
    );
  }
  // racimo que brota de un punto de la cara de arriba
  const cluster = (cx: number, cy: number, cz: number, n: number, size: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rnd() * 0.7,
        tilt = i === 0 ? rnd() * 0.15 : 0.3 + rnd() * 0.6;
      const h = size * (i === 0 ? 1.15 : 0.4 + rnd() * 0.55);
      gems.push(
        place(
          crystal(h, size * (i === 0 ? 0.2 : 0.09 + rnd() * 0.08), (rnd() - 0.5) * 0.8),
          cx,
          cy,
          cz,
          Math.sin(a) * tilt,
          rnd() * 3,
          -Math.cos(a) * tilt,
        ),
      );
    }
  };
  if (kind === 'lumen') {
    cluster((rnd() - 0.5) * radius * 0.4, radius * 0.5, (rnd() - 0.5) * radius * 0.4, 8, radius);
    for (let i = 0; i < 2; i++) {
      const a = rnd() * 6.283;
      cluster(Math.cos(a) * radius * 0.62, radius * 0.28, Math.sin(a) * radius * 0.62, 4, radius * 0.45);
    }
    const h = halo('#ffb300', radius * 3.6, 0.2);
    h.position.y = radius * 0.9;
    g.add(h);
  } else if (kind === 'energy') {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + rnd();
      cluster(Math.cos(a) * radius * 0.6, radius * 0.2, Math.sin(a) * radius * 0.6, 4, radius * 0.6);
    }
    const gem = new THREE.Group(),
      parts: THREE.BufferGeometry[] = [];
    gem.name = 'gem';
    gem.position.y = radius * 1.35;
    parts.push(
      new THREE.CylinderGeometry(0, radius * 0.5, radius * 1.15, 6, 1, true).translate(0, radius * 0.575, 0),
      new THREE.CylinderGeometry(radius * 0.5, 0, radius * 0.85, 6, 1, true).translate(0, -radius * 0.425, 0),
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + rnd();
      parts.push(
        place(
          new THREE.OctahedronGeometry(radius * (0.07 + rnd() * 0.09), 0).scale(1, 2, 1),
          Math.cos(a) * radius * 1.05,
          (rnd() - 0.5) * radius * 0.8,
          Math.sin(a) * radius * 1.05,
          rnd(),
          rnd(),
          rnd(),
        ),
      );
    }
    gem.add(fuse(parts, CRYSTAL.energy), halo('#7d5cff', radius * 4.4, 0.3));
    g.add(gem);
  }
  g.add(fuse(rocks, rockMaterial(kind)));
  if (gems.length) g.add(fuse(gems, CRYSTAL[kind === 'energy' ? 'energy' : 'lumen']));
  g.rotation.set((rnd() - 0.5) * 0.3, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.3);
  return g;
}

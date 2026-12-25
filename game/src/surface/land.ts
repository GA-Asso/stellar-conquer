// El paisaje de un mundo: suelo, cielo, plantas y agua. Está pensado para gastar poco: el cielo se pinta una sola vez, las
// plantas van en una llamada de dibujo por clase y el relieve fino lo pone el sombreador, no la malla.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE } from '../conquest/planet';
import { dice, EDGE, HALF, type Ground, PAD } from './ground';
import type { Land, Prop } from './worlds';

export const SUN = new THREE.Vector3(-0.55, 0.52, -0.62).normalize();
const SEGMENTS = 176;

/** ruido barato en el plano, para el grano del suelo y las olas */
const GRAIN = `float gh(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`;

/** un color claro bajo este sol pasaría del blanco y el resplandor borraría la escena: se limita su brillo */
function matte(hex: string, top = 0.3): THREE.Color {
  const c = new THREE.Color(hex), l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  return c.multiplyScalar(Math.min(1, top / Math.max(l, 0.01)));
}

function soil(land: Land, ground: Ground): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(HALF * 2, HALF * 2, SEGMENTS, SEGMENTS).rotateX(-Math.PI / 2), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, ground.height(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const [low, mid, high, side] = land.ground.map(c => matte(c)), c = new THREE.Color(), color = new Float32Array(pos.count * 3), n = geo.attributes.normal;
  const base = land.sea ?? -land.amp * 0.3, span = land.amp * 0.55 + land.ridge * 0.5, ss = THREE.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    const k = (pos.getY(i) - base) / span;
    c.copy(low).lerp(mid, ss(k, 0.05, 0.45)).lerp(high, ss(k, 0.6, 1.25)).lerp(side, 1 - ss(n.getY(i), 0.62, 0.86));
    c.toArray(color, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vGround;\n${GRAIN}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float g1 = gn(vGround.xz * 0.35), g2 = gn(vGround.xz * 2.3 + 7.0), g3 = gn(vGround.xz * 9.0);
        diffuseColor.rgb *= 0.66 + 0.4 * g1 + 0.2 * g2 + 0.16 * g3 * smoothstep(60.0, 10.0, vViewPosition.z);
        diffuseColor.rgb *= 1.0 - 0.16 * smoothstep(0.42, 0.5, abs(fract(vGround.y * 0.55 + g1 * 0.5) - 0.5));`)
      // relieve fino: la malla es sencilla, pero de cerca el suelo tiene bultos y grietas que reciben luz
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float close = smoothstep(75.0, 8.0, vViewPosition.z);
        if (close > 0.0) { vec2 q = vGround.xz * 2.1; vec2 e = vec2(0.12, 0.0); float h0 = gn(q) + 0.45 * gn(q * 3.7);
          vec2 slope = vec2(gn(q + e) + 0.45 * gn((q + e) * 3.7) - h0, gn(q + e.yx) + 0.45 * gn((q + e.yx) * 3.7) - h0);
          normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz * 0.9 * close); }`);
  };
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true;
  return mesh;
}

/** el cielo entero, con su luna y sus nubes, en un cubo que se calcula una vez */
function paintSky(renderer: THREE.WebGLRenderer, land: Land): THREE.WebGLCubeRenderTarget {
  const cube = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType }), c = (hex: string) => ({ value: new THREE.Color(hex) }), r = dice(land.seed);
  const moon = new THREE.Vector3(0.5 + r() * 0.5, 0.42 + r() * 0.2, -0.9).normalize();
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uTop: c(land.sky.top), uLow: c(land.sky.low), uSunC: c(land.sky.sun), uMoonC: c(land.sky.moon), uSun: { value: SUN }, uMoon: { value: moon }, uClouds: { value: land.sky.clouds }, uSeed: { value: land.seed } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uTop, uLow, uSunC, uMoonC, uSun, uMoon; uniform float uClouds, uSeed; ${NOISE}
      void main() { vec3 d = normalize(vD); float up = max(d.y, 0.0), s = max(dot(d, uSun), 0.0);
        vec3 col = mix(uLow, uTop, pow(smoothstep(0.0, 0.75, up), 0.62)) * 0.62;
        // un mundo vecino, enorme, medio hundido en el aire
        vec3 a = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0))), b = cross(a, uMoon); vec2 q = vec2(dot(d, a), dot(d, b)) / 0.27; float m = dot(q, q);
        if (m < 1.0 && dot(d, uMoon) > 0.0) { vec3 n = a * q.x + b * q.y - uMoon * sqrt(1.0 - m); float lit = smoothstep(-0.15, 0.9, dot(n, normalize(uSun + vec3(0.0, 0.3, 0.0))));
          float band = fbm(vec3(q.x * 1.2, q.y * 6.0, uSeed) + fbm(vec3(q * 3.0, uSeed), 3), 5); vec3 body = mix(uMoonC * 0.45, mix(uMoonC, vec3(1.0), 0.45), smoothstep(0.3, 0.7, band)) * (0.12 + lit);
          col = mix(col, body, smoothstep(1.0, 0.97, m) * (0.45 + 0.4 * smoothstep(0.05, 0.6, up))); }
        // aro inclinado del vecino
        vec2 w = vec2(q.x * 0.94 + q.y * 0.34, (q.y * 0.94 - q.x * 0.34) * 4.6); float rr = length(w);
        if (dot(d, uMoon) > 0.0 && !(m < 1.0 && w.y > 0.0)) col += uMoonC * smoothstep(1.35, 1.42, rr) * smoothstep(2.05, 1.95, rr) * (0.18 + 0.22 * vn(vec3(rr * 22.0, 1.0, 1.0)));
        col += uSunC * (pow(s, 900.0) * 3.0 + pow(s, 60.0) * 0.3 + pow(s, 7.0) * 0.16);
        vec2 p = d.xz / (up + 0.16); float cl = fbm(vec3(p * 1.1, uSeed) + fbm(vec3(p * 2.0, uSeed + 4.0), 3) * 0.8, 6);
        cl = smoothstep(0.78, 1.12, cl + 0.2 + uClouds * 0.12) * smoothstep(0.02, 0.22, up);
        col = mix(col, mix(uLow, vec3(1.0), 0.45) * (0.7 + 0.4 * s), cl * 0.8);
        gl_FragColor = vec4(d.y < 0.0 ? uLow * 0.62 : col, 1.0); }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
  new THREE.CubeCamera(0.1, 100, cube).update(renderer, new THREE.Scene().add(dome));
  dome.geometry.dispose(); mat.dispose();
  return cube;
}

/** pinta una pieza de un tono: así toda la planta es una sola malla */
function tone(g: THREE.BufferGeometry, from: number, to = from): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g, p = out.attributes.position, c = new Float32Array(p.count * 3);
  out.computeBoundingBox(); const { min, max } = out.boundingBox!;
  for (let i = 0; i < p.count; i++) c.fill(from + (to - from) * ((p.getY(i) - min.y) / (max.y - min.y || 1)), i * 3, i * 3 + 3);
  out.deleteAttribute('uv'); out.setAttribute('color', new THREE.BufferAttribute(c, 3)); out.computeVertexNormals();
  return out;
}
/** cada planta o piedra mide más o menos 1 y se apoya en y = 0 */
function shape(kind: Prop): THREE.BufferGeometry {
  const r = dice(kind.length * 7 + kind.charCodeAt(0)), parts: THREE.BufferGeometry[] = [], cone = (a: number, b: number, h: number, seg: number) => new THREE.CylinderGeometry(a, b, h, seg);
  if (kind === 'rock') {
    const g = new THREE.IcosahedronGeometry(0.6, 1), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.78 + 0.35 * Math.abs(Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 6 - v.x * 3)); p.setXYZ(i, v.x * k * 1.15, v.y * k * 0.85 + 0.25, v.z * k); }
    parts.push(tone(g, 0.6, 1.15));
  } else if (kind === 'crystal') for (let i = 0; i < 6; i++) {
    const h = i ? 0.35 + r() * 0.5 : 1.25, w = h * 0.16, a = i * 1.26, lean = i ? 0.35 + r() * 0.4 : 0.06;
    for (const g of [cone(w, w * 0.6, h * 0.75, 6).translate(0, h * 0.375, 0), cone(0, w, h * 0.3, 6).translate(0, h * 0.9, 0)]) parts.push(tone(g, 0.5, 1.2).rotateZ(-lean).rotateY(a).translate(Math.cos(a) * 0.12, -0.05, -Math.sin(a) * 0.12));
  } else if (kind === 'bulb') { // árbol de copas redondas
    parts.push(tone(cone(0.035, 0.09, 0.8, 6).translate(0, 0.4, 0), 0.22, 0.35));
    for (const [x, y, z, s] of [[0, 0.92, 0, 0.36], [0.27, 0.72, 0.08, 0.23], [-0.22, 0.76, -0.15, 0.25], [-0.03, 0.68, 0.27, 0.2]]) parts.push(tone(new THREE.IcosahedronGeometry(s, 1).scale(1, 0.78, 1).translate(x, y, z), 0.45, 1.15));
  } else if (kind === 'pine') {
    parts.push(tone(cone(0.03, 0.06, 0.4, 5).translate(0, 0.2, 0), 0.25));
    for (let i = 0; i < 4; i++) parts.push(tone(cone(0.02, 0.3 - i * 0.062, 0.36, 7).rotateY(i).translate(0, 0.38 + i * 0.21, 0), 0.4, 1.1));
  } else if (kind === 'basalt') for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = Math.sqrt(i) * 0.15, h = (1.15 - d * 1.5) * (0.65 + r() * 0.5);
    parts.push(tone(cone(0.13, 0.14, h, 6).translate(Math.cos(a) * d, h / 2 - 0.08, Math.sin(a) * d), 0.45, 1.1));
  } else if (kind === 'tuft') for (let i = 0; i < 6; i++) { // mata de hierba: una hoja, un triángulo
    const a = i * 1.05 + r(), h = 0.5 + r() * 0.6, blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.06, 0, 0, 0.06, 0, 0, 0, h, 0], 3));
    blade.computeVertexNormals();
    parts.push(tone(blade, 0.4, 1.35).rotateX(0.2 + r() * 0.4).rotateY(a).translate(Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1));
  } else if (kind === 'flask') { // frasco silvestre: vidrio de color y corcho
    parts.push(tone(new THREE.LatheGeometry([[0, 0], [0.34, 0.02], [0.4, 0.14], [0.36, 0.4], [0.15, 0.62], [0.13, 0.85], [0.19, 0.87], [0.19, 0.92], [0, 0.92]].map(([a, b]) => new THREE.Vector2(a, b)), 12), 0.5, 1.25), tone(cone(0.14, 0.11, 0.16, 8).translate(0, 0.98, 0), 0.3));
  } else for (let i = 0; i < 7; i++) { // coral: brazos con la punta hinchada
    const a = i * 0.9, h = 0.45 + r() * 0.5, lean = 0.15 + r() * 0.5;
    parts.push(tone(cone(0.045, 0.07, h, 6).translate(0, h / 2, 0), 0.4, 0.9).rotateZ(-lean).rotateY(a), tone(new THREE.IcosahedronGeometry(0.1, 1).translate(0, h, 0), 0.95, 1.3).rotateZ(-lean).rotateY(a));
  }
  return mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g))!;
}

function plant(land: Land, ground: Ground, group: THREE.Group) {
  const r = dice(land.seed * 97), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  for (const x of land.props) {
    const color = matte(x.color, 0.4), hard = x.kind === 'crystal' || x.kind === 'flask', grass = x.kind === 'tuft';
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: grass ? THREE.DoubleSide : THREE.FrontSide, roughness: hard ? 0.2 : 0.85, metalness: hard ? 0.15 : 0, emissive: color, emissiveIntensity: x.glow ?? 0 });
    const mesh = new THREE.InstancedMesh(shape(x.kind), mat, x.n);
    let n = 0;
    for (let tries = 0; n < x.n && tries < x.n * 12; tries++) {
      // en grupos: queda más natural que repartidas por igual
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (EDGE + 22), cx = Math.cos(a) * d, cz = Math.sin(a) * d;
      for (let k = 1 + Math.floor(r() * (grass ? 14 : 4)); k > 0 && n < x.n; k--) {
        const px = cx + (r() - 0.5) * 16, pz = cz + (r() - 0.5) * 16, y = ground.height(px, pz);
        // la película se rueda alrededor de la pista: ahí solo crece hierba
        if (ground.busy(px, pz) || (!grass && Math.hypot(px - PAD.x, pz - PAD.z + 10) < 36) || y < (land.sea ?? -Infinity) + (x.kind === 'coral' ? -0.6 : 0.4) || Math.abs(ground.height(px + 1.5, pz) - y) > 2) continue;
        const size = x.size * (0.55 + r() ** 2 * 1.1);
        mesh.setMatrixAt(n, m.compose(p.set(px, y - 0.08 * size, pz), q.setFromEuler(e.set((r() - 0.5) * 0.2, r() * 7, (r() - 0.5) * 0.2)), s.setScalar(size)));
        mesh.setColorAt(n++, c.copy(color).offsetHSL((r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.1));
      }
    }
    mesh.count = n; mesh.receiveShadow = true; mesh.castShadow = !grass; mesh.computeBoundingSphere();
    group.add(mesh);
  }
}

function liquid(land: Land, time: { value: number }): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ color: land.liquid!.color, emissive: land.liquid!.color, emissiveIntensity: land.liquid!.glow, roughness: land.liquid!.glow ? 0.36 : 0.14, metalness: 0.2, transparent: true, opacity: 0.86 });
  mat.onBeforeCompile = s => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSea;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vSea; uniform float uTime;\n${GRAIN}\nfloat wave(vec2 p) { return gn(p * 0.35 + uTime * 0.35) + 0.5 * gn(p * 0.9 - uTime * 0.5); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float w0 = wave(vSea); vec2 slope = vec2(wave(vSea + vec2(0.35, 0.0)) - w0, wave(vSea + vec2(0.0, 0.35)) - w0);
        normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz * 0.9);`);
  };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), mat);
  m.position.y = land.sea!;
  return m;
}

/** motas de luz que flotan alrededor de quien mira */
function motes(color: string, height: number): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const n = 90, pos = new Float32Array(n * 3).map(() => Math.random()), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uAt: { value: new THREE.Vector3() }, uC: { value: new THREE.Color(color) }, uS: { value: height } },
    vertexShader: `uniform float uT, uS; uniform vec3 uAt; varying float vA; void main() { vec3 b = vec3(70.0, 22.0, 70.0), q = position * b + vec3(sin(uT * 0.3 + position.x * 60.0) * 2.0, uT * 0.35, cos(uT * 0.25 + position.z * 50.0) * 2.0);
      vec3 p = uAt + mod(q - uAt, b) - b * 0.5; vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = uS * 0.22 / -m.z; vA = (0.5 + 0.5 * sin(uT * 1.7 + position.y * 80.0)) * smoothstep(40.0, 20.0, -m.z) * smoothstep(1.5, 5.0, -m.z); }`,
    fragmentShader: 'uniform vec3 uC; varying float vA; void main() { float d = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(uC * d * d * vA * 0.8, 1.0); }' }));
  p.frustumCulled = false;
  return p;
}

export interface Landscape { group: THREE.Group; tick(t: number, around: THREE.Vector3): void; dispose(): void }
export function buildLandscape(renderer: THREE.WebGLRenderer, scene: THREE.Scene, land: Land, ground: Ground): Landscape {
  const group = new THREE.Group(), time = { value: 0 }, sky = paintSky(renderer, land), haze = new THREE.Color(land.sky.low);
  group.add(soil(land, ground));
  plant(land, ground, group);
  if (land.liquid) group.add(liquid(land, time));
  const dust = motes(land.accent, renderer.domElement.height); group.add(dust);
  const sun = new THREE.DirectionalLight(land.sky.sun, 2.9), air = new THREE.HemisphereLight(haze.clone().lerp(new THREE.Color('#ffffff'), 0.4), new THREE.Color(land.ground[0]), 1.15);
  // la sombra solo cubre lo que rodea al jugador: con un mapa pequeño basta
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.08;
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 10, far: 220 });
  group.add(sun, sun.target, air);
  scene.background = sky.texture;
  scene.fog = new THREE.FogExp2(haze.clone().multiplyScalar(0.62), 0.005);
  return {
    group,
    tick(t, around) {
      time.value = t; dust.material.uniforms.uT.value = t; dust.material.uniforms.uAt.value.copy(around);
      // de cuatro en cuatro metros: si la siguiera sin parar, los bordes de las sombras temblarían
      sun.target.position.set(Math.round(around.x / 4) * 4, around.y, Math.round(around.z / 4) * 4);
      sun.position.copy(sun.target.position).addScaledVector(SUN, 110);
    },
    dispose() { sky.dispose(); sun.shadow.map?.dispose(); },
  };
}

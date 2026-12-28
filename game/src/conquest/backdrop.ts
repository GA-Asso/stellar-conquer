// El fondo de cada mapa de Conquista: un astro gigantesco bajo la batalla y polvo que se mueve. El astro se pinta una sola
// vez en una textura con los mismos sombreadores de los planetas; después cada cuadro solo copia esa imagen, que no cuesta
// casi nada. El polvo se mueve entero en la GPU con una sola llamada de dibujo.
import * as THREE from 'three';
import { NOISE, PALETTE, SURFACE, VERT, type World } from './planet';

type Drift = 'rise' | 'fall' | 'swirl';
interface Backdrop {
  /** lugar y radio del astro */
  at: [number, number, number];
  r: number;
  world?: World;
  seed?: number;
  /** grietas de magma, 0..1 */ damage?: number;
  /** aro de polvo como el de Saturno */ ring?: string;
  /** en vez de un planeta: una estrella o un remolino que se traga la luz */ kind?: 'star' | 'vortex';
  /** halo y polvo */ glow: string;
  light: number;
  dust: { n: number; color: string; size: number; drift: Drift };
}
/** uno por mapa, en el orden de maps.ts */
export const BACKDROPS: Backdrop[] = [
  {
    at: [74, -150, 66],
    r: 74,
    world: 'gas',
    seed: 41,
    ring: '#e8cf9a',
    glow: '#8fa8ff',
    light: 0.5,
    dust: { n: 38, color: '#ffd98a', size: 1.2, drift: 'rise' },
  },
  {
    at: [-66, -150, 62],
    r: 80,
    world: 'ice',
    seed: 12,
    glow: '#7ff0ff',
    light: 0.42,
    dust: { n: 63, color: '#a8fff4', size: 1.3, drift: 'fall' },
  },
  {
    at: [66, -170, 82],
    r: 92,
    kind: 'star',
    glow: '#ff8a2e',
    light: 0.62,
    dust: { n: 71, color: '#ff9a4a', size: 1.4, drift: 'rise' },
  },
  {
    at: [-70, -150, 60],
    r: 84,
    world: 'terra',
    seed: 63,
    glow: '#9dff8a',
    light: 0.45,
    dust: { n: 71, color: '#d2ff7a', size: 1.7, drift: 'swirl' },
  },
  {
    at: [0, -120, 12],
    r: 118,
    kind: 'vortex',
    glow: '#c86bff',
    light: 0.55,
    dust: { n: 80, color: '#f0a8ff', size: 1.3, drift: 'swirl' },
  },
  {
    at: [70, -150, 66],
    r: 86,
    world: 'lava',
    seed: 27,
    damage: 0.9,
    glow: '#ff5a36',
    light: 0.55,
    dust: { n: 80, color: '#ff7a48', size: 1.4, drift: 'rise' },
  },
];

const FLAT =
  'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SIZE = 1024;
/** el astro ocupa esta parte de la textura: el resto es para el halo y el aro */
const FILL = 0.56;

/** pinta el astro en una textura con transparencia */
function bake(renderer: THREE.WebGLRenderer, b: Backdrop): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const scene = new THREE.Scene(),
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20),
    sun = new THREE.Vector3(-0.66, 0.72, 0.12).normalize();
  cam.position.z = 10;
  const glow = new THREE.Color(b.glow),
    trash: THREE.Mesh[] = [];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat);
    scene.add(m);
    trash.push(m);
    return m;
  };
  // halo de aire: más fuerte del lado del sol
  if (b.kind !== 'vortex')
    add(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uC: { value: glow }, uStar: { value: b.kind === 'star' ? 1 : 0 } },
        vertexShader: FLAT,
        fragmentShader: `varying vec2 vU; uniform vec3 uC; uniform float uStar; void main() { float r = length(vU), k = max(0.0, 1.0 - max(0.0, r - ${FILL}) / ${(1 - FILL).toFixed(2)});
      float lit = mix(0.15 + 0.85 * smoothstep(-0.6, 0.8, dot(normalize(vU + 1e-5), vec2(-0.82, 0.57))), 1.0, uStar); float a = pow(k, mix(9.0, 3.4, uStar)) * lit * mix(0.75, 0.9, uStar); gl_FragColor = vec4(uC * a, a); }`,
      }),
    ).position.z = -5;
  if (b.world) {
    const p = PALETTE[b.world],
      c = (hex: string) => ({ value: new THREE.Color(hex) });
    add(
      new THREE.SphereGeometry(FILL, 96, 64),
      new THREE.ShaderMaterial({
        defines: { DETAIL: '' },
        vertexShader: VERT,
        fragmentShader: SURFACE,
        uniforms: {
          uSun: { value: sun },
          uOwner: { value: glow },
          uOwned: { value: 0.35 },
          uTime: { value: 20 },
          uScale: { value: 1 },
          uDamage: { value: b.damage ?? 0 },
          uMetro: { value: 0 },
          uDeep: c(p.deep),
          uLow: c(p.low),
          uHigh: c(p.high),
          uPeak: c(p.peak),
          uGlow: c(p.glow),
          uSea: { value: p.sea },
          uClouds: { value: p.clouds },
          uBands: { value: p.bands },
          uLava: { value: b.world === 'lava' ? 1 : 0 },
          uSeed: { value: (b.seed ?? 1) * 1.37 },
          uCity: { value: 0 },
        },
      }),
    );
  } else
    add(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: { uC: { value: glow } },
        vertexShader: FLAT,
        fragmentShader: `varying vec2 vU; uniform vec3 uC; ${NOISE}
      void main() { float r = length(vU);
        ${
          b.kind === 'star'
            ? `
        if (r > ${FILL}) discard; vec2 q = vU / ${FILL}; float z = sqrt(max(0.0, 1.0 - dot(q, q))); vec3 p = vec3(q, z);
        float cells = abs(2.0 * fbm(p * 9.0 + fbm(p * 5.0, 3) * 2.0, 5) - 1.0), big = fbm(p * 3.0 + 4.0, 4);
        vec3 col = mix(uC * vec3(0.55, 0.28, 0.2), mix(uC, vec3(1.0, 0.85, 0.5), 0.45), smoothstep(0.02, 0.5, cells) * 0.75 + big * 0.35) * (0.45 + 0.65 * z) * 1.5;
        col *= 1.0 - 0.75 * smoothstep(0.62, 0.72, fbm(p * 4.0 + 9.0, 4)); gl_FragColor = vec4(col, smoothstep(1.0, 0.985, length(q)));`
            : `
        float a = atan(vU.y, vU.x + 1e-5), s = log(max(r, 0.03)) * 2.6 + a; vec2 d = vec2(cos(s), sin(s));
        float n = fbm(vec3(d * 2.2, r * 5.0), 6), f = fbm(vec3(d * 7.0, r * 16.0), 5), v = smoothstep(0.34, 0.8, n) * 0.8 + pow(max(f, 0.0), 3.0) * 1.4;
        float disk = smoothstep(1.0, 0.55, r) * smoothstep(0.11, 0.2, r); vec3 hot = mix(uC, vec3(1.0, 0.86, 0.72), smoothstep(0.42, 0.14, r));
        vec3 col = hot * v * disk * (0.55 + 1.5 * smoothstep(0.5, 0.14, r)) + hot * smoothstep(0.03, 0.0, abs(r - 0.125)) * 1.3;
        gl_FragColor = vec4(col, max(clamp(v * disk, 0.0, 1.0), smoothstep(0.13, 0.11, r)));`
        } }`,
      }),
    );
  if (b.ring)
    for (const front of [0, 1]) {
      // media vuelta por detrás del planeta y media por delante
      const m = add(
        new THREE.RingGeometry(FILL * 1.28, FILL * 1.74, 128, 1, front ? Math.PI : 0, Math.PI),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uC: { value: new THREE.Color(b.ring) } },
          vertexShader:
            'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `varying vec2 vP; uniform vec3 uC; ${NOISE} void main() { float k = (length(vP) / ${FILL} - 1.28) / 0.46, n = vn(vec3(k * 26.0, 2.0, 1.0)) * 0.6 + vn(vec3(k * 70.0, 5.0, 1.0)) * 0.4;
        float a = smoothstep(0.0, 0.06, k) * smoothstep(1.0, 0.9, k) * (0.25 + 0.75 * n) * (1.0 - 0.8 * smoothstep(0.03, 0.0, abs(k - 0.6))); gl_FragColor = vec4(uC * a * 0.75, a * 0.9); }`,
        }),
      );
      m.rotation.set(-1.24, 0.26, 0, 'YXZ');
      m.position.z = front ? 2 : -2;
    }
  const old = renderer.getRenderTarget(),
    color = renderer.getClearColor(new THREE.Color()),
    alpha = renderer.getClearAlpha();
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.setRenderTarget(old);
  renderer.setClearColor(color, alpha);
  for (const m of trash) {
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  }
  return target;
}

export function buildBackdrop(
  renderer: THREE.WebGLRenderer,
  map: number,
): { group: THREE.Group; tick(t: number): void; dispose(): void } {
  const b = BACKDROPS[map],
    group = new THREE.Group(),
    image = bake(renderer, b),
    tint = new THREE.Color().setScalar(b.light);
  const look = {
    map: image.texture,
    color: tint,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    fog: false,
  } as const;
  // el remolino está tumbado bajo el mapa y gira; los demás miran siempre a la cámara
  const vortex =
    b.kind === 'vortex'
      ? new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(look))
      : null;
  const giant = vortex ?? new THREE.Sprite(new THREE.SpriteMaterial(look));
  giant.position.set(...b.at);
  giant.renderOrder = -10;
  giant.scale.setScalar((b.r / FILL) * (vortex ? 0.62 : 2));
  group.add(giant);

  const { n, color, size, drift } = b.dust,
    pos = new Float32Array(n * 3),
    rnd = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() * 2 - 1) * 110;
    pos[i * 3 + 1] = Math.random();
    pos[i * 3 + 2] = (Math.random() * 2 - 1) * 70;
    rnd[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aR', new THREE.BufferAttribute(rnd, 1));
  const dust = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uT: { value: 0 },
        uC: { value: new THREE.Color(color) },
        uS: { value: size * renderer.domElement.height },
      },
      // sube, cae o gira alrededor del centro; se apaga al nacer y al morir
      vertexShader: `attribute float aR; uniform float uT, uS; varying float vA; void main() { float k = fract(position.y + uT * (0.02 + aR * 0.03)); vec3 p = vec3(position.x, 0.0, position.z);
      ${drift === 'swirl' ? 'float a = uT * (0.03 + 0.05 * aR) + k * 1.4, c = cos(a), s = sin(a); p.xz = mat2(c, s, -s, c) * p.xz * (1.1 - k * 0.5); p.y = -34.0 + k * 26.0;' : `p.y = ${drift === 'rise' ? '-52.0 + k * 62.0' : '10.0 - k * 62.0'}; p.x += sin(uT * 0.5 + aR * 40.0) * 3.0; p.z += cos(uT * 0.4 + aR * 30.0) * 2.0;`}
      vA = smoothstep(0.0, 0.2, k) * smoothstep(1.0, 0.75, k) * (0.5 + 0.5 * sin(uT * (1.0 + aR * 2.0) + aR * 50.0)); vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = uS * (0.6 + aR) * 2.4 / -m.z; }`,
      fragmentShader:
        'uniform vec3 uC; varying float vA; void main() { float d = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(uC * d * d * vA * 0.5, 1.0); }',
    }),
  );
  dust.frustumCulled = false;
  group.add(dust);
  return {
    group,
    tick(t) {
      dust.material.uniforms.uT.value = t;
      if (vortex) vortex.rotation.y = t * 0.035;
    },
    dispose() {
      image.dispose();
      geo.dispose();
      dust.material.dispose();
    },
  };
}

// Planetas de la Guerra total: superficie con ciudades, nubes que dan sombra, atmósfera, luna, estación orbital,
// satélites y tráfico. La superficie es la misma de Conquista con su detalle de cerca encendido (DETAIL).
import * as THREE from 'three';
import { box, cyl, Kit, ring } from '../conquest/models';
import { AIR, PALETTE, SURFACE, VERT, type World } from '../conquest/planet';
import { PLANET } from '../sim/defs';
import type { Owner, Planet } from '../sim/types';
import { paints, SIDE_COLORS, type Paint, type Shape } from './forge';
import { rockGeometry, rockMaterial } from './rocks';

/** el sol entra bajo: así siempre se ve la línea de sombra y las ciudades encendidas del lado oscuro */
/** sol bajo de la Guerra total: el mismo para la luz, las sombras y los planetas */
export const SUN = new THREE.Vector3(-0.66, 0.44, -0.34).normalize();
const KINDS: { world: World; metro: number; sea?: number; belt?: string; seed: number }[] = [
  { world: 'terra', metro: 0.1, sea: 0.545, seed: 3.1 },
  { world: 'desert', metro: 0.12, belt: '#d9a877', seed: 7.7 },
  { world: 'ice', metro: 0.35, seed: 12.4 },
  { world: 'metal', metro: 0.75, seed: 21.9 },
];

const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } as const;
const plain = /* glsl */ `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** anillo de polvo y hielo: bandas finas, huecos y la sombra que le hace el planeta */
function belt(radius: number, color: string): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    ...add,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    vertexShader: plain,
    uniforms: { uR: { value: radius }, uC: { value: new THREE.Color(color) }, uSun: { value: SUN } },
    fragmentShader: /* glsl */ `varying vec3 vP; uniform float uR; uniform vec3 uC, uSun;
      float h(float n) { return fract(sin(n * 91.7) * 4375.5); }
      float n1(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
      void main() {
        float r = length(vP.xy) / uR, t = (r - 1.95) / 0.75;
        float b = n1(r * 34.0) * 0.5 + n1(r * 96.0) * 0.3 + n1(r * 260.0) * 0.2;
        float a = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.86, t) * smoothstep(0.22, 0.75, b) * (1.0 - smoothstep(0.03, 0.0, abs(t - 0.62)));
        vec3 p = vec3(vP.x, 0.0, -vP.y); float along = dot(p, uSun); float away = length(p - uSun * along);
        float dark = along < 0.0 ? smoothstep(uR * 1.03, uR * 0.94, away) : 0.0;
        gl_FragColor = vec4(mix(uC, vec3(1.0, 0.95, 0.88), b * 0.5) * (1.0 - dark * 0.93) * 0.9, a * 0.62);
      }`,
  });
  const m = new THREE.Mesh(new THREE.RingGeometry(radius * 1.95, radius * 2.7, 160, 1), mat);
  m.rotation.set(-Math.PI / 2 + 0.2, 0.1, 0);
  return m;
}

/** carril orbital: línea fina con marcas; el progreso de la conquista lo recorre con el color de quien avanza */
function lane(radius: number) {
  const mid = radius + PLANET.clearance + 2.4;
  const u = {
    uMid: { value: mid },
    uCap: { value: 0 },
    uColor: { value: new THREE.Color() },
    uTime: { value: 0 },
    uLive: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    ...add,
    side: THREE.DoubleSide,
    vertexShader: plain,
    uniforms: u,
    fragmentShader: /* glsl */ `varying vec3 vP; uniform float uMid, uCap, uTime, uLive; uniform vec3 uColor;
      void main() {
        float d = length(vP.xy) - uMid, a = atan(vP.y, vP.x) / 6.28318 + 0.5, w = fwidth(d);
        float line = smoothstep(0.03 + w, 0.03, abs(d));
        float deg = a * 72.0, tick = smoothstep(0.03 + fwidth(deg), 0.03, abs(fract(deg + 0.5) - 0.5)) * step(0.0, d) * step(d, mod(floor(deg + 0.5), 6.0) < 0.5 ? 0.95 : 0.42);
        float arc = step(a, uCap) * smoothstep(0.2 + w, 0.2, abs(d));
        float run = smoothstep(0.93, 1.0, fract(a * 3.0 - uTime * 0.09)) * line * uLive;
        gl_FragColor = vec4(uColor * (line * 0.3 + tick * 0.22 + arc * 1.3 + run * 1.6), 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.RingGeometry(mid - 0.6, mid + 1.1, 160, 1), mat);
  m.rotation.x = -Math.PI / 2;
  return { mesh: m, u };
}

/** naves civiles: puntos de luz que recorren órbitas propias; se mueven en la GPU */
function traffic(radius: number, n: number, seed: number) {
  const a = new Float32Array(n * 4),
    pos = new Float32Array(n * 3);
  let s = Math.floor(seed * 1000) + 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const lane = i % 4; // cuatro rutas: el tráfico se ve ordenado, no como un enjambre
    a.set(
      [
        rnd() * 6.283,
        0.35 + lane * 0.62 + rnd() * 0.05,
        radius * (1.05 + lane * 0.035 + rnd() * 0.01),
        (lane % 2 ? -1 : 1) * (0.07 + rnd() * 0.02),
      ],
      i * 4,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aLane', new THREE.BufferAttribute(a, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius * 1.3);
  const u = { uTime: { value: 0 }, uColor: { value: new THREE.Color('#ffe2b0') } };
  return {
    u,
    points: new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        ...add,
        uniforms: u,
        vertexShader: /* glsl */ `attribute vec4 aLane; uniform float uTime; varying float vB;
      void main() { float a = aLane.x + uTime * aLane.w; vec3 p = vec3(cos(a), 0.0, sin(a)) * aLane.z; float i = aLane.y;
        p = vec3(p.x, p.z * sin(i), p.z * cos(i)); float j = i * 2.1; p = vec3(p.x * cos(j) + p.z * sin(j), p.y, p.z * cos(j) - p.x * sin(j));
        vB = 0.55 + 0.45 * sin(uTime * 3.0 + aLane.x * 40.0); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(620.0 / -mv.z, 1.4, 5.0); }`,
        fragmentShader: /* glsl */ `uniform vec3 uColor; varying float vB; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uColor * smoothstep(0.5, 0.05, d) * vB * 1.4, 1.0); }`,
      }),
    ),
  };
}

const kit = (uv: number) => new Kit<Paint>(uv);
let satShape: Shape | null = null,
  hubShape: Shape | null = null;
/** satélite de comunicaciones: cuerpo dorado, antena de plato y dos alas de celdas */
function satellite(): Shape {
  if (satShape) return satShape;
  const k = kit(0.6);
  k.add('gold', box(0.8, 0.8, 1.2))
    .add('dark', box(0.9, 0.5, 0.7))
    .add('hull', cyl(0.3, 0.3, 1.5, 12), [0, 0, 0], [Math.PI / 2, 0, 0]);
  k.pair('dark', box(0.6, 0.06, 0.06), [0.7, 0, 0]);
  for (const x of [1.45, 2.45, 3.45]) k.pair('cells', box(0.92, 0.04, 1.3), [x, 0, 0]);
  k.pair('hull', box(3, 0.05, 0.05), [2.4, 0.04, 0.68]).pair('hull', box(3, 0.05, 0.05), [2.4, 0.04, -0.68]);
  k.add('hull', new THREE.SphereGeometry(0.75, 20, 8, 0, Math.PI * 2, 0, 1.0), [0, 0.35, 0.9], [-0.9, 0, 0]).add(
    'dark',
    cyl(0.03, 0.03, 0.9, 6),
    [0, 0.85, 1.3],
    [0.9, 0, 0],
  );
  k.add('glow', new THREE.SphereGeometry(0.12, 8, 6), [0, 0.55, -0.4]);
  return (satShape = k.build());
}
/** estación orbital: rueda habitada con radios, muelle central y paneles */
function station(): Shape {
  if (hubShape) return hubShape;
  const k = kit(0.4);
  k.add('hull', new THREE.TorusGeometry(2.6, 0.32, 10, 48)).add(
    'team',
    new THREE.TorusGeometry(2.6, 0.34, 6, 48),
    [0, 0, 0],
    [0, 0, 0],
    [1, 1, 0.35],
  );
  for (let i = 0; i < 4; i++)
    k.add(
      'dark',
      box(2.4, 0.16, 0.16),
      [Math.cos((i * Math.PI) / 2) * 1.3, Math.sin((i * Math.PI) / 2) * 1.3, 0],
      [0, 0, (i * Math.PI) / 2],
    );
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    k.add('warm', box(0.2, 0.09, 0.09), [Math.cos(a) * 2.93, Math.sin(a) * 2.93, 0], [0, 0, a + Math.PI / 2]);
  }
  k.add('hull', cyl(0.62, 0.62, 2.2, 16), [0, 0, 0], [Math.PI / 2, 0, 0])
    .add('dark', cyl(0.42, 0.62, 0.7, 16), [0, 0, 1.4], [Math.PI / 2, 0, 0])
    .add('gold', ring(0.68, 0.06), [0, 0, 0.7], [Math.PI / 2, 0, 0]);
  k.add('glow', cyl(0.3, 0.3, 0.06, 16), [0, 0, 1.78], [Math.PI / 2, 0, 0]).add(
    'dark',
    cyl(0.1, 0.1, 2.2, 8),
    [0, 0, -1.9],
    [Math.PI / 2, 0, 0],
  );
  for (const y of [-1, 1]) k.add('cells', box(0.9, 2, 0.05), [0, y * 1.2, -2.6]);
  return (hubShape = k.build());
}

/** pieza que cambia de colores cuando el planeta cambia de dueño */
class Craft {
  readonly root = new THREE.Group();
  private meshes: [Paint, THREE.Mesh][] = [];
  constructor(shape: Shape, scale: number) {
    for (const [slot, geo] of Object.entries(shape)) {
      const m = new THREE.Mesh(geo);
      this.meshes.push([slot as Paint, m]);
      this.root.add(m);
    }
    this.root.scale.setScalar(scale);
  }
  dress(side: Owner) {
    const p = paints(side);
    for (const [slot, m] of this.meshes) m.material = p[slot];
  }
}

/** superficie de un planeta. `photo`: para la miniatura, que se pinta sin el posproceso de la escena */
function surface(
  k: (typeof KINDS)[number],
  common: Record<string, THREE.IUniform>,
  photo = false,
): THREE.ShaderMaterial {
  const p = PALETTE[k.world],
    c = (hex: string) => ({ value: new THREE.Color(hex) });
  return new THREE.ShaderMaterial({
    defines: photo ? { DETAIL: 1, PHOTO: 1 } : { DETAIL: 1, DUSK: 1 },
    vertexShader: VERT,
    fragmentShader: SURFACE,
    uniforms: {
      ...common,
      uDeep: c(p.deep),
      uLow: c(p.low),
      uHigh: c(p.high),
      uPeak: c(p.peak),
      uGlow: c('#ffb765'),
      uSea: { value: k.sea ?? p.sea },
      uClouds: { value: Math.max(0.3, p.clouds) },
      uBands: { value: 0 },
      uLava: { value: 0 },
      uSeed: { value: k.seed },
      uCity: { value: 1 },
      uDamage: { value: 0 },
      uMetro: { value: k.metro },
    },
  });
}
const sunlit = (sun = SUN) => ({
  uSun: { value: sun },
  uOwner: { value: new THREE.Color('#ffd9a0') },
  uOwned: { value: 0 },
  uTime: { value: 0 },
  uScale: { value: 1 },
});

/** el planeta solo, para su ficha */
export function portrait(slot: number): THREE.Group {
  return new THREE.Group().add(
    new THREE.Mesh(
      new THREE.SphereGeometry(10, 64, 48),
      surface(KINDS[slot % KINDS.length], sunlit(new THREE.Vector3(-0.62, 0.56, 0.2).normalize()), true),
    ),
  );
}

export class WarPlanet {
  readonly group = new THREE.Group();
  private common = sunlit();
  private surface: THREE.ShaderMaterial;
  private lane: ReturnType<typeof lane>;
  private traffic: ReturnType<typeof traffic>;
  private crafts: { c: Craft; r: number; tilt: number; turn: number; speed: number; phase: number; wheel?: boolean }[] =
    [];
  private moon: THREE.Mesh;
  private owner: Owner | null = null;
  private body = new THREE.Group();

  constructor(
    index: number,
    private radius: number,
  ) {
    const k = KINDS[index % KINDS.length];
    this.surface = surface(k, this.common);
    const sphere = new THREE.SphereGeometry(1, 96, 64);
    const ground = new THREE.Mesh(sphere, this.surface),
      air = new THREE.Mesh(
        sphere,
        new THREE.ShaderMaterial({
          defines: { DUSK: 1 },
          vertexShader: VERT,
          fragmentShader: AIR,
          uniforms: this.common,
          side: THREE.BackSide,
          ...add,
        }),
      );
    ground.scale.setScalar(radius);
    air.scale.setScalar(radius * 1.13);
    this.traffic = traffic(radius, 88, k.seed);
    this.body.add(ground, air, this.traffic.points);
    if (k.belt) this.body.add(belt(radius, k.belt));
    this.lane = lane(radius);
    this.moon = new THREE.Mesh(rockGeometry(radius * 0.17, index + 3, 12, 0.96), rockMaterial('moon'));
    this.group.add(this.body, this.lane.mesh, this.moon);
    const put = (
      shape: Shape,
      scale: number,
      r: number,
      tilt: number,
      turn: number,
      speed: number,
      phase: number,
      wheel = false,
    ) => {
      const craft = new Craft(shape, scale);
      this.group.add(craft.root);
      this.crafts.push({ c: craft, r: radius * r, tilt, turn, speed, phase, wheel });
    };
    put(station(), 0.85, 1.3, 0.75, index * 1.3, 0.1, 0.6, true);
    for (let i = 0; i < 4; i++)
      put(
        satellite(),
        0.36 + (i % 2) * 0.1,
        1.2 + (i % 3) * 0.1,
        0.5 + i * 0.55,
        index + i * 1.7,
        0.16 - i * 0.02,
        i * 1.9,
      );
  }

  update(t: number, dt: number, e: Planet) {
    const u = this.common,
      k = 1 - Math.exp(-dt * 3);
    if (this.owner !== e.owner) {
      this.owner = e.owner;
      for (const c of this.crafts) c.c.dress(e.owner);
    }
    u.uTime.value = t;
    u.uOwner.value.lerp(e.owner === -1 ? NEUTRAL : SIDE_COLORS[e.owner], k);
    u.uOwned.value += ((e.owner === -1 ? 0 : 0.7) - u.uOwned.value) * k;
    const dmg = 1 - e.hp / e.maxHp;
    this.surface.uniforms.uDamage.value = dmg;
    // las ciudades se apagan a medida que cae el planeta; al borde de romperse, tiembla
    this.surface.uniforms.uCity.value = 1 - dmg * 0.8;
    const quake = dmg > 0.7 ? (dmg - 0.7) * 1.6 : 0;
    this.body.position.set(Math.sin(t * 37) * quake, Math.sin(t * 23) * quake * 0.6, Math.cos(t * 31) * quake);
    const l = this.lane.u,
      cap = Math.abs(e.capture);
    l.uTime.value = t;
    l.uCap.value = cap < 0.01 ? 0 : cap;
    l.uLive.value = e.owner === -1 ? 0 : 1;
    l.uColor.value.copy(cap < 0.01 ? SIDE_COLORS[-1] : SIDE_COLORS[e.capture > 0 ? 0 : 1]);
    this.traffic.u.uTime.value = t;
    const m = t * 0.045 + this.radius;
    this.moon.position.set(
      Math.cos(m) * this.radius * 2.35,
      Math.sin(m + 1) * this.radius * 0.5,
      Math.sin(m) * this.radius * 2.35,
    );
    this.moon.rotation.y = t * 0.05;
    for (const c of this.crafts) {
      const a = c.phase + t * c.speed,
        x = Math.cos(a) * c.r,
        z = Math.sin(a) * c.r,
        y = z * Math.sin(c.tilt),
        h = z * Math.cos(c.tilt);
      c.c.root.position.set(
        x * Math.cos(c.turn) + h * Math.sin(c.turn),
        y,
        h * Math.cos(c.turn) - x * Math.sin(c.turn),
      );
      c.c.root.lookAt(this.group.getWorldPosition(center));
      if (c.wheel) c.c.root.rotateZ(t * 0.35);
    }
  }
}
const NEUTRAL = new THREE.Color('#ffd9a0'),
  center = new THREE.Vector3();

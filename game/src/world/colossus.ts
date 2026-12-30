// Los mundos que se recorren a pie son los gigantes del mapa: planetas mucho mayores que los demás, con los colores de su suelo y su
// cielo, un anillo habitado y el logo oficial del proyecto en una estructura colosal, clavada
// en su superficie, que da la cara a quien mira.
import * as THREE from 'three';
import { AIR, SURFACE, VERT } from '../conquest/planet';
import { logoOf } from '../surface/sign';
import type { SurfaceWorld } from '../surface/worlds';
import { COLOSSUS as R, nodeWorldPos, nodeY, type WorldNode } from './ecosystem';
import { assemble, ball, hoop, kit, TAU, truss, type Parts, type Structure } from './stations';

/** el logo: ancho, alto y dónde queda su centro. Su borde de abajo se apoya en el planeta y el de arriba asoma sobre el polo */
const W = R * 1.5,
  H = W / 2,
  MID = R * 0.97,
  OUT = R * 0.84;
/** lo más alto de la estructura, desde el centro del planeta */
export const CROWN = MID + H / 2 + 5;
/** en la vista de mapa crecen con la distancia, para reconocerlos de un vistazo: desde dónde y hasta cuánto */
const NEAR = 1300,
  MOST = 2.4;

export interface Colossus extends Structure {
  look(camera: THREE.Vector3, dt: number, map: boolean): void;
}

/** colores del planeta: los del mundo que se pisa al aterrizar */
function skin({ land }: SurfaceWorld, seed: number, sun: THREE.Vector3) {
  const c = (hex: string, k = 1) => ({ value: new THREE.Color(hex).multiplyScalar(k) }),
    [low, high, peak, cliff] = land.ground,
    base = { uSun: { value: sun }, uTime: { value: 0 }, uOwner: c(land.accent) };
  return {
    time: base.uTime,
    body: new THREE.ShaderMaterial({
      defines: { DUSK: '' },
      vertexShader: VERT,
      fragmentShader: SURFACE,
      uniforms: {
        ...base,
        uScale: { value: 1 },
        uOwned: { value: 0.75 },
        uSeed: { value: seed },
        uCity: { value: 1 },
        uDeep: c(land.liquid?.color ?? cliff, 0.7),
        uLow: c(low, 0.85),
        uHigh: c(high, 0.85),
        uPeak: c(peak, 0.8),
        uGlow: c(land.accent),
        uSea: { value: land.liquid ? 0.47 : 0.36 },
        uClouds: { value: land.sky.clouds * 0.7 },
        uBands: { value: 0 },
        uLava: { value: 0 },
      },
    }),
    air: new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: AIR,
      uniforms: { ...base, uScale: { value: 1 }, uOwned: { value: 0.9 }, uSeed: { value: 0 }, uCity: { value: 0 } },
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  };
}

// las piezas son las mismas en todos: se hacen una vez
let crown: Parts | null = null,
  belt: Parts | null = null;
/** marco del logo, las celosías que lo clavan en el planeta y la ciudad que ha crecido a su alrededor: da la escala */
function crownParts(): Parts {
  const k = kit(0.05),
    edge = 2,
    on = (x: number, z: number): [number, number, number] => [
      x,
      Math.sqrt(Math.max(0, R * R - x * x - z * z)) - 0.8,
      z,
    ];
  k.add('dark', new THREE.BoxGeometry(W + edge * 2, H + edge * 2, 2.6), [0, MID, OUT]);
  for (const s of [-1, 1]) {
    k.add('hull', new THREE.BoxGeometry(edge, H + edge * 2, 4), [(s * (W + edge)) / 2, MID, OUT]).add(
      'hull',
      new THREE.BoxGeometry(W + edge * 2, edge, 4),
      [0, MID + (s * (H + edge)) / 2, OUT],
    );
    k.add('win', new THREE.BoxGeometry(0.5, H, 2.4), [s * (W / 2 + edge), MID, OUT]);
    for (const z of [-2.1, 2.1])
      k.add('accent', new THREE.BoxGeometry(W, 0.5, 0.3), [0, MID + (s * (H + edge)) / 2, OUT + z]).add(
        'accent',
        new THREE.BoxGeometry(0.5, H, 0.3),
        [(s * (W + edge)) / 2, MID, OUT + z],
      );
    truss(k, on(s * W * 0.3, 2), [s * W * 0.36, MID + H * 0.36, OUT - 2], 3.2, 'hull');
    truss(k, on(s * W * 0.12, 4), [s * W * 0.12, MID + H * 0.1, OUT - 2], 2.2);
    truss(k, on(s * W * 0.52, R * 0.3), [s * W * 0.47, MID - H * 0.1, OUT - 2], 2.4);
    k.add('red', ball(0.8), [s * (W / 2 + edge / 2), MID + H / 2 + edge + 0.8, OUT]);
  }
  // edificios de pie sobre la superficie, más altos cuanto más cerca del logo
  const up = new THREE.Vector3(0, 1, 0),
    mid = new THREE.Vector3(0, 0.62, 0.78).normalize(),
    side = new THREE.Vector3(1, 0, 0),
    fwd = new THREE.Vector3().crossVectors(side, mid),
    q = new THREE.Quaternion(),
    e = new THREE.Euler();
  for (let i = 0; i < 110; i++) {
    const h = Math.imul(i * 97 + 13, 2654435761) >>> 0,
      a = i * 2.4,
      r = 0.2 + Math.sqrt(i / 110) * 0.86,
      n = mid
        .clone()
        .multiplyScalar(Math.cos(r))
        .addScaledVector(side, Math.sin(r) * Math.cos(a))
        .addScaledVector(fwd, Math.sin(r) * Math.sin(a));
    const tall = (1.15 - r) * (3 + (h % 60) / 9) + 0.8,
      w = 0.9 + ((h >>> 8) % 14) / 11,
      p = n.clone().multiplyScalar(R + tall / 2 - 1.2);
    if (Math.abs(p.x) < W / 2 + 2 && p.y > MID - H / 2 - 3 && p.z > OUT - 7) continue; // ahí está el marco
    e.setFromQuaternion(q.setFromUnitVectors(up, n));
    k.add(i % 4 ? 'win' : 'hull', new THREE.BoxGeometry(w, tall + 1.6, w), [p.x, p.y, p.z], [e.x, e.y, e.z]);
  }
  return k.build();
}
function beltParts(): Parts {
  const k = kit(0.05),
    r = R * 1.4;
  k.add('hull', hoop(r - 1.6, r + 1.6, 1.9, 160))
    .add('win', hoop(r + 1.55, r + 1.75, 0.7, 160))
    .add('accent', hoop(r - 1.8, r - 1.55, 0.5, 160));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    k.add(
      i % 3 ? 'white' : 'foil',
      new THREE.BoxGeometry(3.8, i % 3 ? 2.4 : 3.4, i % 3 ? 1.8 : 4.6),
      [Math.cos(a) * r, 0, Math.sin(a) * r],
      [0, -a, 0],
    );
  }
  return k.build();
}

/** ángulo de cámara más parecido al deseado desde el que ningún otro mundo gigante queda en medio */
export function clearYaw(
  want: number,
  pitch: number,
  distance: number,
  at: THREE.Vector3,
  others: THREE.Vector3[],
): number {
  const eye = new THREE.Vector3(),
    p = new THREE.Vector3(),
    line = new THREE.Line3();
  for (let i = 0; i < 24; i++) {
    const yaw = want + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.26;
    line.set(
      at,
      eye
        .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
        .multiplyScalar(distance)
        .add(at),
    );
    if (others.every(o => line.closestPointToPoint(o, true, p).distanceTo(o) > R * 2.4)) return yaw;
  }
  return want;
}

export function buildColossus(n: WorldNode, world: SurfaceWorld, sun: THREE.Vector3): Colossus {
  const [x, z] = nodeWorldPos(n),
    seed = (Math.abs(x * 7 + z * 13) % 97) * 1.37,
    obj = new THREE.Group(),
    accent = new THREE.Color(world.land.accent),
    look = skin(world, seed, sun);
  obj.position.set(x, nodeY(n), z);
  const tint = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.9,
    roughness: 0.4,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 80), look.body),
    air = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), look.air);
  body.scale.setScalar(R);
  air.scale.setScalar(R * 1.17);
  obj.add(body, air);
  const top = assemble((crown ??= crownParts()), tint),
    around = assemble((belt ??= beltParts()), tint);
  around.rotation.set(0.32, 0, 0.16);
  obj.add(top, around);
  const url = logoOf(n.id);
  if (url) {
    // con luz propia y sin tono: los colores son los del proyecto, de día y de noche
    const map = new THREE.TextureLoader().load(url);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const face = new THREE.MeshBasicMaterial({
      map,
      color: new THREE.Color(0.8, 0.8, 0.8),
      fog: false,
      toneMapped: false,
      // de lejos, el logo y su marco caen a la misma profundidad y se turnarían píxel a píxel: el logo gana siempre
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    });
    for (const s of [0, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), face);
      m.position.set(0, MID, OUT + (s ? -1.4 : 1.4));
      m.rotation.y = s * Math.PI;
      top.add(m);
    }
  }
  const core = around.children[0] as THREE.Mesh,
    ring = core;
  return {
    obj,
    core,
    ring,
    tick(t) {
      look.time.value = t;
      around.rotation.y = t * 0.03;
    },
    look(camera, dt, map) {
      const dx = camera.x - x,
        dz = camera.z - z,
        d = Math.hypot(dx, camera.y - obj.position.y, dz),
        want = Math.atan2(dx, dz),
        turn = want - top.rotation.y,
        k = 1 - Math.exp(-dt * 2.2);
      top.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      obj.visible = d > R * 1.75; // con la cámara encima solo taparía la vista
      const s = map ? THREE.MathUtils.clamp(d / NEAR, 1, MOST) : 1;
      obj.scale.setScalar(obj.scale.x + (s - obj.scale.x) * k);
    },
  };
}

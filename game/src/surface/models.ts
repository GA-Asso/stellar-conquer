// Robot explorador, nave de desembarco y torres. Usan las mismas piezas y materiales que las naves de Conquista.
import * as THREE from 'three';
import { DOOR } from './descent';
import { box, cyl, Kit, loft, plate, ring, type Model, type Slot } from '../conquest/models';

type Mats = Record<Slot, THREE.Material>;
function mount(
  model: Model,
  mats: Mats,
  parent: THREE.Object3D,
  at: [number, number, number] = [0, 0, 0],
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...at);
  for (const [slot, geo] of Object.entries(model) as [Slot, THREE.BufferGeometry][]) {
    const m = new THREE.Mesh(geo, mats[slot]);
    m.castShadow = slot !== 'glow' && slot !== 'engine';
    m.receiveShadow = m.castShadow;
    g.add(m);
  }
  parent.add(g);
  return g;
}

// ---------- robot (mide unos 2,6; mira a +z) ----------

type Limb = 'torso' | 'head' | 'arm' | 'fore' | 'thigh' | 'shin';
let limbs: Record<Limb, Model> | null = null;
function robotParts(): Record<Limb, Model> {
  const k = (make: (k: Kit) => void) => {
    const x = new Kit(0.55);
    make(x);
    return x.build();
  };
  return (limbs ??= {
    torso: k(x => {
      x.add(
        'dark',
        loft(
          [
            [-0.2, 0.26, 0.16],
            [0, 0.32, 0.2],
            [0.2, 0.24, 0.15],
          ],
          20,
        ),
        [0, 0, 0],
      );
      x.add('dark', cyl(0.17, 0.2, 0.35, 10), [0, 0.25, 0]);
      x.add(
        'hull',
        loft(
          [
            [-0.34, 0.36, 0.3, 0.02],
            [-0.1, 0.52, 0.42, 0.04],
            [0.16, 0.5, 0.38, 0.02],
            [0.4, 0.3, 0.22, -0.03],
          ],
          28,
        ),
        [0, 0.72, 0],
      );
      // peto: una placa oscura, el escudo del bando encima, su filo de luz y el emblema
      const crest = (k: number): [number, number][] => [
        [-0.3 * k, 0.02],
        [-0.25 * k, 0.24 * k + 0.02],
        [0.25 * k, 0.24 * k + 0.02],
        [0.3 * k, 0.02],
        [0.13 * k, -0.2 * k],
        [-0.13 * k, -0.2 * k],
      ];
      x.add('dark', plate(crest(1.14), 0.1), [0, 0.79, 0.345], [1.2, 0, 0]);
      x.add('team', plate(crest(0.98), 0.12), [0, 0.8, 0.37], [1.2, 0, 0]);
      x.add('dark', cyl(0.115, 0.125, 0.05, 24), [0, 0.8, 0.445], [1.2, 0, 0]);
      x.add('gold', new THREE.OctahedronGeometry(0.085), [0, 0.81, 0.475]);
      x.pair('glow', box(0.1, 0.018, 0.02), [0.2, 0.9, 0.4], [0.1, 0.25, 0.1]);
      // cuello y clavículas, rejillas del abdomen y mangueras a la mochila
      x.add('dark', new THREE.TorusGeometry(0.2, 0.05, 10, 28).rotateX(Math.PI / 2), [0, 1.08, 0]);
      x.pair('hull', box(0.3, 0.07, 0.2), [0.3, 1.07, 0.1], [0.25, 0, -0.3]);
      for (let i = 0; i < 3; i++)
        x.add(
          'dark',
          new THREE.TorusGeometry(0.21 - i * 0.012, 0.028, 8, 28).rotateX(Math.PI / 2),
          [0, 0.38 - i * 0.075, 0],
          [0, 0, 0],
          [1.15, 1, 0.85],
        );
      x.pair(
        'dark',
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.3, 0.52, 0.3),
            new THREE.Vector3(0.47, 0.42, 0.05),
            new THREE.Vector3(0.3, 0.52, -0.42),
          ]),
          18,
          0.026,
          8,
        ),
      );
      // mochila con dos propulsores
      x.add('dark', box(0.62, 0.62, 0.3), [0, 0.78, -0.46]);
      x.pair('hull', cyl(0.15, 0.17, 0.62, 12), [0.24, 0.74, -0.6]);
      x.pair('team', cyl(0.165, 0.165, 0.12, 12), [0.24, 0.9, -0.6]);
      x.pair('dark', cyl(0.12, 0.17, 0.16, 12), [0.24, 0.38, -0.6]);
      x.pair(
        'hull',
        loft(
          [
            [-0.26, 0.16, 0.14],
            [0, 0.25, 0.21],
            [0.26, 0.17, 0.13],
          ],
          22,
        ),
        [0.66, 0.98, 0],
        [0, 0, -0.25],
      );
      x.pair(
        'team',
        loft(
          [
            [-0.2, 0.1, 0.05],
            [0, 0.18, 0.08],
            [0.2, 0.1, 0.05],
          ],
          20,
        ),
        [0.7, 1.15, 0],
        [0, 0, -0.25],
      );
    }),
    head: k(x => {
      x.add('dark', cyl(0.1, 0.13, 0.16, 10), [0, 0, 0]);
      x.add(
        'hull',
        loft(
          [
            [-0.24, 0.17, 0.16],
            [-0.05, 0.25, 0.23],
            [0.16, 0.23, 0.2],
            [0.26, 0.14, 0.12, -0.02],
          ],
          28,
        ),
        [0, 0.27, 0],
      );
      x.add(
        'dark',
        loft(
          [
            [0.08, 0.23, 0.1],
            [0.24, 0.2, 0.09],
            [0.31, 0.08, 0.05],
          ],
          22,
        ),
        [0, 0.29, 0],
      );
      x.pair('glow', box(0.11, 0.04, 0.05), [0.09, 0.31, 0.272], [0, 0.3, 0.12]);
      x.add(
        'hull',
        loft(
          [
            [-0.05, 0.12, 0.05],
            [0.05, 0.1, 0.06],
            [0.1, 0.05, 0.03],
          ],
          18,
        ),
        [0, 0.12, 0.17],
        [0.1, 0, 0],
      );
      x.add('team', box(0.06, 0.05, 0.2), [0, 0.51, 0.08], [0.25, 0, 0]);
      for (let i = -1; i <= 1; i++) x.add('dark', box(0.016, 0.05, 0.02), [i * 0.04, 0.115, 0.266]);
      x.pair(
        'gold',
        loft(
          [
            [-0.05, 0.03, 0.03],
            [0.32, 0.008, 0.008],
          ],
          6,
        ),
        [0.17, 0.44, 0.02],
        [-1.15, 0.5, 0],
      );
      x.pair('team', cyl(0.09, 0.09, 0.07, 10), [0.25, 0.27, -0.02], [0, 0, Math.PI / 2]);
    }),
    arm: k(x => {
      x.add('dark', cyl(0.09, 0.08, 0.5, 8), [0, -0.24, 0])
        .add('hull', cyl(0.13, 0.1, 0.28, 10), [0, -0.24, 0])
        .add('dark', new THREE.SphereGeometry(0.11, 10, 8), [0, -0.5, 0]);
    }),
    fore: k(x => {
      x.add('hull', cyl(0.12, 0.16, 0.42, 10), [0, -0.26, 0])
        .add('team', cyl(0.165, 0.165, 0.09, 10), [0, -0.38, 0])
        .add('dark', box(0.15, 0.17, 0.19), [0, -0.55, 0.01])
        .add('glow', box(0.03, 0.2, 0.03), [0, -0.24, 0.14]);
    }),
    thigh: k(x => {
      x.add('dark', new THREE.SphereGeometry(0.14, 10, 8))
        .add('hull', cyl(0.17, 0.12, 0.42, 10), [0, -0.26, 0])
        .add('team', box(0.13, 0.26, 0.08), [0, -0.24, 0.13])
        .add('dark', new THREE.SphereGeometry(0.12, 10, 8), [0, -0.55, 0]);
    }),
    shin: k(x => {
      x.add('hull', cyl(0.12, 0.18, 0.5, 10), [0, -0.28, 0])
        .add('gold', box(0.13, 0.13, 0.08), [0, -0.05, 0.12])
        .add(
          'dark',
          loft(
            [
              [-0.2, 0.14, 0.09],
              [0.1, 0.17, 0.1, -0.01],
              [0.36, 0.13, 0.05, -0.05],
            ],
            20,
          ),
          [0, -0.61, 0],
        )
        .add('team', box(0.17, 0.05, 0.2), [0, -0.51, 0.16]);
    }),
  });
}

const flameGeo = new THREE.ConeGeometry(0.5, 1, 10, 1, true).rotateX(Math.PI).translate(0, -0.5, 0);
const flameMat = (c: THREE.Color) =>
  new THREE.MeshBasicMaterial({
    color: c.clone().lerp(new THREE.Color('#ffffff'), 0.4).multiplyScalar(1.8),
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

export interface Robot {
  group: THREE.Group;
  /** `speed` 0..1 al caminar; `air` 0..1 en el aire; `jet` 0..1 fuerza de los propulsores; `squat` 0..1 agachado al caer */
  pose(dt: number, speed: number, air: number, jet: number, squat?: number): void;
}
export function buildRobot(mats: Mats, color: THREE.Color): Robot {
  const p = robotParts(),
    group = new THREE.Group(),
    body = new THREE.Group();
  group.add(body);
  const torso = mount(p.torso, mats, body),
    head = mount(p.head, mats, torso, [0, 1.12, 0]);
  const arms = [1, -1].map(s => {
    const a = mount(p.arm, mats, torso, [s * 0.68, 0.92, 0]);
    return { s, a, f: mount(p.fore, mats, a, [0, -0.5, 0]) };
  });
  const legs = [1, -1].map(s => {
    const a = mount(p.thigh, mats, body, [s * 0.21, -0.08, 0]);
    return { s, a, f: mount(p.shin, mats, a, [0, -0.55, 0]) };
  });
  const mat = flameMat(color),
    jets = [1, -1].map(s => {
      const m = new THREE.Mesh(flameGeo, mat);
      m.position.set(s * 0.24, 0.32, -0.6);
      torso.add(m);
      return m;
    });
  let phase = Math.random() * 6,
    go = 0,
    up = 0,
    idle = Math.random() * 9;
  const HIP = 1.29;
  return {
    group,
    pose(dt, speed, air, jet, squat = 0) {
      const k = Math.min(1, dt * 9);
      go += (speed - go) * k;
      up += (air - up) * k;
      idle += dt;
      phase += dt * (3 + go * 8.5);
      const walk = go * (1 - up),
        s = Math.sin(phase);
      for (const l of legs) {
        const w = Math.sin(phase + (l.s > 0 ? 0 : Math.PI)),
          lift = Math.max(0, Math.cos(phase + (l.s > 0 ? 0 : Math.PI)));
        l.a.rotation.x = -w * 0.75 * walk - up * (l.s > 0 ? 0.55 : 0.1) - squat * 1.05;
        l.f.rotation.x = (0.12 + lift * 1.15) * walk + up * (l.s > 0 ? 0.95 : 0.4) + squat * 1.75;
      }
      for (const a of arms) {
        const w = Math.sin(phase + (a.s > 0 ? Math.PI : 0));
        a.a.rotation.set(
          -w * 0.65 * walk + up * 0.35,
          0,
          a.s * (0.14 + up * 0.5 + squat * 0.55 + Math.sin(idle * 1.3) * 0.02),
        );
        a.f.rotation.x = -0.35 - 0.6 * walk - up * 0.3;
      }
      // el cuerpo baja cuando las dos piernas están abiertas
      body.position.y =
        HIP + (Math.abs(Math.cos(phase)) - 1) * 0.13 * walk + Math.sin(idle * 1.7) * 0.012 - squat * 0.42;
      torso.rotation.set(0.16 * walk + 0.22 * up * go + squat * 0.4, s * 0.09 * walk, s * 0.035 * walk);
      head.rotation.set(-0.1 * walk, Math.sin(idle * 0.6) * 0.35 * (1 - go), 0);
      for (const j of jets) {
        j.visible = jet > 0.03;
        j.scale.set(0.34, jet * (1.25 + Math.random() * 0.5), 0.34);
      }
    },
  };
}

// ---------- nave de desembarco ----------

export interface Lander {
  group: THREE.Group;
  /** empuje 0..1, rampa 0..1 abierta, patas 0..1 fuera */ tick(thrust: number, ramp: number, legs: number): void;
}
/** la panza queda en y = 0 cuando está posada con las patas fuera */
export function buildLander(mats: Mats, color: THREE.Color): Lander {
  const group = new THREE.Group(),
    hull = new Kit(0.2);
  hull.add(
    'hull',
    loft(
      [
        [-6.2, 1.9, 1.3, 0.2],
        [-5, 2.6, 1.9, 0.1],
        [0, 2.8, 2, 0],
        [4, 2.3, 1.7, -0.1],
        [6.8, 1.3, 1, -0.35],
        [8.2, 0.4, 0.35, -0.6],
      ],
      22,
    ),
    [0, 3.7, 0],
  );
  hull.add(
    'dark',
    loft(
      [
        [-4.8, 2, 0.5],
        [3.6, 1.9, 0.5],
        [5.8, 0.9, 0.3],
      ],
      16,
    ),
    [0, 2.1, 0],
  );
  hull.add(
    'team',
    plate(
      [
        [-1.1, -5],
        [-1.2, 1.5],
        [-0.35, 4.4],
        [0.35, 4.4],
        [1.2, 1.5],
        [1.1, -5],
      ],
      0.3,
    ),
    [0, 5.65, 0],
    [0.03, 0, 0],
  );
  hull.add(
    'glass',
    loft(
      [
        [4.1, 1.1, 0.35, 0.95],
        [5.2, 1.25, 0.6, 0.45],
        [6.7, 0.75, 0.35, 0.05],
        [7.4, 0.2, 0.12, -0.25],
      ],
      16,
    ),
    [0, 3.9, 0],
  );
  hull.pair(
    'hull',
    plate(
      [
        [2.2, -3.6],
        [2.2, 2.6],
        [5.4, 0.6],
        [5.4, -2.8],
      ],
      0.42,
    ),
    [0, 4.2, 0],
    [0, 0, -0.08],
  );
  hull.pair(
    'team',
    plate(
      [
        [3.5, -2.9],
        [3.5, 1.5],
        [4.6, 0.85],
        [4.6, -2.6],
      ],
      0.5,
    ),
    [0, 4.2, 0],
    [0, 0, -0.08],
  );
  hull.pair(
    'hull',
    plate(
      [
        [0, -1.8],
        [0, 1.2],
        [2.6, -1.1],
        [2.6, -2],
      ],
      0.22,
    ),
    [1.4, 5.2, -4],
    [0, 0, 1.15],
  );
  hull.pair('glow', box(0.08, 0.22, 3), [2.82, 3.8, 0]);
  hull.add('gold', new THREE.TorusGeometry(2.75, 0.13, 8, 48), [0, 3.75, -4.4]);
  hull.pair('dark', cyl(0.1, 0.1, 2, 8), [1, 2.4, 6.2], [Math.PI / 2, 0, 0]);
  // puerta trasera: un marco que sobresale, con luz dentro. El casco termina en z = -6.2: el fondo va por delante,
  // porque dos caras en el mismo plano parpadean al mover la cámara
  hull
    .add('hull', box(3.1, 0.35, 1.3), [0, 5.5, -6.55])
    .pair('hull', box(0.35, 2.87, 1.3), [1.4, 3.885, -6.55])
    .add('hull', box(3.1, 0.3, 1.2), [0, 2.35, -6.5]);
  hull
    .add('dark', box(2.5, 2.9, 0.2), [0, 3.95, -6.24])
    .add('glow', box(1.5, 0.07, 0.05), [0, 5.02, -6.36])
    .pair('glow', box(0.07, 2.6, 0.07), [1.19, 3.9, -7.18])
    .add('glow', box(2.4, 0.07, 0.07), [0, 5.3, -7.18]);
  mount(hull.build(), mats, group);
  const pod = new Kit(0.3);
  pod
    .add('dark', cyl(0.95, 0.8, 2.2, 16))
    .add('hull', cyl(1.05, 1.05, 1.1, 16), [0, 0.3, 0])
    .add('team', cyl(1.09, 1.09, 0.2, 16), [0, 0.55, 0])
    .add('dark', ring(0.86, 0.12, Math.PI * 2, 24), [0, -1.1, 0])
    .add('engine', cyl(0.68, 0.68, 0.08, 16), [0, -1.1, 0]);
  const podModel = pod.build(),
    mat = flameMat(color),
    flames: THREE.Mesh[] = [];
  for (const [x, z] of [
    [5.7, -2.4],
    [-5.7, -2.4],
    [4.7, 1.9],
    [-4.7, 1.9],
  ]) {
    const g = mount(podModel, mats, group, [x, 4, z]);
    const f = new THREE.Mesh(flameGeo, mat);
    f.position.y = -1.1;
    g.add(f);
    flames.push(f);
  }
  const leg = new Kit(0.4);
  leg.add('hull', cyl(0.13, 0.16, 2, 8), [0, -0.9, 0]).add('dark', cyl(0.5, 0.65, 0.22, 10), [0, -1.95, 0]);
  const legModel = leg.build(),
    legs = [
      [2.5, 3],
      [-2.5, 3],
      [2.5, -3.4],
      [-2.5, -3.4],
    ].map(([x, z]) => mount(legModel, mats, group, [x, 2.05, z]));
  const door = new Kit(0.4);
  door
    .add('dark', box(2.4, 0.16, 3.6), [0, -0.08, -1.8])
    .pair('team', box(0.14, 0.2, 3.6), [1.13, -0.04, -1.8])
    .pair('glow', box(0.06, 0.05, 3.3), [0.92, 0.01, -1.8]);
  for (let i = 0; i < 6; i++) door.add('hull', box(1.6, 0.05, 0.12), [0, 0.02, -0.45 - i * 0.55]);
  const ramp = mount(door.build(), mats, group, [0, DOOR.y, DOOR.z]);
  const slope = Math.asin(DOOR.y / 3.6),
    shut = 1.5;
  return {
    group,
    tick(thrust, open, out) {
      for (const f of flames) {
        f.visible = thrust > 0.02;
        f.scale.set(1.25, thrust * (4.2 + Math.random() * 1.3), 1.25);
      }
      ramp.rotation.x = shut - open * (shut + slope);
      for (const l of legs) {
        l.position.y = 2.05 + (1 - out) * 1.7;
        l.visible = out > 0.05;
      }
    },
  };
}

// ---------- torres ----------

export interface Tower {
  group: THREE.Group;
  /** apagada → encendida */ light(on: boolean): void;
  tick(t: number, dt: number, near: boolean): void;
}
let towerModel: { base: Model; ring: Model } | null = null;
export function buildTower(mats: Mats, color: THREE.Color): Tower {
  towerModel ??= (() => {
    const b = new Kit(0.35),
      r = new Kit(0.4);
    b.add('dark', cyl(2.6, 3.1, 0.7, 6), [0, 0.2, 0])
      .add('hull', cyl(1.7, 2.3, 0.6, 6), [0, 0.8, 0])
      .add('dark', cyl(0.6, 1, 3.4, 6), [0, 2.6, 0])
      .add('gold', ring(1.02, 0.09, Math.PI * 2, 6), [0, 1.6, 0]);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.add(
        'hull',
        plate(
          [
            [0.4, 0],
            [1.9, 0],
            [1.2, 2.2],
            [0.9, 6.4],
            [0.62, 6.4],
            [0.5, 2],
          ],
          0.34,
        ).rotateX(-Math.PI / 2),
        [0, 1, 0],
        [0, a, 0],
      );
    }
    r.add('hull', ring(1.7, 0.14, Math.PI * 2, 40));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      r.add('dark', box(0.5, 0.36, 0.5), [Math.cos(a) * 1.7, 0, Math.sin(a) * 1.7], [0, -a, 0]);
    }
    return { base: b.build(), ring: r.build() };
  })();
  const group = new THREE.Group();
  mount(towerModel.base, mats, group);
  const hoop = mount(towerModel.ring, mats, group, [0, 6.2, 0]);
  const dim = new THREE.Color('#8f95a8'),
    core = new THREE.Mesh(new THREE.OctahedronGeometry(0.95), new THREE.MeshBasicMaterial({ color: dim }));
  core.position.y = 6.2;
  // haz que se ve desde lejos: tenue mientras espera, fuerte al encenderse
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.9, 90, 14, 1, true).translate(0, 45, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: color }, uK: { value: 0.3 }, uT: { value: 0 } },
      vertexShader:
        'varying vec2 vU; varying vec3 vN, vV; void main() { vU = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 vU; varying vec3 vN, vV; uniform vec3 uC; uniform float uK, uT; void main() { float f = abs(dot(normalize(vN.xz + 1e-5), normalize(vV.xz + 1e-5)));
      gl_FragColor = vec4(uC * f * f * pow(max(0.0, 1.0 - vU.y), 1.6) * uK * (0.8 + 0.2 * sin(vU.y * 60.0 - uT * 5.0)), 1.0); }`,
    }),
  );
  beam.position.y = 6.5;
  group.add(core, beam);
  let on = false,
    k = 0;
  return {
    group,
    light(v) {
      on = v;
    },
    tick(t, dt, near) {
      k += ((on ? 1 : near ? 0.35 : 0) - k) * Math.min(1, dt * 4);
      core.material.color
        .copy(dim)
        .lerp(color, 0.35 + k * 0.65)
        .multiplyScalar(0.8 + k * 1.3);
      core.rotation.y = t * (0.5 + k * 2);
      core.position.y = 6.2 + Math.sin(t * 1.6) * 0.18;
      core.scale.setScalar(1 + k * 0.25);
      hoop.rotation.set(Math.sin(t * 0.7) * 0.25 * (0.4 + k), t * (0.2 + k * 1.6), 0);
      beam.material.uniforms.uK.value = 0.28 + k * 1.1;
      beam.material.uniforms.uT.value = t;
    },
  };
}

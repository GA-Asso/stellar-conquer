// Nave nodriza del piloto. La primera, la Lanza, está aquí; las que se compran, en `shipModels.ts`. Es una lanza doble que sale de un casco en campana, tres aletas largas en estrella y el anillo
// dorado de Stellar girando en el cuello. Entre aleta y aleta hay un hangar, de donde salen exploradores y cazas.
import * as THREE from 'three';
import { Kit, loft, materials, plate, skinned, tube, type Slot, type V3 } from '../conquest/models';
import { castAll } from '../render/matter';
import { HULLS, type Rig } from './shipModels';
import { shipDef, type ShipId } from './shipyard';

export interface Mothership {
  group: THREE.Group;
  /** posición local de las toberas, para que la estela nazca detrás */
  tail: THREE.Vector3;
  /** punta de la lanza: por ahí dispara */
  muzzle: THREE.Vector3;
  /** bocas de los tres hangares y hacia dónde miran */
  hangars: { at: THREE.Vector3; out: THREE.Vector3 }[];
  /** cuánto corre respecto a la primera nave */
  readonly speed: number;
  /** cambia el casco sin cambiar de objeto: cámaras, estela y hangares siguen valiendo */
  wear(id: string | undefined): void;
  /** color del bando y, si la hay, de la skin equipada (tiñe los detalles dorados) */
  paint(team: string | null, skin: string | null): void;
  /** fuerza del fuego de los motores: 0 apagados, 1 en marcha */
  burn(k: number): void;
  /** `alert` 0..1 enciende los hangares durante un despegue */
  tick(t: number, speed01: number, alert?: number): void;
}

const TAU = Math.PI * 2;
/** superficie de revolución alrededor de z; mira hacia fuera si z crece y hacia dentro si z baja */
function revolve(points: [z: number, r: number][], seg = 60): THREE.BufferGeometry {
  const pos: number[] = [],
    idx: number[] = [];
  for (const [z, r] of points)
    for (let i = 0; i < seg; i++) pos.push(Math.cos((i / seg) * TAU) * r, Math.sin((i / seg) * TAU) * r, z);
  for (let s = 0; s < points.length - 1; s++)
    for (let i = 0; i < seg; i++) {
      const a = s * seg + i,
        b = s * seg + ((i + 1) % seg);
      idx.push(a, b, a + seg, b, b + seg, a + seg);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const run = [0];
  for (let i = 1; i < points.length; i++)
    run.push(run[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return skinned(
    g,
    seg,
    points.map(p => p[1] * TAU),
    run,
  );
}
const around = (angle: number, r: number, z: number): V3 => [Math.cos(angle) * r, Math.sin(angle) * r, z];
/** aletas arriba y a los lados; hangares y motores en los huecos */
const FINS = [0, 1, 2].map(i => Math.PI / 2 + (i * TAU) / 3),
  GAPS = FINS.map(a => a + Math.PI / 3);

function lance(k: Kit): Rig {
  // campana: por fuera el casco, por dentro un cuenco oscuro con costillas
  k.add(
    'hull',
    revolve([
      [-2.5, 4.5],
      [-2.3, 4.72],
      [-1.9, 4.6],
      [-1.1, 3.75],
      [-0.2, 2.85],
      [0.8, 2.05],
      [1.9, 1.45],
      [3.2, 1.08],
      [4.4, 0.86],
    ]),
  );
  k.add(
    'team',
    revolve([
      [-2.12, 4.72],
      [-1.98, 4.72],
      [-1.72, 4.44],
    ]),
  );
  k.add(
    'dark',
    revolve([
      [-1.1, 0.4],
      [-1.25, 2.2],
      [-1.7, 3.6],
      [-2.5, 4.5],
    ]),
  );
  for (let i = 0; i < 12; i++)
    k.add(
      'dark',
      plate(
        [
          [0.8, -0.1],
          [2.4, -0.28],
          [4.45, -1.2],
          [4.3, -0.75],
          [2.4, 0],
          [0.8, 0],
        ],
        0.09,
      ),
      [0, 0, -1.3],
      [0, 0, ((i + 0.5) / 12) * TAU],
    );
  // puente: aro de ventanas en el cuello
  k.add(
    'dark',
    revolve([
      [1.86, 1.4],
      [1.9, 1.62],
      [2.5, 1.42],
      [2.54, 1.2],
    ]),
  );
  k.add(
    'glow',
    revolve([
      [2.1, 1.575],
      [2.3, 1.51],
    ]),
  );
  // lanza doble con la viga de luz en medio
  for (const s of [-1, 1]) {
    k.add(
      'hull',
      loft(
        [
          [1, 0.34, 1.05],
          [4, 0.31, 1.02],
          [9, 0.23, 0.72],
          [14, 0.13, 0.34],
          [16.6, 0.03, 0.05],
        ],
        16,
      ),
      [s * 0.66, 0, 0],
      [0, -s * 0.03, 0],
    );
    k.add(
      'team',
      loft(
        [
          [4.6, 0.35, 0.5],
          [5.6, 0.33, 0.52],
          [7.4, 0.27, 0.1],
        ],
        12,
      ),
      [s * 0.66, 0, 0],
      [0, -s * 0.03, 0],
    );
  }
  k.add(
    'dark',
    loft(
      [
        [2, 0.4, 0.34],
        [8, 0.26, 0.2],
        [13.4, 0.08, 0.08],
      ],
      12,
    ),
  );
  for (let i = 0; i < 9; i++) k.add('dark', new THREE.BoxGeometry(1.2 - i * 0.09, 0.12, 0.2), [0, 0, 4.9 + i * 1.02]);
  k.add(
    'glow',
    loft(
      [
        [4.4, 0.07, 0.42],
        [13.2, 0.04, 0.16],
      ],
      8,
    ),
  );
  k.add('gold', tube(0.05, 0.12, 0.9, 12), [0, 0, 14]);
  // aletas: nacen en el cuello, cruzan el borde de la campana y se alargan hacia atrás
  FINS.forEach((a, i) => {
    const l = i ? 1 : 1.16;
    k.add(
      'hull',
      plate(
        [
          [0.7, 4.6],
          [1.35, 3],
          [3.2, 0.2],
          [5.1 * l, -2.2],
          [8.6 * l, -8.4],
          [8.35 * l, -8.5],
          [4.5, -3.3],
          [4.1, -2.2],
          [2, -0.4],
          [0.7, 1],
        ],
        0.26,
        0.08,
      ),
      [0, 0, 0],
      [0, 0, a],
    );
    k.add(
      'team',
      plate(
        [
          [2.0, 1.95],
          [3.2, 0.2],
          [4.1, -0.95],
          [3.7, -1.55],
          [1.9, 0.5],
        ],
        0.37,
        0.05,
      ),
      [0, 0, 0],
      [0, 0, a],
    );
    k.add(
      'team',
      plate(
        [
          [6.15 * l, -4.12],
          [6.75 * l, -5.18],
          [6.3 * l, -5.72],
          [5.72 * l, -4.95],
        ],
        0.34,
        0.04,
      ),
      [0, 0, 0],
      [0, 0, a],
    );
    k.add('dark', tube(0.03, 0.05, 2.6, 6), around(a, 8.5 * l, -9.4));
    k.add('glow', new THREE.SphereGeometry(0.12, 10, 8), around(a, 8.5 * l, -8.2));
  });
  // hangares: marco oscuro y boca iluminada sobre la campana
  for (const a of GAPS) {
    k.add(
      'dark',
      plate(
        [
          [-1.02, -1.25],
          [-0.72, 0.75],
          [0.72, 0.75],
          [1.02, -1.25],
        ],
        0.34,
        0.06,
      ),
      around(a, 3.02, -0.5),
      turned(a),
    );
    k.add(
      'glass',
      plate(
        [
          [-0.78, -0.98],
          [-0.56, 0.52],
          [0.56, 0.52],
          [0.78, -0.98],
        ],
        0.1,
        0.02,
      ),
      around(a, 3.2, -0.42),
      turned(a),
    );
    for (const x of [-0.42, 0, 0.42])
      k.add(
        'glow',
        plate(
          [
            [x * 1.25 - 0.045, -0.85],
            [x - 0.035, 0.42],
            [x + 0.035, 0.42],
            [x * 1.25 + 0.045, -0.85],
          ],
          0.14,
          0.01,
        ),
        around(a, 3.21, -0.42),
        turned(a),
      );
  }
  // motores: tres góndolas grandes y uno central
  for (const a of GAPS) {
    k.add(
      'hull',
      loft(
        [
          [-4.6, 0.62, 0.62, 0, 2],
          [-3.7, 0.86, 0.86, 0, 2],
          [-1.6, 0.66, 0.66, 0, 2],
          [-0.9, 0.3, 0.3, 0, 2],
        ],
        20,
      ),
      around(a, 2.35, 0),
    );
    k.add('team', tube(0.88, 0.88, 0.28, 24), around(a, 2.35, -3.6));
    nozzle(k, around(a, 2.35, -4.5), 0.74);
  }
  k.add('dark', tube(0.7, 1, 1.2, 20), [0, 0, -1.7]);
  nozzle(k, [0, 0, -2.25], 0.8);
  // en el cuenco: conductos que alimentan los motores y aros de refuerzo, para que no sea una tapa lisa
  for (const [z, r] of [
    [-1.62, 3.3],
    [-1.32, 2.05],
  ])
    k.add('dark', new THREE.TorusGeometry(r, 0.07, 6, 60), [0, 0, z]);
  for (const a of GAPS)
    for (const d of [-0.16, 0.16])
      k.add('hull', new THREE.CylinderGeometry(0.06, 0.06, 1.5, 8), around(a + d, 1.35, -1.5), [0, 0, a - Math.PI / 2]);
  for (let i = 0; i < 24; i++)
    if (i % 4)
      k.add('dark', new THREE.BoxGeometry(0.34, 0.26, 0.2), around(((i + 0.5) / 24) * TAU, 3.85, -2.0), [
        0,
        0,
        ((i + 0.5) / 24) * TAU,
      ]);
  return {
    jets: [...GAPS.map((a): V3 => around(a, 2.35, -5.2)), [0, 0, -2.9]],
    tail: [0, 0, -6],
    muzzle: [0, 0, 16.6],
    hangars: GAPS.map(a => ({ at: around(a, 3.4, -0.3), out: around(a, 1, 0.5) })),
    halo: { r: 2.35, z: 3.1, t: 0.1 },
  };
}
/** tobera de verdad: campana que se abre hacia atrás, labio grueso, aros por dentro y el fuego hundido en el fondo */
function nozzle(k: Kit, [x, y, z]: V3, r: number) {
  k.add(
    'dark',
    revolve(
      [
        [-1.0, r * 0.9],
        [-1.06, r * 1.0],
        [-1.0, r * 1.07],
        [-0.55, r * 0.93],
        [0, r * 0.62],
        [0.3, r * 0.6],
      ],
      28,
    ),
    [x, y, z],
  );
  k.add(
    'dark',
    revolve(
      [
        [-0.12, r * 0.5],
        [-0.5, r * 0.72],
        [-1.0, r * 0.9],
      ],
      28,
    ),
    [x, y, z],
  );
  for (const q of [0.3, 0.62])
    k.add('gold', new THREE.TorusGeometry(r * (0.66 + q * 0.32), r * 0.035, 6, 28), [x, y, z - q]);
  k.add('engine', tube(r * 0.52, r * 0.52, 0.05, 20), [x, y, z - 0.16]);
}
/** los chorros: cintas que siempre miran a la cámara, con el centro casi blanco, hebras que corren hacia atrás y rombos de choque */
function plasma(at: V3[]): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.BufferGeometry(),
    root: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  at.forEach((p, i) => {
    for (const [x, v] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      root.push(...p);
      uv.push(x, v, i);
    }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(root, 3));
  g.setAttribute('aJet', new THREE.Float32BufferAttribute(uv, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uLong: { value: 2 }, uOn: { value: 1 }, uC: { value: new THREE.Color('#5fb8ff') } },
      vertexShader: `attribute vec3 aJet; uniform float uLong; varying vec3 vJ;
      void main() { vJ = aJet; vec3 a = (modelViewMatrix * vec4(position, 1.0)).xyz, b = (modelViewMatrix * vec4(position - vec3(0.0, 0.0, uLong), 1.0)).xyz, s = cross(b - a, a);
        float l = length(s), w = length(modelMatrix[0].xyz) * mix(1.0, 2.1, aJet.y); s = l > 1e-5 ? s / l : vec3(1.0, 0.0, 0.0);
        gl_Position = projectionMatrix * vec4(mix(a, b, aJet.y) + s * aJet.x * w, 1.0); }`,
      fragmentShader: `uniform float uT, uOn, uLong; uniform vec3 uC; varying vec3 vJ;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() {
        float x = abs(vJ.x), v = clamp(vJ.y, 0.0, 1.0), z = v * uLong, body = max(0.0, 1.0 - x);
        float strand = n(vec2(vJ.x * 5.0 + vJ.z * 17.0, z * 0.55 - uT * 16.0)) * 0.6 + n(vec2(vJ.x * 13.0 + vJ.z * 9.0, z * 0.9 - uT * 27.0)) * 0.4;
        float fade = (1.0 - v) * (1.0 - v), soft = body * body * fade * mix(1.0, 0.25 + 1.5 * strand, smoothstep(0.02, 0.35, v));
        float core = pow(body, mix(2.4, 7.0, smoothstep(0.0, 0.5, v))) * fade * (1.0 + 0.35 * sin(z * 4.2) * exp(-z * 0.35));
        gl_FragColor = vec4((uC * soft * 1.7 + mix(uC, vec3(1.0), 0.8) * core * 1.5) * uOn * smoothstep(0.0, 0.015, v), 1.0);
      }`,
    }),
  );
  m.frustumCulled = false;
  return m;
}
/** gira una placa para que se apoye en la campana: su cara superior mira hacia fuera, con la inclinación del casco */
function turned(a: number): V3 {
  const out = new THREE.Vector3(Math.cos(a), Math.sin(a), 0)
    .multiplyScalar(0.74)
    .add(new THREE.Vector3(0, 0, 0.67))
    .normalize();
  const side = new THREE.Vector3(Math.sin(a), -Math.cos(a), 0),
    fwd = side.clone().cross(out);
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, out, fwd));
  return [e.x, e.y, e.z];
}

/** cada casco se construye una vez y se reutiliza (en el Universo y en el Astillero) */
const built = new Map<
  ShipId,
  { parts: Partial<Record<Slot, THREE.BufferGeometry>>; halo: THREE.BufferGeometry | null; rig: Rig }
>();
export function hull(id: ShipId) {
  const had = built.get(id);
  if (had) return had;
  const k = new Kit(0.1),
    rig = HULLS[id]?.(k, nozzle) ?? lance(k),
    o = rig.halo;
  // el anillo de Stellar, con tres contrapesos para que se note el giro
  const h =
    o &&
    new Kit(0.2)
      .add('gold', new THREE.TorusGeometry(o.r, o.t, 10, 72))
      .add('gold', new THREE.TorusGeometry(o.r, o.t * 0.45, 8, 72), [0, 0, 0.32]);
  if (h)
    for (let i = 0; i < 3; i++)
      h.add('gold', new THREE.BoxGeometry(0.42, 0.24, 0.62), around((i * TAU) / 3, o.r, 0.14), [0, 0, (i * TAU) / 3]);
  const out = { parts: k.build(), halo: h ? h.build().gold! : null, rig };
  built.set(id, out);
  return out;
}

export function buildMothership(first?: string): Mothership {
  const group = new THREE.Group(),
    mats = materials(-1) as Record<Slot, THREE.MeshStandardMaterial>,
    halo = new THREE.Group();
  mats.hull.metalness = 0.62;
  mats.hull.roughness = 0.62;
  let id: ShipId | null = null,
    jets: ReturnType<typeof plasma> | null = null,
    burning = 1;
  const gold = mats.gold.color.clone(),
    light = new THREE.Color(),
    fire = new THREE.Color(1, 1, 1),
    flame = new THREE.Color('#5fb8ff');
  const ship: Mothership = {
    group,
    tail: new THREE.Vector3(),
    muzzle: new THREE.Vector3(),
    hangars: [],
    get speed() {
      return shipDef(id ?? undefined).speed;
    },
    wear(want) {
      const to = shipDef(want).id;
      if (to === id) return;
      id = to;
      const { parts, halo: ring, rig } = hull(to);
      if (jets) {
        jets.geometry.dispose();
        jets.material.dispose();
      }
      group.clear();
      halo.clear();
      for (const [slot, geo] of Object.entries(parts) as [Slot, THREE.BufferGeometry][])
        group.add(new THREE.Mesh(geo, mats[slot]));
      if (ring) {
        halo.add(new THREE.Mesh(ring, mats.gold));
        halo.position.z = rig.halo!.z;
        group.add(halo);
      }
      castAll(group);
      jets = plasma(rig.jets);
      jets.material.uniforms.uC.value = flame;
      group.add(jets);
      ship.tail.set(...rig.tail);
      ship.muzzle.set(...rig.muzzle);
      ship.hangars.splice(
        0,
        9,
        ...rig.hangars.map(h => ({ at: new THREE.Vector3(...h.at), out: new THREE.Vector3(...h.out).normalize() })),
      );
    },
    paint(team, skin) {
      const c = new THREE.Color(team ?? '#aab2c8');
      mats.hull.color.set(0xd9dee9).lerp(c, 0.05);
      mats.team.color.copy(c);
      mats.team.emissive.copy(c);
      mats.glass.emissive.copy(c);
      light.copy(c).lerp(new THREE.Color('#ffffff'), 0.25);
      fire.copy(c).lerp(new THREE.Color('#ffffff'), 0.5).multiplyScalar(2.4);
      mats.engine.color.copy(fire).multiplyScalar(burning);
      flame.copy(c).lerp(new THREE.Color('#5fb8ff'), 0.45);
      if (skin) mats.gold.color.set(skin);
      else mats.gold.color.copy(gold);
    },
    burn(k) {
      burning = k;
      mats.engine.color.copy(fire).multiplyScalar(k);
    },
    tick(t, k, alert = 0) {
      halo.rotation.z = t * (0.35 + alert * 1.6);
      mats.glow.color.copy(light).multiplyScalar(1.5 + alert * (1.6 + Math.sin(t * 14) * 0.8));
      const jet = jets!.material.uniforms;
      jet.uT.value = t;
      jet.uLong.value = 1.6 + k * 22;
      jet.uOn.value = (0.35 + 0.65 * Math.min(1, k)) * Math.min(1, burning);
    },
  };
  ship.wear(first);
  return ship;
}

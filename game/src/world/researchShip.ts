// Lumen Loop: el proyecto que reúne noticias, eventos y datos del ecosistema no es un planeta sino una nave de
// investigación. Recorre un lazo de luz (el «loop») alrededor de su núcleo de datos, escucha con una gran antena y
// lleva laboratorios en un aro que gira. Mira hacia +z.
import * as THREE from 'three';
import { loft, plate, tube, type V3 } from '../conquest/models';
import { assemble, ball, dish, hoop, kit, strut, TAU, truss, turn } from './stations';

export interface ResearchShip {
  group: THREE.Group;
  /** color del bando que la controla; null si está libre */ paint(color: string | null): void;
  tick(t: number): void;
}

export const RESEARCH_SLUG = 'lumen-loop';
const FREE = '#35d6ff',
  PACKETS = 26;
const along = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2); // los cuerpos torneados crecen hacia +y; la nave, hacia +z

function hull() {
  const k = kit(0.09);
  // casco: proa de aguja, cintura fina donde vive el núcleo y popa ancha
  k.add(
    'hull',
    loft(
      [
        [8.5, 1.5, 1.1],
        [12, 2.1, 1.35],
        [17, 1.7, 1.05],
        [23, 0.75, 0.5],
        [28, 0.06, 0.05],
      ],
      24,
    ),
  );
  k.add(
    'hull',
    loft(
      [
        [-19, 1.7, 1.5],
        [-16, 2.6, 2.1],
        [-11, 2.5, 1.9],
        [-7.5, 1.4, 1.2],
      ],
      24,
    ),
  );
  k.add(
    'win',
    loft(
      [
        [12.4, 2.12, 0.34],
        [16.6, 1.78, 0.28],
      ],
      24,
    ),
  ).add(
    'win',
    loft(
      [
        [-15.6, 2.64, 0.4],
        [-11.4, 2.55, 0.36],
      ],
      24,
    ),
  );
  k.add(
    'accent',
    loft(
      [
        [17.6, 1.66, 0.22],
        [23.6, 0.72, 0.12],
      ],
      20,
    ),
  );
  // dos quillas unen proa y popa por fuera del núcleo
  for (const y of [-1, 1]) {
    k.add(
      'dark',
      plate(
        [
          [-0.42, -9],
          [-0.42, 10],
          [0.42, 10],
          [0.42, -9],
        ],
        0.4,
        0.08,
      ),
      [0, y * 5.1, 0],
    );
    k.add(
      'gold',
      plate(
        [
          [-0.1, -7.6],
          [-0.1, 8.6],
          [0.1, 8.6],
          [0.1, -7.6],
        ],
        0.5,
        0.04,
      ),
      [0, y * 5.1, 0],
    );
    strut(k, 'hull', [0, y * 5.1, 9.6], [0, y * 0.8, 12.6], 0.4, 10);
    strut(k, 'hull', [0, y * 5.1, -8.6], [0, y * 1.2, -11.6], 0.46, 10);
  }
  // puente de observación
  k.add(
    'dark',
    loft(
      [
        [11.6, 0.95, 0.3],
        [13, 1.05, 0.6],
        [15.6, 0.6, 0.25],
      ],
      16,
    ),
    [0, 1.35, 0],
  ).add(
    'accent',
    loft(
      [
        [13.2, 0.9, 0.2],
        [15.2, 0.62, 0.16],
      ],
      16,
    ),
    [0, 1.68, 0],
  );
  // sensores finos en la proa, como bigotes
  for (const [a, l] of [
    [0.5, 6],
    [Math.PI - 0.5, 6],
    [-0.9, 4.4],
    [Math.PI + 0.9, 4.4],
  ] as const)
    strut(
      k,
      'dark',
      [Math.cos(a) * 0.9, Math.sin(a) * 0.6, 21],
      [Math.cos(a) * 3.1, Math.sin(a) * 2.1, 21 + l],
      0.05,
      5,
    );
  // radiadores en flecha, con el filo encendido
  for (const s of [-1, 1]) {
    const wing: [number, number][] = [
      [2.2 * s, -10.4],
      [11.5 * s, -16.4],
      [12.4 * s, -19.6],
      [9.6 * s, -19],
      [2.2 * s, -15.8],
    ];
    k.add('hull', plate(s > 0 ? wing : [...wing].reverse(), 0.26, 0.06));
    const lit: [number, number][] = [
      [3.2 * s, -11.7],
      [11.2 * s, -16.9],
      [11.4 * s, -17.4],
      [3.2 * s, -12.3],
    ];
    k.add('accent', plate(s > 0 ? lit : [...lit].reverse(), 0.36, 0.03));
    for (let i = 0; i < 4; i++)
      k.add('dark', new THREE.BoxGeometry(0.16, 0.42, 3.4 - i * 0.35), [s * (4 + i * 1.8), 0, -14.6 - i * 1.0]);
    k.add('dark', tube(0.34, 0.5, 5.4, 14), [s * 12.2, 0, -17.8]).add('lamp', ball(0.2), [s * 12.2, 0, -14.9]);
  }
  // cuatro motores iónicos
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * TAU,
      p: V3 = [Math.cos(a) * 1.75, Math.sin(a) * 1.45, 0];
    k.add(
      'dark',
      along(
        turn(
          [
            [0.7, -22],
            [0.98, -21.6],
            [0.82, -19.4],
            [0.5, -17.6],
          ],
          20,
        ),
      ),
      p,
    )
      .add('gold', along(hoop(0.86, 1.04, 0.24, 20)), [p[0], p[1], -20.4])
      .add(
        'lamp',
        along(
          turn(
            [
              [0, 0],
              [0.62, 0],
            ],
            20,
          ),
        ),
        [p[0], p[1], -21.7],
        [Math.PI, 0, 0],
      );
  }
  // mástil de la antena
  truss(k, [0, 1.8, -13.4], [0, 7.2, -14.6], 0.9);
  return k;
}
/** aro de laboratorios: módulos con ventanas unidos por un túnel */
function labs() {
  const k = kit(0.09),
    R = 7.6;
  k.add('dark', along(hoop(R - 0.28, R + 0.28, 0.5, 80)));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU,
      at: V3 = [Math.cos(a) * R, Math.sin(a) * R, 0],
      big = i % 3 === 0;
    k.add(big ? 'hull' : 'dark', new THREE.BoxGeometry(big ? 1.5 : 0.9, big ? 2.5 : 1.7, big ? 2.4 : 1.5), at, [
      0,
      0,
      a,
    ]);
    if (big) {
      k.add('win', new THREE.BoxGeometry(1.54, 1.9, 1.1), at, [0, 0, a]).add(
        'accent',
        new THREE.BoxGeometry(0.2, 1.7, 1.7),
        [Math.cos(a) * (R + 0.72), Math.sin(a) * (R + 0.72), 0],
        [0, 0, a],
      );
      strut(k, 'hull', [Math.cos(a) * 5.4, Math.sin(a) * 5.4, 0], [Math.cos(a) * R, Math.sin(a) * R, 0], 0.16, 8);
    }
  }
  k.add('gold', along(hoop(5.3, 5.55, 0.34, 72)));
  return k;
}

/** el lazo: un ocho tumbado que rodea la nave de proa a popa */
class Loop extends THREE.Curve<THREE.Vector3> {
  constructor() {
    super();
  }
  getPoint(u: number, out = new THREE.Vector3()) {
    const a = u * TAU;
    return out.set(Math.sin(a) * 13.5, Math.sin(a * 2) * 3.4, Math.cos(a) * 21 - 0.5);
  }
}

export function buildResearchShip(): ResearchShip {
  const group = new THREE.Group(),
    color = new THREE.Color(FREE);
  const tint = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1.1,
    roughness: 0.4,
    metalness: 0.1,
  });
  const glow = (opacity: number) =>
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  group.add(assemble(hull().build(), tint));
  const ring = assemble(labs().build(), tint);
  ring.position.z = 0.5;
  group.add(ring);
  const ear = new THREE.Group(),
    plate = assemble(dish(4.6).build(), tint);
  plate.rotation.x = 0.85;
  ear.position.set(0, 7.4, -14.6);
  ear.add(plate);
  group.add(ear);

  // núcleo de datos: una esfera de red que gira dentro de otra, con un corazón de luz
  const lines = glow(0.55),
    soft = glow(0.2),
    heart = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 3), tint);
  const inner = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(2.5, 1)),
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const outer = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(3.7, 2)),
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const data = new THREE.Group();
  data.position.z = 0.5;
  data.add(heart, inner, outer);
  group.add(data);

  // el lazo y los paquetes de datos que lo recorren
  const path = new Loop(),
    band = new THREE.Mesh(new THREE.TubeGeometry(path, 220, 0.07, 6, true), lines),
    haze = new THREE.Mesh(new THREE.TubeGeometry(path, 160, 0.28, 6, true), soft);
  const packets = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.34),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    PACKETS,
  );
  packets.frustumCulled = false;
  group.add(band, haze, packets);
  // barrido del radar: un abanico de luz que explora por delante
  const beam = new THREE.ConeGeometry(5.2, 17, 40, 12, true).translate(0, -8.5, 0).rotateX(-Math.PI / 2),
    far = beam.attributes.position,
    fade = new Float32Array(far.count * 3);
  for (let i = 0; i < far.count; i++) fade.fill((1 - far.getZ(i) / 17) ** 2, i * 3, i * 3 + 3); // se apaga con la distancia
  beam.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  const scan = new THREE.Mesh(beam, glow(0.16));
  scan.material.side = THREE.DoubleSide;
  scan.material.vertexColors = true;
  scan.position.z = 27.5;
  group.add(scan);

  const m = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3(),
    e = new THREE.Euler();
  return {
    group,
    paint(c) {
      color.set(c ?? FREE);
      tint.color.copy(color);
      tint.emissive.copy(color);
      for (const x of [lines, soft, scan.material, inner.material, outer.material]) x.color.copy(color);
    },
    tick(t) {
      ring.rotation.z = t * 0.16;
      ear.rotation.y = Math.sin(t * 0.23) * 0.9;
      inner.rotation.set(t * 0.3, t * 0.42, 0);
      outer.rotation.set(-t * 0.11, -t * 0.17, 0);
      heart.scale.setScalar(1 + Math.sin(t * 1.8) * 0.07);
      scan.rotation.set(Math.sin(t * 0.6) * 0.16, Math.sin(t * 0.37) * 0.3, 0);
      for (let i = 0; i < PACKETS; i++) {
        path.getPoint((i / PACKETS + t * 0.028) % 1, p);
        packets.setMatrixAt(
          i,
          m.compose(p, q.setFromEuler(e.set(t + i, t * 0.7 + i, 0)), s.setScalar(i % 4 ? 0.6 : 1.15)),
        );
      }
      packets.instanceMatrix.needsUpdate = true;
    },
  };
}

// Edificios del modo clásico: una ciudad orbital de placas hexagonales, torres torneadas y energía a la vista.
// Cada uno conserva la silueta que lo hace reconocible (matraz, plato, astillero, enjambre de Dyson…).
import * as THREE from 'three';
import { box, cyl, Kit, loft, plate, ring, tube } from '../conquest/models';
import type { Era, ModuleType } from '../sim/types';
import { band, ball, dome } from './army';
import { dressed } from './eras';
import { lathe, type Paint, type Part } from './forge';
import { wonderDesign } from './wonders';

export interface ModuleDesign {
  parts: Part[];
  tick?: (g: THREE.Group, t: number) => void;
}
const K = (uv = 0.2) => new Kit<Paint>(uv);
const HEX = Math.PI / 6;
const spin = (g: THREE.Group, name: string) => g.getObjectByName(name)!;
/** repite algo `n` veces en círculo */
const around = (n: number, fn: (c: number, s: number, a: number, i: number) => void, from = 0) => {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * Math.PI * 2;
    fn(Math.cos(a), Math.sin(a), a, i);
  }
};

/** placa puesta de pie: los puntos son [distancia al centro, altura] */
const vane = (points: [number, number][], thick: number) => plate(points, thick, thick * 0.2).rotateX(-Math.PI / 2);

/** plataforma hexagonal en dos niveles, con canales de luz, rejillas y balizas en las esquinas */
function pad(k: Kit<Paint>, r: number) {
  k.add('dark', cyl(r * 0.97, r * 1.05, 0.9, 6), [0, 0.45, 0], [0, HEX, 0]);
  k.add('hull', cyl(r * 0.9, r * 0.95, 0.35, 6), [0, 1.05, 0], [0, HEX, 0]);
  k.add('dark', cyl(r * 0.72, r * 0.74, 0.2, 6), [0, 1.3, 0], [0, HEX, 0]);
  around(6, (c, s, a, i) => {
    k.add('dark', cyl(0.5, 0.66, 1.5, 6), [c * r * 0.94, 0.85, s * r * 0.94]);
    k.add('glow', cyl(0.2, 0.2, 0.3, 6), [c * r * 0.94, 1.7, s * r * 0.94]);
    const m = a + HEX,
      d = r * 0.84;
    k.add(
      i % 2 ? 'team' : 'dark',
      box(r * 0.5, 0.18, 0.5),
      [Math.cos(m) * d * 0.94, 1.27, Math.sin(m) * d * 0.94],
      [0, -m + Math.PI / 2, 0],
    );
    k.add(
      'glow',
      box(r * 0.62, 0.08, 0.1),
      [Math.cos(m) * r * 0.885, 0.78, Math.sin(m) * r * 0.885],
      [0, -m + Math.PI / 2, 0],
    );
  });
  return k;
}
/** el logo de Stellar: un anillo cruzado por dos barras */
function emblem(r: number): Part {
  const k = K(0.3)
    .add('gold', new THREE.TorusGeometry(r, r * 0.1, 10, 48))
    .add('glow', new THREE.TorusGeometry(r * 1.0, r * 0.035, 6, 48), [0, 0, r * 0.1]);
  for (const y of [-0.22, 0.22])
    k.add('gold', box(r * 2.7, r * 0.14, r * 0.16), [-Math.sin(-0.3) * y * r, y * r, 0], [0, 0, 0.3]);
  return { model: k.build() };
}

function core(): ModuleDesign {
  const k = K(0.13);
  k.add('dark', cyl(22.6, 24.4, 1.2, 48), [0, 0.6, 0]);
  k.add('hull', cyl(20.8, 21.4, 0.4, 48), [0, 1.35, 0]);
  k.add('dark', cyl(15.6, 15.8, 0.25, 48), [0, 1.65, 0]);
  k.add('glow', ring(15.7, 0.12, Math.PI * 2, 96), [0, 1.8, 0]);
  k.add('glow', ring(23.6, 0.14, Math.PI * 2, 96), [0, 1.0, 0]);
  // muralla en seis tramos con torres en cada salida
  around(6, (c, s, a) => {
    for (const da of [-0.27, 0, 0.27]) {
      const m = a + HEX + da,
        x = Math.cos(m) * 21,
        z = Math.sin(m) * 21,
        rot: [number, number, number] = [0, -m, 0];
      k.add('hull', box(1.7, 2.7, 5.2), [x, 2.6, z], rot);
      k.add('dark', box(2.3, 0.6, 5.4), [x, 4.1, z], rot);
      k.add('glow', box(0.1, 0.16, 4), [Math.cos(m) * 21.9, 2.9, Math.sin(m) * 21.9], rot);
      if (da === 0) {
        k.add('dark', cyl(0.9, 1.1, 0.8, 8), [x, 4.8, z], rot);
        k.add('dark', tube(0.16, 0.2, 3, 8), [Math.cos(m) * 22, 5.1, Math.sin(m) * 22], [0, -m + Math.PI / 2, 0]);
      }
    }
    k.add('dark', cyl(0.95, 1.5, 9, 6), [c * 19, 5.5, s * 19]);
    k.add('team', cyl(1.35, 1.0, 0.9, 6), [c * 19, 10.2, s * 19]);
    k.add('gold', new THREE.ConeGeometry(0.35, 3.4, 6), [c * 19, 12.3, s * 19]);
    // puentes radiales y depósitos
    k.add('hull', box(8, 0.7, 2.2), [c * 13.2, 3.1, s * 13.2], [0, -a, 0]);
    k.add('team', box(7.4, 0.18, 0.5), [c * 13.2, 3.55, s * 13.2], [0, -a, 0]);
    const b = a + HEX;
    k.add('dark', cyl(1.7, 1.9, 2.4, 14), [Math.cos(b) * 13.4, 2.9, Math.sin(b) * 13.4]);
    k.add('gold', dome(1.7), [Math.cos(b) * 13.4, 4.1, Math.sin(b) * 13.4]);
  });
  // torre: aguja torneada con cintura, balcones de luz y contrafuertes en vela
  k.add(
    'dark',
    lathe(
      [
        [11, 1.4],
        [10.6, 3.4],
        [8.8, 4.4],
        [8.2, 6],
      ],
      36,
    ),
  );
  k.add(
    'hull',
    lathe(
      [
        [8.0, 6],
        [7.0, 9],
        [5.4, 13],
        [4.8, 17],
        [5.6, 20.5],
        [6.6, 22],
        [6.5, 23.2],
        [4.2, 24.2],
        [2.6, 26.5],
      ],
      36,
    ),
  );
  for (const [y, r] of [
    [6.1, 8.15],
    [13.4, 5.42],
    [18.6, 5.2],
  ])
    k.add('warm', cyl(r, r, 0.42, 36), [0, y, 0]);
  k.add('glass', dome(4.3), [0, 24, 0]);
  k.add('gold', ring(6.75, 0.24, Math.PI * 2, 48), [0, 22.6, 0]);
  around(6, (c, s, a) => {
    k.add(
      'hull',
      vane(
        [
          [4.6, 0],
          [11.4, 0],
          [9.2, 5],
          [6.6, 14],
          [5.2, 21],
          [4.4, 14],
        ],
        0.7,
      ),
      [0, 2, 0],
      [0, -a, 0],
    );
    k.add('team', box(0.5, 9, 0.9), [c * 7.6, 10.4, s * 7.6], [0, -a, 0.24]);
    k.add('glow', box(0.14, 8, 0.2), [c * 7.95, 10.4, s * 7.95], [0, -a, 0.24]);
  });
  k.add('dark', cyl(0.24, 0.6, 9, 8), [0, 30.5, 0]);
  const orbit = K(0.2)
    .add('hull', band(11.6, 0.42), [0, 0, 0], [Math.PI / 2, 0, 0])
    .add('glow', ring(11.6, 0.12, Math.PI * 2, 96), [0, 0.42, 0]);
  around(4, (c, s, a) => {
    orbit.add('team', box(2.6, 1, 2), [c * 11.6, 0, s * 11.6], [0, -a, 0]);
    orbit.add('engine', ball(0.4, 10, 8), [c * 13.1, 0, s * 13.1]);
  });
  return {
    parts: [
      { model: k.build() },
      { model: orbit.build(), at: [0, 27, 0], rot: [0, 0, 0.1], spin: ['y', -0.25] },
      { model: {}, at: [0, 40, 0], spin: ['y', 0.6], children: [emblem(5.4)] },
      {
        model: K()
          .add('field', cyl(0.7, 1.7, 90, 16))
          .build(),
        at: [0, 70, 0],
        noThumb: true,
      },
    ],
  };
}

function habitat(): ModuleDesign {
  const k = pad(K(), 7);
  // tres torres de alturas distintas unidas por puentes, con jardines bajo cúpula
  for (const [x, z, r, h] of [
    [-1.4, -0.8, 2.3, 10.5],
    [2.9, 1.2, 1.6, 7],
    [-0.6, 3.6, 1.35, 5.2],
  ] as const) {
    k.add(
      'hull',
      lathe(
        [
          [r * 1.1, 1.3],
          [r, 2.2],
          [r * 0.86, h * 0.6],
          [r, h],
          [r * 0.7, h + 0.7],
        ],
        24,
      ),
      [x, 0, z],
    );
    for (let y = 2.6; y < h - 0.4; y += 1.15) k.add('warm', cyl(r * 0.985, r * 0.985, 0.26, 24), [x, y, z]);
    k.add('team', cyl(r * 1.06, r * 1.06, 0.3, 24), [x, h, z]);
    k.add('glass', dome(r * 0.78), [x, h + 0.6, z]);
  }
  k.add('dark', box(4, 0.5, 0.9), [0.8, 6.1, 0.2], [0, -0.43, 0]);
  const wheel = K()
    .add('hull', band(4.3, 0.3), [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 1.6])
    .add('warm', ring(4.62, 0.07));
  around(3, (_, __, a) => wheel.add('dark', box(8.4, 0.16, 0.24), [0, 0, 0], [0, a / 2, 0]));
  return { parts: [{ model: k.build() }, { model: wheel.build(), at: [-1.4, 9.2, -0.8], spin: ['y', 0.5] }] };
}

function solar(): ModuleDesign {
  const k = pad(K(), 6.5);
  k.add(
    'dark',
    lathe(
      [
        [2.4, 1.3],
        [1.6, 2.6],
        [0.6, 3.4],
        [0.45, 8.6],
      ],
      16,
    ),
  );
  k.add('gold', ring(1.7, 0.12), [0, 2.6, 0]);
  around(
    3,
    (c, s) =>
      k
        .add('dark', cyl(0.75, 0.85, 1.8, 12), [c * 4, 2.2, s * 4])
        .add('glow', cyl(0.78, 0.78, 0.16, 12), [c * 4, 2.6, s * 4]),
    0.5,
  );
  // flor de pétalos solares
  const f = K(0.3).add('engine', ball(0.75)).add('gold', ring(1.05, 0.12));
  around(8, (_, __, a, i) => {
    const up = i % 2,
      petal = (g: THREE.BufferGeometry) => g.rotateX(up ? -0.42 : -0.16).rotateY(-a + Math.PI / 2);
    f.add(
      'hull',
      petal(
        plate(
          [
            [-0.35, 0.9],
            [-1.45, 3.2],
            [-0.95, 6],
            [0, 6.7],
            [0.95, 6],
            [1.45, 3.2],
            [0.35, 0.9],
          ],
          0.12,
          0.05,
        ),
      ),
      [0, up * 0.25, 0],
    );
    f.add(
      'cells',
      petal(
        plate(
          [
            [-0.2, 1.4],
            [-1.15, 3.2],
            [-0.7, 5.7],
            [0, 6.2],
            [0.7, 5.7],
            [1.15, 3.2],
            [0.2, 1.4],
          ],
          0.2,
          0.02,
        ),
      ),
      [0, up * 0.25 + 0.06, 0],
    );
  });
  return {
    parts: [{ model: k.build() }, { model: f.build(), at: [0, 8.8, 0], rot: [-0.25, 0, 0] }],
    tick: (g, t) => {
      g.children[1].rotation.set(-0.3 + Math.sin(t * 0.2) * 0.12, 0, Math.cos(t * 0.17) * 0.16);
    },
  };
}

function anchor(): ModuleDesign {
  const k = pad(K(), 7);
  k.pair(
    'hull',
    vane(
      [
        [0, 0],
        [2.8, 0],
        [2.1, 3.6],
        [0.9, 6],
        [0, 4],
      ],
      2.2,
    ),
    [3.4, 1.3, 0],
  );
  k.pair('gold', cyl(0.4, 0.5, 4, 8), [5.1, 3.2, 2.6]);
  k.add('dark', box(6, 0.6, 7), [0, 1.6, 0]).add('glow', box(3, 0.1, 6.6), [0, 1.95, 0]);
  const gate = K(0.3)
    .add('hull', band(5, 0.62), [0, 0, 0], [0, 0, 0], [1, 1, 2])
    .add('glow', band(4.35, 0.09), [0, 0, 0.7])
    .add('glow', band(4.35, 0.09), [0, 0, -0.7]);
  around(8, (c, s, a, i) => gate.add(i % 2 ? 'team' : 'dark', box(1.3, 1.1, 3), [c * 5.2, s * 5.2, 0], [0, 0, a]));
  const swirl = K(0.3)
    .add('field', new THREE.CircleGeometry(4.3, 40))
    .add('field', new THREE.RingGeometry(1.2, 3.1, 5, 1), [0, 0, 0.12])
    .add('field', new THREE.RingGeometry(0.4, 1.8, 3, 1), [0, 0, 0.24]);
  return {
    parts: [
      { model: k.build() },
      { model: gate.build(), at: [0, 9, 0], name: 'gate', children: [{ model: swirl.build(), spin: ['z', 1.5] }] },
    ],
    tick: (g, t) => {
      spin(g, 'gate').rotation.y = Math.sin(t * 0.3) * 0.18;
    },
  };
}

function hangar(): ModuleDesign {
  const k = pad(K(), 8);
  // dique abierto por delante con techo de costillas y una nave retro dentro
  k.add('dark', box(12.5, 0.8, 9.6), [0, 1.7, 0]);
  for (let i = 0; i < 5; i++) {
    const x = -5.4 + i * 2.5;
    k.add(
      i % 2 ? 'team' : 'hull',
      new THREE.TorusGeometry(4.3, 0.42, 8, 24, Math.PI).rotateY(Math.PI / 2),
      [x, 2.1, 0],
      [0, 0, 0],
      [1.6, 1.15, 1.05],
    );
  }
  k.add(
    'hull',
    new THREE.CylinderGeometry(4.35, 4.35, 5, 24, 1, true, Math.PI * 0.62, Math.PI * 0.76)
      .rotateX(Math.PI / 2)
      .rotateY(Math.PI / 2)
      .rotateX(Math.PI),
    [-3, 2.1, 0],
    [0, 0, 0],
    [1, 1.12, 1.04],
  );
  for (const z of [-3.4, 3.4]) k.add('glow', box(11.8, 0.1, 0.16), [0, 2.16, z]);
  for (let i = 0; i < 5; i++) k.add('warm', box(1, 0.06, 0.4), [-1 + i * 1.6, 2.14, 0]);
  k.add(
    'hull',
    loft(
      [
        [-2.4, 0.3, 0.3],
        [-1.4, 0.66, 0.6],
        [0.4, 0.7, 0.62],
        [2.6, 0.1, 0.1],
      ],
      16,
    ),
    [2.2, 3.4, 0],
    [0, Math.PI / 2, 0],
  );
  k.add(
    'team',
    plate(
      [
        [0.3, 0],
        [2, -1.7],
        [2, -2.3],
        [0.3, -1.4],
      ],
      0.12,
    ),
    [2.2, 3.4, 0],
    [0, Math.PI / 2, 0],
  ).add(
    'team',
    plate(
      [
        [-0.3, 0],
        [-2, -1.7],
        [-2, -2.3],
        [-0.3, -1.4],
      ],
      0.12,
    ),
    [2.2, 3.4, 0],
    [0, Math.PI / 2, 0],
  );
  // torre de control
  k.add(
    'dark',
    lathe(
      [
        [1.3, 1.3],
        [0.8, 3],
        [0.7, 9.4],
        [1.9, 10.8],
      ],
      12,
    ),
    [-5, 0, -5],
  )
    .add('glass', cyl(2, 1.9, 1.1, 12), [-5, 11.3, -5])
    .add('team', cyl(1.5, 2.1, 0.5, 12), [-5, 12.1, -5]);
  const radar = K(0.4)
    .add('hull', new THREE.SphereGeometry(1.5, 16, 8, 0, Math.PI * 2, 0, 1), [0, 1.2, 0], [1.9, 0, 0])
    .add('dark', cyl(0.1, 0.16, 1.4, 6), [0, 0.3, 0])
    .add('glow', ball(0.16, 8, 6), [0, 0.95, 0.9]);
  return { parts: [{ model: k.build() }, { model: radar.build(), at: [-5, 12.4, -5], spin: ['y', 1.2] }] };
}

function factory(): ModuleDesign {
  const k = pad(K(), 8);
  // forja: crisol con colada, chimeneas, pórtico y un robot a medio montar
  k.add(
    'dark',
    loft(
      [
        [-3.6, 3.4, 2.2, 0, 6],
        [-2.6, 4, 2.7, 0, 6],
        [2.2, 4, 2.7, 0, 6],
        [3, 3.3, 2.1, 0, 6],
      ],
      24,
    ),
    [-1.4, 4.1, -1.8],
  );
  k.add('team', box(7.4, 0.35, 0.9), [-1.4, 6.85, -1.8])
    .add('fire', box(5, 1.3, 0.2), [-1.4, 3.2, 1.25])
    .add('fire', box(1.2, 0.14, 3.4), [-1.4, 1.5, 3]);
  for (const x of [-4, -1.6])
    k.add(
      'hull',
      lathe(
        [
          [1.15, 5.8],
          [0.85, 7.6],
          [0.75, 11],
          [1, 12],
        ],
        14,
      ),
      [x, 0, -3.4],
    )
      .add('fire', cyl(0.72, 0.72, 0.2, 14), [x, 12, -3.4])
      .add('gold', ring(0.92, 0.09), [x, 10.4, -3.4]);
  for (const z of [-3.6, 4.2]) k.add('hull', box(0.7, 11, 0.7), [4.6, 6.5, z]);
  k.add('hull', box(0.9, 0.9, 9.6), [4.6, 12, 0.3]).add('team', box(1.2, 0.5, 1.6), [4.6, 12.5, 0.3]);
  k.add('dark', cyl(1.9, 2.1, 0.6, 16), [4.2, 1.7, 0.3]).add('glow', ring(1.85, 0.07), [4.2, 2.05, 0.3]);
  k.add(
    'hull',
    loft(
      [
        [-0.6, 0.6, 0.4],
        [0, 1, 0.65],
        [0.6, 0.7, 0.45],
      ],
      12,
    ),
    [4.2, 4.6, 0.3],
    [0, Math.PI / 2, 0],
  )
    .add('dark', cyl(0.3, 0.36, 1.6, 8), [4.2, 3, 0.8])
    .add('dark', cyl(0.3, 0.36, 1.6, 8), [4.2, 3, -0.2])
    .add('glow', ball(0.24, 10, 8), [4.9, 4.7, 0.3]);
  const arm = K(0.4)
    .add('dark', ball(0.5, 12, 8))
    .add('hull', box(0.5, 0.5, 3.6), [0, -1.1, 1.3], [0.7, 0, 0])
    .add('dark', box(0.34, 2.6, 0.34), [0, -3.2, 2.7])
    .add('fire', ball(0.28, 8, 6), [0, -4.6, 2.7])
    .build();
  return {
    parts: [
      { model: k.build() },
      { model: arm, at: [4.6, 11.4, -2.6], name: 'a0' },
      { model: arm, at: [4.6, 11.4, 3.2], rot: [0, Math.PI, 0], name: 'a1' },
    ],
    tick: (g, t) => {
      spin(g, 'a0').rotation.y = Math.sin(t * 1.4) * 0.35;
      spin(g, 'a1').rotation.y = Math.PI + Math.sin(t * 1.4 + 2) * 0.35;
    },
  };
}

function lab(): ModuleDesign {
  const k = pad(K(), 7);
  // reactor de ideas: matraz gigante en su cuna, columnas de ensayo y un anillo de datos
  k.add(
    'dark',
    lathe(
      [
        [4.4, 1.3],
        [4.1, 2.2],
        [3.4, 2.4],
      ],
      28,
    ),
  ).add('gold', ring(3.9, 0.14), [0, 2.3, 0]);
  k.add(
    'data',
    lathe(
      [
        [0.01, 2.5],
        [3.0, 2.6],
        [3.35, 3.8],
        [2.7, 5.5],
        [0.01, 5.5],
      ],
      28,
    ),
  );
  k.add(
    'hull',
    lathe(
      [
        [1.0, 10],
        [1.35, 10.1],
        [1.35, 10.7],
        [1.0, 10.8],
      ],
      24,
    ),
  ).add('team', cyl(0.7, 0.9, 0.7, 16), [0, 11, 0]);
  around(
    3,
    (c, s, a) => {
      k.add('hull', new THREE.TorusGeometry(4.6, 0.26, 8, 20, 1.5).rotateZ(-0.55), [0, 5, 0], [0, -a, 0]);
      k.add('dark', cyl(0.7, 0.8, 3.2, 12), [c * 5.2, 2.8, s * 5.2])
        .add('data', cyl(0.5, 0.5, 1.6, 12), [c * 5.2, 5, s * 5.2])
        .add('gold', dome(0.6), [c * 5.2, 5.8, s * 5.2]);
    },
    0.5,
  );
  const glass = K().add(
    'field',
    lathe(
      [
        [3.3, 2.5],
        [3.9, 4],
        [3.2, 6.2],
        [1.3, 8.2],
        [1.1, 10],
      ],
      28,
    ),
  );
  const beads = K(0.4).add('glow', ring(5.3, 0.06));
  around(10, (c, s, _, i) =>
    beads.add(i % 3 ? 'gold' : 'engine', ball(i % 3 ? 0.3 : 0.4, 10, 8), [c * 5.3, 0, s * 5.3]),
  );
  const bubble = K()
    .add('data', ball(0.34, 10, 8))
    .build();
  return {
    parts: [
      { model: k.build() },
      { model: glass.build() },
      { model: beads.build(), at: [0, 7.4, 0], rot: [0.22, 0, 0], spin: ['y', 0.8] },
      ...[0, 1, 2, 3].map(i => ({ model: bubble, name: `b${i}` })),
    ],
    tick: (g, t) => {
      for (let i = 0; i < 4; i++) {
        const f = (t * 0.45 + i / 4) % 1,
          b = spin(g, `b${i}`);
        b.position.set(Math.sin(i * 2 + t) * 0.5, 5.2 + f * 5, Math.cos(i * 2 + t) * 0.5);
        b.scale.setScalar(1.1 - f * 0.7);
      }
    },
  };
}

function turret(): ModuleDesign {
  const k = pad(K(), 6);
  k.add(
    'dark',
    lathe(
      [
        [3.9, 1.3],
        [3.3, 3],
        [2.4, 3.8],
        [2.2, 4.8],
      ],
      8,
    ),
  ).add('team', ring(2.75, 0.16, Math.PI * 2, 8), [0, 3.7, 0]);
  around(4, (c, s, a) =>
    k
      .add(
        'hull',
        vane(
          [
            [2, 0],
            [4.6, 0],
            [3.3, 2.6],
            [2, 3.2],
          ],
          0.7,
        ),
        [0, 1.3, 0],
        [0, -a, 0],
      )
      .add('gold', cyl(0.25, 0.3, 1.6, 8), [c * 4, 2.1, s * 4], [0, -a, 0]),
  );
  const h = K(0.3)
    .add(
      'hull',
      loft(
        [
          [-2.3, 1.1, 0.8],
          [-1.2, 2.1, 1.4],
          [0.8, 1.9, 1.3],
          [2.1, 0.9, 0.7],
        ],
        18,
      ),
    )
    .add('dark', cyl(1.3, 1.6, 1, 12), [0, -1.2, 0])
    .add('glow', box(1.5, 0.16, 0.1), [0, 0.55, 1.75]);
  h.pair(
    'team',
    plate(
      [
        [0, -1.8],
        [0.2, 1],
        [0.9, 0.5],
        [1, -1.6],
      ],
      0.3,
    ),
    [0.75, 1.25, 0],
  );
  for (const y of [-0.35, 0.5])
    h.pair('dark', tube(0.24, 0.32, 5.2, 10), [1.35, y, 3.2])
      .pair('gold', tube(0.36, 0.36, 0.5, 10), [1.35, y, 4.4])
      .pair('glow', tube(0.17, 0.17, 0.12, 10), [1.35, y, 5.84]);
  return {
    parts: [{ model: k.build() }, { model: h.build(), at: [0, 6.6, 0], name: 'head' }],
    tick: (g, t) => {
      spin(g, 'head').rotation.y = Math.sin(t * 0.5) * 1.2;
    },
  };
}

function seti(): ModuleDesign {
  const k = pad(K(), 7);
  k.add(
    'dark',
    lathe(
      [
        [3.2, 1.3],
        [2.2, 2.4],
        [1.1, 3.2],
        [0.9, 6.4],
        [1.5, 7],
      ],
      12,
    ),
  ).add('gold', ring(1.3, 0.12), [0, 4.6, 0]);
  around(3, (c, s, a) => k.add('hull', box(0.4, 5.8, 0.5), [c * 2.1, 3.9, s * 2.1], [0, -a, 0.36]));
  const d = K(0.25)
    .add(
      'hull',
      lathe(
        [
          [0.6, 0],
          [3, 0.55],
          [5, 1.8],
          [6.2, 3.3],
          [6.05, 3.42],
          [4.9, 2.05],
          [2.9, 0.85],
          [0.01, 0.4],
        ],
        40,
      ),
    )
    .add('team', ring(6.2, 0.16, Math.PI * 2, 64), [0, 3.36, 0])
    .add(
      'dark',
      lathe(
        [
          [1.6, -0.9],
          [1, 0.1],
        ],
        16,
      ),
    );
  around(3, (c, s) => d.add('dark', cyl(0.08, 0.1, 5.6, 6), [c * 2.3, 3.6, s * 2.3], [s * -0.62, 0, c * 0.62]));
  d.add('gold', new THREE.ConeGeometry(0.55, 0.9, 12), [0, 5.7, 0], [Math.PI, 0, 0]).add(
    'engine',
    ball(0.34, 10, 8),
    [0, 5.1, 0],
  );
  around(12, (c, s, a) => d.add('dark', box(2.9, 0.07, 0.07), [c * 4.2, 1.42, s * 4.2], [0, -a, 0.55]));
  const wave = K().add('field', ring(2, 0.12)).build();
  return {
    parts: [
      { model: k.build() },
      { model: {}, at: [0, 7.6, 0], spin: ['y', 0.35], children: [{ model: d.build(), rot: [0.75, 0.78, 0] }] },
      ...[0, 1, 2].map(i => ({ model: wave, name: `w${i}`, noThumb: true })),
    ],
    tick: (g, t) => {
      for (let i = 0; i < 3; i++) {
        const f = (t * 0.4 + i / 3) % 1,
          w = spin(g, `w${i}`);
        w.position.y = 14 + f * 10;
        w.scale.setScalar(0.6 + f * 2);
        w.visible = f < 0.92;
      }
    },
  };
}

function replicator(): ModuleDesign {
  const k = pad(K(), 7);
  k.add('dark', cyl(1.6, 5, 5.6, 4), [0, 4.1, 0], [0, Math.PI / 4, 0])
    .add('hull', cyl(2.6, 4.4, 2.6, 4), [0, 3.1, 0], [0, Math.PI / 4, 0])
    .add('gold', cyl(1.75, 1.95, 0.3, 4), [0, 6.7, 0], [0, Math.PI / 4, 0]);
  around(4, (c, s, a) =>
    k
      .add('glow', box(0.14, 5.4, 0.3), [c * 2.45, 4.3, s * 2.45], [0, -a, 0.4])
      .add('team', box(1.1, 0.8, 1.6), [c * 4.7, 1.9, s * 4.7], [0, -a, 0]),
  );
  const arms = K(0.4).add('dark', cyl(0.8, 0.9, 0.5, 12));
  around(3, (c, s, a) =>
    arms
      .add('hull', box(3.6, 0.36, 0.4), [c * 2.3, 0.7, s * 2.3], [0, -a, 0.35])
      .add('dark', box(0.3, 2.2, 0.3), [c * 3.9, 2.3, s * 3.9], [0, -a, 0.35])
      .add('glow', ball(0.26, 8, 6), [c * 3.55, 3.4, s * 3.55]),
  );
  const copy = K(0.4)
    .add('field', ball(1.25))
    .add(
      'hull',
      loft(
        [
          [-0.9, 0.3, 0.25],
          [0, 0.85, 0.65],
          [0.8, 0.45, 0.35],
        ],
        14,
      ),
    )
    .add('glow', ring(1.35, 0.07));
  return {
    parts: [
      { model: k.build() },
      { model: arms.build(), at: [0, 7.1, 0], spin: ['y', 1.2] },
      { model: copy.build(), at: [0, 10.4, 0], name: 'copy' },
    ],
    tick: (g, t) => {
      const c = spin(g, 'copy');
      c.scale.setScalar(0.8 + 0.2 * Math.sin(t * 2.5));
      c.rotation.y = t;
    },
  };
}

function shield(): ModuleDesign {
  const k = pad(K(), 7);
  k.add(
    'dark',
    lathe(
      [
        [3.4, 1.3],
        [2.4, 2.6],
        [1.3, 3.4],
        [1.1, 8],
      ],
      6,
    ),
  )
    .add('gold', ring(1.5, 0.12), [0, 7.4, 0])
    .add('engine', new THREE.IcosahedronGeometry(1.35, 2), [0, 10.2, 0]);
  around(3, (_, __, a) =>
    k
      .add('hull', new THREE.TorusGeometry(4.2, 0.42, 8, 20, 2.3).rotateZ(-0.95), [0, 7, 0], [0, -a, 0], [1, 1.25, 1])
      .add('team', new THREE.TorusGeometry(4.5, 0.2, 6, 20, 1.6).rotateZ(-0.6), [0, 7, 0], [0, -a, 0], [1, 1.25, 1]),
  );
  const grid = K();
  const wire = new THREE.IcosahedronGeometry(16, 1).attributes.position;
  const p = new THREE.Vector3(),
    q = new THREE.Vector3();
  const seen = new Set<string>();
  for (let i = 0; i < wire.count; i++) {
    const j = i % 3 === 2 ? i - 2 : i + 1;
    p.fromBufferAttribute(wire, i);
    q.fromBufferAttribute(wire, j);
    if (p.y < -1 || q.y < -1) continue;
    const m = p.clone().add(q).multiplyScalar(0.5),
      id = m
        .toArray()
        .map(v => v.toFixed(1))
        .join();
    if (seen.has(id)) continue;
    seen.add(id);
    const e = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()),
    );
    grid.add('field', cyl(0.06, 0.06, p.distanceTo(q), 4), [m.x, m.y, m.z], [e.x, e.y, e.z]);
  }
  const orb = K().add('gold', ring(2.1, 0.08)).add('glow', ring(2.4, 0.05), [0, 0, 0], [1.1, 0, 0]);
  return {
    parts: [
      { model: k.build() },
      { model: orb.build(), at: [0, 10.2, 0], rot: [0.3, 0, 0], spin: ['y', 1.6] },
      { model: grid.build(), at: [0, 1, 0], name: 'grid', spin: ['y', 0.15], noThumb: true },
    ],
    tick: (g, t) => {
      spin(g, 'grid').scale.set(1, 0.6 + Math.sin(t * 1.5) * 0.012, 1);
    },
  };
}

function dyson(): ModuleDesign {
  const k = pad(K(), 8);
  k.add(
    'dark',
    lathe(
      [
        [4.2, 1.3],
        [2.6, 2.6],
        [1.2, 3.4],
        [1.0, 5.2],
        [1.7, 5.9],
      ],
      12,
    ),
  ).add('gold', ring(2.7, 0.14), [0, 2.6, 0]);
  around(
    4,
    (c, s, a) =>
      k
        .add('hull', box(0.6, 6, 1.2), [c * 5.6, 4, s * 5.6], [0, -a, -0.3])
        .add('glow', box(0.12, 4.6, 0.3), [c * 5.2, 4.2, s * 5.2], [0, -a, -0.3]),
    Math.PI / 4,
  );
  const star = K().add('fire', new THREE.IcosahedronGeometry(2.5, 3));
  const orbits = [0, 1, 2].map((o): Part => {
    const r = 4.6 + o * 1.3,
      q = K(0.3).add('gold', ring(r, 0.07, Math.PI * 2, 72));
    around(10 + o * 2, (c, s, a) =>
      q
        .add('cells', box(0.1, 1.2, 1.5), [c * r, 0, s * r], [0, -a, 0])
        .add('hull', box(0.2, 0.2, 1.7), [c * (r + 0.1), 0.65, s * (r + 0.1)], [0, -a, 0]),
    );
    return {
      model: {},
      at: [0, 10.4, 0],
      rot: [0.5 + o * 0.55, o * 1.1, 0],
      children: [{ model: q.build(), spin: ['y', (o % 2 ? -1 : 1) * (0.5 + o * 0.2)] }],
    };
  });
  return {
    parts: [{ model: k.build() }, { model: star.build(), at: [0, 10.4, 0], name: 'star' }, ...orbits],
    tick: (g, t) => {
      spin(g, 'star').scale.setScalar(1 + Math.sin(t * 3) * 0.05);
    },
  };
}

function matrioshka(): ModuleDesign {
  const k = pad(K(), 8);
  // pirámide de servidores con canales de datos y corona de refrigeración
  const tiers: [number, number, number][] = [
    [5.6, 3.1, 1.4],
    [4.4, 3.1, 4.7],
    [3.2, 3.1, 8],
    [2.1, 2.4, 11.3],
  ];
  for (const [r, h, y] of tiers) {
    k.add('dark', cyl(r * 0.97, r, h, 6), [0, y + h / 2, 0], [0, HEX, 0]).add(
      'hull',
      cyl(r * 1.06, r * 1.06, 0.28, 6),
      [0, y + h, 0],
      [0, HEX, 0],
    );
    around(6, (_, __, a) => {
      const d = r * 0.87,
        m = a + HEX;
      for (const f of [-0.28, 0, 0.28])
        k.add(
          'dark',
          box(0.14, h * 0.8, 0.2),
          [Math.cos(m) * d - Math.sin(m) * r * f, y + h / 2, Math.sin(m) * d + Math.cos(m) * r * f],
          [0, -m, 0],
        );
    });
  }
  const leds = [0, 1, 2].map((n): Part => {
    const q = K();
    tiers.forEach(([r, h, y], ti) =>
      around(6, (_, __, a, i) => {
        if ((i + ti) % 3 !== n) return;
        const m = a + HEX,
          d = r * 0.885;
        for (const f of [0.3, 0.55, 0.8])
          q.add('data', box(0.08, 0.18, r * 0.62), [Math.cos(m) * d, y + h * f, Math.sin(m) * d], [0, -m, 0]);
      }),
    );
    return { model: q.build(), name: `l${n}` };
  });
  const crown = K(0.4).add('gold', ring(2.6, 0.12, Math.PI * 2, 6));
  around(6, (c, s, a) => crown.add('team', box(0.3, 1.8, 0.9), [c * 2.6, 0.4, s * 2.6], [0, -a, -0.25]));
  k.add('data', new THREE.OctahedronGeometry(1.15), [0, 15.4, 0], [0, 0, 0], [0.8, 1.3, 0.8]);
  return {
    parts: [{ model: k.build() }, ...leds, { model: crown.build(), at: [0, 14.6, 0], spin: ['y', -0.5] }],
    tick: (g, t) => {
      for (let n = 0; n < 3; n++) spin(g, `l${n}`).visible = Math.sin(t * 3 + n * 2.1) > -0.7;
    },
  };
}

const MAKE: Record<Exclude<ModuleType, 'beacon'>, () => ModuleDesign> = {
  core,
  habitat,
  solar,
  anchor,
  hangar,
  factory,
  lab,
  turret,
  seti,
  replicator,
  shield,
  dyson,
  matrioshka,
};
const plain = new Map<ModuleType, ModuleDesign>(),
  cache = new Map<string, ModuleDesign>();
/** `style` solo cambia la Maravilla, que es distinta en cada bando */
export function moduleDesign(type: ModuleType, era: Era, style: number): ModuleDesign {
  if (type === 'beacon') return wonderDesign(style);
  const key = `${type}:${era}`;
  let d = cache.get(key);
  if (d) return d;
  let base = plain.get(type);
  if (!base) plain.set(type, (base = MAKE[type]()));
  cache.set(key, (d = dressed(type, base, era)));
  return d;
}

/** pasillo presurizado entre dos módulos, a lo largo de x */
export function connectorDesign(length: number): Part[] {
  const k = K(0.25)
    .add('hull', cyl(1.25, 1.25, length, 8), [0, 2.9, 0], [0, 0, Math.PI / 2])
    .add('dark', box(length, 0.5, 1.5), [0, 1.7, 0])
    .add('glow', box(length * 0.92, 0.1, 0.24), [0, 4.12, 0]);
  const n = Math.max(2, Math.round(length / 4));
  for (let i = 0; i < n; i++)
    k.add(
      i % 2 ? 'team' : 'dark',
      cyl(1.5, 1.5, 0.55, 8),
      [(i / (n - 1) - 0.5) * length * 0.86, 2.9, 0],
      [0, 0, Math.PI / 2],
    );
  for (const z of [-1.24, 1.24]) k.add('warm', box(length * 0.6, 0.14, 0.06), [0, 3.1, z]);
  return [{ model: k.build() }];
}

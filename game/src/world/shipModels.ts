// Los cascos que se compran en el Astillero. Todos miran a +z, miden parecido (caben en el hangar y en las cinemáticas) y
// declaran dónde están sus motores, su cañón, sus tres hangares y su anillo giratorio.
import * as THREE from 'three';
import { box, Kit, loft, plate, tube, type V3 } from '../conquest/models';
import type { ShipId } from './shipyard';

export interface Rig {
  jets: V3[];
  tail: V3;
  muzzle: V3;
  hangars: { at: V3; out: V3 }[];
  halo: { r: number; z: number; t: number } | null;
}
export type Nozzle = (k: Kit, at: V3, r: number) => void;
type Pts = [number, number][];
const TAU = Math.PI * 2,
  polar = (a: number, r: number, z: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z];
/** contorno simétrico a partir de su mitad derecha, de proa a popa */
const both = (half: Pts): Pts => [...half, ...[...half].reverse().map(([x, z]): [number, number] => [-x, z])];
const SIDES: Rig['hangars'] = [
  { at: [2.4, 0, -1], out: [1, 0, 0.3] },
  { at: [-2.4, 0, -1], out: [-1, 0, 0.3] },
  { at: [0, -1.4, -1], out: [0, -1, 0.3] },
];

/** Colibrí: dardo de alas hacia delante, dos motores grandes y morro de aguja */
function hummingbird(k: Kit, nozzle: Nozzle): Rig {
  k.add(
    'hull',
    loft(
      [
        [-5.4, 0.9, 0.7],
        [-4, 1.35, 1.05],
        [-0.5, 1.4, 1.1],
        [3, 1.05, 0.85, -0.05],
        [7, 0.55, 0.44, -0.16],
        [11, 0.16, 0.13, -0.28],
        [13, 0.02, 0.02, -0.32],
      ],
      28,
    ),
  );
  k.add(
    'glass',
    loft(
      [
        [0.2, 0.1, 0.1, 0.95],
        [1.6, 0.66, 0.62, 0.86],
        [3.6, 0.56, 0.52, 0.66],
        [6.2, 0.08, 0.08, 0.34],
      ],
      20,
    ),
  );
  k.add(
    'dark',
    loft(
      [
        [-4.6, 0.32, 0.3, 1.05],
        [-3, 0.5, 0.5, 1.05],
        [0.1, 0.36, 0.3, 0.95],
      ],
      16,
    ),
  );
  // toma de aire bajo el vientre
  k.add(
    'dark',
    loft(
      [
        [-3, 0.8, 0.3, -1],
        [1.4, 0.95, 0.4, -0.98],
        [2.6, 0.8, 0.3, -0.84],
      ],
      18,
    ),
  ).add('glow', box(1.3, 0.1, 0.05), [0, -0.86, 2.62]);
  const wing: Pts = [
    [0.9, -3.6],
    [1.1, 1],
    [7.6, 5.6],
    [8.2, 5.2],
    [7.7, 3.2],
    [3.6, -3.4],
  ];
  k.pair('hull', plate(wing, 0.24, 0.1), [0, 0.1, 0], [0, 0, 0.09]);
  k.pair(
    'team',
    plate(
      [
        [3.4, 0.6],
        [6.9, 4.5],
        [7.3, 4.2],
        [6.9, 2.9],
        [4.3, -0.9],
      ],
      0.32,
      0.05,
    ),
    [0, 0.1, 0],
    [0, 0, 0.09],
  );
  k.pair(
    'dark',
    plate(
      [
        [1.6, -3.3],
        [1.8, -2.4],
        [3.6, -2.3],
        [3.5, -3.2],
      ],
      0.36,
      0.04,
    ),
    [0, 0.1, 0],
    [0, 0, 0.09],
  );
  k.pair('dark', tube(0.08, 0.13, 4.6, 10), [7.95, 0.82, 5.4])
    .pair('gold', tube(0.17, 0.17, 0.5, 12), [7.95, 0.82, 4.4])
    .pair('glow', new THREE.SphereGeometry(0.13, 10, 8), [7.95, 0.82, 7.8]);
  k.pair(
    'hull',
    plate(
      [
        [0.3, 6.4],
        [2.3, 8.2],
        [2.5, 7.7],
        [0.6, 5],
      ],
      0.12,
      0.05,
    ),
    [0, -0.1, 0],
    [0, 0, 0.12],
  );
  for (const s of [-1, 1]) {
    k.add(
      'hull',
      loft(
        [
          [-6.4, 0.66, 0.66, 0, 2],
          [-5.4, 0.92, 0.92, 0, 2],
          [-2.4, 0.84, 0.84, 0, 2],
          [0.6, 0.55, 0.6, 0, 2],
          [1.4, 0.2, 0.24, 0, 2],
        ],
        24,
      ),
      [s * 1.75, 0.15, 0],
    );
    k.add('team', tube(0.95, 0.95, 0.3, 28), [s * 1.75, 0.15, -4.6]).add('dark', tube(0.94, 0.94, 0.12, 28), [
      s * 1.75,
      0.15,
      -4.1,
    ]);
    nozzle(k, [s * 1.75, 0.15, -6.1], 0.78);
  }
  // timones abiertos en V
  for (const s of [-1, 1])
    k.add(
      'hull',
      plate(
        [
          [0, -2.6],
          [0, -5.6],
          [3.3, -7.4],
          [3.5, -6.6],
        ],
        0.16,
        0.06,
      ),
      [s * 1.9, 0.8, 0],
      [0, 0, s > 0 ? 1.05 : Math.PI - 1.05],
    ).add(
      'team',
      plate(
        [
          [2.3, -5.4],
          [2.4, -6.7],
          [3.3, -7.2],
          [3.4, -6.6],
        ],
        0.22,
        0.03,
      ),
      [s * 1.9, 0.8, 0],
      [0, 0, s > 0 ? 1.05 : Math.PI - 1.05],
    );
  return {
    jets: [
      [1.75, 0.15, -6.8],
      [-1.75, 0.15, -6.8],
    ],
    tail: [0, 0.1, -7],
    muzzle: [0, -0.3, 13],
    hangars: SIDES,
    halo: null,
  };
}

/** Manta: ala volante, ancha y silenciosa, con el borde de ataque encendido */
function manta(k: Kit, nozzle: Nozzle): Rig {
  const wing = (s: number, z: number): Pts =>
    both([
      [0.3 * s, 8.6 + z],
      [2.1 * s, 5.2 + z],
      [5.4 * s, 1.6 + z],
      [9.4 * s, -3.4 + z],
      [9.6 * s, -5 + z],
      [7 * s, -4 + z],
      [4.4 * s, -4.4 + z],
      [2.4 * s, -5.6 + z],
      [0.4 * s, -4.8 + z],
    ]);
  k.add('hull', plate(wing(1, 0), 0.5, 0.26)).add('dark', plate(wing(0.93, -0.18), 0.9, 0.16));
  k.add(
    'hull',
    loft(
      [
        [-5, 1.5, 0.5, 0.1],
        [-3, 2.3, 1.05, 0.2],
        [0.6, 2.2, 1.25, 0.22],
        [4.4, 1.2, 0.72, 0.1],
        [8.8, 0.22, 0.16],
      ],
      32,
    ),
  );
  k.add(
    'glass',
    loft(
      [
        [1.4, 0.2, 0.1, 1.25],
        [2.8, 0.85, 0.42, 0.95],
        [5, 0.6, 0.3, 0.55],
        [6.6, 0.1, 0.06, 0.32],
      ],
      20,
    ),
  );
  // costillas del lomo y franjas del bando
  for (let i = 0; i < 5; i++)
    k.add('dark', box(2.9 - i * 0.24, 0.14, 0.26), [0, 1.34 - Math.abs(i - 1.6) * 0.09, -3.4 + i * 0.95]);
  k.pair(
    'team',
    plate(
      [
        [4.3, 1.6],
        [8.3, -3.2],
        [7.5, -3.3],
        [4.1, 0.5],
      ],
      0.98,
      0.06,
    ),
  ).pair(
    'team',
    plate(
      [
        [2.8, -3.9],
        [2.9, -1],
        [3.4, -1.6],
        [3.5, -4],
      ],
      1.02,
      0.05,
    ),
  );
  // filo de luz en el borde de ataque
  for (const [a, b] of [
    [
      [2.3, 5.15],
      [5.5, 1.75],
    ],
    [
      [5.6, 1.6],
      [9.45, -3.2],
    ],
  ] as Pts[]) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      g = box(Math.hypot(dx, dz) - 0.2, 0.1, 0.09).rotateY(Math.atan2(-dz, dx));
    k.pair('glow', g, [(a[0] + b[0]) / 2 + 0.16, 0, (a[1] + b[1]) / 2 + 0.16]);
  }
  k.pair(
    'gold',
    plate(
      [
        [9.2, -3.2],
        [9.9, -4],
        [10.6, -7.6],
        [9.9, -6],
        [9.3, -5],
      ],
      0.3,
      0.08,
    ),
    [0, 0, 0],
    [0, 0, 0.05],
  );
  k.add('dark', tube(0.04, 0.16, 3.6, 8), [0, 0, 10]);
  for (const x of [-2.5, 0, 2.5]) {
    k.add(
      'dark',
      loft(
        [
          [-5.9, 0.76, 0.6],
          [-4.8, 0.9, 0.72],
          [-3, 0.6, 0.5],
        ],
        22,
      ),
      [x, 0.12, 0],
    );
    nozzle(k, [x, 0.12, -5.7], 0.6);
  }
  return {
    jets: [
      [-2.5, 0.12, -6.3],
      [0, 0.12, -6.3],
      [2.5, 0.12, -6.3],
    ],
    tail: [0, 0, -6.5],
    muzzle: [0, 0, 11.8],
    hangars: SIDES,
    halo: null,
  };
}

/** Tridente: tres lanzas alrededor de un reactor a la vista */
function trident(k: Kit, nozzle: Nozzle): Rig {
  const arms = [0, 1, 2].map(i => Math.PI / 2 + (i * TAU) / 3);
  k.add(
    'hull',
    loft(
      [
        [-5, 1.1, 1.1, 0, 2],
        [-3.8, 1.9, 1.9, 0, 2],
        [-1.4, 1.7, 1.7, 0, 2],
        [-0.6, 1.2, 1.2, 0, 2],
      ],
      28,
    ),
  ).add(
    'hull',
    loft(
      [
        [3.4, 1.2, 1.2, 0, 2],
        [4.4, 1.5, 1.5, 0, 2],
        [7, 0.8, 0.8, 0, 2],
        [10.4, 0.06, 0.06, 0, 2],
      ],
      28,
    ),
  );
  k.add(
    'glass',
    loft(
      [
        [5, 0.95, 0.3, 1],
        [6, 0.7, 0.3, 0.82],
        [7.6, 0.2, 0.12, 0.56],
      ],
      16,
    ),
  );
  // el reactor: esfera encendida entre tres aros
  k.add('glow', new THREE.SphereGeometry(0.98, 28, 20), [0, 0, 1.4]);
  for (const [z, r] of [
    [-0.3, 1.45],
    [1.4, 1.75],
    [3.1, 1.45],
  ])
    k.add('gold', new THREE.TorusGeometry(r, 0.12, 10, 48), [0, 0, z]);
  arms.forEach((a, i) => {
    const l = i ? 0 : 1.4,
      r = 3.5;
    k.add(
      'hull',
      loft(
        [
          [-6.4, 0.5, 0.62],
          [-5, 0.8, 0.98],
          [0, 0.72, 0.92],
          [6, 0.5, 0.66],
          [11.6 + l, 0.2, 0.26],
          [14.6 + l, 0.02, 0.02],
        ],
        22,
      ),
      polar(a, r, 0),
      [0, 0, a],
    );
    k.add(
      'team',
      loft(
        [
          [1, 0.76, 0.42],
          [4, 0.66, 0.4],
          [7.6, 0.44, 0.12],
        ],
        18,
      ),
      polar(a, r + 0.42, 0),
      [0, 0, a],
    );
    k.add('glow', box(0.07, 0.24, 9), polar(a, r - 0.62, 5.5), [0, 0, a]);
    for (const z of [-3.6, -1.6, 3.9]) k.add('dark', box(2.6, 0.42, 0.7), polar(a, 2.1, z), [0, 0, a]);
    k.add(
      'hull',
      plate(
        [
          [0.4, 0.4],
          [0.4, -4.6],
          [4.4, -8.6],
          [4.7, -7.4],
        ],
        0.2,
        0.08,
      ),
      polar(a, r, 0),
      [0, 0, a],
    ).add(
      'team',
      plate(
        [
          [2.8, -5],
          [2.9, -7],
          [4.3, -8.3],
          [4.5, -7.3],
        ],
        0.28,
        0.04,
      ),
      polar(a, r, 0),
      [0, 0, a],
    );
    nozzle(k, polar(a, r, -6.2), 0.66);
  });
  nozzle(k, [0, 0, -4.8], 0.98);
  return {
    jets: [...arms.map(a => polar(a, 3.5, -6.9)), [0, 0, -5.6]],
    tail: [0, 0, -7.2],
    muzzle: [0, 0, 14.4],
    hangars: arms.map(a => ({ at: polar(a + Math.PI / 3, 2, -2.4), out: polar(a + Math.PI / 3, 1, 0.4) })),
    halo: { r: 2.35, z: 1.4, t: 0.09 },
  };
}

/** Aureola: huso central dentro de un gran aro habitado */
function aureole(k: Kit, nozzle: Nozzle): Rig {
  const R = 6.6,
    engines = [0, 1, 2].map(i => -Math.PI / 2 + (i * TAU) / 3);
  k.add(
    'hull',
    loft(
      [
        [-6, 0.8, 0.8, 0, 2],
        [-4.6, 1.35, 1.35, 0, 2],
        [0, 1.5, 1.5, 0, 2],
        [5, 1, 1, 0, 2],
        [10, 0.36, 0.36, 0, 2],
        [14, 0.03, 0.03, 0, 2],
      ],
      30,
    ),
  );
  k.add(
    'glass',
    loft(
      [
        [3, 0.3, 0.16, 1.24],
        [4.4, 0.7, 0.4, 0.86],
        [6.8, 0.42, 0.26, 0.6],
        [8.4, 0.08, 0.06, 0.48],
      ],
      18,
    ),
  );
  for (const z of [-3, -1.8, 2.2]) k.add('team', tube(1.5, 1.5, 0.3, 36), [0, 0, z]);
  k.add('gold', tube(1.56, 1.56, 0.16, 36), [0, 0, -2.4]);
  // el aro: sección ancha y plana, con ventanas por dentro y costillas
  const rim: [number, number][] = [
    [R - 0.5, -1.3],
    [R + 0.35, -1.5],
    [R + 0.75, -0.8],
    [R + 0.75, 0.9],
    [R + 0.3, 1.5],
    [R - 0.4, 1.2],
    [R - 0.5, -1.3],
  ];
  k.add(
    'hull',
    new THREE.LatheGeometry(
      rim.map(([r, y]) => new THREE.Vector2(r, y)),
      96,
    ).rotateX(Math.PI / 2),
  );
  for (const z of [-0.45, 0.35]) k.add('glow', new THREE.TorusGeometry(R - 0.53, 0.045, 6, 96), [0, 0, z]);
  k.add('gold', new THREE.TorusGeometry(R + 0.34, 0.1, 8, 96), [0, 0, 1.52]);
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    k.add(i % 4 ? 'dark' : 'team', box(0.3, 0.7, 2.3), polar(a, R + 0.68, -0.02), [0, 0, a]);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6;
    k.add(
      'hull',
      plate(
        [
          [1.2, -2.8],
          [1.2, 1.6],
          [R - 0.3, 0.7],
          [R - 0.3, -0.9],
        ],
        0.26,
        0.08,
      ),
      [0, 0, 0],
      [0, 0, a],
    ).add('glow', box(R - 3, 0.06, 0.08), polar(a, (R + 1.4) / 2, 1.3), [0, -0.1, a]);
  }
  for (const a of engines) {
    k.add(
      'dark',
      loft(
        [
          [-4, 0.6, 0.6, 0, 2],
          [-3, 0.86, 0.86, 0, 2],
          [0.6, 0.72, 0.72, 0, 2],
          [2, 0.2, 0.2, 0, 2],
        ],
        22,
      ),
      polar(a, R + 0.9, 0),
    ).add('team', tube(0.89, 0.89, 0.24, 24), polar(a, R + 0.9, -2.6));
    nozzle(k, polar(a, R + 0.9, -3.8), 0.72);
  }
  nozzle(k, [0, 0, -5.8], 0.8);
  return {
    jets: [...engines.map(a => polar(a, R + 0.9, -4.5)), [0, 0, -6.5]],
    tail: [0, 0, -6.6],
    muzzle: [0, 0, 14],
    hangars: engines.map(a => ({ at: polar(a + Math.PI / 3, R + 0.6, 0.6), out: polar(a + Math.PI / 3, 1, 0.5) })),
    halo: { r: 3.6, z: 0, t: 0.11 },
  };
}

/** Leviatán: portanaves acorazado por capas, con puente alto, baterías y cinco motores */
function leviathan(k: Kit, nozzle: Nozzle): Rig {
  k.add(
    'hull',
    loft(
      [
        [-7, 2.4, 1.3, 0, 5],
        [-5.4, 3, 1.7, 0, 5],
        [0, 2.8, 1.6, 0, 5],
        [5, 2, 1.15, -0.1, 5],
        [10.4, 0.9, 0.55, -0.35, 5],
        [12.4, 0.5, 0.2, -0.5, 5],
      ],
      32,
    ),
  );
  k.add(
    'dark',
    plate(
      both([
        [0.7, 10.4],
        [1.9, 5.6],
        [2.5, 0],
        [2.4, -6.4],
      ]),
      0.4,
      0.1,
    ),
    [0, 1.32, 0],
  )
    .add(
      'hull',
      plate(
        both([
          [0.5, 8],
          [1.4, 4.4],
          [1.8, -0.6],
          [1.7, -5.8],
        ]),
        0.5,
        0.14,
      ),
      [0, 1.8, 0],
    )
    .add(
      'team',
      plate(
        both([
          [0.16, 9.2],
          [0.32, 3],
          [0.32, -0.8],
        ]),
        0.16,
        0.04,
      ),
      [0, 2.12, 0],
    );
  // puente
  k.add(
    'hull',
    loft(
      [
        [-5.4, 1, 0.8, 0, 4],
        [-4.4, 1.25, 1.2, 0, 4],
        [-2.4, 1, 0.9, 0, 4],
        [-1.4, 0.4, 0.3, 0, 4],
      ],
      20,
    ),
    [0, 2.9, 0],
  )
    .add(
      'glass',
      loft(
        [
          [-3.5, 1.16, 0.22, 0, 4],
          [-2.4, 1.04, 0.24, 0, 4],
          [-1.9, 0.7, 0.16, 0, 4],
        ],
        18,
      ),
      [0, 3.4, 0.05],
    )
    .add('dark', box(3.4, 0.22, 0.6), [0, 4.2, -4.2])
    .add('dark', tube(0.05, 0.05, 0.1), [0, 4, -4]);
  for (const x of [-0.7, 0.7])
    k.add('dark', new THREE.CylinderGeometry(0.04, 0.09, 2.4, 8), [x, 5.2, -4.4]).add(
      'glow',
      new THREE.SphereGeometry(0.12, 10, 8),
      [x, 6.45, -4.4],
    );
  // costados con cubiertas de vuelo
  k.pair(
    'hull',
    loft(
      [
        [-6.6, 0.9, 0.9, 0, 5],
        [-5.6, 1.3, 1.25, 0, 5],
        [2.4, 1.2, 1.1, 0, 5],
        [5, 0.5, 0.4, 0, 5],
      ],
      24,
    ),
    [4.3, -0.3, 0],
  );
  k.pair(
    'team',
    plate(
      [
        [-0.6, -5.4],
        [-0.6, 2.6],
        [0.2, 3.8],
        [0.7, 2.6],
        [0.7, -5.4],
      ],
      0.16,
      0.05,
    ),
    [4.3, 0.92, 0],
  );
  for (let i = 0; i < 5; i++)
    k.pair('dark', box(0.2, 1.5, 0.3), [5.58, -0.3, -4.8 + i * 1.7]).pair('glow', box(0.06, 0.62, 1.05), [
      5.55,
      -0.3,
      -3.95 + i * 1.7,
    ]);
  for (const z of [-4, 0.6]) k.pair('dark', box(2.2, 0.7, 1.4), [3, -0.3, z]);
  // alerones y quilla
  k.pair(
    'hull',
    plate(
      [
        [5.2, -2],
        [5.2, -6],
        [8.8, -8.8],
        [9, -7.2],
      ],
      0.4,
      0.14,
    ),
    [0, -0.3, 0],
    [0, 0, -0.1],
  ).pair('gold', box(0.16, 0.16, 2), [8.95, -1.2, -7.8]);
  k.add(
    'dark',
    plate(
      [
        [-0.7, 6],
        [0, 7],
        [0.7, 6],
        [0.8, -5],
        [-0.8, -5],
      ],
      0.8,
      0.2,
    ),
    [0, -1.8, 0],
  );
  // baterías dobles
  for (const [x, y, z] of [
    [0, 2.35, 4.6],
    [0, 2.5, 1.6],
    [4.3, 1.2, -1],
    [-4.3, 1.2, -1],
  ] as V3[]) {
    k.add('dark', new THREE.CylinderGeometry(0.5, 0.66, 0.5, 16), [x, y, z]).add('hull', box(0.9, 0.5, 1), [
      x,
      y + 0.36,
      z,
    ]);
    for (const s of [-0.24, 0.24])
      k.add('dark', tube(0.08, 0.11, 2.4, 10), [x + s, y + 0.4, z + 1.5]).add('gold', tube(0.13, 0.13, 0.2, 10), [
        x + s,
        y + 0.4,
        z + 2.6,
      ]);
  }
  const e: V3[] = [
    [0, 0, -7.2],
    [1.55, 0.1, -7],
    [-1.55, 0.1, -7],
    [4.3, -0.3, -6.7],
    [-4.3, -0.3, -6.7],
  ];
  e.forEach((at, i) => nozzle(k, at, i ? 0.72 : 0.9));
  return {
    jets: e.map(([x, y, z]): V3 => [x, y, z - 0.7]),
    tail: [0, 0, -8],
    muzzle: [0, -0.4, 12.4],
    hangars: [
      { at: [5.7, -0.3, -1], out: [1, 0, 0.3] },
      { at: [-5.7, -0.3, -1], out: [-1, 0, 0.3] },
      { at: [0, -2.2, 0], out: [0, -1, 0.3] },
    ],
    halo: null,
  };
}

export const HULLS: Partial<Record<ShipId, (k: Kit, nozzle: Nozzle) => Rig>> = {
  colibri: hummingbird,
  manta,
  tridente: trident,
  aureola: aureole,
  leviatan: leviathan,
};

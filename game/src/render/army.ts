// Unidades del modo clásico. Diseños propios con tres familias: naves retrofuturistas de casco en gota y alas
// de anillo, una fortaleza oscura partida en dos cuchillas, y robots, del dron al coloso. Se modelan con el mismo
// juego de piezas de Conquista y cada parte se funde por material: una unidad son 4 a 15 mallas, no 30 o más.
import * as THREE from 'three';
import { box, cyl, Kit, loft, plate, ring, tube } from '../conquest/models';
import type { UnitType } from '../sim/types';
import type { Paint, Part } from './forge';

export interface UnitDesign {
  parts: Part[];
  /** toberas: x, y, z y radio */
  engines: [number, number, number, number][];
  scale?: number;
}
const kit = (uv: number) => new Kit<Paint>(uv);
export const ball = (r: number, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h);
export const dome = (r: number) => new THREE.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
export const band = (r: number, t: number) => new THREE.TorusGeometry(r, t, 8, 40);

/** Dron: ojo flotante con visera, dos brazos de trabajo y aro de sustentación */
function drone(): UnitDesign {
  const k = kit(0.5);
  k.add(
    'hull',
    loft(
      [
        [-1.25, 0.35, 0.3],
        [-0.8, 0.95, 0.75],
        [0, 1.15, 0.9],
        [0.7, 0.85, 0.7],
        [1.0, 0.55, 0.45],
      ],
      20,
    ),
  );
  k.add(
    'dark',
    loft(
      [
        [0.75, 0.72, 0.52],
        [1.15, 0.6, 0.42],
      ],
      18,
    ),
  );
  k.add('glow', ball(0.36), [0, 0, 1.12], [0, 0, 0], [1, 1, 0.5]);
  k.add(
    'team',
    plate(
      [
        [-0.42, -1],
        [-0.6, 0.4],
        [0, 0.85],
        [0.6, 0.4],
        [0.42, -1],
      ],
      0.16,
    ),
    [0, 0.86, 0],
  );
  k.pair(
    'dark',
    loft(
      [
        [-0.9, 0.16, 0.16],
        [-0.3, 0.3, 0.3],
        [0.4, 0.2, 0.2],
      ],
      12,
    ),
    [1.28, -0.1, -0.2],
  );
  k.pair('hull', box(0.17, 0.17, 1.2), [1.25, -0.55, 0.65], [0.45, 0, 0]);
  k.pair('gold', new THREE.ConeGeometry(0.15, 0.55, 8), [1.25, -0.86, 1.4], [Math.PI / 2 + 0.3, 0, 0]);
  k.add('dark', cyl(0.03, 0.05, 0.8, 6), [0.35, 1.2, -0.5]);
  k.add('glow', ball(0.09, 8, 6), [0.35, 1.62, -0.5]);
  const halo = kit(0.5)
    .add('glow', ring(1.95, 0.05))
    .add('team', box(0.5, 0.16, 0.22), [1.95, 0, 0])
    .add('team', box(0.5, 0.16, 0.22), [-1.95, 0, 0]);
  return {
    parts: [{ model: k.build() }, { model: halo.build(), at: [0, -0.15, 0], spin: ['y', 2.4] }],
    engines: [[0, 0, -1.35, 0.3]],
  };
}

/** Interceptor: cohete de los sesenta con cabina de burbuja y tres aletas rematadas en góndolas */
function interceptor(): UnitDesign {
  const k = kit(0.36);
  k.add(
    'hull',
    loft(
      [
        [-2.7, 0.34, 0.34],
        [-1.9, 0.62, 0.6],
        [-0.4, 0.8, 0.74],
        [1.1, 0.6, 0.54],
        [2.5, 0.24, 0.22],
        [3.3, 0.07, 0.07],
      ],
      22,
    ),
  );
  k.add('gold', tube(0.03, 0.09, 1.3, 8), [0, 0, 3.8]);
  k.add(
    'team',
    loft(
      [
        [-1.05, 0.79, 0.735],
        [-0.5, 0.815, 0.76],
        [-0.2, 0.815, 0.76],
      ],
      22,
    ),
  );
  k.add(
    'gold',
    loft(
      [
        [-1.2, 0.775, 0.72],
        [-1.08, 0.79, 0.74],
      ],
      22,
    ),
  );
  k.add(
    'glass',
    loft(
      [
        [-0.35, 0.1, 0.06, 0.62],
        [0.15, 0.4, 0.4, 0.55],
        [0.75, 0.36, 0.34, 0.47],
        [1.35, 0.08, 0.06, 0.4],
      ],
      16,
    ),
  );
  const fin = (): THREE.BufferGeometry =>
    plate(
      [
        [0.4, 0.4],
        [2.9, -1.9],
        [2.95, -2.9],
        [2.3, -2.7],
        [0.4, -1.8],
      ],
      0.13,
    );
  k.pair('hull', fin(), [0, -0.1, 0], [0, 0, -0.16]);
  k.pair(
    'team',
    plate(
      [
        [1.5, -0.8],
        [2.72, -1.95],
        [2.75, -2.6],
        [1.5, -1.6],
      ],
      0.17,
    ),
    [0, -0.1, 0],
    [0, 0, -0.16],
  );
  k.add(
    'hull',
    plate(
      [
        [0.4, 0],
        [2.1, -1.9],
        [2.15, -2.7],
        [0.4, -1.9],
      ],
      0.13,
    ),
    [0, 0, 0],
    [0, 0, Math.PI / 2],
  );
  for (const s of [1, -1])
    k.add(
      'dark',
      loft(
        [
          [-1.1, 0.12, 0.12],
          [-0.6, 0.23, 0.23],
          [0.5, 0.18, 0.18],
          [1.25, 0.03, 0.03],
        ],
        12,
      ),
      [s * 2.95, -0.58, -2.2],
    );
  k.pair('glow', tube(0.1, 0.1, 0.1, 10), [2.95, -0.58, -3.32]);
  k.add('dark', tube(0.42, 0.55, 0.55, 18), [0, 0, -2.8]);
  return { parts: [{ model: k.build() }], engines: [[0, 0, -3.1, 0.42]] };
}

/** Fragata: gota larga que atraviesa dos alas de anillo; el anillo interior gira con el motor de curvatura */
function frigate(): UnitDesign {
  const k = kit(0.24);
  k.add(
    'hull',
    loft(
      [
        [-5.4, 0.7, 0.7],
        [-4.2, 1.25, 1.2],
        [-1.5, 1.6, 1.5],
        [1.5, 1.4, 1.28],
        [4.4, 0.72, 0.64],
        [6.4, 0.22, 0.2],
        [7, 0.06, 0.06],
      ],
      28,
    ),
  );
  k.add('gold', tube(0.04, 0.11, 2, 8), [0, 0, 7.8]);
  k.add(
    'team',
    loft(
      [
        [-0.7, 1.6, 1.5],
        [0.2, 1.57, 1.46],
        [0.7, 1.52, 1.41],
      ],
      28,
    ),
    [0, 0.02, 0],
    [0, 0, 0],
    [1.02, 1.02, 1],
  );
  k.add(
    'glass',
    loft(
      [
        [2.0, 0.2, 0.1, 1.0],
        [2.7, 0.62, 0.5, 0.78],
        [3.7, 0.5, 0.4, 0.55],
        [4.7, 0.1, 0.08, 0.4],
      ],
      18,
    ),
  );
  for (const x of [-0.75, 0, 0.75]) k.add('warm', box(0.36, 0.1, 0.12), [x, 1.36, -2.2]);
  for (let i = 0; i < 5; i++) k.pair('warm', box(0.05, 0.16, 0.36), [1.6, 0.25, -2.6 + i * 0.6]);
  // alas de anillo con su borde de luz
  for (const [z, r, t] of [
    [-2.9, 3.5, 0.34],
    [1.1, 2.6, 0.24],
  ] as const) {
    k.add('hull', band(r, t), [0, 0, z], [0, 0, 0], [1, 1, 2.6]);
    k.add('team', band(r + t * 0.55, t * 0.62), [0, 0, z + 0.2], [0, 0, 0], [1, 1, 1.4]);
    k.add('glow', band(r - t * 0.95, 0.05), [0, 0, z]);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      k.add(
        'dark',
        box(r - 1.1, 0.16, 0.9),
        [(Math.cos(a) * (r + 1.1)) / 2, (Math.sin(a) * (r + 1.1)) / 2, z],
        [0, 0, a],
      );
    }
  }
  k.add('dark', cyl(0.42, 0.55, 0.4, 12), [0, 1.62, 0.6]);
  for (const x of [-0.16, 0.16]) k.add('dark', tube(0.07, 0.09, 1.9, 8), [x, 1.78, 1.6]);
  k.add('dark', tube(0.7, 1.0, 0.9, 22), [0, 0, -5.7]);
  const warp = kit(0.3).add('gold', band(2.7, 0.07));
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    warp.add('glow', ball(0.16, 8, 6), [Math.cos(a) * 2.7, Math.sin(a) * 2.7, 0]);
  }
  return {
    parts: [{ model: k.build() }, { model: warp.build(), at: [0, 0, -2.9], spin: ['z', 1.8] }],
    engines: [
      [0, 0, -6.1, 0.72],
      [2.47, 2.47, -3.9, 0.2],
      [-2.47, 2.47, -3.9, 0.2],
    ],
  };
}

/** Acorazado: fortaleza oscura partida en dos cuchillas con el reactor a la vista entre ellas */
function dreadnought(): UnitDesign {
  const k = kit(0.15);
  // las dos cuchillas de proa
  k.pair(
    'dark',
    plate(
      [
        [0.9, -7],
        [1.1, 3],
        [1.5, 13.5],
        [2.4, 6],
        [4.4, -1],
        [5.2, -7.5],
        [3, -8.6],
      ],
      1.5,
      0.45,
    ),
    [0, 0, 0],
    [0, 0, -0.07],
  );
  k.pair(
    'hull',
    plate(
      [
        [1.6, -6],
        [1.7, 2.5],
        [1.9, 8.5],
        [2.6, 3],
        [3.7, -1.5],
        [4.2, -6.4],
      ],
      0.7,
      0.25,
    ),
    [0, 1.05, 0],
    [0, 0, -0.07],
  );
  k.pair(
    'team',
    plate(
      [
        [2.1, -5],
        [2.05, 4.5],
        [2.35, 4.5],
        [2.75, -5],
      ],
      0.3,
      0.1,
    ),
    [0, 1.6, 0],
    [0, 0, -0.07],
  );
  k.pair('glow', box(0.08, 0.16, 11), [1.02, 0.2, 5], [0, -0.035, 0]);
  // alas bajas y derivas verticales
  k.pair(
    'dark',
    plate(
      [
        [4, 0],
        [9.6, -6.6],
        [9.9, -9.6],
        [8.6, -8.6],
        [4, -7],
      ],
      0.5,
      0.15,
    ),
    [0, -0.5, 0],
    [0, 0, -0.14],
  );
  k.pair(
    'gold',
    plate(
      [
        [8.9, -6.6],
        [9.45, -7.1],
        [9.7, -9.2],
        [9.2, -8.8],
      ],
      0.6,
      0.05,
    ),
    [0, -0.5, 0],
    [0, 0, -0.14],
  );
  k.pair(
    'dark',
    plate(
      [
        [0, -1.5],
        [4.6, -4.8],
        [5.2, -7.6],
        [0, -6],
      ],
      0.36,
      0.1,
    ),
    [4.2, 0.5, 0],
    [0, 0, 1.25],
  );
  k.pair('glow', box(0.1, 0.1, 2.4), [5.72, 5.35, -6.1], [0.1, 0, 0]);
  // castillo de popa: torre con ojivas y corona
  k.add(
    'dark',
    loft(
      [
        [-9, 2.2, 1.6],
        [-7.6, 3.1, 2.3],
        [-4.6, 2.9, 2.1],
        [-3.2, 1.6, 1.3],
      ],
      20,
    ),
    [0, 0.6, 0],
  );
  k.add('hull', cyl(1.15, 2.1, 3.2, 6), [0, 4, -6]);
  k.add('glass', cyl(1.42, 1.28, 0.7, 6), [0, 5.7, -6]);
  k.add('dark', cyl(1.05, 1.5, 0.7, 6), [0, 6.35, -6]);
  for (const [x, h, z] of [
    [0, 4.4, -6.6],
    [0.75, 2.9, -5.8],
    [-0.75, 2.9, -5.8],
  ])
    k.add('gold', new THREE.ConeGeometry(0.17, h, 6), [x, 6.6 + h / 2, z]);
  for (let i = 0; i < 6; i++) k.pair('warm', box(0.08, 0.2, 0.5), [2.98, 0.7 + (i % 2) * 0.6, -7.4 + i * 0.62]);
  // baterías pesadas
  for (const z of [4.2, 0.6, -3]) {
    k.pair('hull', cyl(0.6, 0.78, 0.5, 8), [2.45, 1.95, z]);
    for (const dx of [-0.2, 0.2]) k.pair('dark', tube(0.09, 0.13, 2.6, 8), [2.45 + dx, 2.1, z + 1.5]);
  }
  k.add('dark', band(2.5, 0.3), [0, 0.4, -1.2]);
  const core = kit(0.3).add('engine', new THREE.IcosahedronGeometry(0.8, 2)).add('gold', band(1.5, 0.12));
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    core.add('dark', box(1, 0.22, 0.34), [Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0], [0, 0, a]);
  }
  return {
    parts: [{ model: k.build() }, { model: core.build(), at: [0, 0.4, -1.2], spin: ['z', 1.3] }],
    engines: [
      [-1.5, 0.6, -9.2, 0.75],
      [1.5, 0.6, -9.2, 0.75],
      [0, 1.6, -9.2, 0.6],
      [-3.7, 0, -8.7, 0.45],
      [3.7, 0, -8.7, 0.45],
    ],
  };
}

/** Mecha: guerrero ágil de armadura angular, con cañón, hoja de plasma y alas de propulsión */
function mecha(): UnitDesign {
  const k = kit(0.55);
  k.add(
    'dark',
    loft(
      [
        [-0.4, 0.42, 0.34],
        [0, 0.55, 0.4],
        [0.45, 0.4, 0.34],
      ],
      14,
    ),
    [0, 0.95, 0],
  );
  k.add(
    'hull',
    loft(
      [
        [-0.5, 0.75, 0.42, 0.05],
        [0, 1.02, 0.62],
        [0.5, 0.78, 0.5, 0.02],
        [0.8, 0.4, 0.26, 0],
      ],
      14,
    ),
    [0, 1.8, 0],
  );
  k.pair(
    'team',
    plate(
      [
        [0.08, -0.25],
        [0.12, 0.42],
        [0.85, 0.24],
        [0.95, -0.2],
      ],
      0.16,
    ),
    [0, 2.12, 0.42],
    [-0.95, 0, 0],
  );
  k.add('glow', new THREE.OctahedronGeometry(0.24), [0, 1.78, 0.82]);
  k.add('gold', band(0.31, 0.05), [0, 1.78, 0.8]);
  // cabeza con cresta y visor
  k.add(
    'hull',
    loft(
      [
        [-0.42, 0.26, 0.28],
        [0, 0.4, 0.4],
        [0.35, 0.3, 0.32],
        [0.5, 0.18, 0.22],
      ],
      14,
    ),
    [0, 2.78, 0.05],
  );
  k.add('glow', box(0.46, 0.1, 0.1), [0, 2.8, 0.52]);
  k.pair(
    'gold',
    plate(
      [
        [0, 0],
        [0.62, 0.72],
        [0.12, 0.2],
      ],
      0.07,
    ),
    [0.1, 3.02, 0.3],
    [-Math.PI / 2, 0, 0],
  );
  // alas de propulsión
  k.pair(
    'dark',
    loft(
      [
        [-0.9, 0.2, 0.2],
        [-0.5, 0.3, 0.42],
        [0, 0.22, 0.4],
      ],
      12,
    ),
    [0.42, 2.0, -0.45],
  );
  k.pair(
    'hull',
    plate(
      [
        [0, 0.3],
        [2.2, 1.1],
        [2.5, 0.75],
        [1.3, -0.3],
        [0, -0.5],
      ],
      0.09,
    ),
    [0.5, 2.25, -0.85],
    [-Math.PI / 2, 0, 0.2],
  );
  k.pair(
    'team',
    plate(
      [
        [0.7, 0.12],
        [2.05, 0.72],
        [2.2, 0.55],
        [1.2, -0.12],
      ],
      0.13,
    ),
    [0.5, 2.25, -0.85],
    [-Math.PI / 2, 0, 0.2],
  );
  const leg = kit(0.55)
    .add('dark', ball(0.3))
    .add(
      'hull',
      loft(
        [
          [-0.45, 0.22, 0.24],
          [0, 0.32, 0.32],
          [0.5, 0.2, 0.22],
        ],
        12,
      ),
      [0, -0.5, 0.05],
      [Math.PI / 2, 0, 0],
    )
    .add('dark', ball(0.22), [0, -1.0, 0.1])
    .add(
      'team',
      loft(
        [
          [-0.6, 0.2, 0.2],
          [0, 0.32, 0.34],
          [0.5, 0.2, 0.2],
        ],
        12,
      ),
      [0, -1.5, 0.05],
      [Math.PI / 2, 0, 0],
    )
    .add(
      'dark',
      plate(
        [
          [-0.3, -0.45],
          [-0.34, 0.4],
          [0, 0.95],
          [0.34, 0.4],
          [0.3, -0.45],
        ],
        0.24,
      ),
      [0, -2.1, 0.05],
    )
    .build();
  const shoulder = () =>
    kit(0.55)
      .add('dark', ball(0.32))
      .add(
        'hull',
        loft(
          [
            [-0.55, 0.3, 0.26],
            [0, 0.56, 0.46],
            [0.55, 0.3, 0.26],
          ],
          12,
        ),
        [0, 0.16, 0],
      )
      .add('gold', box(0.1, 0.08, 0.9), [0, 0.63, 0])
      .add(
        'dark',
        loft(
          [
            [-0.4, 0.18, 0.18],
            [0.4, 0.2, 0.2],
          ],
          10,
        ),
        [0, -0.55, 0],
        [Math.PI / 2, 0, 0],
      );
  const gun = shoulder()
    .add(
      'hull',
      loft(
        [
          [-0.6, 0.26, 0.28],
          [0.2, 0.34, 0.36],
          [0.9, 0.22, 0.24],
        ],
        12,
      ),
      [0, -1.05, 0.4],
    )
    .add('dark', tube(0.12, 0.16, 1.3, 10), [0, -1.05, 1.7])
    .add('glow', tube(0.09, 0.09, 0.1, 10), [0, -1.05, 2.36])
    .build();
  const blade = shoulder()
    .add(
      'hull',
      loft(
        [
          [-0.4, 0.22, 0.24],
          [0.3, 0.28, 0.3],
          [0.7, 0.18, 0.2],
        ],
        12,
      ),
      [0, -1.05, 0.25],
    )
    .add('gold', box(0.5, 0.12, 0.16), [0, -1.05, 1.0])
    .add(
      'glow',
      plate(
        [
          [-0.1, 0],
          [-0.13, 2.2],
          [0, 2.8],
          [0.13, 2.2],
          [0.1, 0],
        ],
        0.07,
      ),
      [0, -1.05, 1.05],
    )
    .build();
  return {
    scale: 1.5,
    parts: [
      { model: k.build() },
      { model: leg, at: [-0.52, 0.8, 0], name: 'legL' },
      { model: leg, at: [0.52, 0.8, 0], name: 'legR' },
      { model: blade, at: [-1.32, 2.15, 0], name: 'armL' },
      { model: gun, at: [1.32, 2.15, 0], name: 'armR' },
    ],
    engines: [
      [-0.42, 1.95, -1.4, 0.17],
      [0.42, 1.95, -1.4, 0.17],
    ],
  };
}

/** Coloso: gigante cósmico con yelmo de media luna, coraza en capas y un astro atrapado en la mano */
function titan(): UnitDesign {
  const k = kit(0.3);
  // cadera, faldón de placas y cintura
  k.add(
    'dark',
    loft(
      [
        [-0.6, 0.9, 0.5],
        [0, 1.25, 0.72],
        [0.6, 0.9, 0.55],
      ],
      16,
    ),
    [0, 1.35, 0],
  );
  for (const [x, r] of [
    [0, 0],
    [0.85, 0.22],
    [-0.85, 0.22],
  ]) {
    k.add(
      'team',
      plate(
        [
          [-0.42, 0],
          [0.42, 0],
          [0.32, -1.5],
          [0, -1.85],
          [-0.32, -1.5],
        ],
        0.14,
      ),
      [x, 1.35, 0.86 - r],
      [-Math.PI / 2 - 0.08, 0, x * 0.12],
    );
  }
  k.add('dark', cyl(0.95, 0.8, 0.8, 12), [0, 2.05, 0]);
  k.add('gold', ring(0.98, 0.09), [0, 1.78, 0]);
  // torso ancho en V, con pectorales y núcleo
  k.add(
    'hull',
    loft(
      [
        [-0.95, 1.6, 0.7, 0.1],
        [-0.2, 2.05, 1.05],
        [0.5, 1.85, 0.95],
        [0.95, 1.15, 0.55, 0],
      ],
      18,
    ),
    [0, 3.35, 0],
  );
  k.pair(
    'team',
    plate(
      [
        [0.2, -0.5],
        [0.24, 0.62],
        [1.7, 0.5],
        [1.55, -0.35],
      ],
      0.22,
    ),
    [0, 3.7, 0.86],
    [-1.25, 0, 0],
  );
  k.add('dark', cyl(0.72, 0.8, 0.3, 20), [0, 3.2, 1.0], [Math.PI / 2, 0, 0]);
  k.add('engine', ball(0.42), [0, 3.2, 1.12], [0, 0, 0], [1, 1, 0.55]);
  // cuello alto y yelmo
  k.add('dark', cyl(0.85, 0.6, 0.55, 12), [0, 4.55, -0.05]);
  k.add(
    'hull',
    loft(
      [
        [-0.6, 0.45, 0.62],
        [0, 0.66, 0.86],
        [0.45, 0.52, 0.72],
        [0.62, 0.3, 0.5],
      ],
      16,
    ),
    [0, 5.35, 0],
  );
  k.add(
    'dark',
    plate(
      [
        [-0.34, -0.55],
        [-0.38, 0.12],
        [0, 0.3],
        [0.38, 0.12],
        [0.34, -0.55],
      ],
      0.14,
    ),
    [0, 5.2, 0.62],
    [-Math.PI / 2, 0, 0],
  );
  k.pair('glow', box(0.24, 0.085, 0.09), [0.18, 5.3, 0.74], [0, 0, 0.16]);
  k.add(
    'team',
    plate(
      [
        [-0.13, -0.7],
        [-0.13, 0.5],
        [0, 0.85],
        [0.13, 0.5],
        [0.13, -0.7],
      ],
      0.2,
    ),
    [0, 5.95, 0.2],
    [-0.85, 0, 0],
  );
  // la media luna: su silueta se reconoce desde arriba
  k.add(
    'hull',
    new THREE.TorusGeometry(1.55, 0.2, 8, 32, Math.PI * 1.12),
    [0, 6.15, -0.15],
    [0, 0, -Math.PI * 1.06],
    [1, 1, 1.5],
  );
  k.pair('gold', new THREE.ConeGeometry(0.22, 1.3, 8), [1.68, 6.95, -0.15], [0, 0, 0.12]);
  k.pair('glow', ball(0.12, 10, 8), [1.6, 7.68, -0.15]);
  // hombreras de tres capas
  for (const s of [0, 1, 2])
    k.pair(s === 1 ? 'team' : 'hull', dome(1.05 - s * 0.16), [2.45 + s * 0.16, 3.95 + s * 0.26, 0], [0, 0, -0.32]);
  k.pair('gold', ring(1.07, 0.07), [2.45, 3.95, 0], [0, 0, -0.32]);
  // reactor dorsal
  k.add(
    'dark',
    loft(
      [
        [-1.75, 0.7, 0.9],
        [-1.2, 1.05, 1.2],
        [-0.7, 0.9, 1],
      ],
      16,
    ),
    [0, 3.5, 0],
  );
  k.pair(
    'team',
    plate(
      [
        [0, 0],
        [0.3, 2.5],
        [0.75, 2.9],
        [0.6, 0],
      ],
      0.13,
    ),
    [0.55, 3.4, -1.45],
    [-Math.PI / 2 - 0.35, 0, -0.25],
  );
  const leg = kit(0.3)
    .add('dark', ball(0.62))
    .add(
      'hull',
      loft(
        [
          [-0.75, 0.42, 0.45],
          [0, 0.66, 0.68],
          [0.7, 0.46, 0.5],
        ],
        14,
      ),
      [0, -0.75, 0.05],
      [Math.PI / 2, 0, 0],
    )
    .add('gold', ring(0.55, 0.08), [0, -1.45, 0.05])
    .add(
      'team',
      loft(
        [
          [-0.85, 0.5, 0.5],
          [0, 0.74, 0.78],
          [0.7, 0.5, 0.55],
        ],
        14,
      ),
      [0, -2.05, 0.05],
      [Math.PI / 2, 0, 0],
    )
    .add(
      'dark',
      plate(
        [
          [-0.65, -0.8],
          [-0.7, 0.7],
          [-0.35, 1.45],
          [0.35, 1.45],
          [0.7, 0.7],
          [0.65, -0.8],
        ],
        0.42,
      ),
      [0, -2.75, 0.1],
    )
    .build();
  const arm = () =>
    kit(0.3)
      .add('dark', ball(0.55))
      .add(
        'dark',
        loft(
          [
            [-0.6, 0.36, 0.36],
            [0.6, 0.42, 0.42],
          ],
          12,
        ),
        [0, -0.75, 0],
        [Math.PI / 2, 0, 0],
      )
      .add(
        'hull',
        loft(
          [
            [-0.8, 0.5, 0.5],
            [0, 0.78, 0.76],
            [0.7, 0.55, 0.55],
          ],
          14,
        ),
        [0, -1.85, 0.25],
        [Math.PI / 2 - 0.25, 0, 0],
      )
      .add('gold', ring(0.68, 0.08), [0, -1.35, 0.15])
      .add('glow', box(0.1, 1, 0.08), [0, -1.85, 1.0], [-0.2, 0, 0]);
  const fist = arm().add(
    'dark',
    loft(
      [
        [-0.5, 0.5, 0.45],
        [0.2, 0.68, 0.55],
        [0.7, 0.55, 0.45],
      ],
      12,
    ),
    [0, -2.75, 0.55],
  );
  for (const x of [-0.36, 0, 0.36]) fist.add('glow', box(0.24, 0.24, 0.14), [x, -2.68, 1.27]);
  const hand = arm().add('dark', cyl(0.6, 0.4, 0.4, 12), [0, -2.7, 0.55]);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.6;
    hand.add(
      'hull',
      box(0.16, 0.75, 0.2),
      [Math.cos(a) * 0.68, -3.05, 0.55 + Math.sin(a) * 0.68],
      [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35],
    );
  }
  const star = kit(0.4)
    .add('engine', new THREE.IcosahedronGeometry(0.44, 2))
    .add('gold', ring(0.86, 0.05), [0, 0, 0], [0.5, 0, 0])
    .add('glow', ring(1.08, 0.03), [0, 0, 0], [-0.4, 0, 0.5]);
  return {
    scale: 1.75,
    parts: [
      { model: k.build() },
      { model: leg, at: [-0.95, 1.25, 0], name: 'legL' },
      { model: leg, at: [0.95, 1.25, 0], name: 'legR' },
      { model: fist.build(), at: [-2.6, 3.7, 0], name: 'armL' },
      {
        model: hand.build(),
        at: [2.6, 3.7, 0],
        name: 'armR',
        children: [{ model: star.build(), at: [0, -3.55, 0.55], spin: ['y', 1.4] }],
      },
      {
        model: kit(0.4).add('gold', band(1.02, 0.07)).add('glow', band(0.9, 0.035)).build(),
        at: [0, 3.2, 1.16],
        spin: ['z', 0.9],
      },
    ],
    engines: [
      [-0.6, 2.9, -1.95, 0.34],
      [0.6, 2.9, -1.95, 0.34],
    ],
  };
}

const MAKE: Record<UnitType, () => UnitDesign> = { drone, interceptor, frigate, dreadnought, mecha, titan };
const cache = new Map<UnitType, UnitDesign>();
export function unitDesign(type: UnitType): UnitDesign {
  let d = cache.get(type);
  if (!d) cache.set(type, (d = MAKE[type]()));
  return d;
}

/**
 * Vuelo de los robots: en marcha se tumban hacia delante con las piernas recogidas atrás y los brazos pegados;
 * parados flotan erguidos con las piernas colgando. Nunca caminan: están en el espacio.
 */
export function pose(model: THREE.Group, t: number, moving: number, heavy: boolean) {
  const sway = Math.sin(t * 1.3) * (heavy ? 0.03 : 0.05),
    m = moving;
  const set = (name: string, x: number, z = 0) => {
    const o = model.getObjectByName(name);
    if (o) {
      o.rotation.x = x;
      o.rotation.z = z;
    }
  };
  model.rotation.x = m * (heavy ? 0.5 : 0.85) + sway * 0.5;
  set('legL', 0.16 + m * 0.42 + sway, -0.07);
  set('legR', 0.34 + m * 0.3 - sway, 0.07);
  // el arma sigue apuntando al frente aunque el cuerpo se incline
  set('armL', 0.12 + m * 0.75 + sway, -0.12 - m * 0.12);
  set('armR', -0.18 - m * 0.55 - sway, 0.08);
}

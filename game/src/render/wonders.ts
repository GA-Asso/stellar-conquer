// La Maravilla: un monumento por bando. Se levanta por etapas mientras se construye y, ya terminada, junta energía hasta
// que alcanza el quórum. Nova alza un astrolabio; Pulsar, una lanza con su púlsar en la punta; Quásar, un templo.
import * as THREE from 'three';
import { box, cyl, Kit, plate, ring } from '../conquest/models';
import { tr } from '../i18n';
import { band, ball, dome } from './army';
import type { ModuleDesign } from './base';
import { lathe, type Paint, type Part } from './forge';

export const WONDER_NAMES = [tr('Astrolabio de Zenit'), tr('Lanza de Magnar'), tr('Templo de Aurum')];
/** altura del remate: ahí van el ícono y la mirada de la cámara */
export const WONDER_TOP = 56;

const K = (uv = 0.2) => new Kit<Paint>(uv);
const around = (n: number, fn: (c: number, s: number, a: number, i: number) => void, from = 0) => {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * Math.PI * 2;
    fn(Math.cos(a), Math.sin(a), a, i);
  }
};
const vane = (points: [number, number][], thick: number) => plate(points, thick, thick * 0.2).rotateX(-Math.PI / 2);
const horn = (R: number, thick: number, arc: number, from: number) =>
  new THREE.TorusGeometry(R, thick, 8, 30, arc).rotateZ(from);

/** columna de luz que crece con la carga */
const beam = (y: number): Part => ({
  model: K()
    .add('field', cyl(0.9, 1.8, 120, 16))
    .build(),
  at: [0, y + 60, 0],
  name: 'beam',
  noThumb: true,
  stage: 0.99,
});
const charge = (g: THREE.Group) => (g.userData.charge as number | undefined) ?? 0;
function shine(g: THREE.Group, t: number) {
  const k = charge(g),
    b = g.getObjectByName('beam')!,
    heart = g.getObjectByName('heart')!;
  b.scale.set(0.15 + k * 1.5, 1, 0.15 + k * 1.5);
  heart.scale.setScalar(0.75 + k * 0.5 + Math.sin(t * (2 + k * 6)) * 0.05);
}

function astrolabe(): ModuleDesign {
  const base = K(0.15)
    .add(
      'dark',
      lathe(
        [
          [10, 0],
          [10, 1.4],
          [8.6, 1.6],
          [8.4, 3.4],
          [6.6, 3.8],
          [6.2, 6],
          [4.6, 6.6],
        ],
        12,
      ),
    )
    .add('gold', ring(8.5, 0.16, Math.PI * 2, 12), [0, 3.5, 0])
    .add('era', ring(6.4, 0.12, Math.PI * 2, 12), [0, 6.1, 0]);
  around(6, (c, s, a) =>
    base
      .add(
        'hull',
        vane(
          [
            [4, 0],
            [9.6, 0],
            [7, 5],
            [4.6, 9],
          ],
          1,
        ),
        [0, 1, 0],
        [0, -a, 0],
      )
      .add('team', box(0.4, 0.4, 1.8), [c * 9, 2.4, s * 9], [0, -a, 0]),
  );
  const shaft = K(0.15)
    .add(
      'hull',
      lathe(
        [
          [4.4, 0],
          [2.9, 4],
          [2.1, 10],
          [2.5, 14],
          [4, 16.4],
          [3.6, 17.4],
        ],
        20,
      ),
    )
    .add('gold', ring(4, 0.24), [0, 16.4, 0]);
  for (const y of [3.2, 6.4, 9.6]) shaft.add('warm', cyl(3.4 - y * 0.12, 3.4 - y * 0.12, 0.3, 20), [0, y, 0]);
  around(4, (c, s, a) => shaft.add('team', box(0.3, 11, 0.7), [c * 2.9, 6.6, s * 2.9], [0, -a, 0.09]));
  // dos cuernos que sostienen los anillos
  const cradle = K(0.15);
  for (const yaw of [0, Math.PI])
    cradle
      .add('hull', horn(13.6, 0.85, 1.75, -1.25), [0, 0, 0], [0, yaw, 0])
      .add('gold', horn(12.9, 0.22, 1.6, -1.15), [0, 0, 0], [0, yaw, 0])
      .add('era', horn(14.35, 0.16, 1.5, -1.05), [0, 0, 0], [0, yaw, 0])
      .add('team', ball(1.5, 14, 10), [Math.cos(yaw) * 11.9, 6.7, Math.sin(yaw) * 11.9]);
  const rings = (
    [
      [11.2, 0.75, 'hull', 0.35],
      [8.8, 0.6, 'gold', -0.55],
      [6.6, 0.45, 'team', 0.9],
    ] as const
  ).map(([R, w, slot, v], i): Part => {
    const q = K(0.3)
      .add(slot, band(R, w), [0, 0, 0], [0, 0, 0], [1, 1, 1.5])
      .add('era', ring(R, 0.1), [0, 0, w * 1.2], [Math.PI / 2, 0, 0]);
    around(12, (c, s, a, n) =>
      q.add(n % 3 ? 'dark' : 'gold', box(n % 3 ? 0.5 : 1.1, 0.3, w * 2.6), [c * R, s * R, 0], [0, 0, a]),
    );
    return {
      model: {},
      at: [0, 35, 0],
      rot: [i * 0.7, 0, i * 0.4],
      stage: 0.5 + i * 0.13,
      children: [{ model: q.build(), spin: [i === 1 ? 'x' : 'y', v] }],
    };
  });
  return {
    parts: [
      { model: base.build(), stage: 0 },
      { model: shaft.build(), at: [0, 6.4, 0], stage: 0.16 },
      { model: cradle.build(), at: [0, 35, 0], stage: 0.34 },
      ...rings,
      {
        model: K().add('engine', new THREE.IcosahedronGeometry(2.9, 3)).add('gold', ring(4.2, 0.12)).build(),
        at: [0, 35, 0],
        name: 'heart',
        stage: 0.9,
        spin: ['y', 0.7],
      },
      beam(40),
    ],
    tick: shine,
  };
}

function lance(): ModuleDesign {
  const base = K(0.15)
    .add('dark', cyl(8, 10.4, 3, 4), [0, 1.5, 0], [0, Math.PI / 4, 0])
    .add('hull', cyl(5.6, 7.6, 3, 4), [0, 4.4, 0], [0, Math.PI / 4, 0])
    .add('team', cyl(5.9, 6.1, 0.4, 4), [0, 6, 0], [0, Math.PI / 4, 0]);
  around(4, (c, s, a) =>
    base
      .add(
        'hull',
        vane(
          [
            [5, 0],
            [12.4, 0],
            [9, 3],
            [7.6, 9],
            [5, 6],
          ],
          1.4,
        ),
        [0, 0.4, 0],
        [0, -a, 0],
      )
      .add(
        'era',
        vane(
          [
            [8.2, 1],
            [11.4, 0.6],
            [8.4, 4],
            [7.7, 7.6],
          ],
          1.55,
        ),
        [0, 0.4, 0],
        [0, -a, 0],
      ),
  );
  // obelisco facetado con las juntas encendidas
  const spire = K(0.12)
    .add('dark', cyl(1.9, 4.2, 26, 4), [0, 13, 0], [0, Math.PI / 4, 0])
    .add('dark', cyl(0.2, 1.9, 14, 4), [0, 33, 0], [0, Math.PI / 4, 0]);
  for (const y of [5, 11, 17, 23])
    spire.add('gold', cyl(3.95 - y * 0.088, 4.05 - y * 0.088, 0.5, 4), [0, y, 0], [0, Math.PI / 4, 0]);
  around(4, (c, s, a) =>
    spire
      .add('team', box(0.35, 23, 0.8), [c * 2.35, 12.6, s * 2.35], [0, -a, 0.062])
      .add('glow', box(0.2, 21, 0.24), [c * 2.55, 12.6, s * 2.55], [0, -a, 0.062]),
  );
  const blades = K(0.15);
  around(
    4,
    (_, __, a) =>
      blades
        .add(
          'hull',
          vane(
            [
              [3.4, 0],
              [6.6, 3],
              [7.8, 13],
              [5.2, 29],
              [4.6, 15],
            ],
            0.8,
          ),
          [0, 0, 0],
          [0, -a, 0],
        )
        .add(
          'team',
          vane(
            [
              [6.9, 5],
              [7.9, 13],
              [5.5, 27],
              [6.6, 13],
            ],
            1,
          ),
          [0, 0, 0],
          [0, -a, 0],
        )
        .add(
          'era',
          vane(
            [
              [4.9, 15],
              [5.3, 14],
              [5.6, 24],
              [5.3, 27],
            ],
            1.1,
          ),
          [0, 0, 0],
          [0, -a, 0],
        ),
    Math.PI / 4,
  );
  const rings = [0, 1, 2].map((i): Part => {
    const R = 9.6 - i * 1.9,
      q = K(0.3)
        .add('gold', ring(R, 0.3, Math.PI * 2, 8))
        .add('era', ring(R, 0.12, Math.PI * 2, 8), [0, 0.34, 0]);
    around(8, (c, s, a) =>
      q.add(
        i % 2 ? 'hull' : 'team',
        new THREE.ConeGeometry(0.55, 2.6, 4),
        [c * (R + 1.2), 0, s * (R + 1.2)],
        [0, -a, -Math.PI / 2],
      ),
    );
    return {
      model: q.build(),
      at: [0, 20 + i * 9, 0],
      stage: 0.52 + i * 0.12,
      spin: ['y', (i % 2 ? -1 : 1) * (0.7 + i * 0.35)],
    };
  });
  // púlsar: dos haces inclinados que barren como un faro
  const sweep = K()
    .add('field', cyl(2.6, 0.2, 26, 14), [0, 15, 0])
    .add('field', cyl(0.2, 2.6, 26, 14), [0, -15, 0]);
  return {
    parts: [
      { model: base.build(), stage: 0 },
      { model: spire.build(), at: [0, 6, 0], stage: 0.16 },
      { model: blades.build(), at: [0, 6, 0], stage: 0.36 },
      ...rings,
      {
        model: K().add('engine', new THREE.IcosahedronGeometry(2.3, 3)).add('team', ring(3.6, 0.22)).build(),
        at: [0, 48, 0],
        name: 'heart',
        stage: 0.88,
      },
      {
        model: {},
        at: [0, 48, 0],
        spin: ['y', 1.8],
        stage: 0.95,
        noThumb: true,
        children: [{ model: sweep.build(), rot: [0, 0, 1.15] }],
      },
      beam(50),
    ],
    tick: shine,
  };
}

function temple(): ModuleDesign {
  const base = K(0.13);
  (
    [
      [10.6, 0],
      [8.8, 3.2],
      [7.1, 6.4],
    ] as const
  ).forEach(([r, y]) => {
    base
      .add('hull', cyl(r * 0.95, r, 3, 8), [0, y + 1.5, 0], [0, Math.PI / 8, 0])
      .add('gold', cyl(r * 0.99, r * 0.99, 0.36, 8), [0, y + 3, 0], [0, Math.PI / 8, 0]);
    around(8, (c, s, a) =>
      base.add('warm', box(0.14, 1.1, r * 0.36), [c * r * 0.91, y + 1.4, s * r * 0.91], [0, -a, 0]),
    );
  });
  around(4, (c, s, a) => {
    for (let i = 0; i < 6; i++)
      base.add('dark', box(1.5, 0.5, 2.6), [c * (10.8 - i * 0.75), 0.5 + i * 1.6, s * (10.8 - i * 0.75)], [0, -a, 0]);
  });
  const hall = K(0.2).add('era', cyl(3, 3, 9, 8), [0, 4.5, 0]);
  around(
    8,
    (c, s) =>
      hall
        .add(
          'hull',
          lathe(
            [
              [0.72, 0],
              [0.5, 0.8],
              [0.46, 7.8],
              [0.8, 9],
            ],
            10,
          ),
          [c * 5.3, 0, s * 5.3],
        )
        .add('gold', cyl(0.85, 0.75, 0.5, 10), [c * 5.3, 9, s * 5.3]),
    Math.PI / 8,
  );
  const roof = K(0.15)
    .add('hull', cyl(6.6, 6.9, 1.3, 8), [0, 0.65, 0], [0, Math.PI / 8, 0])
    .add('team', cyl(6.95, 6.95, 0.4, 8), [0, 0.7, 0], [0, Math.PI / 8, 0])
    .add('dark', cyl(5, 5.6, 1.4, 24), [0, 2, 0])
    .add('gold', dome(5), [0, 2.7, 0])
    .add('era', ring(5.05, 0.16), [0, 2.8, 0]);
  around(12, (c, s, a) =>
    roof.add('hull', new THREE.TorusGeometry(5.05, 0.13, 5, 14, Math.PI / 2), [0, 2.7, 0], [0, -a, 0]),
  );
  const towers = K(0.15);
  around(
    4,
    (c, s) => {
      const x = c * 9.4,
        z = s * 9.4;
      towers
        .add(
          'hull',
          lathe(
            [
              [1.5, 0],
              [1.15, 2],
              [1, 16],
              [1.5, 18],
            ],
            12,
          ),
          [x, 0, z],
        )
        .add('gold', new THREE.ConeGeometry(1.5, 5.6, 12), [x, 21, z])
        .add('team', cyl(1.6, 1.6, 0.7, 12), [x, 18, z])
        .add('era', ball(0.5, 10, 8), [x, 24.2, z]);
      for (const y of [5, 9, 13]) towers.add('warm', cyl(1.13, 1.13, 0.3, 12), [x, y, z]);
    },
    Math.PI / 4,
  );
  // el quásar: un punto oscuro con su disco de fuego
  const disc = K(0.3)
    .add('fire', new THREE.RingGeometry(4, 6, 64, 1).rotateX(-Math.PI / 2))
    .add('fire', new THREE.RingGeometry(4, 6, 64, 1).rotateX(Math.PI / 2))
    .add('era', ring(6.5, 0.16, Math.PI * 2, 72))
    .add('gold', ring(8.4, 0.3, Math.PI * 2, 72));
  around(16, (c, s, a) => disc.add('gold', box(1.1, 0.24, 0.5), [c * 7.5, 0, s * 7.5], [0, -a, 0]));
  return {
    parts: [
      { model: base.build(), stage: 0 },
      { model: hall.build(), at: [0, 9.6, 0], stage: 0.22 },
      { model: roof.build(), at: [0, 18.8, 0], stage: 0.42 },
      { model: towers.build(), at: [0, 1, 0], stage: 0.58 },
      {
        model: {},
        at: [0, 38, 0],
        rot: [0.32, 0, 0.14],
        stage: 0.78,
        children: [{ model: disc.build(), spin: ['y', 0.8] }],
      },
      {
        model: K()
          .add('dark', ball(2.5, 24, 18))
          .add('engine', ring(2.9, 0.16))
          .build(),
        at: [0, 38, 0],
        name: 'heart',
        stage: 0.9,
      },
      beam(40),
    ],
    tick: shine,
  };
}

const MAKE = [astrolabe, lance, temple],
  cache = new Map<number, ModuleDesign>();
export function wonderDesign(style: number): ModuleDesign {
  let d = cache.get(style);
  if (!d) cache.set(style, (d = (MAKE[style] ?? astrolabe)()));
  return d;
}

/** enseña el monumento hasta donde va la obra: cada pieza crece cuando le toca */
export function raise(model: THREE.Group, built: number) {
  for (const g of model.children) {
    const from = (g.userData.stage as number | undefined) ?? 0,
      k = built >= 1 ? 1 : THREE.MathUtils.clamp((built - from) / 0.16, 0, 1),
      e = 1 - (1 - k) ** 3;
    g.visible = e > 0.01;
    if (built < 1) g.scale.set(0.6 + 0.4 * e, Math.max(0.02, e), 0.6 + 0.4 * e);
    else if (g.name !== 'beam' && g.name !== 'heart') g.scale.setScalar(1);
  }
}

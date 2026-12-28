// El hangar del Observatorio: un túnel de ocho caras con costillas, lámparas que se encienden por tramos, brazos que
// sujetan la nave y dos compuertas dentadas. Mira a +z. Las lámparas alumbran las paredes desde el propio material,
// sin luces de verdad: añadir una obligaría a recompilar todos los materiales del universo.
import * as THREE from 'three';
import { fighter, Kit, panels, relief, type V3 } from '../conquest/models';

export const HALF = 30;
/** profundidad del hangar, bajo las antenas */
export const DEPTH = -27;
export type Hangar = ReturnType<typeof buildHangar>;
const BAYS = 8,
  STEP = (HALF * 2) / BAYS;
/** sección del túnel, en orden */
const WALL: [number, number][] = [
  [13, -3],
  [13, 4],
  [8, 10],
  [-8, 10],
  [-13, 4],
  [-13, -3],
  [-9, -8],
  [9, -8],
];
type Part = 'wall' | 'skin' | 'team' | 'gold';

/** una pieza larga apoyada en cada cara del túnel; `grow` la separa hacia fuera */
function shell(
  k: Kit<Part>,
  slot: Part,
  z: number,
  long: number,
  thick: number,
  grow: number,
  faces = WALL.map((_, i) => i),
) {
  for (const i of faces) {
    const [ax, ay] = WALL[i],
      [bx, by] = WALL[(i + 1) % WALL.length],
      dx = bx - ax,
      dy = by - ay,
      len = Math.hypot(dx, dy);
    // las caras van en sentido antihorario: la normal hacia fuera es (dy, -dx)
    const at: V3 = [(ax + bx) / 2 + (dy / len) * grow, (ay + by) / 2 - (dx / len) * grow, z];
    k.add(slot, new THREE.BoxGeometry(len + thick * 0.8 + Math.max(0, grow) * 0.8, thick, long), at, [
      0,
      0,
      Math.atan2(dy, dx),
    ]);
  }
}

/** media compuerta con el borde dentado; `s` = 1 derecha, -1 izquierda (los dientes encajan) */
function door(s: 1 | -1) {
  const k = new Kit<Part>(0.09),
    seam: [number, number][] = [
      [0, -8.4],
      [0, -4.6],
      [2.2, -2.8],
      [2.2, 1.6],
      [-2.2, 4.4],
      [-2.2, 7.2],
      [0, 8.8],
      [0, 10.4],
    ];
  const rim: [number, number][] =
    s > 0
      ? [
          [8.2, 10.4],
          [13.4, 4.2],
          [13.4, -3.2],
          [9.2, -8.4],
        ]
      : [
          [-8.2, 10.4],
          [-13.4, 4.2],
          [-13.4, -3.2],
          [-9.2, -8.4],
        ];
  const slab = (pts: [number, number][], depth: number) =>
    new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), {
      depth,
      bevelEnabled: true,
      bevelSize: 0.08,
      bevelThickness: 0.12,
      bevelSegments: 1,
    });
  k.add('wall', slab([...seam, ...rim], 1.3), [0, 0, HALF - 0.65]);
  // franja dorada que sigue los dientes, por las dos caras
  k.add(
    'gold',
    slab(
      [
        ...seam.map(([x, y]): [number, number] => [x + s * 0.35, y]),
        ...[...seam].reverse().map(([x, y]): [number, number] => [x + s * 0.85, y]),
      ],
      1.62,
    ),
    [0, 0, HALF - 0.81],
  );
  for (const y of [-5.6, -0.6, 6.4]) k.add('wall', new THREE.BoxGeometry(6.4, 0.7, 2.2), [s * 6.8, y, HALF]);
  for (const x of [5.2, 7, 8.8])
    k.add(
      'team',
      slab(
        [
          [0, -1.5],
          [0.8, -1.5],
          [1.9, 0],
          [0.8, 1.5],
          [0, 1.5],
          [1.1, 0],
        ].map(([a, b]): [number, number] => [s * (x + a), 2.9 + b]),
        1.7,
      ),
      [0, 0, HALF - 0.85],
    );
  return k.build();
}

export function buildHangar(color: THREE.Color) {
  const group = new THREE.Group();
  group.position.y = DEPTH;
  const on = { value: -HALF - 6 },
    lamp = { value: new THREE.Color('#dfeaff').lerp(color, 0.28).multiplyScalar(1.5) },
    run = { value: 0 };
  const lit = (tint: number, metalness: number) => {
    const m = new THREE.MeshStandardMaterial({
      ...panels(),
      color: tint,
      metalness,
      roughness: 0.75,
      normalScale: relief(1.1),
    });
    m.onBeforeCompile = s => {
      s.uniforms.uOn = on;
      s.uniforms.uLamp = lamp;
      s.vertexShader = `varying vec3 vH;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position;')}`;
      s.fragmentShader = `varying vec3 vH; uniform float uOn; uniform vec3 uLamp;\n${s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        { vec2 q = vec2(abs(vH.x), vH.y); float u = distance(q, vec2(10.0, 6.8)), d = distance(q, vec2(10.6, -5.2));
          float bay = 0.55 + 0.45 * cos((vH.z + ${HALF}.0) / ${STEP} * 6.28319 + 3.14159);
          totalEmissiveRadiance += diffuseColor.rgb * uLamp * (0.75 / (1.0 + u * u * 0.09) + 0.55 / (1.0 + d * d * 0.16)) * bay * smoothstep(vH.z - 3.0, vH.z + 3.0, uOn); }`,
      )}`;
    };
    return m;
  };
  const mats: Record<Part, THREE.Material> = {
    wall: lit(0x68728a, 0.6),
    skin: new THREE.MeshStandardMaterial({
      ...panels(),
      color: 0x8f9ab2,
      metalness: 0.78,
      roughness: 0.72,
      normalScale: relief(0.7),
    }),
    team: new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.5 }),
    gold: new THREE.MeshStandardMaterial({
      ...panels(),
      color: 0xe0a62e,
      metalness: 0.85,
      roughness: 0.6,
      normalScale: relief(0.5),
      emissive: 0x5a3a00,
      emissiveIntensity: 0.4,
    }),
  };
  const add = (parts: Partial<Record<Part, THREE.BufferGeometry>>, to: THREE.Object3D) => {
    for (const [p, g] of Object.entries(parts) as [Part, THREE.BufferGeometry][]) to.add(new THREE.Mesh(g, mats[p]));
  };

  const k = new Kit<Part>(0.09);
  shell(k, 'wall', 0, HALF * 2, 0.8, 0.4);
  shell(k, 'skin', -0.5, HALF * 2 + 1, 0.8, 1.6);
  for (let i = 0; i <= BAYS; i++) {
    const z = -HALF + i * STEP;
    if (i < BAYS) shell(k, 'wall', z, 1.1, 0.9, -0.35);
    shell(k, 'skin', z, 1.6, 0.8, 2.3);
  }
  // fondo, marco de la boca y las cajas donde se guardan las compuertas
  k.add('wall', new THREE.BoxGeometry(27, 19, 1), [0, 1, -HALF]);
  for (const x of [-5, 0, 5])
    k.add('wall', new THREE.CylinderGeometry(1.6, 1.9, 1.6, 20).rotateX(Math.PI / 2), [x, 1, -HALF + 1]);
  shell(k, 'skin', HALF + 1.4, 3, 2.2, 1.7);
  shell(k, 'gold', HALF + 3, 0.3, 0.5, 1.1);
  for (const s of [-1, 1]) {
    k.add('skin', new THREE.BoxGeometry(14, 13, 0.8), [s * 22, 0.6, HALF + 1.6]).add(
      'skin',
      new THREE.BoxGeometry(14, 13, 0.8),
      [s * 22, 0.6, HALF - 1.9],
    );
    k.add('skin', new THREE.BoxGeometry(1, 13, 4.2), [s * 29, 0.6, HALF - 0.15]);
    for (const y of [-6.2, 7.4]) k.add('skin', new THREE.BoxGeometry(15, 1, 4.2), [s * 21.8, y, HALF - 0.15]);
    k.add('team', new THREE.BoxGeometry(9, 0.7, 0.3), [s * 22, -2.6, HALF + 2.1]).add(
      'gold',
      new THREE.BoxGeometry(9, 0.2, 0.3),
      [s * 22, -3.5, HALF + 2.1],
    );
    // pasarelas y tuberías a los lados
    k.add('wall', new THREE.BoxGeometry(2.6, 0.3, HALF * 2 - 4), [s * 11.4, -1.7, 0]);
    for (const y of [0.4, 1.1])
      k.add('wall', new THREE.CylinderGeometry(0.18, 0.18, HALF * 2, 8).rotateX(Math.PI / 2), [s * 12.5, y + 1.2, 0]);
    k.add('gold', new THREE.BoxGeometry(0.12, 0.12, HALF * 2 - 4), [s * 10.2, -0.7, 0]);
  }
  k.add('wall', new THREE.BoxGeometry(5, 0.8, HALF * 2 - 2), [0, -7.4, 0]);
  // cazas en espera sobre las pasarelas: dan la medida del sitio. Y grúas con sus cables bajo el techo
  const jet = fighter(),
    SIZE = 0.78;
  for (const s of [-1, 1])
    for (const z of [-20, -8, 4, 16]) {
      const at: V3 = [s * 11.1, -0.95, z],
        turn: V3 = [0, (-s * Math.PI) / 2 + s * 0.35, 0],
        grow: V3 = [SIZE, SIZE, SIZE];
      if (jet.hull) k.add('skin', jet.hull, at, turn, grow);
      if (jet.dark) k.add('skin', jet.dark, at, turn, grow);
      if (jet.team) k.add('team', jet.team, at, turn, grow);
      k.add('gold', new THREE.BoxGeometry(2.2, 0.05, 0.12), [s * 11.1, -1.52, z - 1.7]).add(
        'gold',
        new THREE.BoxGeometry(2.2, 0.05, 0.12),
        [s * 11.1, -1.52, z + 1.7],
      );
    }
  for (const x of [-4.4, 4.4]) k.add('skin', new THREE.BoxGeometry(0.5, 0.7, HALF * 2 - 3), [x, 9.2, 0]);
  for (const z of [-22, -2, 14]) {
    k.add('skin', new THREE.BoxGeometry(11, 0.7, 1.3), [0, 8.6, z])
      .add('skin', new THREE.BoxGeometry(1.8, 0.9, 1.7), [z > 0 ? 2.6 : -2.2, 8.2, z])
      .add('gold', new THREE.BoxGeometry(1.86, 0.14, 1.76), [z > 0 ? 2.6 : -2.2, 8.0, z]);
    for (const s of [-1, 1])
      k.add(
        'wall',
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(
            [
              [4.4, 9],
              [6.2, 6.9],
              [9, 6.6],
              [11.6, 5.6],
            ].map(([x, y]) => new THREE.Vector3(s * x, y, z + 1.6)),
          ),
          14,
          0.13,
          6,
        ),
        [0, 0, 0],
      );
  }
  add(k.build(), group);
  // balizas ámbar junto a la boca: giran mientras se abren las compuertas
  const amber = new THREE.MeshBasicMaterial({ color: 0x000000 }),
    beacons = new Kit<'glow'>();
  for (const s of [-1, 1])
    for (const y of [-2.2, 5.2]) beacons.add('glow', new THREE.SphereGeometry(0.42, 12, 8), [s * 12.2, y, HALF - 3]);
  group.add(new THREE.Mesh(beacons.build().glow!, amber));

  // lámparas: cada tramo tiene su material para encenderse solo
  const bays = Array.from({ length: BAYS }, (_, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000 }),
      z = -HALF + (i + 0.5) * STEP,
      b = new Kit<'glow'>();
    for (const s of [-1, 1])
      b.add('glow', new THREE.BoxGeometry(0.5, 0.16, STEP - 2.4), [s * 10.25, 6.75, z], [0, 0, -s * 0.876]).add(
        'glow',
        new THREE.BoxGeometry(0.16, 0.3, STEP - 2.4),
        [s * 10.8, -5.4, z],
      );
    group.add(new THREE.Mesh(b.build().glow!, mat));
    return { z, mat };
  });
  // pista de lanzamiento: flechas de luz que corren hacia la salida
  const track = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, HALF * 2 - 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uT: run, uC: { value: color }, uOn: on, uK: { value: 0 } },
      vertexShader:
        'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; uniform float uT, uOn, uK; uniform vec3 uC;
      void main() { float a = fract((vP.z + abs(vP.x) * 1.1) / 5.0 - uT); float e = smoothstep(1.8, 1.5, abs(vP.x));
        gl_FragColor = vec4(uC * (smoothstep(0.62, 0.7, a) * smoothstep(0.98, 0.9, a)) * e * uK * 2.2 * smoothstep(vP.z - 3.0, vP.z + 3.0, uOn), 1.0); }`,
    }),
  );
  track.position.y = -6.94;
  group.add(track);

  const doors = ([1, -1] as const).map(s => {
    const g = new THREE.Group();
    add(door(s), g);
    group.add(g);
    return { g, s };
  });
  // brazos que sujetan la nave: se abren desde la pared
  const arms = [-1, 1].flatMap(s =>
    [-15.5, -9].map(z => {
      const a = new THREE.Group(),
        kit = new Kit<Part>(0.2);
      kit
        .add('skin', new THREE.BoxGeometry(8.4, 0.7, 1), [-s * 4.2, 0, 0])
        .add('skin', new THREE.CylinderGeometry(0.16, 0.16, 5.4, 10).rotateZ(Math.PI / 2), [-s * 3.4, 0.62, 0.3])
        .add('skin', new THREE.CylinderGeometry(0.1, 0.1, 6.6, 10).rotateZ(Math.PI / 2), [-s * 3.9, 0.55, -0.3])
        .add('wall', new THREE.CylinderGeometry(0.9, 0.9, 1.6, 16).rotateX(Math.PI / 2))
        .add('skin', new THREE.BoxGeometry(0.5, 1.7, 1.5), [-s * 8.5, 0, 0])
        .add('gold', new THREE.BoxGeometry(0.56, 0.22, 1.56), [-s * 8.5, 0.5, 0])
        .add('gold', new THREE.BoxGeometry(0.56, 0.22, 1.56), [-s * 8.5, -0.5, 0])
        .add('team', new THREE.BoxGeometry(3.4, 0.16, 1.06), [-s * 4.6, 0.32, 0]);
      add(kit.build(), a);
      a.position.set(s * 12, 1.6, z);
      group.add(a);
      return { a, s };
    }),
  );

  return {
    group,
    /** `power` 0..1 enciende las lámparas de atrás hacia delante; `open` abre las compuertas; `free` suelta la nave */
    update(t: number, power: number, open: number, free: number) {
      on.value = -HALF - 6 + power * (HALF * 2 + 12);
      run.value = t * (0.35 + open * 1.4);
      (track.material as THREE.ShaderMaterial).uniforms.uK.value = 0.35 + free * 0.65;
      for (const b of bays) {
        const k = THREE.MathUtils.smoothstep(on.value, b.z - 2, b.z + 2);
        // al encender, el tubo parpadea un instante
        b.mat.color.copy(lamp.value).multiplyScalar(k * (k < 1 && Math.sin(t * 70 + b.z) < -0.2 ? 0.3 : 1.25));
      }
      const busy = open > 0.001 && open < 0.999 ? 1 : 0;
      amber.color.setRGB(2.6, 1.15, 0.12).multiplyScalar(0.12 * power + busy * (0.5 + 0.5 * Math.sin(t * 11)));
      for (const d of doors) d.g.position.x = d.s * open * 15;
      for (const { a, s } of arms) a.rotation.z = -s * free * 1.25;
    },
  };
}

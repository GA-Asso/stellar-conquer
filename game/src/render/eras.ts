// Lo que cambia en una base al avanzar de era: el metal, el color de las luces y las piezas que se suman a cada edificio.
// Génesis es una obra de cobre y andamios; Consenso, blanca y con balizas; Soroban suma cristales y un anillo violeta;
// Galáctica, marfil y oro con arcos y corona. Los colores del bando no cambian nunca: por ellos se sabe de quién es.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, cyl, Kit, ring, tube } from '../conquest/models';
import { MODULES } from '../sim/defs';
import type { Era, ModuleType } from '../sim/types';
import type { ModuleDesign } from './base';
import type { Paint, Part, Shape } from './forge';

/** color de cada era en la interfaz */
export const ERA_COLOR: Record<Era, string> = { 1: '#e8935a', 2: '#7fe3ff', 3: '#b78bff', 4: '#ffd766' };

export interface EraMetal {
  hull: number;
  veil: number;
  dark: number;
  rough: number;
  metal: [color: number, glow: number, power: number];
  warm: [number, number, number];
  light: [number, number, number];
  glow: number;
}
export const ERA_METAL: Record<Era, EraMetal> = {
  1: {
    hull: 0x8b7f72,
    veil: 0.2,
    dark: 0x3e3a3b,
    rough: 1,
    metal: [0xb4663a, 0x4a1d08, 0.35],
    warm: [1.15, 0.62, 0.26],
    light: [2.1, 0.95, 0.35],
    glow: 1.5,
  },
  2: {
    hull: 0xe6e9f2,
    veil: 0.34,
    dark: 0x4b536b,
    rough: 0.85,
    metal: [0xf0c02c, 0x6a4700, 0.4],
    warm: [1.5, 1.15, 0.6],
    light: [0.7, 1.9, 2.4],
    glow: 2.4,
  },
  3: {
    hull: 0xa99bea,
    veil: 0.2,
    dark: 0x3c3563,
    rough: 0.7,
    metal: [0xa071ff, 0x4a1fb0, 0.5],
    warm: [1.3, 0.8, 1.8],
    light: [1.25, 0.6, 2.6],
    glow: 2.4,
  },
  4: {
    hull: 0xfff1d2,
    veil: 0.14,
    dark: 0x5b5366,
    rough: 0.5,
    metal: [0xf5c044, 0x7a4a00, 0.22],
    warm: [1.0, 0.72, 0.32],
    light: [1.05, 0.72, 0.27],
    glow: 1.4,
  },
};

/** altura a la que quedan los añadidos: por encima del cuerpo del edificio, sin taparlo */
const HEIGHT: Partial<Record<ModuleType, number>> = {
  core: 45,
  hangar: 11,
  factory: 13.5,
  habitat: 13,
  solar: 11,
  anchor: 15.5,
  turret: 9.5,
  seti: 14.5,
  dyson: 18.5,
  matrioshka: 17,
  lab: 12.5,
  shield: 13,
  replicator: 12.5,
};
const around = (n: number, fn: (c: number, s: number, a: number, i: number) => void, from = 0) => {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * Math.PI * 2;
    fn(Math.cos(a), Math.sin(a), a, i);
  }
};

function addons(type: ModuleType, era: Era): { fixed: Shape; parts: Part[] } {
  const big = type === 'core',
    r = big ? 24.6 : MODULES[type].radius * 0.95,
    k = big ? 2.3 : 1,
    h = HEIGHT[type] ?? 12;
  const q = new Kit<Paint>(0.2),
    parts: Part[] = [];
  if (era === 1) {
    // andamios: tres torres de barras con su foco
    around(
      3,
      (c, s, a) => {
        const x = c * r,
          z = s * r,
          tall = 5.4 * k;
        for (const [dx, dz] of [
          [-0.5, -0.5],
          [0.5, -0.5],
          [0, 0.6],
        ])
          q.add('dark', cyl(0.09 * k, 0.09 * k, tall, 4), [x + dx * k, tall / 2 + 0.6, z + dz * k]);
        for (let y = 1; y < 4; y++)
          q.add('gold', box(1.25 * k, 0.1 * k, 1.2 * k), [x, y * 1.45 * k + 0.6, z], [0, -a, 0]);
        q.add('era', cyl(0.3 * k, 0.18 * k, 0.4 * k, 6), [x, tall + 0.7, z]);
      },
      Math.PI / 3,
    );
    return { fixed: q.build(), parts };
  }
  const tall = (era === 2 ? 5.2 : era === 3 ? 6.6 : 8) * k;
  around(6, (c, s, a, i) => {
    // balizas en las esquinas: crecen y cambian de remate con cada era
    q.add('dark', cyl(0.26 * k, 0.5 * k, tall, 6), [c * r, tall / 2 + 0.8, s * r]);
    q.add('team', cyl(0.52 * k, 0.4 * k, 0.5 * k, 6), [c * r, tall + 0.7, s * r]);
    if (era === 2) q.add('era', cyl(0.24 * k, 0.24 * k, 0.55 * k, 6), [c * r, tall + 1.2 * k, s * r]);
    else if (era === 3)
      q.add(
        'era',
        new THREE.OctahedronGeometry(0.62 * k),
        [c * r, tall + 1.9 * k, s * r],
        [0, 0, 0],
        [0.75, 1.7, 0.75],
      );
    else
      q.add('gold', new THREE.ConeGeometry(0.42 * k, 2.6 * k, 6), [c * r, tall + 2.2 * k, s * r]).add(
        'era',
        cyl(0.56 * k, 0.56 * k, 0.2 * k, 6),
        [c * r, tall + 1 * k, s * r],
      );
    // parapeto entre balizas, a tramos alternos para dejar paso a los pasillos
    const m = a + Math.PI / 6,
      d = r * 0.866;
    if (!big && i % 2)
      q.add('hull', box(0.4, 1.3, r * 0.62), [Math.cos(m) * d, 1.9, Math.sin(m) * d], [0, -m, 0]).add(
        'era',
        box(0.12, 0.16, r * 0.56),
        [Math.cos(m) * (d + 0.2), 2.3, Math.sin(m) * (d + 0.2)],
        [0, -m, 0],
      );
    // costillas que abrazan el edificio
    if (era === 4 && i % 2 === 0)
      q.add(
        'gold',
        new THREE.TorusGeometry(r * 0.62, 0.2 * k, 6, 14, Math.PI * 0.5),
        [c * r * 0.38, tall + 0.4, s * r * 0.38],
        [0, -a, 0],
      );
  });
  if (era >= 3) {
    const o = new Kit<Paint>(0.3),
      R = r * (era === 4 ? 1.08 : 1.02),
      y = era === 4 ? tall - 1.2 * k : tall - 2.2 * k;
    // en el Núcleo va un aro entero: seis barras de ese tamaño parecían vigas sueltas
    if (big)
      o.add(era === 4 ? 'gold' : 'hull', ring(R, 0.55, Math.PI * 2, 72)).add(
        'era',
        ring(R + 0.5, 0.16, Math.PI * 2, 72),
      );
    else
      around(
        6,
        (c, s, a) => {
          o.add(era === 4 ? 'gold' : 'hull', box(0.5 * k, 0.5 * k, R * 0.78), [c * R, 0, s * R], [0, -a, 0]);
          o.add('era', box(0.14 * k, 0.16 * k, R * 0.66), [c * (R + 0.26 * k), 0, s * (R + 0.26 * k)], [0, -a, 0]);
        },
        Math.PI / 6,
      );
    parts.push({ model: o.build(), at: [0, y, 0], spin: ['y', big ? 0.12 : 0.3] });
  }
  if (era === 4) {
    const R = big ? 8 : 2.7,
      crown = new Kit<Paint>(0.3).add('gold', ring(R, 0.16 * k)).add('era', ring(R * 0.84, 0.07 * k));
    around(8, (c, s, a) =>
      crown.add(
        'gold',
        tube(0.03 * k, 0.17 * k, 1.5 * k, 5),
        [c * (R + 0.7 * k), 0, s * (R + 0.7 * k)],
        [0, Math.PI / 2 - a, 0],
      ),
    );
    parts.push({ model: crown.build(), at: [0, h + 2.4 * k, 0], spin: ['y', -0.5] });
  }
  return { fixed: q.build(), parts };
}

/** el mismo edificio, reformado para la era */
export function dressed(type: ModuleType, base: ModuleDesign, era: Era): ModuleDesign {
  const { fixed, parts } = addons(type, era),
    [first, ...rest] = base.parts,
    model: Shape = { ...first.model };
  // lo fijo se funde con el cuerpo: una base grande no puede costar más llamadas de dibujo por cada adorno
  for (const [slot, g] of Object.entries(fixed) as [Paint, THREE.BufferGeometry][])
    model[slot] = model[slot] ? mergeGeometries([model[slot], g]) : g;
  return { parts: [{ ...first, model }, ...rest, ...parts], tick: base.tick };
}

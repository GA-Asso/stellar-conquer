// Los mapas de Conquista. Cada uno da la mitad de los planetas y el resto es su gemelo girado media vuelta, así que
// ningún bando sale con ventaja. Los números están repetidos en contracts/galaxy/src/sim.rs y las pruebas los comparan.
import { tr } from '../i18n';

/** planetas con algo propio: cristal da energía, la fortaleza tiene muros y los portales están unidos entre sí */
export type Trait = 'crystal' | 'fort' | 'gate';
export type Spot = [x: number, z: number, size: 1 | 2 | 3, trait?: Trait];
export interface Layout {
  name: string;
  hint: string;
  /** tu Núcleo; el rival está enfrente */
  core: [number, number];
  /** planeta del centro y su guarnición */
  center: { size: 1 | 2 | 3; trait?: Trait; guard: number } | null;
  /** un planeta de cada pareja */
  pairs: Spot[];
}

/** el mapa 0 reparte sus planetas al azar (`createState`); los demás mueven un poco los suyos y a veces se reflejan */
export const LAYOUTS: Layout[] = [
  {
    name: tr('Frontera abierta'),
    hint: tr('Cada vez reparte sus planetas de otra forma. Crece rápido y no te quedes atrás.'),
    core: [-74, 22],
    center: { size: 3, guard: 26 },
    pairs: [],
  },
  {
    name: tr('Anillo de Cristal'),
    hint: tr('El planeta de cristal del centro da mucha energía. Quien lo tenga, manda.'),
    core: [-74, 0],
    center: { size: 3, trait: 'crystal', guard: 32 },
    pairs: [
      [-48, -24, 2],
      [-48, 24, 1],
      [-38, 0, 1],
      [-18, -29, 2],
    ],
  },
  {
    name: tr('Tres Rutas'),
    hint: tr('Tres caminos hacia el rival. El del medio lo cierran dos fortalezas.'),
    core: [-74, 0],
    center: { size: 2, guard: 12 },
    pairs: [
      [-46, -28, 1],
      [-46, 28, 1],
      [-30, 0, 2, 'fort'],
      [-13, -28, 2],
      [-13, 28, 1, 'crystal'],
    ],
  },
  {
    name: tr('El Enjambre'),
    hint: tr('Muchos mundos pequeños. Reparte bien tus naves y no pares de avanzar.'),
    core: [-74, 20],
    center: null,
    pairs: [
      [-60, -8, 1],
      [-46, 27, 1],
      [-38, 5, 1],
      [-44, -29, 1],
      [-17, 22, 2],
      [-14, -15, 1, 'crystal'],
    ],
  },
  {
    name: tr('Los Portales'),
    hint: tr('Los dos portales están unidos: una flota cruza de uno a otro en un segundo. Tómalo antes que el rival.'),
    core: [-74, -18],
    center: { size: 3, guard: 28 },
    pairs: [
      [-50, 26, 2, 'gate'],
      [-46, -26, 1],
      [-40, 2, 1],
      [-16, -26, 2],
      [-20, 22, 1],
    ],
  },
  {
    name: tr('El Bastión'),
    hint: tr('Una fortaleza enorme en el centro y cristales a su espalda. Lleva bombarderos o una nave insignia.'),
    core: [-70, 28],
    center: { size: 3, trait: 'fort', guard: 26 },
    pairs: [
      [-42, 22, 1],
      [-56, -8, 2],
      [-34, -20, 2],
      [-6, 29, 1, 'crystal'],
    ],
  },
];
export const MAPS = LAYOUTS.length;
export const TRAIT_INFO: Record<Trait, { name: string; what: string }> = {
  crystal: { name: tr('Cristal'), what: tr('da {0} veces más energía', 4) },
  fort: { name: tr('Fortaleza'), what: tr('sus muros aguantan como {0} cazas más', 15) },
  gate: { name: tr('Portal'), what: tr('unido al otro portal: se cruza en un segundo') },
};

// Cada planeta de la partida es un proyecto real de Stellar: los más grandes ocupan los planetas mayores.
import { tr } from '../i18n';
import type { World } from './planet';
import type { State } from './sim';

export interface Project {
  s: string;
  n: string;
  c: string;
  t: string[];
  d: string;
  st: string;
  scf: number | null;
  tvl: number | null;
  web: string | null;
  down?: number;
}
export interface Place {
  name: string;
  world: World;
  project: Project | null;
}

const BY_TYPE: [RegExp, World][] = [
  [/wallet|social|community|education/i, 'ice'],
  [/lending|yield|derivative/i, 'violet'],
  [/dex|exchange|bridge/i, 'gas'],
  [/rwa|stablecoin/i, 'desert'],
  [/anchor|payment|card/i, 'terra'],
  [/infra|rpc|indexer|oracle|explorer|analytics/i, 'metal'],
  [/sdk|tool|security|ai/i, 'lava'],
];
const worldOf = (p: Project): World => BY_TYPE.find(([re]) => re.test(`${p.t.join(' ')} ${p.c}`))?.[1] ?? 'terra';
const weight = (p: Project) => (p.scf ?? 0) + (p.tvl ?? 0);

/** `target`: el proyecto que se está conquistando desde el Universo; su planeta es el Núcleo rival */
export function assignProjects(s: State, all: Project[], target?: { project: Project; world: World }): Place[] {
  const pool = all
    .filter(p => p.st === 'L' && p.web && !p.down && p.s !== target?.project.s)
    .sort((a, b) => weight(b) - weight(a))
    .slice(0, 70);
  // baraja con la semilla: la misma partida muestra los mismos proyectos
  let h = s.seed >>> 0 || 1;
  const picked: Project[] = [];
  while (picked.length < s.planets.length - 2 && pool.length) {
    h ^= h << 13;
    h >>>= 0;
    h ^= h >>> 17;
    h ^= h << 5;
    h >>>= 0;
    picked.push(pool.splice(h % pool.length, 1)[0]);
  }
  picked.sort((a, b) => weight(b) - weight(a));
  const order = s.planets.filter(p => !p.core).sort((a, b) => b.size - a.size || a.id - b.id);
  return s.planets.map(p => {
    if (p.core && p.owner !== 0 && target) return { name: target.project.n, ...target };
    if (p.core)
      return {
        name: p.owner === 0 ? tr('Tu Núcleo') : tr('Núcleo rival'),
        world: p.owner === 0 ? 'terra' : 'lava',
        project: null,
      };
    const project = picked[order.indexOf(p)] ?? null;
    return { name: project?.n ?? `${tr('Planeta {0}', p.id)}`, world: project ? worldOf(project) : 'terra', project };
  });
}

// Partidas guardadas en este navegador: una Guerra total y una batalla rápida. Todo el estado es de datos simples, así que
// al cargarlo la simulación sigue exactamente igual que si no se hubiera cerrado (lo comprueba test/save.test.ts).
import type { AiMemory } from './ai';
import { PLANET_NAMES } from './sim';
import type { Entity, SimState } from './types';

export interface WarSave {
  v: 1;
  at: number;
  sim: Omit<SimState, 'entities' | 'events'> & { entities: Entity[] };
  ai: Omit<AiMemory, 'raiders'> & { raiders: number[] };
  /** sector de la Frontera por el que se pelea; null = entrenamiento */
  sector: string | null;
  speed: number;
  camera: { x: number; z: number; yaw: number; pitch: number; distance: number };
  groups: [number, number[]][];
}

export function packWar(
  sim: SimState,
  ai: AiMemory,
  rest: Pick<WarSave, 'sector' | 'speed' | 'camera' | 'groups'>,
): WarSave {
  const { entities, events: _, ...s } = sim;
  return {
    v: 1,
    at: Date.now(),
    sim: { ...s, entities: [...entities.values()] },
    ai: { ...ai, raiders: [...ai.raiders] },
    ...rest,
  };
}

export function unpackWar(w: WarSave): { sim: SimState; ai: AiMemory } {
  const sim: SimState = { ...w.sim, entities: new Map(w.sim.entities.map(e => [e.id, e])), events: [] };
  // el nombre del planeta depende del idioma: se vuelve a poner por su puesto
  for (const e of sim.entities.values()) if (e.kind === 'planet') e.name = PLANET_NAMES[e.slot] ?? e.name;
  return { sim, ai: { ...w.ai, raiders: new Set(w.ai.raiders) } };
}

const WAR = 'stellar-conquer.war.v1',
  BATTLE = 'stellar-conquer.battle.v1';
function read<T extends { v: number }>(key: string): T | null {
  try {
    const w = JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
    return w?.v === 1 ? w : null;
  } catch {
    return null;
  }
}
function write(key: string, value: object | null): boolean {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
export const loadWar = () => read<WarSave>(WAR);
export const storeWar = (w: WarSave | null) => write(WAR, w);

/** batalla rápida a medias; `S` es el estado de Conquista y `T` el planeta en juego */
export interface BattleSave<S = unknown, T = unknown> {
  v: 1;
  at: number;
  state: S;
  level: string;
  target: T | null;
  onChain: boolean;
}
export const loadBattle = <S, T>() => read<BattleSave<S, T>>(BATTLE);
export const storeBattle = (b: BattleSave | null) => write(BATTLE, b);

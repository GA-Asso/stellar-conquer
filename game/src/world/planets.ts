// Tipo de mundo de cada galaxia: el nombre que se lee en la ficha. Su aspecto está en planetField.ts.

import { tr } from '../i18n';
import type { World } from '../conquest/planet';

export type BiomeKind = 'gas' | 'ice' | 'lava' | 'ocean' | 'desert' | 'rock' | 'storm';

export interface Biome {
  kind: BiomeKind;
  /** de oscuro a claro: fondo, tono medio, realce */
  palette: [string, string, string];
  /** nombre corto para la ficha y la leyenda */
  label: string;
}

/** bioma de cada galaxia del mapa; las que no estén aquí usan roca */
export const BIOMES: Record<string, Biome> = {
  nucleo: { kind: 'gas', palette: ['#6b4a12', '#d9a531', '#fff0b8'], label: tr('gigantes gaseosos') },
  wallets: { kind: 'ice', palette: ['#1d5f7a', '#8fe3f5', '#f4fdff'], label: tr('mundos helados') },
  defi: { kind: 'gas', palette: ['#2a1660', '#7d5cf0', '#d9ccff'], label: tr('gigantes violeta') },
  pagos: { kind: 'ocean', palette: ['#0b3a5c', '#2f9e5a', '#e8f2d8'], label: tr('mundos oceánicos') },
  soroban: { kind: 'lava', palette: ['#1a0d08', '#5a2a14', '#ffb347'], label: tr('mundos volcánicos') },
  frontera: { kind: 'rock', palette: ['#2a0b18', '#8a2a4e', '#ff9cc0'], label: tr('rocas en disputa') },
  rwa: { kind: 'desert', palette: ['#5a1d14', '#c8573a', '#f6c79a'], label: tr('desiertos rojos') },
  ia: { kind: 'storm', palette: ['#2e0b3d', '#b24ad6', '#ffd6ff'], label: tr('tormentas magenta') },
  juegos: { kind: 'ocean', palette: ['#173b0c', '#8fcf2e', '#f2ffcf'], label: tr('selvas') },
  comunidad: { kind: 'ice', palette: ['#4a5670', '#c3cde0', '#ffffff'], label: tr('lunas perladas') },
};
const ROCK: Biome = { kind: 'rock', palette: ['#2a2a30', '#6c6c78', '#c9cbd6'], label: tr('rocosos') };
export const biomeOf = (galaxy: string): Biome => BIOMES[galaxy] ?? ROCK;

/** mundo de Conquista que corresponde a los planetas de cada galaxia */
const BATTLE_WORLD: Record<string, World> = {
  nucleo: 'gas',
  wallets: 'ice',
  defi: 'violet',
  pagos: 'terra',
  soroban: 'lava',
  rwa: 'desert',
  ia: 'violet',
  juegos: 'terra',
  comunidad: 'metal',
};
export const worldOfGalaxy = (galaxy: string): World => BATTLE_WORLD[galaxy] ?? 'terra';

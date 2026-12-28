// Bandos del Universo: quién controla cada planeta (cada proyecto) y cómo se gana. Lógica pura, sin Three.js.
// El reparto inicial sale siempre igual y queda fijado en `chain/catalog.json`, el mismo catálogo que conoce el
// contrato Galaxy. Las conquistas se leen de la red (`syncOwners`); sin conexión se guardan solo en el navegador.
import { tr } from '../i18n';
import catalog from '../chain/catalog.json';
import before from '../chain/catalog.before.json';
import { loadWallet } from '../chain/session';
import { note, round, type Result, type WorldState } from './economy';

export const FACTIONS = [
  { id: 'nova', name: tr('Nova'), color: '#19b8ff', motto: tr('Exploran primero y abren las rutas.') },
  { id: 'pulsar', name: tr('Pulsar'), color: '#ff3b5c', motto: tr('Atacan rápido y no sueltan lo ganado.') },
  { id: 'quasar', name: tr('Quásar'), color: '#ffc23d', motto: tr('Construyen, resisten y crecen.') },
] as const;
export type FactionId = (typeof FACTIONS)[number]['id'];
export type Faction = (typeof FACTIONS)[number];
export const factionOf = (id: FactionId | null | undefined): Faction | null => FACTIONS.find(f => f.id === id) ?? null;

export type SiegeLevel = 'facil' | 'normal' | 'dificil';
/**
 * Solo los proyectos más grandes son difíciles. `size` es el radio de `starSize` (1.4–6.6), que sale de su financiación y
 * TVL: hasta unos 145 mil dólares, fácil; desde unos 280 mil, difícil.
 */
export const siegeLevel = (size: number): SiegeLevel => (size < 3.4 ? 'facil' : size < 4 ? 'normal' : 'dificil');
/** STAR por conquistar: lo mismo que paga `win` en el contrato Rewards, que además da LMN, MTL y NRG */
export const SIEGE_STAR = 10;

function hash(text: string): number {
  let h = 2166136261;
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

/**
 * Reparto inicial: cada galaxia se divide en tres territorios contiguos, uno por bando, y algo menos de la
 * mitad de sus planetas empieza libre. `dx`, `dz` es la posición respecto al centro de la galaxia.
 */
export function initialOwner(slug: string, galaxy: string, dx: number, dz: number): FactionId | null {
  if (hash(slug) < 0.45) return null;
  const turn = Math.atan2(dz, dx) / (Math.PI * 2) + 1 + hash(galaxy);
  return FACTIONS[Math.floor(turn * 3) % 3].id;
}

/**
 * Defensa y dueño inicial de cada planeta. El 27 de diciembre se bajó la defensa de la mayoría; el contrato la aplica 24 h
 * después de anunciarla. Hasta que su raíz cambie, quien juega con wallet usa la de antes: es la que Stellar comprueba.
 */
const LEVELS = ['facil', 'normal', 'dificil'] as const;
const CATALOG = new Map(
  (catalog.planets as [string, number, number][]).map(([slug, level, initial], i) => [
    slug,
    { level: LEVELS[level], before: LEVELS[Number(before.levels[i])], initial: FACTIONS[initial]?.id ?? null },
  ]),
);
let old = false;
/** qué defensa usa el contrato ahora mismo, según la raíz de su catálogo */
export function useCatalog(root: string) {
  old = root === before.root;
}
export const catalogEntry = (slug: string, onChain = !!loadWallet()) => {
  const p = CATALOG.get(slug);
  return p ? { level: old && onChain ? p.before : p.level, initial: p.initial } : null;
};
export const CATALOG_SLUGS = [...CATALOG.keys()];
export const factionIndex = (id: FactionId) => FACTIONS.findIndex(f => f.id === id);

/** el mapa compartido manda: sustituye los dueños guardados por los que dice la red */
export function syncOwners(w: Pick<WorldState, 'owners'>, chain: Iterable<[string, { faction: number }]>) {
  w.owners = {};
  for (const [slug, p] of chain) if (FACTIONS[p.faction]) w.owners[slug] = FACTIONS[p.faction].id;
}

/** dueño actual: lo que ya se conquistó manda sobre el reparto inicial */
export const ownerOf = (w: Pick<WorldState, 'owners'>, slug: string, initial: FactionId | null): FactionId | null =>
  w.owners?.[slug] ?? initial;

/** bando con el que la wallet ya juega en el contrato. Es para siempre: con otro, Stellar rechaza batallas y apuestas */
export const walletSide = (): FactionId | null => FACTIONS[loadWallet()?.faction ?? -1]?.id ?? null;

const LEAN = 'stellar-conquer.lean';
/** bando marcado en el menú por quien todavía no se ha unido a ninguno: con él se ven las partidas sueltas */
export const leaning = (): FactionId | null => {
  try {
    return factionOf(localStorage.getItem(LEAN) as FactionId)?.id ?? null;
  } catch {
    return null;
  }
};
export const lean = (id: FactionId) => {
  try {
    localStorage.setItem(LEAN, id);
  } catch {
    /* sin almacenamiento */
  }
};

export function chooseFaction(w: WorldState, id: FactionId): Result {
  if (w.faction === id) return { ok: true, msg: `${tr('Sigues con {0}', factionOf(id)!.name)}` };
  w.faction = id;
  note(w, `${tr('Te uniste a {0}', factionOf(id)!.name)}`);
  return { ok: true, msg: `${tr('Bienvenido a {0}', factionOf(id)!.name)}` };
}

/** el planeta pasa al bando del jugador y paga STAR; conquistar uno que ya es de tu bando no paga */
export function claimPlanet(
  w: WorldState,
  slug: string,
  name: string,
  initial: FactionId | null,
  /** el premio ya fue a la wallet: aquí solo cambia el dueño */ paid = false,
): Result {
  if (!w.faction) return { ok: false, msg: tr('Elige un bando antes de conquistar') };
  if (ownerOf(w, slug, initial) === w.faction) return { ok: false, msg: `${tr('{0} ya es de tu bando', name)}` };
  (w.owners ??= {})[slug] = w.faction;
  if (!paid) w.wallet.STAR = round(w.wallet.STAR + SIEGE_STAR);
  w.stats.wins++;
  const msg = `${tr('{0} es de {1}: +{2} STAR', name, factionOf(w.faction)!.name, SIEGE_STAR)}`;
  note(w, msg);
  return { ok: true, msg };
}

export type Control = Record<FactionId | 'libre', number>;
export function tally(owners: Iterable<FactionId | null>): Control {
  const out: Control = { nova: 0, pulsar: 0, quasar: 0, libre: 0 };
  for (const o of owners) out[o ?? 'libre']++;
  return out;
}

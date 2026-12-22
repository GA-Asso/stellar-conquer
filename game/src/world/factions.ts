// Bandos del Universo: quién controla cada planeta (cada proyecto) y cómo se gana. Lógica pura, sin Three.js.
// El reparto inicial es simulado y sale siempre igual; las conquistas del jugador se guardan en su partida.
import { note, round, type Result, type WorldState } from './economy';

export const FACTIONS = [
  { id: 'nova', name: 'Nova', color: '#19b8ff', motto: 'Exploran primero y abren las rutas.' },
  { id: 'pulsar', name: 'Pulsar', color: '#ff3b5c', motto: 'Atacan rápido y no sueltan lo ganado.' },
  { id: 'quasar', name: 'Quásar', color: '#ffc23d', motto: 'Construyen, resisten y crecen.' },
] as const;
export type FactionId = (typeof FACTIONS)[number]['id'];
export type Faction = (typeof FACTIONS)[number];
export const factionOf = (id: FactionId | null | undefined): Faction | null => FACTIONS.find(f => f.id === id) ?? null;

export type SiegeLevel = 'facil' | 'normal' | 'dificil';
/** los proyectos con más financiación y TVL están mejor defendidos. `size` es el radio de `starSize` (1.4–6.6) */
export const siegeLevel = (size: number): SiegeLevel => (size < 2.4 ? 'facil' : size < 3.6 ? 'normal' : 'dificil');
export const SIEGE_STAR: Record<SiegeLevel, number> = { facil: 5, normal: 10, dificil: 20 };

function hash(text: string): number {
  let h = 2166136261;
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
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

/** dueño actual: lo que se conquistó en esta partida manda sobre el reparto inicial */
export const ownerOf = (w: Pick<WorldState, 'owners'>, slug: string, initial: FactionId | null): FactionId | null => w.owners?.[slug] ?? initial;

export function chooseFaction(w: WorldState, id: FactionId): Result {
  if (w.faction === id) return { ok: true, msg: `Sigues con ${factionOf(id)!.name}` };
  w.faction = id;
  note(w, `Te uniste a ${factionOf(id)!.name}`);
  return { ok: true, msg: `Bienvenido a ${factionOf(id)!.name}` };
}

/** el planeta pasa al bando del jugador y paga STAR; conquistar uno que ya es de tu bando no paga */
export function claimPlanet(w: WorldState, slug: string, name: string, level: SiegeLevel, initial: FactionId | null): Result {
  if (!w.faction) return { ok: false, msg: 'Elige un bando antes de conquistar' };
  if (ownerOf(w, slug, initial) === w.faction) return { ok: false, msg: `${name} ya es de tu bando` };
  (w.owners ??= {})[slug] = w.faction;
  w.wallet.STAR = round(w.wallet.STAR + SIEGE_STAR[level]);
  w.stats.wins++;
  const msg = `${name} es de ${factionOf(w.faction)!.name}: +${SIEGE_STAR[level]} STAR`;
  note(w, msg);
  return { ok: true, msg };
}

export type Control = Record<FactionId | 'libre', number>;
export function tally(owners: Iterable<FactionId | null>): Control {
  const out: Control = { nova: 0, pulsar: 0, quasar: 0, libre: 0 };
  for (const o of owners) out[o ?? 'libre']++;
  return out;
}

// Perfil del piloto: nombre y bio (en este navegador; publicarlos es aparte, en `chain/profile.ts`), rango y clasificación.
// Las victorias y los planetas de la clasificación salen del contrato Galaxy; aquí solo se ordenan.
import { tr } from '../i18n';

const KEY = 'stellar-conquer.profile.v1';
export const NAME_MAX = 24,
  BIO_MAX = 160;
export interface Profile {
  name: string;
  bio: string;
  since: number;
}

/** quita saltos de línea, espacios repetidos y caracteres invisibles (sirven para falsear un nombre) y recorta */
export const clean = (text: string, max: number) =>
  [
    ...text
      .replace(/\s+/g, ' ')
      .replace(/[\p{Cc}\p{Cf}]/gu, '')
      .trim(),
  ]
    .slice(0, max)
    .join('')
    .trim();

export function loadProfile(): Profile {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Profile> | null;
    if (p)
      return {
        name: clean(String(p.name ?? ''), NAME_MAX),
        bio: clean(String(p.bio ?? ''), BIO_MAX),
        since: Number(p.since) || Date.now(),
      };
  } catch {
    /* sin almacenamiento o dañado: perfil vacío */
  }
  return { name: '', bio: '', since: Date.now() };
}
/** devuelve lo guardado, o null si el navegador no deja guardar */
export function saveProfile(name: string, bio: string): Profile | null {
  const p = { name: clean(name, NAME_MAX), bio: clean(bio, BIO_MAX), since: loadProfile().since };
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
    return p;
  } catch {
    return null;
  }
}

const RANKS: [number, string][] = [
  [0, tr('Cadete')],
  [1, tr('Piloto')],
  [3, tr('Capitán')],
  [10, tr('Comandante')],
  [25, tr('Almirante')],
  [60, tr('Leyenda')],
];
/** rangos de la Guerra total, por puntos: 1, 2 o 3 por victoria según la dificultad. Solo valen en este navegador */
const WAR_RANKS: [number, string][] = [
  [0, tr('Recluta')],
  [1, tr('Sargento')],
  [3, tr('Teniente')],
  [6, tr('Coronel')],
  [12, tr('General')],
  [24, tr('Mariscal')],
];
export interface Rank {
  name: string;
  next: { name: string; left: number; k: number } | null;
}
/** rango por victorias en Stellar y cuánto falta para el siguiente */
export const rankOf = (wins: number): Rank => climb(RANKS, wins);
export const warRankOf = (points: number): Rank => climb(WAR_RANKS, points);
function climb(ranks: [number, string][], wins: number): Rank {
  let i = 0;
  while (i + 1 < ranks.length && wins >= ranks[i + 1][0]) i++;
  const [from, name] = ranks[i],
    up = ranks[i + 1];
  return { name, next: up ? { name: up[1], left: up[0] - wins, k: (wins - from) / (up[0] - from) } : null };
}

export interface Row {
  id: string;
  faction: number;
  wins: number;
  planets: number;
  place: number;
}
/** ordena por victorias y luego por planetas; quienes empatan en las dos cosas comparten puesto */
export function standings(
  pilots: Map<string, { faction: number; wins: number }>,
  owners: Iterable<{ player: string }>,
): Row[] {
  const held = new Map<string, number>();
  for (const { player } of owners) held.set(player, (held.get(player) ?? 0) + 1);
  const rows = [...pilots]
    .map(([id, p]) => ({ id, ...p, planets: held.get(id) ?? 0, place: 0 }))
    .sort((a, b) => b.wins - a.wins || b.planets - a.planets || (a.id < b.id ? -1 : 1));
  rows.forEach((r, i) => {
    const up = rows[i - 1];
    r.place = up && up.wins === r.wins && up.planets === r.planets ? up.place : i + 1;
  });
  return rows;
}

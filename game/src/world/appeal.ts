// Qué tan buen destino es un planeta para «Siguiente objetivo»: se prefieren proyectos conocidos y con algo que contar.
import type { RavenProject } from './atlas';
import type { SiegeLevel } from './factions';
import { MISSIONS } from './missions';

/** los de las misiones están escogidos a mano, uno por uno */
const CHOSEN = new Set(MISSIONS.filter(m => m.chapter === 'conquista').flatMap(m => m.stops.map(s => s.slug)));
const HARD: Record<SiegeLevel, number> = { facil: 0, normal: 1.2, dificil: 3.5 };
/** lo que pierde un planeta ya visitado, para no ir y volver entre los mismos */
export const REVISIT = 5;

/** herramientas para programadores: interesan menos a quien llega por primera vez */
const WORKSHOP = new Set(['nucleo', 'soroban']);
/** lo que baja una galaxia por cada planeta que ya se visitó en ella: así se conoce el mapa entero */
export const familiar = (galaxy: string, visits: number) =>
  Math.min(3, visits * 0.8) + (WORKSHOP.has(galaxy) ? 1.5 : 0);

export function appeal(
  p: Pick<RavenProject, 's' | 'scf' | 'tvl' | 'web' | 'd' | 'down' | 'gone'>,
  level: SiegeLevel,
  far: number,
): number {
  return (
    (CHOSEN.has(p.s) ? 3 : 0) +
    // de 0 a unos 2,5 puntos: financiación del SCF o dinero depositado, en escala logarítmica
    Math.min(2.5, Math.log10(1 + (p.scf ?? 0) / 10_000 + (p.tvl ?? 0) / 40_000)) +
    (p.web ? 1 : -2) +
    ((p.d?.length ?? 0) > 60 ? 0.5 : 0) -
    (p.down || p.gone ? 6 : 0) -
    HARD[level] -
    // lo cercano pesa un poco; `familiar` es lo que de verdad reparte los viajes entre galaxias
    far / 900
  );
}

// Mirar hacia adelante en una batalla: se copia el estado y se juega con las mismas reglas hasta que llegan las flotas.
// Sirve para avisar y para las cámaras; no cambia la partida. Cuenta lo que ya vuela, no lo que el rival hará después.
import { apply, attackPower, defensePower, step, total, type Fleet, type Planet, type Side, type State } from './sim';

const copy = (s: State): State => ({
  ...s,
  planets: s.planets.map(p => ({ ...p })),
  fleets: s.fleets.map(f => ({ ...f })),
  energy: [...s.energy],
  events: [],
  log: [],
});

export interface Fall {
  planet: number;
  side: Side;
  from: Planet['owner'];
  tick: number;
}
/** planetas que van a cambiar de dueño hasta el tick `until` con las flotas que ya están en el aire */
export function falls(s: State, until: number): Fall[] {
  const sim = copy(s),
    out: Fall[] = [];
  while (sim.tick < until && sim.winner === null) {
    step(sim);
    for (const e of sim.events)
      if (e.kind === 'captured') out.push({ planet: e.planet, side: e.side, from: e.previous, tick: sim.tick });
  }
  return out;
}

export interface Outlook {
  won: boolean;
  /** naves que quedarían en el planeta si se toma */
  left: number;
  /** cazas que faltan si no se toma */
  short: number;
}
/** qué pasaría al mandar ahora naves desde `from` hasta `to`; null si ninguna orden vale */
export function outlook(s: State, side: Side, from: number[], to: number, percent: 50 | 100): Outlook | null {
  const sim = copy(s);
  const sent = from.filter(f => apply(sim, side, { kind: 'send', from: f, to, percent }));
  if (!sent.length) return null;
  const p = sim.planets[to],
    last = Math.max(...sim.fleets.filter(f => f.side === side && f.to === to).map(f => f.arrive));
  while (sim.tick < last - 1 && sim.winner === null) step(sim);
  // justo antes de la última llegada: lo que falta es la defensa que queda en pie menos lo que aterriza
  const landing = sim.fleets.filter((f: Fleet) => f.side === side && f.to === to && f.arrive === last),
    shielded = p.building === 'shield',
    lack = defensePower(p) - landing.reduce((n, f) => n + attackPower(f, shielded), 0);
  if (sim.winner === null) step(sim);
  const won = p.owner === side;
  return {
    won,
    left: won ? total(p) : 0,
    short: won ? 0 : Math.max(1, Math.ceil((lack + 1) / (shielded ? 5 : 10))),
  };
}

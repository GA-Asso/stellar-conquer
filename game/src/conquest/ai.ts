// Rival de Conquista. Lee el mismo estado que el jugador y responde con los mismos comandos: no hace trampa.
import {
  apply,
  attackPower,
  canAfford,
  capOf,
  defensePower,
  travelTicks,
  type Command,
  type Planet,
  type Side,
  type State,
} from './sim';

export type Level = 'facil' | 'normal' | 'dificil';
/** `every`: ticks entre decisiones · `margin`: ventaja que exige para atacar (%) · `spend`: si usa energía */
const LEVELS: Record<Level, { every: number; margin: number; spend: boolean; wait: number }> = {
  facil: { every: 70, margin: 170, spend: false, wait: 150 },
  normal: { every: 35, margin: 135, spend: true, wait: 60 },
  dificil: { every: 14, margin: 115, spend: true, wait: 0 },
};

const incoming = (s: State, p: Planet, side: Side) =>
  s.fleets.reduce((n, f) => n + (f.to === p.id && f.side === side ? attackPower(f, false) : 0), 0);

export function think(s: State, side: Side, level: Level) {
  const cfg = LEVELS[level];
  if (s.tick < cfg.wait || s.tick % cfg.every !== 0) return;
  const rival: Side = side === 0 ? 1 : 0;
  const mine = s.planets.filter(p => p.owner === side);

  if (cfg.spend) {
    const upgrade = spend(s, side, mine);
    if (upgrade) apply(s, side, upgrade);
  }

  let best: { cmd: Command; score: number } | null = null;
  for (const from of mine) {
    const threat = incoming(s, from, rival);
    const strength = { fighters: from.fighters, bombers: from.bombers, flagships: from.flagships };
    if (threat > 0 && threat >= defensePower(from)) continue; // se queda a defender
    for (const to of s.planets) {
      if (to === from) continue;
      const ticks = travelTicks(from, to);
      if (to.owner === side) {
        // refuerza al vecino amenazado, o vacía un planeta lleno hacia el frente
        const need = incoming(s, to, rival) - defensePower(to) - incoming(s, to, side);
        if (need > 0 && from.fighters > 8)
          best = pick(best, { kind: 'send', from: from.id, to: to.id, percent: 50 }, 900 - ticks);
        continue;
      }
      const growth = to.owner === rival ? Math.floor(ticks / 14) * 10 : 0;
      const need = defensePower(to) + growth - incoming(s, to, side);
      if (need <= 0) continue;
      const shielded = to.building === 'shield';
      const half = { ...strength, fighters: Math.floor((strength.fighters + 1) / 2) };
      const percent = attackPower(half, shielded) * 100 >= need * cfg.margin ? 50 : 100;
      const power = attackPower(percent === 50 ? half : strength, shielded);
      if (power * 100 < need * cfg.margin) continue;
      // nunca deja su núcleo sin guardia, salvo que el golpe gane la partida
      if (from.core && !to.core && percent === 100) continue;
      const value =
        to.size * 60 + (to.owner === rival ? 80 : 0) + (to.core ? 400 : 0) + (to.trait === 'crystal' ? 90 : 0);
      best = pick(
        best,
        { kind: 'send', from: from.id, to: to.id, percent },
        value * 4 - ticks * 4 - Math.floor(need / 4),
      );
    }
    if (from.fighters >= capOf(from)) {
      // sin ataque claro: junta fuerzas en el planeta propio más cercano al núcleo rival
      const goal = s.planets.find(p => p.core && p.owner === rival);
      if (goal) {
        const front = mine.reduce((a, b) => (travelTicks(b, goal) < travelTicks(a, goal) ? b : a));
        if (front !== from) best = pick(best, { kind: 'send', from: from.id, to: front.id, percent: 50 }, 1);
      }
    }
  }
  if (best) apply(s, side, best.cmd);
}

function pick(best: { cmd: Command; score: number } | null, cmd: Command, score: number) {
  return !best || score > best.score ? { cmd, score } : best;
}

function spend(s: State, side: Side, mine: Planet[]): Command | null {
  const count = (b: string) => mine.filter(p => p.building === b).length;
  const free = mine.filter(p => !p.building).sort((a, b) => b.size - a.size || a.id - b.id);
  const mines = count('mine'),
    yards = count('yard');
  if (free.length) {
    if (mines <= yards && canAfford(s, side, 'mine'))
      return { kind: 'build', planet: free[free.length - 1].id, building: 'mine' };
    if (mines > yards && canAfford(s, side, 'yard')) return { kind: 'build', planet: free[0].id, building: 'yard' };
    if (mines + yards < 4) return null; // ahorra para el siguiente edificio
  }
  const strongest = mine.reduce((a, b) => (b.fighters > a.fighters ? b : a), mine[0]);
  if (!strongest) return null;
  if (s.planets.some(p => p.owner !== side && p.building === 'shield') && canAfford(s, side, 'bomber'))
    return { kind: 'train', planet: strongest.id, unit: 'bomber' };
  if (canAfford(s, side, 'flagship')) return { kind: 'train', planet: strongest.id, unit: 'flagship' };
  return null;
}

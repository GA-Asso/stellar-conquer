import { describe, expect, it } from 'vitest';
import { think, type Level } from '../src/conquest/ai';
import { MAPS } from '../src/conquest/maps';
import { createState, MAP, mapOf, MAX_TICKS, step, travelTicks, type State } from '../src/conquest/sim';

function match(seed: number, map: number, a: Level, b: Level): State {
  const s = createState(seed, map);
  while (s.winner === null) {
    think(s, 0, a);
    think(s, 1, b);
    step(s);
  }
  return s;
}

describe('mapas', () => {
  it('son simétricos, caben en el campo y dejan sitio entre planetas', () => {
    for (let map = 0; map < MAPS; map++)
      for (let seed = 1; seed < 80; seed++) {
        const { planets } = createState(seed, map);
        expect(planets.length, `mapa ${map}`).toBeLessThanOrEqual(14); // sitio reservado en el contrato
        for (const p of planets) {
          expect(Math.abs(p.x) <= MAP.x && Math.abs(p.z) <= MAP.z).toBe(true);
          expect(
            planets.some(
              q =>
                q.x === 0 - p.x &&
                q.z === 0 - p.z &&
                q.size === p.size &&
                q.fighters === p.fighters &&
                q.trait === p.trait,
            ),
            `mapa ${map}`,
          ).toBe(true);
          for (const q of planets)
            if (p.id < q.id)
              expect(Math.hypot(p.x - q.x, p.z - q.z), `mapa ${map}: ${p.id} y ${q.id}`).toBeGreaterThan(18);
        }
      }
  });

  it('todos salen con la misma frecuencia', () => {
    const n = Array(MAPS).fill(0);
    for (let i = 0; i < 6000; i++) n[mapOf((i * 2654435761) >>> 0)]++;
    for (const x of n) expect(x).toBeGreaterThan(850);
  });

  it('el nivel difícil gana al fácil en todos, juegue en el lado que juegue', () => {
    for (let map = 0; map < MAPS; map++) {
      let left = 0,
        right = 0;
      for (let seed = 1; seed <= 12; seed++) {
        if (match(seed, map, 'dificil', 'facil').winner === 0) left++;
        if (match(seed, map, 'facil', 'dificil').winner === 1) right++;
      }
      expect(Math.min(left, right), `mapa ${map}`).toBeGreaterThan(9);
    }
  });

  it('las partidas igualadas no se eternizan', () => {
    for (let map = 0; map < MAPS; map++) {
      let late = 0;
      for (let seed = 1; seed <= 30; seed++) if (match(seed * 7919, map, 'normal', 'normal').tick >= MAX_TICKS) late++;
      expect(late, `mapa ${map}`).toBeLessThan(4);
    }
  });

  it('los portales se cruzan en poco más de un segundo', () => {
    const { planets } = createState(3, 4),
      [a, b] = planets.filter(p => p.trait === 'gate');
    expect(travelTicks(a, b)).toBe(12);
    expect(travelTicks(planets[0], planets[1])).toBeGreaterThan(100);
  });
});

import { describe, expect, it } from 'vitest';
import { think } from '../src/conquest/ai';
import {
  apply,
  attackPower,
  COST,
  createState,
  ENERGY,
  fingerprint,
  isqrt,
  MAX_ORDERS,
  MAX_TICKS,
  NEUTRAL,
  replay,
  step,
  total,
  travelTicks,
  type State,
} from '../src/conquest/sim';

const run = (s: State, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s);
};
function match(seed: number, a: 'facil' | 'normal' | 'dificil', b: 'facil' | 'normal' | 'dificil') {
  const s = createState(seed);
  while (s.winner === null) {
    think(s, 0, a);
    think(s, 1, b);
    step(s);
  }
  return s;
}

describe('conquista', () => {
  it('la raíz entera es exacta', () => {
    for (let n = 0; n < 3000; n++) {
      const r = isqrt(n);
      expect(r * r <= n && (r + 1) ** 2 > n).toBe(true);
    }
  });

  it('el mapa es simétrico y deja sitio entre planetas', () => {
    for (let seed = 1; seed < 200; seed++) {
      const { planets } = createState(seed);
      expect(planets).toHaveLength(11);
      for (const p of planets) {
        expect(
          planets.some(q => q.x === -p.x + 0 && q.z === -p.z + 0 && q.size === p.size && q.fighters === p.fighters) ||
            p.id === 2,
        ).toBe(true);
        for (const q of planets) if (p.id < q.id) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(19);
      }
    }
  });

  it('mandar una flota conquista un planeta débil y conserva los supervivientes', () => {
    const s = createState(7),
      t = s.planets[3];
    t.fighters = 4;
    expect(apply(s, 0, { kind: 'send', from: 0, to: 3, percent: 100 })).toBe(true);
    run(s, travelTicks(s.planets[0], t));
    expect(t.owner).toBe(0);
    expect(t.fighters).toBe(16);
  });

  it('el escudo parte a la mitad la fuerza de los cazas, pero no la del bombardero', () => {
    expect(attackPower({ fighters: 10, bombers: 0, flagships: 0 }, true)).toBe(50);
    expect(attackPower({ fighters: 0, bombers: 3, flagships: 0 }, true)).toBe(
      attackPower({ fighters: 0, bombers: 3, flagships: 0 }, false),
    );
  });

  it('rechaza comandos inválidos sin cambiar el estado', () => {
    const s = createState(3),
      before = fingerprint(s);
    expect(apply(s, 0, { kind: 'send', from: 1, to: 0, percent: 50 })).toBe(false);
    expect(apply(s, 0, { kind: 'send', from: 0, to: 99, percent: 50 })).toBe(false);
    expect(apply(s, 0, { kind: 'build', planet: 2, building: 'mine' })).toBe(false);
    expect(apply(s, 0, { kind: 'train', planet: 0, unit: 'flagship' })).toBe(false);
    expect(fingerprint(s)).toBe(before);
    expect(s.log).toHaveLength(0);
  });

  it('construir cobra energía y la mina la multiplica', () => {
    const s = createState(3);
    apply(s, 0, { kind: 'build', planet: 0, building: 'mine' });
    expect(s.energy[0]).toBe((40 - COST.mine) * ENERGY);
    run(s, 100);
    expect(s.energy[0]).toBe(1200);
    expect(s.energy[1]).toBe(40 * ENERGY + 200);
  });

  it('repetir la semilla y los comandos da exactamente el mismo resultado', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = match(seed, 'normal', 'dificil');
      const r = replay(seed, s.log, s.tick);
      expect(fingerprint(r)).toBe(fingerprint(s));
      expect(r.winner).toBe(s.winner);
    }
  });

  it('las partidas terminan a tiempo y el nivel difícil gana al fácil', () => {
    let hard = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = match(seed, 'facil', 'dificil');
      expect(s.tick).toBeLessThanOrEqual(MAX_TICKS);
      expect(s.planets.every(p => total(p) >= 0)).toBe(true);
      if (s.winner === 1) hard++;
    }
    expect(hard).toBeGreaterThan(25);
  });

  it('un empate por tiempo no da ganador', () => {
    const s = createState(5);
    run(s, MAX_TICKS);
    expect(s.winner).toBe(NEUTRAL);
  });
});

it('nadie da más órdenes de las que admite el contrato', () => {
  const s = createState(7);
  let sent = 0;
  for (let i = 0; i < 2000 && s.winner === null; i++) {
    s.planets[0].fighters = 5;
    s.energy[0] = 1e6;
    if (apply(s, 0, { kind: 'train', planet: 0, unit: 'bomber' })) sent++;
  }
  expect(sent).toBe(MAX_ORDERS);
});

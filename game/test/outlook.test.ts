import { expect, test } from 'vitest';
import { think } from '../src/conquest/ai';
import { falls, outlook } from '../src/conquest/outlook';
import { apply, createState, fingerprint, step, total } from '../src/conquest/sim';

test('el pronóstico acierta: es lo que pasa si nadie hace nada más', () => {
  let won = 0,
    lost = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const s = createState(seed, seed % 6);
    for (let i = 0; i < 100 + seed * 9 && s.winner === null; i++) {
      think(s, 0, 'dificil');
      think(s, 1, 'normal');
      step(s);
    }
    if (s.winner !== null) continue;
    const from = s.planets.filter(p => p.owner === 0 && p.fighters > 1).slice(0, 3),
      rest = s.planets.filter(p => p.owner !== 0).sort((a, b) => total(a) - total(b)),
      to = seed % 3 ? rest[0] : rest[rest.length - 1];
    if (!from.length || !to) continue;
    const before = fingerprint(s),
      seen = outlook(
        s,
        0,
        from.map(p => p.id),
        to.id,
        100,
      );
    expect(fingerprint(s)).toBe(before); // mirar no cambia la partida
    if (!seen) continue;
    for (const p of from) apply(s, 0, { kind: 'send', from: p.id, to: to.id, percent: 100 });
    const last = Math.max(...s.fleets.filter(f => f.side === 0 && f.to === to.id).map(f => f.arrive));
    while (s.tick < last && s.winner === null) step(s);
    expect(to.owner === 0).toBe(seen.won);
    if (seen.won) {
      won++;
      expect(total(to)).toBe(seen.left);
    } else {
      lost++;
      expect(seen.short).toBeGreaterThan(0);
    }
  }
  expect(won).toBeGreaterThan(5);
  expect(lost).toBeGreaterThan(5);
});

test('las naves que faltan bastan para tomar un planeta neutral', () => {
  const s = createState(43, 1),
    to = s.planets.filter(p => p.owner === -1).sort((a, b) => b.fighters - a.fighters)[0];
  s.planets[0].fighters = 5;
  const first = outlook(s, 0, [0], to.id, 100)!;
  expect(first.won).toBe(false);
  s.planets[0].fighters += first.short - 1;
  expect(outlook(s, 0, [0], to.id, 100)!.won).toBe(false);
  s.planets[0].fighters += 1;
  expect(outlook(s, 0, [0], to.id, 100)!.won).toBe(true);
});

test('avisa de un planeta propio que va a caer, y deja de avisar si se refuerza', () => {
  const s = createState(7, 2);
  const mine = s.planets[2];
  Object.assign(mine, { owner: 0, fighters: 4 });
  s.planets[1].fighters = 40;
  expect(apply(s, 1, { kind: 'send', from: 1, to: mine.id, percent: 100 })).toBe(true);
  const until = s.fleets[0].arrive;
  expect(falls(s, until)).toEqual([{ planet: mine.id, side: 1, from: 0, tick: until }]);
  mine.fighters = 60;
  expect(falls(s, until)).toEqual([]);
});

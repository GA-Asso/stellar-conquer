import { expect, test } from 'vitest';
import { drippedTo, iceFor, pairUp, prizeFor } from '../src/world/tides';
import { verdict } from '../src/surface/reflector';

test('el ICE sigue la fórmula de Aquarius: de 1 a 10 veces en tres años', () => {
  expect([0, 12, 24, 36, 60].map(iceFor)).toEqual([1, 4, 7, 10, 10]); expect(iceFor(-3)).toBe(1); expect(iceFor(6)).toBeCloseTo(2.5);
});

test('un mercado cobra según sus votos, con mínimo y tope', () => {
  expect([0, 0.4, 0.5, 6, 10, 20].map(prizeFor)).toEqual([0, 0, 0.5, 6, 10, 10]);
});

test('los premios dejan de caer cuando se acaban los programados', () => {
  const d = { earned: 2, rate: 0.5, at: 1000, ends: 5000 };
  expect([1000, 3000, 5000, 90000].map(t => drippedTo(d, t))).toEqual([2, 3, 4, 4]);
  // un pool cuyos premios ya habían terminado al leerlo no suma ni resta
  expect(drippedTo({ ...d, ends: 0 }, 9000)).toBe(2);
});

test('se aportan las dos monedas en la proporción del pool, sin pasarse de ninguna', () => {
  const pool = { xlm: 100, aqua: 40_000 };
  expect(pairUp(1000, 4000, pool)).toEqual({ xlm: 10, aqua: 4000 }); expect(pairUp(5, 4000, pool)).toEqual({ xlm: 5, aqua: 2000 });
  expect(pairUp(5, 4000, { xlm: 0, aqua: 0 })).toEqual({ xlm: 0, aqua: 0 });
});

test('en Reflector manda el precio que firma más de la mitad de los siete nodos', () => {
  expect([0, 1, 2, 3, 4, 7].map(verdict)).toEqual(['true', 'true', 'true', 'true', 'false', 'false']);
});

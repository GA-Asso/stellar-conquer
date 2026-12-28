import { expect, it } from 'vitest';
import { BIO_MAX, clean, NAME_MAX, rankOf, standings, warRankOf } from '../src/world/profile';

it('limpia y recorta el nombre y la bio', () => {
  expect(clean('  Ana \n  María ', NAME_MAX)).toBe('Ana María');
  expect(clean('A\u202Ena\u200B\0', NAME_MAX)).toBe('Ana');
  // lo más largo que deja escribir el juego cabe en el contrato, que cuenta bytes
  expect(new TextEncoder().encode(clean('🚀'.repeat(300), NAME_MAX)).length).toBeLessThanOrEqual(96);
  expect(new TextEncoder().encode(clean('🚀'.repeat(300), BIO_MAX)).length).toBeLessThanOrEqual(640);
  expect([...clean('🚀'.repeat(300), BIO_MAX)]).toHaveLength(BIO_MAX);
});

it('sube de rango con las victorias', () => {
  expect(rankOf(0).next).toMatchObject({ left: 1, k: 0 });
  expect(rankOf(2).next).toMatchObject({ left: 1, k: 0.5 });
  expect(rankOf(60).next).toBeNull();
});

it('clasifica por victorias, luego por planetas, y los empates comparten puesto', () => {
  const pilots = new Map([
    ['A', { faction: 0, wins: 2 }],
    ['B', { faction: 1, wins: 5 }],
    ['C', { faction: 2, wins: 2 }],
    ['D', { faction: 0, wins: 2 }],
  ]);
  const rows = standings(pilots, [{ player: 'A' }, { player: 'C' }, { player: 'C' }, { player: 'D' }]);
  expect(rows.map(r => [r.id, r.place, r.planets])).toEqual([
    ['B', 1, 0],
    ['C', 2, 2],
    ['A', 3, 1],
    ['D', 3, 1],
  ]);
});

it('el rango de la Guerra total sube por puntos y tiene final', () => {
  expect(warRankOf(0).next).toMatchObject({ left: 1, k: 0 });
  expect(warRankOf(4).next).toMatchObject({ left: 2 });
  expect(warRankOf(24).next).toBeNull();
});

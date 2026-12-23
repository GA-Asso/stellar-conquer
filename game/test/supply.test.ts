import { expect, test } from 'vitest';
import { split } from '../src/chain/supply';

test('lo que no guarda el proyecto es de los jugadores, y el reparto suma el total', () => {
  const s = split('STAR', 1000, { treasury: 600, conquest: 300, rewards: 50, anchor: 30, pool: 15 }, 15);
  expect(s.held.players).toBe(5);
  expect(Object.values(s.held).reduce((a, b) => a + b, 0)).toBe(s.total);
  // dos lecturas a destiempo no pueden dar un saldo negativo
  expect(split('STAR', 100, { treasury: 90, conquest: 0, rewards: 0, anchor: 0, pool: 11 }, 1).held.players).toBe(0);
});

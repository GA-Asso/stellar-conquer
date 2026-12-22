import { expect, test } from 'vitest';
import { payout } from '../src/world/payout';

// los mismos casos que contracts/duel/src/test.rs
test('el reparto coincide con el del contrato', () => {
  const p = { stake: 100, backed: 50, against: 90 };
  expect(payout(p, { win: 100, lose: 0 }, true)).toBeCloseTo(158.8);
  expect(payout(p, { win: 50, lose: 0 }, true)).toBeCloseTo(79.4);
  expect(payout(p, { win: 0, lose: 90 }, true)).toBe(0);
  expect(payout({ stake: 10, backed: 0, against: 5 }, { win: 0, lose: 5 }, false)).toBeCloseTo(14.8);
});
test('sin nadie en contra se devuelve todo', () => {
  expect(payout({ stake: 10, backed: 4, against: 0 }, { win: 4, lose: 0 }, false)).toBe(4);
});

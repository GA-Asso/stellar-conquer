import { expect, test } from 'vitest';
import { canPlayOnChain, sessionReady, type Wallet } from '../src/chain/session';

const HOUR = 3_600_000;
const wallet = (hours: number, funded = true): Wallet => ({
  id: 'C',
  credential: 'x',
  funded,
  session: { rule: 1, secret: 's', until: 1, ends: Date.now() + hours * HOUR },
});

test('la sesión solo vale si cubre una batalla entera', () => {
  expect(sessionReady(wallet(24))).toBe(true);
  expect(sessionReady(wallet(1))).toBe(false); // una batalla puede enviarse hasta una hora después
  expect(sessionReady(wallet(-1))).toBe(false);
});
test('sin wallet, sin fondos o sin sesión se juega como práctica', () => {
  expect(canPlayOnChain(null)).toBe(false);
  expect(canPlayOnChain(wallet(24, false))).toBe(false);
  expect(canPlayOnChain({ id: 'C', credential: 'x', funded: true })).toBe(false);
  expect(canPlayOnChain(wallet(24))).toBe(true);
});

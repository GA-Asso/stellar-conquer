import { expect, test } from 'vitest';
import { CHAINS } from '../src/chain/cctp';
import deployment from '../src/chain/deployment.testnet.json';
import { movesOf, type RawEvent } from '../src/chain/history';
import { GAS_FAUCETS } from '../src/world/bridgePanel';
import { changeIn, ticksOf, windowOf } from '../src/world/poolChart';

const DAY = 86_400_000,
  now = 100 * DAY,
  move = (t: number, price: number) => ({ t, price, depth: 1000, volume: 1, hash: String(t) });

test('los dos eventos de un cambio forman un solo movimiento, con el precio en XLM', () => {
  // el primer cambio real del mercado de STAR (d68c1d30…): 50 XLM por 48,6377051 STAR
  const star = deployment.dex.pairs.STAR,
    e = (kind: RawEvent['kind'], hash: string, value: Record<string, bigint>): RawEvent => ({
      pool: star,
      kind,
      t: 1,
      hash,
      value,
    });
  const h = movesOf([
    e('sync', 'a', { new_reserve_0: 20_000_000_000n, new_reserve_1: 20_000_000_000n }),
    e('sync', 'b', { new_reserve_0: 19_513_622_949n, new_reserve_1: 20_500_000_000n }),
    e('swap', 'b', { amount_0_in: 0n, amount_0_out: 486_377_051n, amount_1_in: 500_000_000n, amount_1_out: 0n }),
  ]).STAR!;
  expect(h).toHaveLength(2);
  expect(h[0]).toMatchObject({ price: 1, depth: 2000, volume: 0 });
  expect(h[1]).toMatchObject({ depth: 2050, volume: 50 });
  expect(h[1].price).toBeCloseTo(2050 / 1951.3622949);
});
test('un evento de otro contrato no entra', () => {
  expect(movesOf([{ pool: 'C', kind: 'sync', t: 1, hash: 'x', value: {} }])).toEqual({});
});

test('la ventana arranca con el precio que ya había y llega hasta ahora', () => {
  const all = [move(now - 3 * DAY, 1), move(now - DAY / 2, 2)];
  expect(windowOf(all, 'price', 1, now)).toEqual([
    { t: now - DAY, v: 1 },
    { t: now - DAY / 2, v: 2 },
    { t: now, v: 2 },
  ]);
  expect(windowOf(all, 'price', 7, now)[0]).toEqual({ t: now - 3 * DAY, v: 1 });
  expect(changeIn(windowOf(all, 'price', 1, now))).toBe(1);
  expect(windowOf([], 'price', 7, now)).toEqual([]);
});
test('las marcas del eje son redondas y caben en el rango', () => {
  for (const [lo, hi] of [
    [0.96, 1.04],
    [0.09, 0.13],
    [1_940_000, 1_950_000],
    [0, 7],
  ]) {
    const t = ticksOf(lo, hi);
    expect(t.length).toBeGreaterThanOrEqual(2);
    expect(t.length).toBeLessThanOrEqual(5);
    expect(Math.min(...t)).toBeGreaterThanOrEqual(lo - 1e-9);
    expect(Math.max(...t)).toBeLessThanOrEqual(hi + 1e-9);
  }
});
test('cada red que cobra en otra moneda dice dónde pedirla', () => {
  for (const c of CHAINS) expect(!!GAS_FAUCETS[c.id], c.name).toBe(c.gas !== 'USDC');
});

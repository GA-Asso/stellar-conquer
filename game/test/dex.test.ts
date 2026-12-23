import { expect, test } from 'vitest';
import { poolOf, TOKEN } from '../src/chain/dex';
import { ASSETS, bestRoute, hopOut } from '../src/world/economy';

const e7 = (n: number) => BigInt(n) * 10_000_000n;

test('las reservas se leen en el orden en que las guarda Soroswap', () => {
  // las cantidades con las que se abrieron los mercados en testnet, en el orden que devolvió cada contrato
  expect(poolOf('LMN', [e7(15_000), e7(1_500)])).toEqual({ a: 'LMN', b: 'XLM', ra: 15_000, rb: 1_500 });
  expect(poolOf('NRG', [e7(6_000), e7(1_500)])).toEqual({ a: 'NRG', b: 'XLM', ra: 6_000, rb: 1_500 });
  expect(poolOf('MTL', [e7(1_500), e7(10_000)])).toEqual({ a: 'MTL', b: 'XLM', ra: 10_000, rb: 1_500 });
});

test('cada moneda tiene su contrato y la ruta entre dos de ellas pasa por XLM', () => {
  expect(ASSETS.every(a => /^C[A-Z2-7]{55}$/.test(TOKEN[a]))).toBe(true);
  expect(new Set(Object.values(TOKEN)).size).toBe(ASSETS.length);
  const pools = [poolOf('LMN', [e7(15_000), e7(1_500)]), poolOf('MTL', [e7(1_500), e7(10_000)])];
  const wallet = { XLM: 0, USDC: 0, STAR: 0, LMN: 100, MTL: 0, NRG: 0 };
  const r = bestRoute({ wallet, pools }, 'LMN', 'MTL', 100)!;
  expect(r.path).toEqual(['LMN', 'XLM', 'MTL']);
  expect(r.out).toBeCloseTo(hopOut(pools[1], 'XLM', hopOut(pools[0], 'LMN', 100)));
});

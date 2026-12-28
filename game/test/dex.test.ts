import { expect, test } from 'vitest';
import { poolOf, TOKEN } from '../src/chain/dex';
import { astray } from '../src/chain/anchor';
import { TRADE_TOKEN, type RoadCoin } from '../src/chain/trade';
import { tip } from '../src/surface/soroswap';
import { BLEND_COINS, digits, type BlendCoin } from '../src/world/blendCoins';
import { ASSETS, bestRoute, hopOut, routes, type Market, type Pool } from '../src/world/economy';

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

test('STAR contra USDC: se usa el mercado directo si da más, y el que corrige precios no lo confunde con el de XLM', () => {
  // 4.078 STAR y 1.560 USDC, como se abrió el 27 dic 2026: el USDC de Circle va antes por dirección
  const direct = poolOf('STAR', [e7(4_078), e7(1_560)], 'USDC'),
    pools = [poolOf('STAR', [e7(2_000), e7(2_000)]), direct];
  expect(direct).toEqual({ a: 'STAR', b: 'USDC', ra: 4_078, rb: 1_560 });
  expect(
    bestRoute({ wallet: { XLM: 0, USDC: 0, STAR: 10, LMN: 0, MTL: 0, NRG: 0 }, pools }, 'STAR', 'USDC', 10)!.path,
  ).toEqual(['STAR', 'USDC']);
  expect(astray(pools)).toEqual([]);
  expect(astray([poolOf('STAR', [e7(2_000), e7(2_200)])])).toEqual(['STAR']);
});

test('los activos de Blend se cambian entre sí por el mejor camino', () => {
  expect(new Set(BLEND_COINS.map(c => TRADE_TOKEN[c])).size).toBe(BLEND_COINS.length);
  // un solo USDC en todo el juego: el de Circle
  expect(TRADE_TOKEN.USDC).toBe(TOKEN.USDC);
  const m: Market<BlendCoin> = {
    wallet: { XLM: 0, USDC: 0, CETES: 0, TESOURO: 0 },
    pools: [
      { a: 'USDC', b: 'XLM', ra: 794_155, rb: 2_085_672 },
      { a: 'CETES', b: 'USDC', ra: 22_059, rb: 1_576 },
    ],
  };
  expect(bestRoute(m, 'XLM', 'CETES', 10)!.path).toEqual(['XLM', 'USDC', 'CETES']);
  expect(bestRoute(m, 'XLM', 'TESOURO', 10)).toBeNull();
  expect([digits(5e-6), digits(3e-11), digits(0)]).toEqual([6, 11, 4]);
});

test('la mesa de rutas compara todos los caminos y pone primero el que más entrega', () => {
  // el directo es caro porque tiene poca reserva: gana el rodeo por STAR
  const pools: Pool<RoadCoin>[] = [
      { a: 'USDC', b: 'XLM', ra: 40, rb: 100 },
      { a: 'STAR', b: 'XLM', ra: 1e6, rb: 1e6 },
      { a: 'STAR', b: 'USDC', ra: 1e6, rb: 4e5 },
    ],
    all = routes({ pools }, 'XLM', 'USDC', 100);
  expect(all.map(r => r.path.join())).toEqual(['XLM,STAR,USDC', 'XLM,USDC']);
  expect(all[0].out).toBeGreaterThan(all[1].out);
  expect(routes({ pools }, 'XLM', 'CETES', 100)).toEqual([]);
});

test('en el pool que se inclina, cuanto más grande el cambio, peor el precio', () => {
  const p: Pool<RoadCoin> = { a: 'USDC', b: 'XLM', ra: 400, rb: 1000 },
    [small, half, all] = [0.01, 0.5, 1].map(x => tip(p, 'XLM', x));
  expect(small.worse).toBeLessThan(0.02);
  expect(half.worse).toBeGreaterThan(small.worse);
  expect(all.worse).toBeGreaterThan(half.worse);
  expect(all.get).toBeLessThan(200);
  expect(all.left).toBeCloseTo(0.5, 2);
});

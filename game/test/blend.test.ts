import { SorobanDataBuilder, type rpc } from '@stellar/stellar-sdk';
import { expect, it } from 'vitest';
import { worth } from '../src/chain/blend';
import { widen } from '../src/chain/net';

it('un depósito de Blend vale sus fichas por el precio de cada una', () => {
  // datos de un depósito real de 100 XLM en testnet
  expect(worth(279437423n, 3578617705004n)).toBeCloseTo(100, 4);
  expect(worth(279437423n, (3578617705004n * 11n) / 10n)).toBeCloseTo(110, 4);
  expect(worth(0n, 3578617705004n)).toBe(0);
});
it('el margen sube los límites y la comisión máxima a la vez', () => {
  const sim = {
    minResourceFee: '1000',
    transactionData: new SorobanDataBuilder().setResources(100, 50, 40).setResourceFee('1000'),
  } as unknown as rpc.Api.SimulateTransactionSuccessResponse;
  widen(sim, 1.4);
  const data = sim.transactionData.build();
  expect([data.resources.instructions, data.resources.diskReadBytes, data.resources.writeBytes]).toEqual([
    140, 70, 256,
  ]);
  expect(sim.minResourceFee).toBe('1400');
  expect(String(data.resourceFee)).toBe('1400');
});
import {
  ahead,
  borrowRate,
  dangerPrice,
  enough,
  fillJars,
  grownTo,
  health,
  JARS,
  jarSize,
  level,
  perSecond,
  supplyRate,
} from '../src/world/yield';
import { leftover } from '../src/chain/blend';

// reserva de XLM leída del pool 2.1 de testnet el 27 dic 2026
const CURVE = { util: 0.5, base: 0.0005, one: 0.03, two: 0.2, three: 1, mod: 10 };
it('los intereses siguen la curva por tramos de Blend y nunca bajan al usarse más el pool', () => {
  expect(borrowRate(CURVE, 0)).toBeCloseTo(0.005);
  expect(borrowRate(CURVE, 0.5)).toBeCloseTo(0.305);
  expect(borrowRate(CURVE, 0.95)).toBeCloseTo(2.305);
  expect(borrowRate(CURVE, 1)).toBeCloseTo(3.305);
  for (let u = 0; u < 1; u += 0.01) expect(borrowRate(CURVE, u + 0.01)).toBeGreaterThan(borrowRate(CURVE, u));
  expect(supplyRate(CURVE, 0.9, 0.1)).toBeLessThan(borrowRate(CURVE, 0.9));
});
it('cada frasquito se llena en un rato que se puede mirar, sea cual sea el depósito', () => {
  for (const lent of [1, 10, 100, 500, 9000]) {
    const rate = perSecond(lent, 1.7),
      s = jarSize(rate) / rate;
    expect(s).toBeGreaterThan(7.9);
    expect(s).toBeLessThan(20.1);
  }
  expect(jarSize(0)).toBe(0);
  expect(fillJars(1, 0).levels).toEqual([0, 0, 0, 0, 0]);
  const j = fillJars(7.25, 1);
  expect(j.full).toBe(7);
  expect(j.levels).toHaveLength(JARS);
  expect(j.levels[1]).toBe(1);
  expect(j.levels[2]).toBeCloseTo(0.25);
  expect(j.levels[3]).toBe(0);
  expect(grownTo({ lent: 100, earned: 1, rate: 0.5, at: 1000 }, 3000)).toEqual({ lent: 101, earned: 2 });
  expect(level(0)).toBeLessThan(level(10));
  expect(level(10)).toBeLessThan(level(500));
  expect(level(1e9)).toBeLessThan(1);
});
it('el préstamo nace con margen y el aviso coincide con el límite de Blend', () => {
  const base = { price: 0.42, c: 0.9, l: 0.95 },
    loan = { ...base, collateral: enough(base, 10), debt: 10 };
  expect(loan.collateral).toBe(55);
  expect(health(loan)).toBeGreaterThan(1.8);
  expect(health({ ...loan, price: dangerPrice(loan) })).toBeCloseTo(1);
  expect(health({ ...loan, debt: 0 })).toBe(Infinity);
  // al devolver sin alcanzar los intereses, la garantía que queda los cubre de sobra
  const owe = { ...loan, debt: 10.02 },
    keep = leftover(owe, 10);
  expect(health({ ...owe, debt: 0.02, collateral: keep })).toBeGreaterThan(1.9);
  expect(keep).toBeLessThan(0.2);
});
it('la máquina del tiempo usa la fórmula del mercado: más días y más préstamos, más intereses', () => {
  // reserva de USDC de Circle leída de testnet el 27 dic 2026
  const c = { util: 0.9, base: 0.005, one: 0.05, two: 0.1, three: 1, mod: 0.1 };
  expect(ahead(c, 0.067, 0.5, 500, 365)).toBeCloseTo(0.0146, 3);
  expect(ahead(c, 0.95, 0.5, 500, 365)).toBeCloseTo(3.68, 2);
  expect(ahead(c, 0.95, 0.5, 500, 0)).toBe(0);
  expect(ahead(c, 0, 0.5, 500, 365)).toBe(0);
  expect(ahead(c, 0.5, 0.5, 500, 100)).toBeLessThan(ahead(c, 0.5, 0.5, 500, 200));
});

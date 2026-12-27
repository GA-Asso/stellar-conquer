import { SorobanDataBuilder, type rpc } from '@stellar/stellar-sdk';
import { expect, it } from 'vitest';
import { worth } from '../src/chain/blend';
import { widen } from '../src/chain/net';

it('un depósito de Blend vale sus fichas por el precio de cada una', () => {
  // datos de un depósito real de 100 XLM en testnet
  expect(worth(279437423n, 3578617705004n)).toBeCloseTo(100, 4);
  expect(worth(279437423n, 3578617705004n * 11n / 10n)).toBeCloseTo(110, 4);
  expect(worth(0n, 3578617705004n)).toBe(0);
});
it('el margen sube los límites y la comisión máxima a la vez', () => {
  const sim = { minResourceFee: '1000', transactionData: new SorobanDataBuilder().setResources(100, 50, 40).setResourceFee('1000') } as unknown as rpc.Api.SimulateTransactionSuccessResponse;
  widen(sim, 1.4);
  const data = sim.transactionData.build();
  expect([data.resources.instructions, data.resources.diskReadBytes, data.resources.writeBytes]).toEqual([140, 70, 256]);
  expect(sim.minResourceFee).toBe('1400'); expect(String(data.resourceFee)).toBe('1400');
});

import { describe, expect, it } from 'vitest';
import { fromRaw, toRaw } from '../src/chain/rewards';
import { createWorld, shortfall } from '../src/world/economy';

describe('recompensas', () => {
  it('las cantidades van en el orden del contrato y sin pasarse de lo que hay', () => {
    expect(toRaw({ NRG: 1, STAR: 0.1, LMN: 2.00000009 })).toEqual([1000000n, 20000000n, 0n, 10000000n]);
    expect(fromRaw([100000000n, 200000000n, 0n, 5n])).toEqual({ STAR: 10, LMN: 20, NRG: 0.0000005 });
  });
  it('solo se cobra de la wallet lo que falta', () => {
    const w = createWorld();
    w.wallet.STAR = 4;
    w.wallet.LMN = 100;
    expect(shortfall(w, { STAR: 10, LMN: 60 })).toEqual({ STAR: 6 });
    expect(shortfall(w, { STAR: 4 })).toEqual({});
  });
});

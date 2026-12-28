import { xdr } from '@stellar/stellar-sdk';
import { expect, it } from 'vitest';
import { busy } from '../src/chain/net';

const result = (b64: string) => ({
  status: 'ERROR' as const,
  errorResult: xdr.TransactionResult.fromXdr(b64, 'base64'),
});
it('solo repite lo que la red devolvió sin ejecutar', () => {
  expect(busy({ status: 'TRY_AGAIN_LATER' })).toBe(true);
  expect(busy(result('AAAAAAAAAAD////7AAAAAA=='))).toBe(true); // tx_bad_seq
  expect(busy(result('AAAAAAAAAAD////6AAAAAA=='))).toBe(false); // tx_bad_auth
  expect(busy({ status: 'PENDING' })).toBe(false);
  expect(busy({ status: 'DUPLICATE' })).toBe(false);
});

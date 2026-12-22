import { StrKey } from '@stellar/stellar-sdk';
import { Buffer } from 'buffer';
import { expect, test } from 'vitest';
import { allowance, approve, burn, CHAINS, feeFor, FORWARDER_HEX, hookData, units } from '../src/chain/cctp';
import deployment from '../src/chain/deployment.testnet.json';
import { kindOf } from '../src/world/resources';

const ME = 'CBSMPIM3K57XJ5OXI52MFLF5YMZLTRBS6ASXLMDOY7GVC6TACQR4SK4Y';
test('el reenviador es el de Circle: si no, los fondos se pierden', () => {
  expect(Buffer.from(StrKey.decodeContract(deployment.cctp.forwarder)).toString('hex')).toBe(FORWARDER_HEX);
});
test('el destinatario viaja completo en hookData', () => {
  const b = Buffer.from(hookData(ME), 'hex');
  expect(b.subarray(0, 28).every(x => x === 0)).toBe(true);
  expect(b.readUInt32BE(28)).toBe(56);
  expect(b.subarray(32).toString()).toBe(ME);
  for (const bad of ['', ME.slice(1), ME.toLowerCase(), `0x${'a'.repeat(40)}`]) expect(() => hookData(bad)).toThrow();
});
test('las llamadas coinciden con las que codifica cast (Foundry)', () => {
  expect(burn(CHAINS[0], 5_000_000n, 7n, ME)).toBe(BURN);
  expect(approve(5_000_000n)).toBe(APPROVE);
  expect(allowance('0x00000000000000000000000000000000000000Ff')).toBe(ALLOWANCE);
});
test('montos y comisión', () => {
  expect(['5', '0.5', '1,25', '0.000001'].map(units)).toEqual([5_000_000n, 500_000n, 1_250_000n, 1n]);
  expect(['', '0', '-1', '1e3', '1.2345678', 'abc'].map(units)).toEqual([null, null, null, null, null, null]);
  expect(feeFor(5_000_000n, 0)).toBe(0n);
  expect(feeFor(5_000_000n, 1.3)).toBe(976n);
});
test('el recurso de cada planeta es el mismo que en el contrato', async () => {
  // valores leídos del contrato Mine en testnet
  expect(await Promise.all(Object.keys(KINDS).map(kindOf))).toEqual(Object.values(KINDS));
});

const KINDS = { 'blend-capital': 0, '5x-crypto': 3, 'abroad': 2, 'albedo': 3, 'accelar': 1, };
const BURN = '0x779b432d00000000000000000000000000000000000000000000000000000000004c4b40000000000000000000000000000000000000000000000000000000000000001b3de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e00000000000000000000000041e94eb019c0762f9bfcf9fb1e58725bfb0e75823de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e000000000000000000000000000000000000000000000000000000000000000700000000000000000000000000000000000000000000000000000000000003e80000000000000000000000000000000000000000000000000000000000000100000000000000000000000000000000000000000000000000000000000000005800000000000000000000000000000000000000000000000000000000000000384342534d50494d334b3537584a354f584935324d464c4635594d5a4c54524253364153584c4d444f593747564336544143515234534b34590000000000000000';
const APPROVE = '0x095ea7b30000000000000000000000008fe6b999dc680ccfdd5bf7eb0974218be2542daa00000000000000000000000000000000000000000000000000000000004c4b40';
const ALLOWANCE = '0xdd62ed3e00000000000000000000000000000000000000000000000000000000000000ff0000000000000000000000008fe6b999dc680ccfdd5bf7eb0974218be2542daa';

import { Buffer } from 'buffer';
import { beforeEach, expect, test, vi } from 'vitest';
import {
  addressOf,
  batchData,
  canBox,
  charge,
  delegation,
  ENTRY,
  keyFrom,
  opHash,
  PAYMASTER,
  permitHash,
  rlp,
  signTx,
  usdcGas,
} from '../src/chain/deposit';
import { CHAINS } from '../src/chain/cctp';
import { qr } from '../src/ui/qr';

// llave de ejemplo pública (la 0 de Anvil y Hardhat); nunca guarda nada
const KEY = 'ac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
beforeEach(() => {
  vi.unstubAllGlobals();
});

test('la dirección es la que calculan las demás wallets', () => {
  expect(addressOf(KEY)).toBe('0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266');
});
test('RLP: los ejemplos de la especificación', () => {
  const hex = (x: Parameters<typeof rlp>[0]) => Buffer.from(rlp(x)).toString('hex'),
    t = (s: string) => new TextEncoder().encode(s);
  expect(hex(t('dog'))).toBe('83646f67');
  expect(hex([t('cat'), t('dog')])).toBe('c88363617483646f67');
  expect(hex(new Uint8Array())).toBe('80');
  expect(hex([])).toBe('c0');
  expect(hex(t('Lorem ipsum dolor sit amet, consectetur adipisicing elit'))).toMatch(/^b8384c6f72656d/);
});
test('la transacción firmada es idéntica a la de viem', () => {
  expect(
    signTx(
      {
        chainId: 5042002,
        nonce: 0n,
        tip: 5_000_000_000n,
        max: 50_000_000_000n,
        gas: 80_000n,
        to: '0x3600000000000000000000000000000000000000',
        data: '0x095ea7b3' + '11'.repeat(64),
      },
      KEY,
    ),
  ).toBe(A);
  expect(
    signTx(
      {
        chainId: 80002,
        nonce: 300n,
        tip: 0n,
        max: 7n,
        gas: 350_000n,
        to: '0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA',
        data: '0x779b432d',
      },
      KEY,
    ),
  ).toBe(B);
});
test('solo en Arc la moneda de la red es USDC; en las demás cobra el Paymaster', () => {
  expect(CHAINS.filter(usdcGas).map(c => c.name)).toEqual(['Arc Testnet']);
  expect(CHAINS.filter(c => !canBox(c)).map(c => c.name)).toEqual(['Ethereum Sepolia', 'Avalanche Fuji']);
});
const WHO = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  USDC = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
const calls = [
  { to: USDC, data: '0x095ea7b3' + '11'.repeat(64) },
  { to: '0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA', data: '0x779b432d' + '22'.repeat(70) },
];
const op = (fresh: boolean) =>
  opHash(
    {
      sender: WHO,
      nonce: 3n,
      callData: batchData(calls),
      pre: 130_000n,
      max: 77n,
      tip: 5n,
      fresh,
      payData: '0x00' + 'ab'.repeat(117),
    },
    84532,
  );
test('la operación con comisión en USDC se firma igual que en viem', () => {
  expect(op(true)).toBe('03656cfe9c362754460c759eaefe9feb186a4e7050434c373d671f81c8239840');
  expect(op(false)).toBe('c28c4191ade2aec9203155dcbdec4aa1300a9cc865eb16e72264f8b23b6c6976');
  expect(permitHash('0x71f17a3b2ff373b803d70a5a07c046c1a2bc8e89c09ef722fcb047abe94c9818', WHO, 123456n, 2n)).toBe(
    '71198c2a86f9b3369d3ed71d27a112e918795542cffa1482cfe4ca32b23be50f',
  );
  expect(delegation(84532, 0n, KEY)).toMatchObject({
    chainId: '0x14a34',
    nonce: '0x0',
    yParity: '0x0',
    r: '0xc54090f79643fb0476ac91ae7bb3a822b07b76a3b4648a10ab42a61b0f3b8ed7',
    s: '0x067a2555007347554d80dce08e805ce21f4a01ecb282fea3989fa02f52300bb7',
  });
  expect([ENTRY, PAYMASTER]).toEqual([
    '0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108',
    '0x3BA9A96eE3eFf3A69E2B18886AcF52027EFF8966',
  ]);
});
test('la comisión sigue la cuenta del Paymaster: redondea hacia arriba y suma su margen', () => {
  // 815.000 de gas + 35.000 propios a 1 gwei y 3.000 USDC por ETH
  expect(charge({ price: 3_000_000_000n, extra: 35_000n, spread: 0n }, 130_000n, 1_000_000_000n)).toBe(2_550_001n);
  expect(charge({ price: 3_000_000_000n, extra: 35_000n, spread: 1000n }, 130_000n, 1_000_000_000n)).toBe(2_805_001n);
});
test('la misma passkey da siempre la misma dirección, y otra da otra', () => {
  const a = new Uint8Array(32).fill(7),
    b = new Uint8Array(32).fill(8);
  expect(addressOf(keyFrom(a))).toBe(addressOf(keyFrom(a)));
  expect(addressOf(keyFrom(a))).not.toBe(addressOf(keyFrom(b)));
  expect(keyFrom(a)).toMatch(/^[0-9a-f]{64}$/);
});
test('el código QR tiene su forma y rechaza lo que no cabe', () => {
  const g = qr('0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266');
  expect(g).toHaveLength(29);
  expect(g.every(r => r.length === 29 && r.every(c => typeof c === 'boolean'))).toBe(true);
  expect(() => qr('x'.repeat(54))).toThrow();
});

const A =
  '0x02f8b5834cef528085012a05f200850ba43b74008301388094360000000000000000000000000000000000000080b844095ea7b311111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111c001a006c3417407c12bde4e2eae463352fd48df45249c29e7664ffcc1baf0f234d4eda03ac2d629c187ce4b4bf1d144bae4f3d96fd830d1ff1b91fce529ceeca93417c0';
const B =
  '0x02f86c8301388282012c800783055730948fe6b999dc680ccfdd5bf7eb0974218be2542daa8084779b432dc001a0799137806802dfff987100c8544987912c7cb564b4d008530cbcc2f4cf45ca8ba01d254ed6df90ece27a8833c90325031f760697c9a882f0b648870c263b433e27';

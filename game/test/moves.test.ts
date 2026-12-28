import { beforeEach, expect, test } from 'vitest';
import { keepMove, lastMoves, shortTx, txUrl } from '../src/world/moves';

const saved = new Map<string, string>(),
  hash = (n: number) => String(n).padStart(64, 'a');
beforeEach(() => {
  saved.clear();
  globalThis.localStorage = {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => {
      saved.set(k, v);
    },
  } as unknown as Storage;
});

test('guarda los últimos movimientos, el más nuevo primero y sin repetir', () => {
  for (let i = 0; i < 9; i++) keepMove({ kind: 'in', coin: 'USDC', amount: i, hash: hash(i), at: i });
  keepMove({ kind: 'in', coin: 'USDC', amount: 8, hash: hash(8), at: 9 });
  expect(lastMoves().map(m => m.amount)).toEqual([8, 7, 6, 5, 4, 3]);
  expect(txUrl(hash(1))).toBe(`https://stellar.expert/explorer/testnet/tx/${hash(1)}`);
  expect(shortTx(hash(1))).toBe('aaaaaa…aaaaa1');
});

test('lo guardado que no es un comprobante no llega a la página', () => {
  saved.set(
    'stellar-conquer.moves',
    JSON.stringify([{ kind: 'in', coin: 'USDC', amount: 1, hash: '"><img src=x>' }, null]),
  );
  expect(lastMoves()).toEqual([]);
  saved.set('stellar-conquer.moves', '{');
  expect(lastMoves()).toEqual([]);
});

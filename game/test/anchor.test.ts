import { expect, test } from 'vitest';
import { astray } from '../src/chain/anchor';

test('solo se corrigen los mercados que se alejaron más de un 2 %', () => {
  const pool = (a: 'STAR' | 'LMN' | 'USDC', ra: number, rb: number) => ({ a, b: 'XLM' as const, ra, rb });
  expect(astray([pool('STAR', 834, 4803), pool('LMN', 15000, 1510), pool('USDC', 1, 2)])).toEqual(['STAR']);
  expect(astray([{ a: 'XLM', b: 'STAR', ra: 900, rb: 1000 }])).toEqual(['STAR']);
});

// Cambiar los activos de Blend entre sí. Los mercados son de Soroswap y ya existían en testnet; el USDC es el de Circle, el mismo
// del puente y del DEX. La cuenta de cuánto se recibe es la misma del DEX del juego y quien decide es el contrato.
import { BLEND_COINS as COINS, type BlendCoin } from '../world/blendCoins';
import type { Market, Pool } from '../world/economy';
import deployment from './deployment.testnet.json';
import { exchange, reserves, TOKEN } from './dex';
import { balances } from './net';

const { blend, dex, cctp } = deployment;
export const TRADE_TOKEN: Record<BlendCoin, string> = {
  XLM: dex.xlm,
  USDC: cctp.usdc,
  CETES: blend.CETES,
  TESOURO: blend.TESOURO,
};
const PAIRS: [BlendCoin, BlendCoin, string][] = [
  ['USDC', 'XLM', dex.pairs.USDC],
  ['CETES', 'USDC', blend.pairs['CETES/USDC']],
  ['TESOURO', 'USDC', blend.pairs['TESOURO/USDC']],
];

export type TradeMarket = Market<BlendCoin>;
export async function readTrade(id: string | null): Promise<TradeMarket> {
  const [held, ...pools] = await Promise.all([
    id
      ? balances(
          id,
          COINS.map(c => TRADE_TOKEN[c]),
        )
      : COINS.map(() => 0),
    ...PAIRS.map(async ([a, b, pair]): Promise<Pool<BlendCoin>> => {
      const [ra, rb] = await reserves(pair, TRADE_TOKEN[a], TRADE_TOKEN[b]);
      return { a, b, ra, rb };
    }),
  ] as const);
  return { wallet: Object.fromEntries(COINS.map((c, i) => [c, held[i]])) as Record<BlendCoin, number>, pools };
}
export const trade = (path: BlendCoin[], amount: number, min: number, signed?: (hash?: string) => void) =>
  exchange(
    path.map(c => TRADE_TOKEN[c]),
    amount,
    min,
    signed,
  );

/** los mismos mercados más los dos de STAR: con ellos hay más de un camino entre dos monedas, y se pueden comparar */
export type RoadCoin = BlendCoin | 'STAR';
export async function readRoads(): Promise<{ pools: Pool<RoadCoin>[] }> {
  const address = { ...TRADE_TOKEN, STAR: TOKEN.STAR },
    pairs: [RoadCoin, RoadCoin, string][] = [
      ...PAIRS,
      ['STAR', 'XLM', dex.pairs.STAR],
      ['STAR', 'USDC', dex.usdcPairs.STAR],
    ];
  return {
    pools: await Promise.all(
      pairs.map(async ([a, b, pair]) => {
        const [ra, rb] = await reserves(pair, address[a], address[b]);
        return { a, b, ra, rb };
      }),
    ),
  };
}

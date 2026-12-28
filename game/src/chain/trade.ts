// Cambiar los activos de Blend entre sí y por STAR. Los mercados son de Soroswap y ya existían en testnet; el de STAR lo abrió
// nuestra tesorería. La cuenta de cuánto se recibe es la misma del DEX del juego y quien decide es el contrato.
import type { TradeCoin } from '../world/blendCoins';
import type { Market, Pool } from '../world/economy';
import deployment from './deployment.testnet.json';
import { exchange, reserves } from './dex';
import { balances } from './net';

const { blend, dex, assets } = deployment;
export const TRADE_TOKEN: Record<TradeCoin, string> = { XLM: dex.xlm, USDC: blend.usdc, wETH: blend.wETH, wBTC: blend.wBTC, STAR: assets.STAR };
const COINS = Object.keys(TRADE_TOKEN) as TradeCoin[];
const PAIRS: [TradeCoin, TradeCoin, string][] = [['USDC', 'XLM', blend.pairs['USDC/XLM']], ['wETH', 'XLM', blend.pairs['wETH/XLM']], ['wBTC', 'XLM', blend.pairs['wBTC/XLM']], ['wETH', 'USDC', blend.pairs['wETH/USDC']], ['STAR', 'XLM', dex.pairs.STAR]];

export type TradeMarket = Market<TradeCoin>;
export async function readTrade(id: string | null): Promise<TradeMarket> {
  const [held, ...pools] = await Promise.all([id ? balances(id, COINS.map(c => TRADE_TOKEN[c])) : COINS.map(() => 0),
    ...PAIRS.map(async ([a, b, pair]): Promise<Pool<TradeCoin>> => { const [ra, rb] = await reserves(pair, TRADE_TOKEN[a], TRADE_TOKEN[b]); return { a, b, ra, rb }; })] as const);
  return { wallet: Object.fromEntries(COINS.map((c, i) => [c, held[i]])) as Record<TradeCoin, number>, pools };
}
export const trade = (path: TradeCoin[], amount: number, min: number, signed?: () => void) => exchange(path.map(c => TRADE_TOKEN[c]), amount, min, signed);

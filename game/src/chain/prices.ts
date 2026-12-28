// Los precios de Reflector, leídos de su oráculo en testnet. Es suyo, no nuestro, y leerlo es gratis: no hace falta wallet ni firma.
import { Contract, xdr } from '@stellar/stellar-sdk';
import deployment from './deployment.testnet.json';
import { read } from './net';

export const FEEDS = ['BTC', 'ETH', 'SOL', 'XLM'] as const;
export type Feed = (typeof FEEDS)[number];
/** precio en dólares y a qué hora lo guardaron los nodos, en ms */
export interface Price {
  usd: number;
  at: number;
}
const ONE = 1e14,
  oracle = new Contract(deployment.reflector.prices),
  other = (s: string) => xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Other'), xdr.ScVal.scvSymbol(s)]);

export async function readPrices(): Promise<Record<Feed, Price | null>> {
  const all = await Promise.all(
    FEEDS.map(
      f => read(oracle.call('lastprice', other(f))) as Promise<{ price: bigint; timestamp: bigint } | null | undefined>,
    ),
  );
  return Object.fromEntries(
    FEEDS.map((f, i) => [f, all[i] ? { usd: Number(all[i].price) / ONE, at: Number(all[i].timestamp) * 1000 } : null]),
  ) as Record<Feed, Price | null>;
}

/** los últimos precios guardados de una moneda, del más viejo al más nuevo: hay uno cada cinco minutos */
export async function readHistory(feed: Feed, records = 12): Promise<Price[]> {
  const all = (await read(oracle.call('prices', other(feed), xdr.ScVal.scvU32(records)))) as
    { price: bigint; timestamp: bigint }[] | null | undefined;
  return (all ?? [])
    .map(p => ({ usd: Number(p.price) / ONE, at: Number(p.timestamp) * 1000 }))
    .sort((a, b) => a.at - b.at);
}

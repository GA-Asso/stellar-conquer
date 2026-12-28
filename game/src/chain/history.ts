// Los movimientos de los mercados, leídos de la red. Cada cambio en Soroswap deja dos eventos: cómo quedaron las reservas
// (`sync`) y cuánto se movió (`swap`). El nodo público los guarda unos 7 días: esa es toda la historia que se puede enseñar.
import { nativeToScVal, scValToNative } from '@stellar/stellar-sdk';
import type { Asset } from '../world/economy';
import deployment from './deployment.testnet.json';
import { poolOf } from './dex';
import { retry, server } from './net';

/** un movimiento: precio en XLM por moneda y XLM guardados después de él, y XLM que cambiaron de mano (0 si fue liquidez) */
export interface Move {
  t: number;
  price: number;
  depth: number;
  volume: number;
  hash: string;
}
export type History = Partial<Record<Asset, Move[]>>;
export interface RawEvent {
  pool: string;
  kind: 'sync' | 'swap';
  t: number;
  hash: string;
  value: Record<string, unknown>;
}

const OWNER = new Map(Object.entries(deployment.dex.pairs).map(([a, id]) => [id, a as Asset])),
  LANES = 4,
  AGE = 15_000;
const word = nativeToScVal('SoroswapPair').toXDR('base64'),
  topic = (k: string) => [word, nativeToScVal(k, { type: 'symbol' }).toXDR('base64')];

/** junta los eventos de una misma transacción en un solo movimiento; llegan en el orden de la red */
export function movesOf(events: RawEvent[], into: History = {}): History {
  for (const e of events) {
    const a = OWNER.get(e.pool),
      v = e.value as Record<string, bigint>;
    if (!a) continue;
    const list = (into[a] ??= []);
    let m = list.at(-1);
    if (m?.hash !== e.hash)
      list.push((m = { t: e.t, price: m?.price ?? 0, depth: m?.depth ?? 0, volume: 0, hash: e.hash }));
    if (e.kind === 'sync') {
      const p = poolOf(a, [v.new_reserve_0, v.new_reserve_1]);
      m.price = p.rb / p.ra;
      m.depth = p.rb;
    } else m.volume += poolOf(a, [v.amount_0_in + v.amount_0_out, v.amount_1_in + v.amount_1_out]).rb;
  }
  return into;
}

async function scan(from: number, to: number): Promise<RawEvent[]> {
  const filters = [
      { type: 'contract' as const, contractIds: [...OWNER.keys()], topics: [topic('sync'), topic('swap')] },
    ],
    out: RawEvent[] = [];
  let cursor = '';
  // cada página revisa un tramo de ledgers y puede venir vacía: se sigue hasta cubrir el rango
  for (let n = 0; n < 24; n++) {
    const r = await retry(() =>
      server.getEvents(
        cursor ? { filters, cursor, limit: 1000 } : { filters, startLedger: from, endLedger: to, limit: 1000 },
      ),
    );
    for (const e of r.events)
      if (e.ledger < to)
        out.push({
          pool: String(e.contractId),
          kind: scValToNative(e.topic[1]) as RawEvent['kind'],
          t: Date.parse(e.ledgerClosedAt),
          hash: e.txHash,
          value: scValToNative(e.value) as Record<string, unknown>,
        });
    if (!r.cursor || r.cursor === cursor || Number(BigInt(r.cursor.split('-')[0]) >> 32n) >= to - 1) break;
    cursor = r.cursor;
  }
  return out;
}

let known: History = {},
  next = 0,
  readAt = 0,
  going: Promise<History> | null = null;
/** la historia completa la primera vez, y después solo lo nuevo; `now` la pide aunque se acabe de leer */
export function readHistory(now = false): Promise<History> {
  if (going) return going;
  if (next && !now && Date.now() - readAt < AGE) return Promise.resolve(known);
  return (going = (async () => {
    const { latestLedger: last, oldestLedger } = (await retry(() => server.getHealth())) as {
      latestLedger: number;
      oldestLedger: number;
    };
    // con margen: el ledger más viejo se borra mientras se lee
    const first = next || oldestLedger + 60,
      end = last + 1,
      step = Math.ceil((end - first) / (next ? 1 : LANES));
    if (step > 0) {
      const parts = await Promise.all(
        Array.from({ length: next ? 1 : LANES }, (_, i) =>
          scan(first + i * step, Math.min(end, first + (i + 1) * step)),
        ),
      );
      known = movesOf(parts.flat(), known);
      next = end;
    }
    readAt = Date.now();
    return known;
  })().finally(() => {
    going = null;
  }));
}

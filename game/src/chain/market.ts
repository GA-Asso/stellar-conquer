// Cliente del contrato Market: acciones de cada bando, con libro de órdenes y AMM. Lo que mueve dinero lo firma la passkey.
// Cobrar no pide firma, porque el contrato solo paga a su dueño.
import { Address, Contract, nativeToScVal, scValToNative, xdr } from '@stellar/stellar-sdk';
import { tr } from '../i18n';
import type { Book, Market, Quote, Trade } from '../world/odds';
import deployment from './deployment.testnet.json';
import { battleArgs } from './galaxy';
import { ChainError, read, retry, server, stored, submit, type Sent } from './net';
import { loadWallet } from './session';

const ONE = 1e7,
  ID = (deployment.contracts as Record<string, string>).market;
const MESSAGES: Record<number, string> = {
  1: tr('Esa cantidad no vale en este mercado'),
  2: tr('Ese mercado no existe'),
  3: tr('El mercado ya cerró'),
  4: tr('Ese bando no existe'),
  5: tr('Un mercado dura entre 10 minutos y 23 horas'),
  6: tr('Todavía no llega la hora'),
  7: tr('No hay nada que cobrar'),
  8: tr('Este planeta no está en el catálogo del contrato'),
  9: tr('El precio va de 1 a 99 %'),
  10: tr('No tienes tantas acciones'),
  11: tr('El precio se movió. Mira el nuevo y vuelve a intentarlo'),
  12: tr('El libro está lleno de órdenes mejores'),
  13: tr('Esa orden ya no está: alguien la tomó'),
  14: tr('Este mercado llegó a su tope'),
};
const market = () => new Contract(ID),
  addr = (id: string) => new Address(id).toScVal(),
  u32 = (n: number) => nativeToScVal(n, { type: 'u32' }),
  bool = (b: boolean) => nativeToScVal(b);
const i128 = (n: number) => nativeToScVal(BigInt(Math.floor(n * ONE + 1e-6)), { type: 'i128' }),
  num = (n: bigint) => Number(n) / ONE;
const func = (method: string, ...args: xdr.ScVal[]) =>
  (market().call(method, ...args).body as Extract<xdr.OperationBody, { type: 'invokeHostFunction' }>)
    .invokeHostFunctionOp.hostFunction;
const me = () => {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  return w.id;
};
const known = (e: unknown) =>
  e instanceof ChainError && e.code
    ? new ChainError(MESSAGES[e.code] ?? tr('Stellar no aceptó la transacción'), e.code)
    : e;

async function pay(method: string, ...args: xdr.ScVal[]): Promise<Sent> {
  const { explain, passkeySign } = await import('./wallet');
  try {
    return await submit(func(method, ...args), [], await passkeySign());
  } catch (e) {
    if (!(e instanceof ChainError)) throw explain(e);
    if (!e.code && /balance|HostError/i.test(e.message))
      throw new ChainError(tr('Stellar no aceptó la operación. Revisa que tengas {0} suficientes', 'XLM'));
    throw known(e);
  }
}
interface RawFill {
  shares: bigint;
  cash: bigint;
  fee: bigint;
  order: number;
}
const fill = (f: RawFill): Quote => ({ shares: num(f.shares), cash: num(f.cash), fee: num(f.fee), order: f.order });

/** abre un mercado sobre un planeta y pone su liquidez */
export async function openMarket(slug: string, liquidity: number, seconds: number): Promise<string> {
  const [, ...planet] = await battleArgs(slug, 0); // planeta, defensa, dueño inicial y su prueba en el catálogo
  return (await pay('open', addr(me()), i128(liquidity), nativeToScVal(seconds, { type: 'u64' }), ...planet)).hash;
}
/** lo que se obtendría ahora mismo; no cuesta nada ni pide firma */
export async function quote(id: number, side: number, buy: boolean, amount: number, limit: number): Promise<Quote> {
  try {
    return fill(
      (await read(market().call('quote', u32(id), u32(side), bool(buy), i128(amount), u32(limit)))) as RawFill,
    );
  } catch (e) {
    const code = Number(/Error\(Contract, #(\d+)\)/.exec(e instanceof Error ? e.message : '')?.[1] ?? 0);
    throw code ? known(new ChainError('', code)) : e;
  }
}
/** compra (monedas) o vende (acciones). `keep`: lo que no se cruce queda en el libro a ese precio */
export async function trade(
  id: number,
  side: number,
  buy: boolean,
  amount: number,
  limit: number,
  least: number,
  keep: boolean,
): Promise<Quote & { hash: string }> {
  const r = await pay(
    'trade',
    addr(me()),
    u32(id),
    u32(side),
    bool(buy),
    i128(amount),
    u32(limit),
    i128(least),
    bool(keep),
  );
  return { ...fill(r.value as RawFill), hash: r.hash };
}
export const cancel = async (id: number, side: number, order: number) =>
  (await pay('cancel', addr(me()), u32(id), u32(side), u32(order))).hash;
export const provide = async (id: number, amount: number) =>
  (await pay('provide', addr(me()), u32(id), i128(amount))).hash;
export const withdraw = async (id: number, lp: number) => (await pay('withdraw', addr(me()), u32(id), i128(lp))).hash;
/** `claim` cierra el mercado si hace falta y paga todo; `collect` entrega antes lo de las órdenes que alguien tomó */
export async function payOut(method: 'claim' | 'collect', id: number): Promise<{ amount: number; hash: string }> {
  try {
    const r = await submit(func(method, addr(me()), u32(id)));
    return { amount: num(r.value as bigint), hash: r.hash };
  } catch (e) {
    throw known(e);
  }
}
/** deja constancia de quién tiene ahora el planeta en los mercados abiertos sobre él; así nadie puede ponerlo en duda después */
export async function observe(planet: string) {
  if (!ID) return;
  const now = Date.now() / 1000;
  for (const m of await recent())
    if (m.planet === planet && now < Number(m.ends)) await submit(func('observe', u32(m.id)));
}

interface RawMarket {
  id: number;
  planet: string;
  sponsor: string;
  opened: bigint;
  closes: bigint;
  ends: bigint;
  start: number;
  pool: bigint[];
  supply: bigint;
  sets: bigint;
  volume: bigint;
  seen: { faction: number };
  state: number;
}
interface RawOrder {
  id: number;
  owner: string;
  price: number;
  shares: bigint;
  cash: bigint;
}
interface RawPosition {
  shares: bigint[];
  cash: bigint;
  lp: bigint;
}
const recent = async () => (await read(market().call('recent'))) as RawMarket[];
const word = (s: string) => xdr.ScVal.scvSymbol(s),
  orders = (l: RawOrder[]) =>
    l.map(o => ({ id: o.id, owner: o.owner, price: o.price, shares: num(o.shares), cash: num(o.cash) }));

/** los últimos mercados con sus libros y lo que esta wallet tiene en cada uno; no cuesta nada ni pide firma */
export async function readMarkets(): Promise<Market[]> {
  if (!ID) return [];
  const raw = await recent(),
    who = loadWallet()?.id;
  if (!raw.length) return [];
  const planets = new Map(
    (
      await stored<{ faction: number }>(
        deployment.contracts.galaxy,
        [...new Set(raw.map(m => m.planet))].map(p => [word('Planet'), nativeToScVal(p, { type: 'string' })]),
      )
    ).map(([k, v]) => [String(k[1]), v.faction]),
  );
  const got = new Map(
    (
      await stored<{ bids: RawOrder[]; asks: RawOrder[] } | RawPosition>(
        ID,
        raw.flatMap(m => [
          ...[0, 1, 2].map(s => [word('Book'), u32(m.id), u32(s)]),
          ...(who ? [[word('Position'), u32(m.id), addr(who)]] : []),
        ]),
      )
    ).map(([k, v]) => [k.join(), v]),
  );
  return raw.map(m => {
    const p = got.get(`Position,${m.id},${who}`) as RawPosition | undefined;
    return {
      id: m.id,
      planet: m.planet,
      sponsor: m.sponsor,
      opened: Number(m.opened),
      closes: Number(m.closes),
      ends: Number(m.ends),
      pool: m.pool.map(num),
      supply: num(m.supply),
      sets: num(m.sets),
      volume: num(m.volume),
      start: m.start,
      holder: m.seen.faction,
      owner: planets.get(m.planet) ?? m.start,
      state: (['open', 'won', 'split'] as const)[m.state],
      books: [0, 1, 2].map((s): Book => {
        const b = got.get(`Book,${m.id},${s}`) as { bids: RawOrder[]; asks: RawOrder[] } | undefined;
        return { bids: orders(b?.bids ?? []), asks: orders(b?.asks ?? []) };
      }),
      mine: p ? { shares: p.shares.map(num), cash: num(p.cash), lp: num(p.lp) } : null,
    };
  });
}

/** las operaciones de un mercado desde que abrió, leídas de los eventos que deja en la red */
export async function readTrades(m: Pick<Market, 'id' | 'opened'>): Promise<Trade[]> {
  const { latestLedger: last, oldestLedger } = (await retry(() => server.getHealth())) as {
    latestLedger: number;
    oldestLedger: number;
  };
  // un ledger tarda unos 5 s; con margen, porque a veces va más rápido
  const from = Math.max(oldestLedger + 60, last - Math.ceil((Date.now() / 1000 - m.opened) / 4) - 60),
    out: Trade[] = [];
  const filters = [
    {
      type: 'contract' as const,
      contractIds: [ID],
      topics: [[word('traded').toXDR('base64'), u32(m.id).toXDR('base64'), '*']],
    },
  ];
  let cursor = '';
  for (let n = 0; n < 12; n++) {
    const r = await retry(() =>
      server.getEvents(
        cursor ? { filters, cursor, limit: 1000 } : { filters, startLedger: Math.min(from, last), limit: 1000 },
      ),
    );
    for (const e of r.events) {
      const v = scValToNative(e.value) as { side: number; buy: boolean; shares: bigint; cash: bigint; pool: bigint[] };
      out.push({
        t: Date.parse(e.ledgerClosedAt) / 1000,
        who: String(scValToNative(e.topic[2])),
        side: v.side,
        buy: v.buy,
        shares: num(v.shares),
        cash: num(v.cash),
        pool: v.pool.map(num),
        hash: e.txHash,
      });
    }
    if (!r.cursor || r.cursor === cursor || Number(BigInt(r.cursor.split('-')[0]) >> 32n) >= last - 1) break;
    cursor = r.cursor;
  }
  return out;
}

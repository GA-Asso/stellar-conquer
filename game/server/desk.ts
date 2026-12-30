// El mostrador para agentes: recibe la petición, la comprueba, cobra si toca y responde. El orden importa: primero se revisa lo
// pedido, luego se comprueba el pago, después se prepara la respuesta y solo si salió bien se cobra. Nadie paga por un error.
import { Address } from '@stellar/stellar-sdk';
import { odds } from '../src/world/odds.js';
import {
  GALAXY,
  MARKET,
  PASSPHRASE,
  PLANETS,
  RPC,
  type Chain,
  type RawBook,
  type RawMarket,
  type RawPosition,
} from './chain.js';
import { body, fresh, limiter, visitor, within } from './guard.js';
import {
  accountOf,
  ACTIONS,
  fair,
  FREE,
  marketOf,
  MAX_ORDER,
  parseOrder,
  Refusal,
  shown,
  SIDES,
  slugOf,
  type Order,
} from './rules.js';
import { NETWORK, PAY_TO, PRICES, type Till } from './till.js';

export const SITE = 'https://stellar-conquer.vercel.app';
export const BASE = '/api/agents';
const GUIDE = 'https://github.com/GA-Asso/stellar-conquer/blob/main/docs/AGENT-API.md';
/** cuándo se desplegó Galaxy: desde ahí se mide el ritmo de conquistas */
const GALAXY_BORN = Date.UTC(2026, 11, 22) / 1000;
/** conquistas por día que se suponen de un planeta del que aún no se sabe nada, y cuántos días pesa esa suposición */
const PRIOR = { perDay: 0.2, days: 5 };

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  // no hay cookies ni sesiones que robar: cualquier web o agente puede leerlo
  'access-control-allow-origin': '*',
  'access-control-expose-headers': 'payment-required, payment-response, retry-after',
};
const json = (status: number, data: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data, null, 1), { status, headers: { ...HEADERS, ...headers } });
const bySide = <T>(f: (i: number) => T) => Object.fromEntries(SIDES.map((s, i) => [s, f(i)]));
const sideName = (i: number) => SIDES[i] ?? 'free';
const iso = (t: number | bigint) => new Date(Number(t) * 1000).toISOString();
const pct = (p: number) => Math.round(p * 10_000) / 10_000;

function marketView(m: RawMarket, now: number) {
  const open = m.state === 0 && now < Number(m.closes);
  return {
    id: m.id,
    question: `Which faction will control the planet "${m.planet}" at ${iso(m.ends)}?`,
    planet: m.planet,
    status: open ? 'open' : m.state === 0 && now <= Number(m.ends) ? 'waiting' : m.state === 0 ? 'ended' : 'settled',
    probabilities: bySide(i => pct(odds(m.pool.map(Number))[i])),
    lastSeenOwner: sideName(m.seen.faction),
    result: m.state === 1 ? sideName(m.seen.faction) : m.state === 2 ? 'split' : null,
    betsCloseAt: iso(m.closes),
    endsAt: iso(m.ends),
    secondsToBet: Math.max(0, Number(m.closes) - now),
    lockedXlm: shown(m.sets),
    volumeXlm: shown(m.volume),
  };
}
const bookView = (b: RawBook) => {
  const list = (l: RawBook['bids']) => l.map(o => ({ order: o.id, price: o.price, shares: shown(o.shares) }));
  return { bids: list(b.bids), asks: list(b.asks) };
};
const positionView = (p: RawPosition | null, books: RawBook[], who: string) => ({
  account: who,
  shares: bySide(i => shown(p?.shares[i] ?? 0n)),
  collectableXlm: shown(p?.cash ?? 0n),
  liquidityShares: shown(p?.lp ?? 0n),
  orders: books.flatMap((b, i) =>
    (['bids', 'asks'] as const).flatMap(k =>
      b[k]
        .filter(o => o.owner === who)
        .map(o => ({
          order: o.id,
          side: SIDES[i],
          type: k === 'bids' ? 'buy' : 'sell',
          price: o.price,
          shares: shown(o.shares),
        })),
    ),
  ),
});
const plain = (v: unknown): unknown =>
  typeof v === 'bigint'
    ? v.toString()
    : v instanceof Uint8Array
      ? Array.from(v, x => x.toString(16).padStart(2, '0')).join('')
      : v instanceof Address
        ? v.toString()
        : Array.isArray(v)
          ? v.map(plain)
          : v && typeof v === 'object'
            ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))
            : v;

const price = {
  ...Object.fromEntries(PRICES.map(p => [p.coin, p.shown])),
  protocol: 'x402 v2, scheme "exact"',
  network: NETWORK,
  payTo: PAY_TO,
};
const WELCOME = {
  name: 'Stellar Conquer: prediction markets for agents',
  about:
    'Bet on which faction (nova, pulsar or quasar) will control a planet at a given time. A Soroban contract checks every conquest and pays the winners. There is no oracle and no administrator.',
  network: { id: NETWORK, passphrase: PASSPHRASE, rpc: RPC, realMoney: false },
  contracts: { market: MARKET, galaxy: GALAXY },
  custody:
    'None. You receive an unsigned transaction, check it, sign it with your own key and send it to Stellar yourself. Never send a secret key here.',
  price,
  endpoints: [
    { method: 'GET', path: `${BASE}/markets`, price: 'free', about: 'The last ten markets with their probabilities' },
    {
      method: 'GET',
      path: `${BASE}/markets/{id}?account=G…`,
      price: 'free',
      about: 'One market with its order book and, if you send your account, what you hold in it',
    },
    { method: 'GET', path: `${BASE}/planets`, price: 'free', about: 'Every planet that can have a market' },
    {
      method: 'GET',
      path: `${BASE}/planets/{planet}`,
      price: 'paid',
      about: 'Owner, defense, battles in the last 24 hours and an estimate to compare with the market',
    },
    {
      method: 'POST',
      path: `${BASE}/orders`,
      price: `paid; free for ${[...FREE].join(', ')}`,
      about: 'An unsigned transaction, simulated and with price protection',
    },
  ],
  orders: {
    actions: ACTIONS,
    maxXlm: shown(MAX_ORDER),
    examples: [
      { action: 'buy', account: 'G…', market: 7, side: 'nova', spend: '5', maxPrice: 70, slippageBps: 300 },
      { action: 'provide', account: 'G…', market: 7, amount: '25' },
      { action: 'open', account: 'G…', planet: 'soroban-domains', liquidity: '50', minutes: 60 },
      { action: 'claim', account: 'G…', market: 7 },
    ],
  },
  charging: 'You pay only when the answer is ready. Errors are never charged.',
  guide: GUIDE,
};

export function desk(chain: Chain, till: Till, clock: () => number = () => Date.now() / 1000) {
  const calls = limiter(90),
    heavy = limiter(20),
    recent = fresh(5_000, () => chain.recent()),
    planet = fresh(10_000, s => chain.planet(s)),
    battles = fresh(60_000, s => chain.battles(s));

  async function analysis(slug: string) {
    const entry = PLANETS.find(p => p[0] === slug)!,
      now = Math.floor(clock()),
      [held, fights, markets] = await Promise.all([planet(slug), battles(slug), recent('')]),
      owner = held?.faction ?? entry[2],
      flips = held?.conquests ?? 0,
      days = Math.max(0, now - GALAXY_BORN) / 86_400,
      perDay = (flips + PRIOR.perDay * PRIOR.days) / (days + PRIOR.days);
    return {
      planet: slug,
      owner: sideName(owner),
      heldSince: held ? iso(held.since) : null,
      defense: { level: entry[1], of: 2 },
      conquests: flips,
      last24h: { battlesStarted: fights.started, conquered: fights.won },
      markets: markets
        .filter(m => m.planet === slug && m.state === 0 && now < Number(m.closes))
        .map(m => {
          const view = marketView(m, now),
            guess = fair(owner, perDay, Number(m.ends) - now),
            says = odds(m.pool.map(Number));
          return {
            ...view,
            estimate: bySide(i => pct(guess[i])),
            edge: bySide(i => pct(guess[i] - says[i])),
          };
        }),
      method: {
        conquestsPerDay: pct(perDay),
        note: 'The estimate assumes conquests keep their usual pace and that both rivals are equally likely. It does not know who is attacking now, and anyone can play to change the result. It is not advice.',
      },
    };
  }

  async function order(o: Order) {
    const b = await chain.build(o);
    return {
      action: o.action,
      transaction: b.xdr,
      hash: b.hash,
      validUntil: iso(b.validUntil),
      maxNetworkFeeXlm: shown(b.maxFee),
      call: { contract: MARKET, function: b.method, args: plain(b.args) },
      ...(b.quote && {
        quote: {
          shares: shown(b.quote.shares),
          xlm: shown(b.quote.cash),
          feeXlm: shown(b.quote.fee),
          averagePrice: b.quote.shares > 0n ? pct(Number(b.quote.cash) / Number(b.quote.shares)) : null,
          atLeast: shown(b.least ?? 0n),
        },
      }),
      ...((o.action === 'provide' || o.action === 'open') && {
        warning:
          'Liquidity earns 1% of the trades, but it can lose value if the result moves away from the starting odds.',
      }),
      next: 'Check that the transaction matches "call", sign it with your key and send it to the RPC with sendTransaction before it expires.',
    };
  }

  /** `work` solo corre con el pago comprobado, y su resultado solo sale cuando el cobro ya está en la red */
  async function sell(request: Request, path: string, about: string, work: () => Promise<unknown>) {
    const ticket = await within(20_000, till.check(request, path, about, SITE + path)),
      answer = (r: { status: number; headers: Record<string, string>; body?: unknown }) =>
        json(
          r.status,
          r.body && Object.keys(r.body).length
            ? r.body
            : { error: { code: 'payment_failed', message: 'The payment was not accepted' } },
          headersOf(r.headers),
        );
    if (!ticket.paid) return answer(ticket.response);
    const data = await within(20_000, work()),
      paid = await ticket.settle();
    return paid.ok ? json(200, data, headersOf(paid.headers)) : answer(paid.response);
  }

  async function route(request: Request): Promise<Response> {
    const url = new URL(request.url),
      path = url.pathname.replace(/\/+$/, ''),
      parts = path.slice(BASE.length).split('/').slice(1),
      who = visitor(request);
    if (path !== BASE && !path.startsWith(`${BASE}/`)) throw new Refusal(404, 'not_found', `See ${BASE}`);
    if (request.method === 'OPTIONS')
      return new Response(null, {
        status: 204,
        headers: {
          ...HEADERS,
          'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-headers': 'content-type, payment-signature',
          'access-control-max-age': '86400',
        },
      });
    const [root, id] = parts,
      costly = root === 'orders' || (id !== undefined && (root === 'planets' || root === 'markets')),
      wait = (costly ? heavy : calls)(who);
    if (wait)
      return json(
        429,
        { error: { code: 'slow_down', message: `Too many requests. Try again in ${wait} s` } },
        { 'retry-after': String(wait) },
      );
    const only = (method: string) => {
      if (request.method !== method) throw new Refusal(405, 'bad_method', `Use ${method}`);
    };

    if (parts.length === 0) {
      only('GET');
      return json(200, WELCOME);
    }
    if (root === 'markets' && parts.length === 1) {
      only('GET');
      const now = Math.floor(clock()),
        list = (await within(15_000, recent(''))).map(m => marketView(m, now));
      return json(200, { now: iso(now), markets: list });
    }
    if (root === 'markets' && parts.length === 2) {
      only('GET');
      const n = marketOf(id),
        account = url.searchParams.get('account'),
        holder = account === null ? null : accountOf(account);
      const [m, books, mine] = await within(
        15_000,
        Promise.all([chain.market(n), chain.books(n), holder ? chain.position(n, holder) : null]),
      );
      if (!m) throw new Refusal(404, 'no_market', 'That market does not exist');
      return json(200, {
        ...marketView(m, Math.floor(clock())),
        book: bySide(i => bookView(books[i])),
        ...(holder && { position: positionView(mine, books, holder) }),
      });
    }
    if (root === 'planets' && parts.length === 1) {
      only('GET');
      return json(200, { defenseGoesUpTo: 2, planets: PLANETS.map(([planet, defense]) => ({ planet, defense })) });
    }
    if (root === 'planets' && parts.length === 2) {
      only('GET');
      const slug = slugOf(id);
      if (!PLANETS.some(p => p[0] === slug)) throw new Refusal(404, 'bad_planet', 'That planet is not in the catalog');
      return sell(request, path, `Analysis of the planet ${slug}`, () => analysis(slug));
    }
    if (root === 'orders' && parts.length === 1) {
      only('POST');
      const o = parseOrder(await within(10_000, body(request)));
      if (FREE.has(o.action)) return json(200, await within(20_000, order(o)));
      return sell(request, path, 'An unsigned prediction market transaction', () => order(o));
    }
    throw new Refusal(404, 'not_found', `See ${BASE}`);
  }

  return async (request: Request): Promise<Response> => {
    try {
      return await route(request);
    } catch (e) {
      const known = e instanceof Refusal ? e : null;
      // lo inesperado se anota en el servidor y al agente le llega sin detalles
      if (!known) console.error('agents', e instanceof Error ? e.message.slice(0, 300) : 'error');
      return json(known?.status ?? 502, {
        error: {
          code: known?.code ?? 'unavailable',
          message: known?.message ?? 'Something went wrong on our side. You were not charged',
        },
      });
    }
  };
}
/** del intermediario solo pasan las cabeceras del protocolo */
const headersOf = (h: Record<string, string>) =>
  Object.fromEntries(Object.entries(h).filter(([k]) => /^payment-(required|response)$/i.test(k)));

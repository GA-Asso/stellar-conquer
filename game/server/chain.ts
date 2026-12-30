// Lo que el servicio lee de testnet y las transacciones que prepara. No hay ninguna llave aquí: solo sale de este archivo una
// transacción sin firmar. La red y los contratos están fijos en el código; nada de lo que mande un agente puede cambiarlos.
import {
  Account,
  Address,
  Contract,
  nativeToScVal,
  rpc,
  scValToNative,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk';
import catalog from '../src/chain/catalog.json' with { type: 'json' };
import deployment from '../src/chain/deployment.testnet.json' with { type: 'json' };
import { hex, merkle, type CatalogEntry } from '../src/chain/merkle.js';
import { atLeast, Refusal, type Order } from './rules.js';

export const PASSPHRASE = 'Test SDF Network ; September 2015';
export const RPC = 'https://soroban-testnet.stellar.org';
export const MARKET = deployment.contracts.market;
export const GALAXY = deployment.contracts.galaxy;
export const XLM = deployment.dex.xlm;
export const USDC = deployment.cctp.usdc;
export const PLANETS = catalog.planets as unknown as CatalogEntry[];
/** lo que tarda en caducar una transacción preparada */
export const VALID_SECONDS = 300;
/** cualquiera sirve para leer: una lectura no se firma ni se envía */
const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

export interface RawMarket {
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
  seen: { faction: number; conquests: number };
  state: number;
}
export interface RawOrder {
  id: number;
  owner: string;
  price: number;
  shares: bigint;
  cash: bigint;
}
export interface RawBook {
  bids: RawOrder[];
  asks: RawOrder[];
}
export interface RawPosition {
  shares: bigint[];
  cash: bigint;
  lp: bigint;
}
export interface RawPlanet {
  faction: number;
  player: string;
  since: bigint;
  conquests: number;
}
export interface RawFill {
  shares: bigint;
  cash: bigint;
  fee: bigint;
  order: number;
}
export interface Built {
  xdr: string;
  hash: string;
  validUntil: number;
  maxFee: bigint;
  method: string;
  args: unknown[];
  /** lo que el contrato devolvió al simularla */
  result: unknown;
  quote: RawFill | null;
  least: bigint | null;
}
/** lo que el servicio necesita de la red; las pruebas ponen otro en su lugar */
export interface Chain {
  recent(): Promise<RawMarket[]>;
  market(id: number): Promise<RawMarket | null>;
  books(id: number): Promise<RawBook[]>;
  position(id: number, who: string): Promise<RawPosition | null>;
  planet(slug: string): Promise<RawPlanet | null>;
  battles(slug: string): Promise<{ started: number; won: number }>;
  build(order: Order): Promise<Built>;
}

const REFUSALS: Record<number, [code: string, message: string]> = {
  1: ['bad_amount', 'The contract does not accept that amount'],
  2: ['no_market', 'That market does not exist'],
  3: ['market_closed', 'This market no longer takes bets'],
  4: ['bad_side', 'That faction does not exist'],
  5: ['bad_duration', 'A market lasts from 10 minutes to 23 hours'],
  6: ['still_open', 'This market has not reached its end time'],
  7: ['nothing_to_claim', 'There is nothing to claim for this account'],
  8: ['bad_planet', 'That planet is not in the contract catalog'],
  9: ['bad_price', 'Prices go from 1 to 99'],
  10: ['not_enough', 'This account does not hold that many shares'],
  11: ['price_moved', 'Nobody sells at that price, or the price moved too much. Read the market again'],
  12: ['book_full', 'The order book is full of better orders'],
  13: ['no_order', 'That order is gone: somebody took it or it was cancelled'],
  14: ['too_big', 'This market reached its limit'],
};
/** el error de la red tal cual trae direcciones y datos internos: al agente le llega el motivo, no el volcado */
export function refusal(raw: string): Refusal {
  const known = REFUSALS[Number(/Error\(Contract, #(\d+)\)/.exec(raw)?.[1] ?? 0)];
  // el contrato de XLM tiene sus propios números: el saldo corto se reconoce por el texto, antes que por el código
  if (/balance is not sufficient|resulting balance is not within/i.test(raw))
    return new Refusal(409, 'low_balance', 'This account does not have enough XLM');
  return known
    ? new Refusal(409, ...known)
    : new Refusal(409, 'rejected', 'The contract would reject this order. Nothing was sent and you were not charged');
}

const u32 = (n: number) => nativeToScVal(n, { type: 'u32' }),
  u64 = (n: number) => nativeToScVal(n, { type: 'u64' }),
  i128 = (n: bigint) => nativeToScVal(n, { type: 'i128' }),
  text = (s: string) => nativeToScVal(s, { type: 'string' }),
  bool = (b: boolean) => nativeToScVal(b),
  word = (s: string) => xdr.ScVal.scvSymbol(s),
  addr = (id: string) => new Address(id).toScVal();

/** función y argumentos del contrato para una orden; `least` sale del cálculo previo */
export async function callOf(o: Order, least: bigint): Promise<[method: string, args: xdr.ScVal[]]> {
  const who = addr(o.account);
  switch (o.action) {
    case 'buy':
    case 'sell':
      return [
        'trade',
        [
          who,
          u32(o.market),
          u32(o.side),
          bool(o.action === 'buy'),
          i128(o.amount),
          u32(o.limit),
          i128(least),
          bool(o.keep),
        ],
      ];
    case 'provide':
    case 'withdraw':
      return [o.action, [who, u32(o.market), i128(o.amount)]];
    case 'cancel':
      return ['cancel', [who, u32(o.market), u32(o.side), u32(o.order)]];
    case 'collect':
    case 'claim':
      return [o.action, [who, u32(o.market)]];
    case 'open': {
      const i = PLANETS.findIndex(p => p[0] === o.planet);
      if (i < 0) throw new Refusal(404, ...REFUSALS[8]);
      const [slug, level, initial] = PLANETS[i],
        { proof } = await merkle(PLANETS, i);
      return [
        'open',
        [
          who,
          i128(o.amount),
          u64(o.seconds),
          text(slug),
          u32(level),
          u32(initial),
          nativeToScVal(proof.map(p => xdr.ScVal.scvBytes(p as never))),
        ],
      ];
    }
  }
}

export function testnet(server = new rpc.Server(RPC, { timeout: 8_000 })): Chain {
  /** una lectura que se corta a medias se intenta otra vez; un «no» del contrato es una respuesta y no se repite */
  const again = <T>(read: () => Promise<T>) =>
    read().catch(e => {
      if (e instanceof Refusal || /not found/i.test(String(e?.message))) throw e;
      return read();
    });
  const call = (id: string, method: string, ...args: xdr.ScVal[]) => new Contract(id).call(method, ...args);
  const draft = (source: Account, op: xdr.Operation) =>
    // la comisión que de verdad se paga la fija la red; esto es lo más que se ofrece por entrar en un bloque lleno
    new TransactionBuilder(source, { fee: '10000', networkPassphrase: PASSPHRASE })
      .addOperation(op)
      .setTimeout(VALID_SECONDS)
      .build();
  const simulate = async (source: Account, op: xdr.Operation) => {
    const tx = draft(source, op),
      sim = await again(() => server.simulateTransaction(tx));
    if (rpc.Api.isSimulationError(sim)) throw refusal(sim.error);
    // un contrato dormido habría que despertarlo antes con otra transacción: no se le da al agente una que va a fallar
    if (!rpc.Api.isSimulationSuccess(sim) || rpc.Api.isSimulationRestore(sim) || !sim.result)
      throw new Refusal(503, 'unavailable', 'Stellar testnet cannot run this right now');
    return { tx, sim, value: scValToNative(sim.result.retval) as unknown };
  };
  const read = async (op: xdr.Operation) => (await simulate(new Account(NOBODY, '0'), op)).value;

  return {
    recent: async () => (await read(call(MARKET, 'recent'))) as RawMarket[],
    market: async id => ((await read(call(MARKET, 'market', u32(id)))) as RawMarket | undefined) ?? null,
    books: async id =>
      Promise.all([0, 1, 2].map(async s => (await read(call(MARKET, 'book', u32(id), u32(s)))) as RawBook)),
    position: async (id, who) =>
      ((await read(call(MARKET, 'position', u32(id), addr(who)))) as RawPosition | undefined) ?? null,
    planet: async slug => ((await read(call(GALAXY, 'planet', text(slug)))) as RawPlanet | undefined) ?? null,

    /** ataques y conquistas de las últimas 24 h, contados en los eventos que deja Galaxy */
    async battles(slug) {
      const { sequence } = await again(() => server.getLatestLedger()),
        name = text(slug).toXDR('base64'),
        count = { started: 0, won: 0 },
        filters: rpc.Api.EventFilter[] = [
          {
            type: 'contract',
            contractIds: [GALAXY],
            topics: ['started', 'conquered'].map(t => [word(t).toXDR('base64'), name, '*']),
          },
        ];
      let cursor = '';
      for (let n = 0; n < 5; n++) {
        const r = await again(() =>
          server.getEvents(
            cursor
              ? { filters, cursor, limit: 500 }
              : { filters, startLedger: Math.max(1, sequence - 17_000), limit: 500 },
          ),
        );
        for (const e of r.events) count[scValToNative(e.topic[0]) === 'started' ? 'started' : 'won']++;
        if (!r.cursor || r.cursor === cursor || Number(BigInt(r.cursor.split('-')[0]) >> 32n) >= sequence - 1) break;
        cursor = r.cursor;
      }
      return count;
    },

    async build(o) {
      const source = await again(() => server.getAccount(o.account)).catch(e => {
        if (/not found/i.test(String(e?.message)))
          throw new Refusal(
            409,
            'no_account',
            `This account does not exist on testnet yet. Fund it for free: https://friendbot.stellar.org?addr=${o.account}`,
          );
        throw e;
      });
      let quote: RawFill | null = null,
        least: bigint | null = null;
      if (o.action === 'buy' || o.action === 'sell') {
        const buy = o.action === 'buy';
        quote = (await read(
          call(MARKET, 'quote', u32(o.market), u32(o.side), bool(buy), i128(o.amount), u32(o.limit)),
        )) as RawFill;
        const out = buy ? quote.shares : quote.cash;
        if (out <= 0n && !o.keep) throw new Refusal(409, ...REFUSALS[11]);
        // si puede quedarse esperando, la protege su precio límite: al momento quizá no reciba nada
        least = o.keep ? 0n : atLeast(out, o.slip);
      }
      const [method, args] = await callOf(o, least ?? 0n),
        { tx, sim, value } = await simulate(source, call(MARKET, method, ...args)),
        ready = rpc.assembleTransaction(tx, sim).build();
      return {
        xdr: ready.toXDR(),
        hash: hex(ready.hash()),
        validUntil: Number(ready.timeBounds!.maxTime),
        maxFee: BigInt(ready.fee),
        method,
        args: args.map(a => scValToNative(a)),
        result: value,
        quote,
        least,
      };
    },
  };
}

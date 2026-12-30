// Lo que un agente puede pedir y cómo se comprueba antes de tocar la red o cobrar. Sin red, para poder probarlo entero.
import { StrKey } from '@stellar/stellar-sdk';

export const SIDES = ['nova', 'pulsar', 'quasar'] as const;
export type Side = (typeof SIDES)[number];
export const ONE = 10_000_000n;
/** tope por orden, en XLM. El del contrato es mayor: este corta un error de un agente, no a un jugador */
export const MAX_ORDER = 1_000n * ONE;
export const MIN_LIQUIDITY = 10n * ONE;
export const MAX_BODY = 2_048;
const MAX_U32 = 4_294_967_295;

export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export const bad = (code: string, message: string) => new Refusal(400, code, message);

export type Order =
  | {
      action: 'buy';
      account: string;
      market: number;
      side: number;
      amount: bigint;
      limit: number;
      slip: number;
      keep: boolean;
    }
  | {
      action: 'sell';
      account: string;
      market: number;
      side: number;
      amount: bigint;
      limit: number;
      slip: number;
      keep: boolean;
    }
  | { action: 'provide'; account: string; market: number; amount: bigint }
  | { action: 'open'; account: string; planet: string; amount: bigint; seconds: number }
  | { action: 'withdraw'; account: string; market: number; amount: bigint }
  | { action: 'cancel'; account: string; market: number; side: number; order: number }
  | { action: 'collect' | 'claim'; account: string; market: number };
export type Action = Order['action'];

/** qué campos admite cada acción; uno de más se rechaza, porque suele ser un error de escritura con dinero de por medio */
const FIELDS: Record<Action, string[]> = {
  buy: ['market', 'side', 'spend', 'maxPrice', 'slippageBps', 'keepOpen'],
  sell: ['market', 'side', 'shares', 'minPrice', 'slippageBps', 'keepOpen'],
  provide: ['market', 'amount'],
  open: ['planet', 'liquidity', 'minutes'],
  withdraw: ['market', 'lp'],
  cancel: ['market', 'side', 'order'],
  collect: ['market'],
  claim: ['market'],
};
export const ACTIONS = Object.keys(FIELDS) as Action[];
/** recuperar lo propio nunca se cobra */
export const FREE: ReadonlySet<Action> = new Set<Action>(['withdraw', 'cancel', 'collect', 'claim']);

/** cantidad exacta, como texto y sin pasar por decimales de máquina: «12.5» → 125000000 */
export function units(v: unknown, name: string): bigint {
  const m = typeof v === 'string' ? /^(0|[1-9]\d{0,11})(?:\.(\d{1,7}))?$/.exec(v) : null;
  if (!m) throw bad('bad_amount', `"${name}" must be a decimal string with up to 7 decimals, like "12.5"`);
  const n = BigInt(m[1]) * ONE + BigInt((m[2] ?? '').padEnd(7, '0'));
  if (n <= 0n) throw bad('bad_amount', `"${name}" must be greater than zero`);
  return n;
}
export function shown(n: bigint): string {
  const s = (n < 0n ? -n : n).toString().padStart(8, '0'),
    rest = s.slice(-7).replace(/0+$/, '');
  return `${n < 0n ? '-' : ''}${s.slice(0, -7)}${rest ? `.${rest}` : ''}`;
}
function whole(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max)
    throw bad('bad_number', `"${name}" must be a whole number from ${min} to ${max}`);
  return v;
}
export function sideOf(v: unknown): number {
  const i = SIDES.indexOf(v as Side);
  if (i < 0) throw bad('bad_side', `"side" must be one of: ${SIDES.join(', ')}`);
  return i;
}
/** solo cuentas clásicas: la cuenta paga su comisión y firma la transacción entera */
export function accountOf(v: unknown): string {
  if (typeof v !== 'string' || !StrKey.isValidEd25519PublicKey(v))
    throw bad('bad_account', '"account" must be a Stellar public key that starts with G. Never send a secret key');
  return v;
}
export function slugOf(v: unknown): string {
  if (typeof v !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,95}$/.test(v))
    throw bad('bad_planet', '"planet" is not a valid id');
  return v;
}
export function marketOf(v: string): number {
  if (!/^(0|[1-9]\d{0,9})$/.test(v)) throw bad('bad_market', 'The market id must be a whole number');
  return whole(Number(v), 'market', 0, MAX_U32);
}
const flag = (v: unknown, name: string) => {
  if (v !== undefined && typeof v !== 'boolean') throw bad('bad_flag', `"${name}" must be true or false`);
  return v === true;
};
function capped(n: bigint): bigint {
  if (n > MAX_ORDER) throw bad('too_big', `This service handles up to ${shown(MAX_ORDER)} XLM per order`);
  return n;
}

export function parseOrder(raw: unknown): Order {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw bad('bad_body', 'Send a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.action !== 'string' || !Object.hasOwn(FIELDS, o.action))
    throw bad('bad_action', `"action" must be one of: ${ACTIONS.join(', ')}`);
  const action = o.action as Action;
  const odd = Object.keys(o).find(k => k !== 'action' && k !== 'account' && !FIELDS[action].includes(k));
  if (odd !== undefined) throw bad('unknown_field', `"${action}" only accepts: account, ${FIELDS[action].join(', ')}`);
  const account = accountOf(o.account),
    market = () => whole(o.market, 'market', 0, MAX_U32);
  switch (action) {
    case 'buy':
    case 'sell': {
      const buy = action === 'buy',
        price = buy ? 'maxPrice' : 'minPrice',
        keep = flag(o.keepOpen, 'keepOpen');
      if (keep && o[price] === undefined) throw bad('bad_price', `"keepOpen" needs "${price}"`);
      const amount = units(buy ? o.spend : o.shares, buy ? 'spend' : 'shares');
      return {
        action,
        account,
        market: market(),
        side: sideOf(o.side),
        amount: buy ? capped(amount) : amount,
        limit: o[price] === undefined ? (buy ? 99 : 1) : whole(o[price], price, 1, 99),
        slip: o.slippageBps === undefined ? 300 : whole(o.slippageBps, 'slippageBps', 0, 1_000),
        keep,
      };
    }
    case 'provide':
      return { action, account, market: market(), amount: capped(units(o.amount, 'amount')) };
    case 'open': {
      const amount = capped(units(o.liquidity, 'liquidity'));
      if (amount < MIN_LIQUIDITY)
        throw bad('too_small', `A market needs at least ${shown(MIN_LIQUIDITY)} XLM of liquidity`);
      return {
        action,
        account,
        planet: slugOf(o.planet),
        amount,
        seconds: whole(o.minutes, 'minutes', 10, 1_380) * 60,
      };
    }
    case 'withdraw':
      return { action, account, market: market(), amount: units(o.lp, 'lp') };
    case 'cancel':
      return { action, account, market: market(), side: sideOf(o.side), order: whole(o.order, 'order', 0, MAX_U32) };
    case 'collect':
    case 'claim':
      return { action, account, market: market() };
  }
}

/** lo mínimo que se acepta recibir: lo calculado menos el margen. Nunca 0, o la orden aceptaría cualquier precio */
export const atLeast = (out: bigint, slip: number) => {
  const n = (out * BigInt(10_000 - slip)) / 10_000n;
  return n > 0n ? n : 1n;
};

/**
 * Probabilidad de que cada bando tenga el planeta al terminar, si las conquistas siguen al ritmo de siempre. Es una cuenta
 * sencilla y declarada (llegadas de Poisson y reparto parejo entre los rivales), no una promesa.
 */
export function fair(owner: number, perDay: number, seconds: number): number[] {
  const days = Math.max(0, seconds) / 86_400;
  // con tres bandos y cambios al azar, la diferencia con el reparto parejo se borra a 1,5 veces el ritmo
  const stay = Math.exp(-1.5 * Math.max(0, perDay) * days);
  return SIDES.map((_, i) => (owner > 2 ? 1 / 3 : (1 - stay) / 3 + (i === owner ? stay : 0)));
}

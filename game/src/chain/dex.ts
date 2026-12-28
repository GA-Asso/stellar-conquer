// El DEX real: Soroswap, un exchange de terceros que ya vive en Stellar testnet. Sus mercados cobran 0,30 % y siguen
// x·y=k, igual que las cuentas de `economy.ts`, así que la cotización se calcula aquí con las reservas leídas de la red. Quien
// decide es el contrato: si el resultado baja del mínimo que vio el jugador, la transacción falla y no se mueve nada.
import { Address, Contract, nativeToScVal } from '@stellar/stellar-sdk';
import type { Asset, Market, Pool } from '../world/economy';
import { tr } from '../i18n';
import deployment from './deployment.testnet.json';
import { balances, ChainError, read, submit } from './net';
import { loadWallet } from './session';

const ONE = 1e7,
  { router, xlm, pairs, usdcPairs } = deployment.dex;
export const TOKEN: Record<Asset, string> = { XLM: xlm, USDC: deployment.cctp.usdc, ...deployment.assets };
const COINS = Object.keys(TOKEN) as Asset[],
  MINERALS = [
    deployment.resources.LITHIUM,
    deployment.resources.HELIUM3,
    deployment.resources.TITANIUM,
    deployment.resources.ICE,
  ];
const raw = (n: number) => nativeToScVal(BigInt(Math.floor(n * ONE + 1e-6)), { type: 'i128' });

export interface Funds {
  id: string;
  coins: Record<Asset, number>;
  resources: number[];
}
/** todo lo que tiene la wallet: monedas y minerales, en una consulta */
export async function readFunds(id: string): Promise<Funds> {
  const all = await balances(id, [...COINS.map(a => TOKEN[a]), ...MINERALS]);
  return {
    id,
    coins: Object.fromEntries(COINS.map((a, i) => [a, all[i]])) as Record<Asset, number>,
    resources: all.slice(COINS.length),
  };
}

/** Soroswap guarda primero la reserva del token cuya dirección es menor, comparada byte a byte */
function inOrder(mine: string, other: string, [r0, r1]: [bigint, bigint]): [number, number] {
  const a = new Address(mine).toBuffer(),
    b = new Address(other).toBuffer(),
    at = a.findIndex((x, i) => x !== b[i]),
    first = a[at] < b[at];
  return [Number(first ? r0 : r1) / ONE, Number(first ? r1 : r0) / ONE];
}
export const reserves = async (pair: string, mine: string, other: string) =>
  inOrder(mine, other, (await read(new Contract(pair).call('get_reserves'))) as [bigint, bigint]);
export function poolOf(a: Asset, held: [bigint, bigint], b: Asset = 'XLM'): Pool {
  const [ra, rb] = inOrder(TOKEN[a], TOKEN[b], held);
  return { a, b, ra, rb };
}

/** los mercados del juego: todos contra XLM y, además, STAR contra dólares */
const MARKETS = [
  ...Object.entries(pairs).map(([a, id]) => [a, 'XLM', id]),
  ...Object.entries(usdcPairs).map(([a, id]) => [a, 'USDC', id]),
] as [Asset, Asset, string][];
/** reservas de los mercados y saldo de la wallet; sin wallet se ven los precios con el saldo en cero */
export async function readMarket(id: string | null): Promise<Market> {
  const [funds, ...pools] = await Promise.all([
    id ? readFunds(id) : null,
    ...MARKETS.map(async ([a, b, pair]) => {
      const [ra, rb] = await reserves(pair, TOKEN[a], TOKEN[b]);
      return { a, b, ra, rb };
    }),
  ] as const);
  return { wallet: funds?.coins ?? (Object.fromEntries(COINS.map(a => [a, 0])) as Record<Asset, number>), pools };
}

/** cambia de verdad, firmado con la passkey; devuelve lo recibido y el comprobante */
export const swapOnChain = (path: Asset[], amount: number, min: number, signed?: (hash?: string) => void) =>
  exchange(
    path.map(a => TOKEN[a]),
    amount,
    min,
    signed,
  );
/** lo mismo con las direcciones de los tokens: sirve para cualquier mercado de Soroswap */
export async function exchange(
  path: string[],
  amount: number,
  min: number,
  /** ya firmado: falta que la red lo confirme */ signed?: (hash?: string) => void,
): Promise<{ received: number; hash: string; ledger: number }> {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  const { explain, passkeySign } = await import('./wallet');
  const op = new Contract(router).call(
    'swap_exact_tokens_for_tokens',
    raw(amount),
    raw(min),
    nativeToScVal(path.map(a => new Address(a))),
    new Address(w.id).toScVal(),
    nativeToScVal(BigInt(Math.floor(Date.now() / 1000) + 600), { type: 'u64' }),
  );
  if (op.body.type !== 'invokeHostFunction') throw new Error('invoke');
  try {
    const sign = await passkeySign();
    const r = await submit(
      op.body.invokeHostFunctionOp.hostFunction,
      [],
      async e => {
        const done = await sign(e);
        signed?.();
        return done;
      },
      1,
      signed,
    );
    return { received: Number((r.value as bigint[]).at(-1)) / ONE, hash: r.hash, ledger: r.ledger };
  } catch (e) {
    // el router no llegó al mínimo, o el token rechazó el pago
    if (e instanceof ChainError && e.code)
      throw new ChainError(
        tr('El precio cambió o falta saldo. No se movió nada: revisa el cambio e inténtalo otra vez'),
        e.code,
      );
    throw explain(e);
  }
}

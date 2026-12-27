// El DEX real: Soroswap, un exchange de terceros que ya vive en Stellar testnet. Sus mercados cobran 0,30 % y siguen
// x·y=k, igual que las cuentas de `economy.ts`, así que la cotización se calcula aquí con las reservas leídas de la red. Quien
// decide es el contrato: si el resultado baja del mínimo que vio el jugador, la transacción falla y no se mueve nada.
import { Address, Contract, nativeToScVal } from '@stellar/stellar-sdk';
import type { Asset, Market, Pool } from '../world/economy';
import { tr } from '../i18n';
import deployment from './deployment.testnet.json';
import { balances, ChainError, read, submit } from './net';
import { loadWallet } from './session';

const ONE = 1e7, { router, xlm, pairs } = deployment.dex;
export const TOKEN: Record<Asset, string> = { XLM: xlm, USDC: deployment.cctp.usdc, ...deployment.assets };
const COINS = Object.keys(TOKEN) as Asset[], MINERALS = [deployment.resources.LITHIUM, deployment.resources.HELIUM3, deployment.resources.TITANIUM, deployment.resources.ICE];
const raw = (n: number) => nativeToScVal(BigInt(Math.floor(n * ONE + 1e-6)), { type: 'i128' });

export interface Funds { id: string; coins: Record<Asset, number>; resources: number[] }
/** todo lo que tiene la wallet: monedas y minerales, en una consulta */
export async function readFunds(id: string): Promise<Funds> {
  const all = await balances(id, [...COINS.map(a => TOKEN[a]), ...MINERALS]);
  return { id, coins: Object.fromEntries(COINS.map((a, i) => [a, all[i]])) as Record<Asset, number>, resources: all.slice(COINS.length) };
}

/** Soroswap guarda primero la reserva del token cuya dirección es menor, comparada byte a byte */
export function poolOf(a: Asset, [r0, r1]: [bigint, bigint]): Pool {
  const mine = new Address(TOKEN[a]).toBuffer(), other = new Address(xlm).toBuffer(), at = mine.findIndex((x, i) => x !== other[i]), first = mine[at] < other[at];
  return { a, b: 'XLM', ra: Number(first ? r0 : r1) / ONE, rb: Number(first ? r1 : r0) / ONE };
}

/** reservas de los mercados y saldo de la wallet; sin wallet se ven los precios con el saldo en cero */
export async function readMarket(id: string | null): Promise<Market> {
  const [funds, ...pools] = await Promise.all([id ? readFunds(id) : null, ...Object.entries(pairs).map(async ([a, pair]) =>
    poolOf(a as Asset, await read(new Contract(pair).call('get_reserves')) as [bigint, bigint]))] as const);
  return { wallet: funds?.coins ?? Object.fromEntries(COINS.map(a => [a, 0])) as Record<Asset, number>, pools };
}

/** cambia de verdad, firmado con la passkey; devuelve lo recibido y el comprobante */
export async function swapOnChain(path: Asset[], amount: number, min: number, /** ya firmado: falta que la red lo confirme */ signed?: () => void): Promise<{ received: number; hash: string; ledger: number }> {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  const { explain, passkeySign } = await import('./wallet');
  const op = new Contract(router).call('swap_exact_tokens_for_tokens', raw(amount), raw(min), nativeToScVal(path.map(a => new Address(TOKEN[a]))),
    new Address(w.id).toScVal(), nativeToScVal(BigInt(Math.floor(Date.now() / 1000) + 600), { type: 'u64' }));
  if (op.body.type !== 'invokeHostFunction') throw new Error('invoke');
  try {
    const sign = await passkeySign();
    const r = await submit(op.body.invokeHostFunctionOp.hostFunction, [], async e => { const done = await sign(e); signed?.(); return done; });
    return { received: Number((r.value as bigint[]).at(-1)) / ONE, hash: r.hash, ledger: r.ledger };
  } catch (e) {
    // el router no llegó al mínimo, o el token rechazó el pago
    if (e instanceof ChainError && e.code) throw new ChainError(tr('El precio cambió o falta saldo. No se movió nada: revisa el cambio e inténtalo otra vez'), e.code);
    throw explain(e);
  }
}

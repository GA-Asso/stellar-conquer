// DeFindex de verdad: su bóveda de XLM en testnet. Es de ellos, no nuestra: el depósito va de la wallet del jugador a la bóveda, que
// anota participaciones a su nombre, y solo su passkey puede retirarlo.
import { Address, Contract, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import { tr } from '../i18n';
import type { Moved } from './blend';
import deployment from './deployment.testnet.json';
import { balances, ChainError, read, submit } from './net';
import { loadWallet } from './session';

const ONE = 1e7,
  contract = new Contract(deployment.defindex.vault);
export interface VaultState {
  wallet: number;
  /** todo lo que guarda la bóveda y cuánto de eso trabaja en estrategias */ total: number;
  working: number;
  /** participaciones: las de todos y las del jugador */ supply: number;
  shares: bigint;
  /** lo que valen hoy las del jugador, en XLM */ mine: number;
}
const addr = (a: string) => new Address(a).toScVal(),
  i128 = (n: bigint) => nativeToScVal(n, { type: 'i128' }),
  raw = (n: number) => BigInt(Math.floor(n * ONE + 1e-6));

export async function readVault(id: string | null): Promise<VaultState> {
  const [held, funds, supply, shares] = await Promise.all([
    id ? balances(id, [deployment.dex.xlm]) : [0],
    read(contract.call('fetch_total_managed_funds')) as Promise<{ total_amount: bigint; invested_amount: bigint }[]>,
    read(contract.call('total_supply')) as Promise<bigint>,
    id ? (read(contract.call('balance', addr(id))) as Promise<bigint>) : 0n,
  ]);
  const total = Number(funds[0].total_amount) / ONE;
  return {
    wallet: held[0],
    total,
    working: Number(funds[0].invested_amount) / ONE,
    supply: Number(supply) / ONE,
    shares,
    mine: supply ? (total * Number(shares)) / Number(supply) : 0,
  };
}

type Tell = (hash?: string) => void;
async function call(name: string, args: xdr.ScVal[], signed?: Tell) {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  const { explain, passkeySign } = await import('./wallet'),
    op = contract.call(name, ...args, addr(w.id), ...(name === 'deposit' ? [xdr.ScVal.scvBool(false)] : []));
  if (op.body.type !== 'invokeHostFunction') throw new Error('invoke');
  try {
    const sign = await passkeySign();
    return await submit(
      op.body.invokeHostFunctionOp.hostFunction,
      [],
      async e => {
        const done = await sign(e);
        signed?.();
        return done;
      },
      1.4,
      signed,
    );
  } catch (e) {
    if (e instanceof ChainError && e.code)
      throw new ChainError(
        tr('DeFindex no aceptó la operación. No se movió nada: inténtalo otra vez en un momento'),
        e.code,
      );
    throw explain(e);
  }
}
/** deposita y devuelve las participaciones que anotó la bóveda. El dinero espera dentro: moverlo a una estrategia es cosa de su encargado */
export async function save(xlm: number, signed?: Tell): Promise<Moved & { shares: number }> {
  const put = xdr.ScVal.scvVec([i128(raw(xlm))]),
    r = await call('deposit', [put, put], signed);
  return {
    coin: 'XLM',
    amount: xlm,
    hash: r.hash,
    ledger: r.ledger,
    shares: Number((r.value as [bigint[], bigint])[1]) / ONE,
  };
}
/** retira todo: entrega las participaciones y recibe su parte */
export async function take(signed?: Tell): Promise<Moved> {
  const s = await readVault(loadWallet()?.id ?? null),
    r = await call('withdraw', [i128(s.shares), xdr.ScVal.scvVec([i128(raw(s.mine * 0.99))])], signed);
  return { coin: 'XLM', amount: Number((r.value as bigint[])[0]) / ONE, hash: r.hash, ledger: r.ledger };
}

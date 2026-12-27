// Blend de verdad: deposita y retira XLM de prueba en su pool oficial de testnet (`TestnetV2`, publicado en blend-utils). No hay
// contrato nuestro de por medio: el dinero va de la wallet del jugador a Blend y vuelve, y solo su passkey puede moverlo.
import { Address, Contract, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import { tr } from '../i18n';
import deployment from './deployment.testnet.json';
import { balance, ChainError, read, submit } from './net';
import { loadWallet } from './session';

const ONE = 1e7, XLM = deployment.dex.xlm, contract = new Contract(deployment.blend.pool), KEY = 'stellar-conquer.blend';
/** tipos de petición de `submit` en Blend: depositar sin usarlo de garantía, y retirarlo */
const SUPPLY = 0, WITHDRAW = 1;

interface Reserve { config: { index: number }; data: { b_rate: bigint; b_supply: bigint; d_rate: bigint; d_supply: bigint } }
export interface BlendState { /** XLM en la wallet */ wallet: number; /** lo depositado, con sus intereses hasta este ledger */ lent: number; /** intereses ganados; null si se depositó desde otro navegador */ earned: number | null; /** todo lo depositado y lo prestado en el pool */ supplied: number; borrowed: number }

/** los depósitos se guardan como fichas; cada una vale `b_rate` (12 decimales), que sube con los intereses */
export const worth = (tokens: bigint, rate: bigint) => Number(tokens * rate / 1_000_000_000_000n) / ONE;

const puts = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>; } catch { return {}; } };
function note(id: string, amount: number | null) {
  const all = puts();
  if (amount === null) delete all[id]; else all[id] = amount;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* sin almacenamiento: solo se pierde la cuenta de lo ganado */ }
}

export async function readBlend(id: string | null): Promise<BlendState> {
  const me = id && new Address(id).toScVal();
  const [r, pos, wallet] = await Promise.all([read(contract.call('get_reserve', new Address(XLM).toScVal())) as Promise<Reserve>,
    me ? read(contract.call('get_positions', me)) as Promise<{ supply: Record<string, bigint> }> : null, id ? balance(id) : 0]);
  const lent = worth(BigInt(pos?.supply[r.config.index] ?? 0), r.data.b_rate), put = id ? puts()[id] : undefined;
  return { wallet, lent, earned: lent && put !== undefined ? Math.max(0, lent - put) : null, supplied: worth(r.data.b_supply, r.data.b_rate), borrowed: worth(r.data.d_supply, r.data.d_rate) };
}

async function request(type: number, amount: number, signed?: () => void) {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  const { explain, passkeySign } = await import('./wallet'), me = new Address(w.id).toScVal();
  const list = xdr.ScVal.scvVec([nativeToScVal({ address: new Address(XLM), amount: BigInt(Math.floor(amount * ONE)), request_type: type },
    { type: { address: ['symbol', 'address'], amount: ['symbol', 'i128'], request_type: ['symbol', 'u32'] } })]);
  // quien deposita, quien paga y quien recibe es siempre la misma wallet
  const op = contract.call('submit', me, me, me, list);
  if (op.body.type !== 'invokeHostFunction') throw new Error('invoke');
  try {
    const sign = await passkeySign();
    // los intereses cambian en cada ledger y con ellos lo que cuesta la llamada: sin margen, Stellar la rechaza a veces
    return await submit(op.body.invokeHostFunctionOp.hostFunction, [], async e => { const done = await sign(e); signed?.(); return done; }, 1.4);
  } catch (e) {
    if (e instanceof ChainError && e.code) throw new ChainError(tr('Blend no aceptó la operación. No se movió nada: inténtalo otra vez en un momento'), e.code);
    throw explain(e);
  }
}

export interface Moved { amount: number; hash: string; ledger: number }
export async function lend(amount: number, signed?: () => void): Promise<Moved> {
  const id = loadWallet()?.id ?? '', before = id ? await readBlend(id) : null, { hash, ledger } = await request(SUPPLY, amount, signed);
  // si ya había algo de lo que no sabemos el origen, se cuenta desde ahora
  if (before) note(id, (before.lent ? puts()[id] ?? before.lent : 0) + amount);
  return { amount, hash, ledger };
}
/** retira todo: Blend entrega como máximo lo que hay, así que se pide un poco más para incluir los intereses del último ledger */
export async function takeBack(signed?: () => void): Promise<Moved> {
  const id = loadWallet()?.id ?? '', { lent, wallet } = await readBlend(id), { hash, ledger } = await request(WITHDRAW, lent * 1.05 + 1, signed);
  note(id, null);
  const got = await balance(id).then(now => now - wallet, () => lent);
  return { amount: got > 0 ? got : lent, hash, ledger };
}

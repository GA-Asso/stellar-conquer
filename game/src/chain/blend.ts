// Blend de verdad, versión 2.1: el pool de testnet que cuelga del respaldo nuevo (`reward_zone` de `CBGSFY6N…U6DI`, el que usa la
// interfaz oficial). Se deposita XLM y se pide prestado con garantía. No hay contrato nuestro de por medio: el dinero va de la
// wallet del jugador a Blend y vuelve, y solo su passkey puede moverlo.
import { Address, Contract, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import { tr } from '../i18n';
import { enough, perSecond, supplyRate, type Growth, type Loan } from '../world/yield';
import deployment from './deployment.testnet.json';
import { balances, ChainError, read, submit } from './net';
import { loadWallet } from './session';

const ONE = 1e7, XLM = deployment.dex.xlm, { usdc: USDC, pool: POOL, oracle: ORACLE } = deployment.blend, contract = new Contract(POOL), KEY = 'stellar-conquer.blend21';
/** tipos de petición de `submit` en Blend */
const SUPPLY = 0, WITHDRAW = 1, LOCK = 2, UNLOCK = 3, BORROW = 4, REPAY = 5;
/** dólares de prueba que se piden prestados */
export const ASK = 10;
/** deuda que queda cuando solo faltan los intereses: no se considera un préstamo abierto */
const DUST = 0.5;

interface Reserve {
  config: { index: number; c_factor: number; l_factor: number; util: number; r_base: number; r_one: number; r_two: number; r_three: number };
  data: { b_rate: bigint; b_supply: bigint; d_rate: bigint; d_supply: bigint; ir_mod: bigint };
}
type Held = Record<string, bigint>;
export interface BlendState extends Growth {
  /** XLM y dólares de Blend en la wallet */ wallet: number; usdc: number;
  /** los intereses se cuentan desde el depósito; si se hizo desde otro navegador, desde ahora */ since: boolean;
  /** ganancia al año, de 0 a 1 */ yearly: number;
  /** todo lo depositado y lo prestado en el pool */ supplied: number; borrowed: number;
  loan: Loan; /** hay un préstamo sin devolver */ owes: boolean; /** garantía que pediremos para el préstamo */ lock: number;
}

/** los depósitos y las deudas se guardan como fichas; cada una vale su `rate` (12 decimales), que sube con los intereses */
export const worth = (tokens: bigint, rate: bigint) => Number(tokens * rate / 1_000_000_000_000n) / ONE;

const puts = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>; } catch { return {}; } };
function note(id: string, amount: number | null) {
  const all = puts();
  if (amount === null) delete all[id]; else all[id] = amount;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* sin almacenamiento: solo se pierde la cuenta de lo ganado */ }
}
const addr = (a: string) => new Address(a).toScVal();
const price = async (a: string) => Number((await read(new Contract(ORACLE).call('lastprice', xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Stellar'), addr(a)]))) as { price: bigint }).price) / ONE;

export async function readBlend(id: string | null): Promise<BlendState> {
  const [x, u, cfg, pos, held, xlm, usd] = await Promise.all([read(contract.call('get_reserve', addr(XLM))) as Promise<Reserve>, read(contract.call('get_reserve', addr(USDC))) as Promise<Reserve>,
    read(contract.call('get_config')) as Promise<{ bstop_rate: number }>, id ? read(contract.call('get_positions', addr(id))) as Promise<{ supply: Held; collateral: Held; liabilities: Held }> : null,
    id ? balances(id, [XLM, USDC]) : [0, 0], price(XLM), price(USDC)]);
  const xi = x.config.index, ui = u.config.index, lent = worth(BigInt(pos?.supply[xi] ?? 0), x.data.b_rate), put = id ? puts()[id] : undefined;
  if (id && lent && put === undefined) note(id, lent);
  const supplied = worth(x.data.b_supply, x.data.b_rate), borrowed = worth(x.data.d_supply, x.data.d_rate), c = x.config;
  const yearly = supplyRate({ util: c.util / ONE, base: c.r_base / ONE, one: c.r_one / ONE, two: c.r_two / ONE, three: c.r_three / ONE, mod: Number(x.data.ir_mod) / ONE }, borrowed / supplied, cfg.bstop_rate / ONE);
  const loan = { collateral: worth(BigInt(pos?.collateral[xi] ?? 0), x.data.b_rate), debt: worth(BigInt(pos?.liabilities[ui] ?? 0), u.data.d_rate), price: xlm / usd, c: c.c_factor / ONE, l: u.config.l_factor / ONE };
  return { wallet: held[0], usdc: held[1], lent, earned: Math.max(0, lent - (put ?? lent)), since: put !== undefined, rate: perSecond(lent, yearly), at: Date.now(), yearly, supplied, borrowed, loan, owes: loan.debt > DUST, lock: enough(loan, ASK) };
}

async function request(list: [string, number, number][], signed?: () => void) {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  const { explain, passkeySign } = await import('./wallet'), me = addr(w.id);
  const wants = xdr.ScVal.scvVec(list.map(([asset, amount, type]) => nativeToScVal({ address: new Address(asset), amount: BigInt(Math.floor(amount * ONE)), request_type: type },
    { type: { address: ['symbol', 'address'], amount: ['symbol', 'i128'], request_type: ['symbol', 'u32'] } })));
  // quien deposita, quien paga y quien recibe es siempre la misma wallet
  const op = contract.call('submit', me, me, me, wants);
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
const me = () => loadWallet()?.id ?? '';
export async function lend(amount: number, signed?: () => void): Promise<Moved> {
  const id = me(), before = id ? await readBlend(id) : null, { hash, ledger } = await request([[XLM, amount, SUPPLY]], signed);
  if (before) note(id, (before.lent ? puts()[id] ?? before.lent : 0) + amount);
  return { amount, hash, ledger };
}
/** retira todo: Blend entrega como máximo lo que hay, así que se pide un poco más para incluir los intereses del último ledger */
export async function takeBack(signed?: () => void): Promise<Moved> {
  const id = me(), { lent, wallet } = await readBlend(id), { hash, ledger } = await request([[XLM, lent * 1.05 + 1, WITHDRAW]], signed);
  note(id, null);
  const got = await balances(id, [XLM]).then(([now]) => now - wallet, () => lent);
  return { amount: got > 0 ? got : lent, hash, ledger };
}
/** deja XLM de garantía y pide dólares, todo en la misma transacción: o pasan las dos cosas o ninguna */
export async function borrow(signed?: () => void): Promise<Moved> {
  const { lock } = await readBlend(me());
  return { amount: ASK, ...await request([[XLM, lock, LOCK], [USDC, ASK, BORROW]], signed) };
}
/** garantía que hay que dejar por los intereses que no se alcanzaron a pagar */
export const leftover = (o: Loan, paid: number) => { const owed = Math.max(0, o.debt - paid) * 1.02 + 0.00001; return Math.max(0.01, owed * 2 / (o.price * o.c * o.l)); };
/** devuelve los dólares y recupera la garantía. Los intereses se deben en dólares que el jugador no tiene: por eso queda una pizca */
export async function repay(signed?: () => void): Promise<Moved> {
  const { usdc, loan } = await readBlend(me()), pay = Math.min(usdc, loan.debt * 1.01), rest = pay > loan.debt ? 0 : leftover(loan, pay), back = rest ? loan.collateral - rest : loan.collateral * 1.05 + 1;
  if (pay <= 0 || back <= 0) throw new ChainError(tr('No tienes dólares de Blend para devolver'));
  return { amount: Math.min(back, loan.collateral), ...await request([[USDC, pay, REPAY], [XLM, back, UNLOCK]], signed) };
}

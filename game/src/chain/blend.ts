// Blend de verdad, versión 2.1: el pool de testnet que cuelga del respaldo nuevo (`reward_zone` de `CBGSFY6N…U6DI`, el que usa la
// interfaz oficial). Se deposita XLM, USDC, wETH o wBTC y se piden dólares con garantía en XLM. No hay contrato nuestro de por medio: el dinero va de la
// wallet del jugador a Blend y vuelve, y solo su passkey puede moverlo.
import { Address, Contract, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import { tr } from '../i18n';
import { BLEND_COINS, type BlendCoin, type TradeCoin } from '../world/blendCoins';
import { enough, perSecond, supplyRate, type Growth, type Loan } from '../world/yield';
import deployment from './deployment.testnet.json';
import { balances, ChainError, read, submit } from './net';
import { loadWallet } from './session';
import { trade, TRADE_TOKEN } from './trade';

const ONE = 1e7, { XLM, USDC } = TRADE_TOKEN, { pool: POOL, oracle: ORACLE } = deployment.blend, contract = new Contract(POOL), KEY = 'stellar-conquer.blend21';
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
/** un activo del pool: lo que tiene el jugador y cómo va el mercado */
export interface Vault extends Growth {
  coin: BlendCoin; /** lo que hay en la wallet */ wallet: number;
  /** los intereses se cuentan desde el depósito; si se hizo desde otro navegador, desde ahora */ since: boolean;
  /** ganancia al año, de 0 a 1 */ yearly: number;
  /** todo lo depositado y lo prestado en el pool */ supplied: number; borrowed: number;
  /** en dólares, según el oráculo del pool */ price: number;
}
export interface BlendState {
  vaults: Record<BlendCoin, Vault>; /** el depósito que enseñan los frascos del mundo: el último que se tocó o el que más vale */ main: Vault;
  loan: Loan; /** hay un préstamo sin devolver */ owes: boolean; /** garantía que pediremos para el préstamo */ lock: number;
}

/** los depósitos y las deudas se guardan como fichas; cada una vale su `rate` (12 decimales), que sube con los intereses */
export const worth = (tokens: bigint, rate: bigint) => Number(tokens) * Number(rate) / 1e12 / ONE;

/** de cada wallet y activo; los de XLM conservan la clave que ya usaban */
const slot = (id: string, c: BlendCoin) => c === 'XLM' ? id : `${id}:${c}`;
const puts = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>; } catch { return {}; } };
function note(wallet: string, c: BlendCoin, amount: number | null) {
  const all = puts(), id = slot(wallet, c);
  if (amount === null) delete all[id]; else all[id] = amount;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* sin almacenamiento: solo se pierde la cuenta de lo ganado */ }
}
const addr = (a: string) => new Address(a).toScVal();
const price = async (a: string) => Number((await read(new Contract(ORACLE).call('lastprice', xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Stellar'), addr(a)]))) as { price: bigint }).price) / ONE;
/** lo que casi no cambia se pregunta una vez por minuto */
let slow: { at: number; it: Promise<{ share: number; prices: number[] }> } | null = null;
function basics() {
  if (!slow || Date.now() - slow.at > 60_000) {
    const it = Promise.all([read(contract.call('get_config')) as Promise<{ bstop_rate: number }>, ...BLEND_COINS.map(c => price(TRADE_TOKEN[c]))] as const).then(([cfg, ...prices]) => ({ share: cfg.bstop_rate / ONE, prices }));
    slow = { at: Date.now(), it }; it.catch(() => { slow = null; });
  }
  return slow.it;
}
/** el último activo depositado en esta visita */
let last: BlendCoin | null = null;

export async function readBlend(id: string | null): Promise<BlendState> {
  const [{ share, prices }, pos, held, ...reserves] = await Promise.all([basics(), id ? read(contract.call('get_positions', addr(id))) as Promise<{ supply: Held; collateral: Held; liabilities: Held }> : null,
    id ? balances(id, BLEND_COINS.map(c => TRADE_TOKEN[c])) : BLEND_COINS.map(() => 0), ...BLEND_COINS.map(c => read(contract.call('get_reserve', addr(TRADE_TOKEN[c]))) as Promise<Reserve>)] as const);
  const known = puts(), vaults = Object.fromEntries(BLEND_COINS.map((coin, i): [BlendCoin, Vault] => {
    const { config: c, data: d } = reserves[i], lent = worth(BigInt(pos?.supply[c.index] ?? 0), d.b_rate), put = id ? known[slot(id, coin)] : undefined;
    if (id && lent && put === undefined) note(id, coin, lent);
    const supplied = worth(d.b_supply, d.b_rate), borrowed = worth(d.d_supply, d.d_rate);
    const yearly = supplyRate({ util: c.util / ONE, base: c.r_base / ONE, one: c.r_one / ONE, two: c.r_two / ONE, three: c.r_three / ONE, mod: Number(d.ir_mod) / ONE }, supplied ? borrowed / supplied : 0, share);
    return [coin, { coin, wallet: held[i], lent, earned: Math.max(0, lent - (put ?? lent)), since: put !== undefined, rate: perSecond(lent, yearly), at: Date.now(), yearly, supplied, borrowed, price: prices[i] }];
  })) as Record<BlendCoin, Vault>;
  const [x, u] = reserves, loan = { collateral: worth(BigInt(pos?.collateral[x.config.index] ?? 0), x.data.b_rate), debt: worth(BigInt(pos?.liabilities[u.config.index] ?? 0), u.data.d_rate), price: prices[0] / prices[1], c: x.config.c_factor / ONE, l: u.config.l_factor / ONE };
  const main = last && vaults[last].lent ? vaults[last] : BLEND_COINS.map(c => vaults[c]).reduce((a, b) => b.lent * b.price > a.lent * a.price ? b : a);
  return { vaults, main, loan, owes: loan.debt > DUST, lock: enough(loan, ASK) };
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

export interface Moved { amount: number; hash: string; ledger: number; coin: TradeCoin; /** en un cambio, lo que se recibió */ got?: { coin: TradeCoin; amount: number } }
const me = () => loadWallet()?.id ?? '';
export async function lend(coin: BlendCoin, amount: number, signed?: () => void): Promise<Moved> {
  const id = me(), had = id ? (await readBlend(id)).vaults[coin].lent : 0, { hash, ledger } = await request([[TRADE_TOKEN[coin], amount, SUPPLY]], signed);
  // Blend redondea hacia abajo al dar sus fichas: se cuenta desde lo que de verdad quedó, o los intereses empezarían en negativo
  const real = had ? amount : await readBlend(id).then(s => Math.min(amount, s.vaults[coin].lent || amount), () => amount);
  note(id, coin, (had ? puts()[slot(id, coin)] ?? had : 0) + real); last = coin;
  return { coin, amount, hash, ledger };
}
/** retira todo: Blend entrega como máximo lo que hay, así que se pide un poco más para incluir los intereses del último ledger */
export async function takeBack(coin: BlendCoin, signed?: () => void): Promise<Moved> {
  const id = me(), { lent, wallet } = (await readBlend(id)).vaults[coin], { hash, ledger } = await request([[TRADE_TOKEN[coin], lent * 1.05 + 1, WITHDRAW]], signed);
  note(id, coin, null);
  const got = await balances(id, [TRADE_TOKEN[coin]]).then(([now]) => now - wallet, () => lent);
  return { coin, amount: got > 0 ? got : lent, hash, ledger };
}
/** cambia un activo por otro en Soroswap */
export async function swap(path: TradeCoin[], amount: number, min: number, signed?: () => void): Promise<Moved> {
  const r = await trade(path, amount, min, signed);
  return { coin: path[0], amount, hash: r.hash, ledger: r.ledger, got: { coin: path.at(-1)!, amount: r.received } };
}
/** deja XLM de garantía y pide dólares, todo en la misma transacción: o pasan las dos cosas o ninguna */
export async function borrow(signed?: () => void): Promise<Moved> {
  const { lock } = await readBlend(me());
  return { coin: 'USDC', amount: ASK, ...await request([[XLM, lock, LOCK], [USDC, ASK, BORROW]], signed) };
}
/** garantía que hay que dejar por los intereses que no se alcanzaron a pagar */
export const leftover = (o: Loan, paid: number) => { const owed = Math.max(0, o.debt - paid) * 1.02 + 0.00001; return Math.max(0.01, owed * 2 / (o.price * o.c * o.l)); };
/** devuelve los dólares y recupera la garantía. Los intereses se deben en dólares que el jugador no tiene: por eso queda una pizca */
export async function repay(signed?: () => void): Promise<Moved> {
  const { vaults: { USDC: { wallet: usdc } }, loan } = await readBlend(me()), pay = Math.min(usdc, loan.debt * 1.01), rest = pay > loan.debt ? 0 : leftover(loan, pay), back = rest ? loan.collateral - rest : loan.collateral * 1.05 + 1;
  if (pay <= 0 || back <= 0) throw new ChainError(tr('No tienes USDC de Blend para devolver. Consíguelos en Intercambiar'));
  return { coin: 'XLM', amount: Math.min(back, loan.collateral), ...await request([[USDC, pay, REPAY], [XLM, back, UNLOCK]], signed) };
}

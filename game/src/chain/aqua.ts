// Aquarius de verdad: su pool de XLM y AQUA en testnet, que reparte premios en AQUA cada segundo. Es de Aquarius, no nuestro: el dinero
// va de la wallet del jugador al pool y vuelve, y solo su passkey puede moverlo. El AQUA es el de su red de pruebas.
import { Address, Contract, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import { tr } from '../i18n';
import type { Moved } from './blend';
import { hopOut } from '../world/economy';
import { pairUp, type Drip } from '../world/tides';
import deployment from './deployment.testnet.json';
import { balances, ChainError, read, submit } from './net';
import { loadWallet } from './session';

const ONE = 1e7,
  SLIP = 0.99,
  { pool: POOL, aqua: AQUA } = deployment.aquarius,
  XLM = deployment.dex.xlm,
  contract = new Contract(POOL);
export interface AquaState {
  wallet: { xlm: number; aqua: number };
  pool: { xlm: number; aqua: number };
  /** lo aportado: qué parte del pool es y cuánto se recibiría al retirarlo ahora */ mine: {
    shares: bigint;
    part: number;
    xlm: number;
    aqua: number;
  };
  drip: Drip;
  /** premios de todo el pool, AQUA por segundo */ flow: number;
}
const addr = (a: string) => new Address(a).toScVal(),
  u128 = (n: bigint) => nativeToScVal(n, { type: 'u128' }),
  raw = (n: number) => BigInt(Math.floor(n * ONE + 1e-6)),
  list = (...n: bigint[]) => xdr.ScVal.scvVec(n.map(u128));
const NOBODY = POOL;

export async function readAqua(id: string | null): Promise<AquaState> {
  const [held, reserves, total, shares, info] = await Promise.all([
    id ? balances(id, [XLM, AQUA]) : [0, 0],
    read(contract.call('get_reserves')) as Promise<bigint[]>,
    read(contract.call('get_total_shares')) as Promise<bigint>,
    id ? (read(contract.call('get_user_shares', addr(id))) as Promise<bigint>) : 0n,
    read(contract.call('get_rewards_info', addr(id ?? NOBODY))) as Promise<Record<string, bigint>>,
  ]);
  const [xlm, aqua] = reserves.map(x => Number(x) / ONE),
    part = total ? Number(shares) / Number(total) : 0,
    n = (k: string) => Number(info[k] ?? 0),
    ends = n('exp_at') * 1000,
    flow = ends > Date.now() ? n('tps') / ONE : 0;
  return {
    wallet: { xlm: held[0], aqua: held[1] },
    pool: { xlm, aqua },
    mine: { shares, part, xlm: xlm * part, aqua: aqua * part },
    flow,
    drip: {
      earned: n('to_claim') / ONE,
      rate: n('working_supply') ? (flow * n('working_balance')) / n('working_supply') : 0,
      at: Date.now(),
      ends,
    },
  };
}
/** AQUA que darían por estos XLM: el mercado cobra 0,30 % y sigue x·y=k, igual que los del DEX */
export const quote = (s: AquaState, xlm: number) =>
  hopOut({ a: 'AQUA', b: 'XLM', ra: s.pool.aqua, rb: s.pool.xlm }, 'XLM', xlm);

type Tell = (hash?: string) => void;
async function call(name: string, args: xdr.ScVal[], signed?: Tell) {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  const { explain, passkeySign } = await import('./wallet'),
    op = contract.call(name, addr(w.id), ...args);
  if (op.body.type !== 'invokeHostFunction') throw new Error('invoke');
  try {
    const sign = await passkeySign();
    // los premios se calculan con la hora: sin margen, lo simulado un segundo antes puede no alcanzar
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
        tr('Aquarius no aceptó la operación. No se movió nada: inténtalo otra vez en un momento'),
        e.code,
      );
    throw explain(e);
  }
}
const me = () => loadWallet()?.id ?? '';

/** cambia XLM por AQUA en el mismo pool */
export async function getAqua(xlm: number, signed?: Tell): Promise<Moved> {
  const least = quote(await readAqua(me()), xlm) * SLIP,
    r = await call(
      'swap',
      [nativeToScVal(0, { type: 'u32' }), nativeToScVal(1, { type: 'u32' }), u128(raw(xlm)), u128(raw(least))],
      signed,
    );
  return {
    coin: 'XLM',
    amount: xlm,
    hash: r.hash,
    ledger: r.ledger,
    got: { coin: 'AQUA', amount: Number(r.value as bigint) / ONE },
  };
}
/** aporta las dos monedas en la proporción del pool; lo que sobre no sale de la wallet */
export async function join(signed?: Tell): Promise<Moved> {
  const s = await readAqua(me()),
    give = pairUp(s.wallet.xlm, s.wallet.aqua, s.pool);
  if (give.xlm < 1e-3) throw new ChainError(tr('Te falta AQUA para aportar. Consíguelo en el paso 1'));
  const want = list(raw(give.xlm), raw(give.aqua)),
    least = (await read(contract.call('estimate_deposit', want))) as bigint;
  const r = await call('deposit', [want, u128((least * 99n) / 100n)], signed),
    [put] = r.value as [bigint[], bigint];
  return {
    coin: 'XLM',
    amount: Number(put[0]) / ONE,
    hash: r.hash,
    ledger: r.ledger,
    got: { coin: 'AQUA', amount: Number(put[1]) / ONE },
  };
}
/** retira todo lo aportado; los premios sin cobrar se quedan esperando */
export async function leave(signed?: Tell): Promise<Moved> {
  const { mine } = await readAqua(me()),
    r = await call('withdraw', [u128(mine.shares), list(raw(mine.xlm * SLIP), raw(mine.aqua * SLIP))], signed),
    out = r.value as bigint[];
  return {
    coin: 'XLM',
    amount: Number(out[0]) / ONE,
    hash: r.hash,
    ledger: r.ledger,
    got: { coin: 'AQUA', amount: Number(out[1]) / ONE },
  };
}
export async function claim(signed?: Tell): Promise<Moved> {
  const r = await call('claim', [], signed);
  return { coin: 'AQUA', amount: Number(r.value as bigint) / ONE, hash: r.hash, ledger: r.ledger };
}

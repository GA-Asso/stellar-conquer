// Cliente del contrato Duel, desplegado dos veces: en una se apuesta en XLM y en la otra en USDC. Mover dinero pide
// siempre la passkey: la sesión de juego no tiene permiso para esto. Cobrar no pide firma, porque el contrato solo paga
// a su dueño.
import { Address, Contract, nativeToScVal, scValToNative, xdr } from '@stellar/stellar-sdk';
import deployment from './deployment.testnet.json';
import { battleArgs, MESSAGES as BATTLE } from './galaxy';
import { ChainError, read, server, submit } from './net';
import { loadWallet, saveWallet } from './session';
import { tr } from '../i18n';

export type Coin = 'XLM' | 'USDC';
export const COINS: Coin[] = ['XLM', 'USDC'];
const MARKET: Record<Coin, Contract> = {
    XLM: new Contract(deployment.contracts.duel),
    USDC: new Contract(deployment.contracts.duelUsdc),
  },
  ONE = 1e7;
export const BET_SECONDS = 90;
export type Result = 'open' | 'won' | 'lost';
export interface Duel {
  coin: Coin;
  pilot: string;
  id: number;
  planet: string;
  faction: number;
  level: number;
  opened: number;
  stake: number;
  backed: number;
  against: number;
  result: Result;
  pilotPaid: boolean;
  /** lo que puso esta wallet y aún no cobra */
  mine: { win: number; lose: number } | null;
}
const MESSAGES: Record<number, string> = {
  1: tr('El monto va de 1 a 500'),
  2: tr('Ese duelo no existe'),
  3: tr('Las apuestas ya cerraron'),
  4: tr('Ese lado ya está lleno'),
  5: tr('Solo puedes apostar por ti'),
  6: tr('La batalla sigue en curso'),
  7: tr('No hay nada que cobrar'),
};
const RESULTS: Result[] = ['open', 'won', 'lost'];
const addr = (id: string) => new Address(id).toScVal();
const u32 = (n: number) => nativeToScVal(n, { type: 'u32' });
const i128 = (n: number) => nativeToScVal(BigInt(Math.round(n * ONE)), { type: 'i128' });
const func = (coin: Coin, method: string, ...args: xdr.ScVal[]) =>
  (MARKET[coin].call(method, ...args).body as Extract<xdr.OperationBody, { type: 'invokeHostFunction' }>)
    .invokeHostFunctionOp.hostFunction;

/** llamada que mueve dinero del jugador: la firma su passkey */
async function pay(coin: Coin, says: Record<number, string>, method: string, ...args: xdr.ScVal[]) {
  const { explain, passkeySign } = await import('./wallet');
  try {
    return await submit(func(coin, method, ...args), [], await passkeySign());
  } catch (e) {
    if (e instanceof ChainError)
      throw e.code
        ? new ChainError(says[e.code] ?? tr('Stellar no aceptó la transacción'), e.code)
        : /balance|HostError/i.test(e.message)
          ? new ChainError(tr('Stellar no aceptó la apuesta. Revisa que tengas {0} suficientes', coin))
          : e;
    throw explain(e);
  }
}
const me = () => {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  return w;
};

/** abre la batalla y apuesta por uno mismo, con una sola firma */
export async function openDuel(
  slug: string,
  faction: number,
  stake: number,
  coin: Coin,
  onReady?: () => void,
): Promise<{ id: number; seed: number }> {
  const args = await battleArgs(slug, faction),
    w = me();
  onReady?.();
  // abrir pasa por Galaxy: salvo el monto, los rechazos son suyos y sus números significan otra cosa
  const r = await pay(coin, { ...BATTLE, 1: MESSAGES[1] }, 'open', addr(w.id), i128(stake), ...args);
  saveWallet({ ...w, faction });
  const { id, seed } = r.value as { id: number; seed: number };
  return { id, seed };
}
export async function placeBet(d: Duel, win: boolean, amount: number) {
  await pay(d.coin, MESSAGES, 'bet', addr(me().id), addr(d.pilot), u32(d.id), nativeToScVal(win), i128(amount));
}
/** cobra lo que toque de un duelo terminado; devuelve lo recibido */
export async function claim(coin: Coin, pilot: string, duel: number): Promise<number> {
  try {
    return Number((await submit(func(coin, 'claim', addr(me().id), addr(pilot), u32(duel)))).value) / ONE;
  } catch (e) {
    throw e instanceof ChainError && e.code ? new ChainError(MESSAGES[e.code] ?? e.message, e.code) : e;
  }
}

type Raw = {
  pilot: string;
  id: number;
  planet: string;
  faction: number;
  level: number;
  opened: bigint;
  stake: bigint;
  backed: bigint;
  against: bigint;
  result: number;
  pilot_paid: boolean;
};
/** los últimos duelos y lo que esta wallet tiene en cada uno; no cuesta nada ni pide firma */
export async function readDuels(): Promise<Duel[]> {
  return (await Promise.all(COINS.map(readMarket)))
    .flat()
    .sort((a, b) => b.opened - a.opened)
    .slice(0, 12);
}
async function readMarket(coin: Coin): Promise<Duel[]> {
  const raw = (await read(MARKET[coin].call('recent'))) as Raw[],
    id = loadWallet()?.id,
    bets = new Map<string, { win: number; lose: number }>();
  if (id && raw.length) {
    const { entries } = await server.getLedgerEntries(
      ...raw.map(d =>
        xdr.LedgerKey.contractData(
          new xdr.LedgerKeyContractData({
            contract: MARKET[coin].address().toScAddress(),
            durability: xdr.ContractDataDurability.persistent,
            key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Bet'), addr(d.pilot), u32(d.id), addr(id)]),
          }),
        ),
      ),
    );
    for (const e of entries)
      if (e.val.type === 'contractData') {
        const [, pilot, duel] = scValToNative(e.val.contractData.key) as [string, string, number],
          b = scValToNative(e.val.contractData.val) as { win: bigint; lose: bigint };
        bets.set(pilot + duel, { win: Number(b.win) / ONE, lose: Number(b.lose) / ONE });
      }
  }
  return raw.map(d => ({
    coin,
    pilot: d.pilot,
    id: d.id,
    planet: d.planet,
    faction: d.faction,
    level: d.level,
    opened: Number(d.opened),
    stake: Number(d.stake) / ONE,
    backed: Number(d.backed) / ONE,
    against: Number(d.against) / ONE,
    result: RESULTS[d.result],
    pilotPaid: d.pilot_paid,
    mine:
      d.pilot === id
        ? d.pilot_paid
          ? null
          : { win: Number(d.stake) / ONE, lose: 0 }
        : (bets.get(d.pilot + d.id) ?? null),
  }));
}

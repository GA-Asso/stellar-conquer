// Cliente del contrato Forecast: qué bando controlará un planeta a cierta hora. Abrir y apostar mueven dinero, así que
// los firma la passkey. Cobrar no pide firma, porque el contrato solo paga a su dueño.
import { Address, Contract, nativeToScVal, scValToNative, xdr } from '@stellar/stellar-sdk';
import { tr } from '../i18n';
import deployment from './deployment.testnet.json';
import { battleArgs } from './galaxy';
import { ChainError, read, server, submit, type Sent } from './net';
import { loadWallet } from './session';

const ONE = 1e7;
export interface Forecast {
  id: number; planet: string; sponsor: string; prize: number; opened: number; closes: number; ends: number;
  pots: number[];
  /** mientras está abierto, el último dueño observado; al cerrar, el dueño que contó */
  holder: number;
  state: 'open' | 'paid' | 'refunded';
  /** lo que esta wallet puso en cada bando y aún no cobra */
  mine: number[] | null;
  /** el premio lo puso esta wallet y puede volver a ella */
  prizeBack: boolean;
}
const STATES = ['open', 'paid', 'refunded'] as const;
const MESSAGES: Record<number, string> = {
  1: tr('El monto va de 1 a 500'), 2: tr('Ese mercado no existe'), 3: tr('Las apuestas ya cerraron'), 4: tr('Ese bando no existe'),
  5: tr('Un mercado dura entre 10 minutos y 23 horas'), 6: tr('Todavía no llega la hora'), 7: tr('No hay nada que cobrar'), 8: tr('Este planeta no está en el catálogo del contrato'),
};
const market = () => new Contract(deployment.contracts.forecast);
const addr = (id: string) => new Address(id).toScVal();
const u32 = (n: number) => nativeToScVal(n, { type: 'u32' });
const i128 = (n: number) => nativeToScVal(BigInt(Math.round(n * ONE)), { type: 'i128' });
const func = (method: string, ...args: xdr.ScVal[]) => (market().call(method, ...args).body as Extract<xdr.OperationBody, { type: 'invokeHostFunction' }>).invokeHostFunctionOp.hostFunction;
const me = () => { const w = loadWallet(); if (!w) throw new ChainError(tr('Primero crea tu wallet')); return w.id; };

async function pay(method: string, ...args: xdr.ScVal[]): Promise<Sent> {
  const { explain, passkeySign } = await import('./wallet');
  try { return await submit(func(method, ...args), [], await passkeySign()); } catch (e) {
    if (!(e instanceof ChainError)) throw explain(e);
    if (e.code) throw new ChainError(MESSAGES[e.code] ?? tr('Stellar no aceptó la transacción'), e.code);
    throw /balance|HostError/i.test(e.message) ? new ChainError(tr('Stellar no aceptó la apuesta. Revisa que tengas {0} suficientes', 'XLM')) : e;
  }
}

/** abre un mercado sobre un planeta y deposita el premio */
export async function openForecast(slug: string, prize: number, seconds: number): Promise<string> {
  const [, ...planet] = await battleArgs(slug, 0);  // planeta, defensa, dueño inicial y su prueba en el catálogo
  return (await pay('open', addr(me()), i128(prize), nativeToScVal(seconds, { type: 'u64' }), ...planet)).hash;
}
export async function betOn(id: number, faction: number, amount: number): Promise<string> {
  return (await pay('bet', addr(me()), u32(id), u32(faction), i128(amount))).hash;
}
/** cierra el mercado si hace falta y cobra lo que toque */
export async function collect(id: number): Promise<{ amount: number; hash: string }> {
  try {
    const r = await submit(func('claim', addr(me()), u32(id)));
    return { amount: Number(r.value) / ONE, hash: r.hash };
  } catch (e) { throw e instanceof ChainError && e.code ? new ChainError(MESSAGES[e.code] ?? e.message, e.code) : e; }
}

interface Raw { id: number; planet: string; sponsor: string; prize: bigint; opened: bigint; closes: bigint; ends: bigint; pots: bigint[]; seen: { faction: number }; state: number; prize_back: boolean }
/** los últimos mercados y lo que esta wallet tiene en cada uno; no cuesta nada ni pide firma */
export async function readForecasts(): Promise<Forecast[]> {
  const raw = await read(market().call('recent')) as Raw[], id = loadWallet()?.id, bets = new Map<number, number[]>();
  if (id && raw.length) {
    const { entries } = await server.getLedgerEntries(...raw.map(f => xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
      contract: market().address().toScAddress(), durability: xdr.ContractDataDurability.persistent, key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Bet'), u32(f.id), addr(id)]),
    }))));
    for (const e of entries) if (e.val.type === 'contractData') bets.set((scValToNative(e.val.contractData.key) as [string, number])[1], (scValToNative(e.val.contractData.val) as bigint[]).map(b => Number(b) / ONE));
  }
  return raw.map(f => ({
    id: f.id, planet: f.planet, sponsor: f.sponsor, prize: Number(f.prize) / ONE, opened: Number(f.opened), closes: Number(f.closes), ends: Number(f.ends),
    pots: f.pots.map(p => Number(p) / ONE), holder: f.seen.faction, state: STATES[f.state], mine: bets.get(f.id) ?? null, prizeBack: f.sponsor === id && !f.prize_back,
  }));
}

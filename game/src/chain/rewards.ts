// Cliente del contrato Rewards: trae a la wallet el premio de cada victoria comprobada y cobra lo que se gasta. El premio no
// pide firma, porque el contrato solo puede pagar a quien ganó; gastar sí la pide. El contrato tiene además `cash`, que paga
// lo que diga el navegador hasta un tope diario: el juego no la usa, porque eso no se puede comprobar.
import { Address, Contract, nativeToScVal, type xdr } from '@stellar/stellar-sdk';
import { GAME_ASSETS, type Asset } from '../world/economy';
import { tr } from '../i18n';
import deployment from './deployment.testnet.json';
import { ChainError, submit, type Sent } from './net';
import { loadWallet } from './session';

const contract = new Contract(deployment.contracts.rewards),
  ONE = 1e7,
  OWED = 'stellar-conquer.owed';
export type Amounts = Partial<Record<Asset, number>>;
const MESSAGES: Record<number, string> = {
  1: tr('Galaxy no tiene registrada esa victoria'),
  2: tr('Esa victoria ya se pagó'),
  3: tr('El fondo de premios ya repartió todo lo de hoy. Vuelve mañana'),
  5: tr('Esa cantidad no es válida'),
};
/** el contrato espera siempre las cuatro monedas en el orden de GAME_ASSETS */
export const toRaw = (a: Amounts): bigint[] => GAME_ASSETS.map(c => BigInt(Math.floor((a[c] ?? 0) * ONE + 1e-3)));
export const fromRaw = (v: bigint[]): Amounts =>
  Object.fromEntries(GAME_ASSETS.map((c, i) => [c, Number(v[i]) / ONE]).filter(([, n]) => n));
const vec = (a: Amounts) => nativeToScVal(toRaw(a).map(n => nativeToScVal(n, { type: 'i128' })));
const who = () => {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  return new Address(w.id).toScVal();
};

async function call(signed: boolean, method: string, ...args: xdr.ScVal[]): Promise<Sent> {
  const { invokeHostFunctionOp: op } = contract.call(method, ...args).body as Extract<
    xdr.OperationBody,
    { type: 'invokeHostFunction' }
  >;
  const wallet = signed ? await import('./wallet') : null;
  try {
    return await submit(op.hostFunction, [], await wallet?.passkeySign());
  } catch (e) {
    if (e instanceof ChainError && MESSAGES[e.code]) throw new ChainError(MESSAGES[e.code], e.code);
    throw wallet ? wallet.explain(e) : e;
  }
}

/** victorias que la red ya confirmó pero cuyo premio no llegó: se guarda la semilla para cobrarlas después */
interface Owed {
  id: string;
  seed: number;
}
const owed = (): Owed[] => {
  try {
    return JSON.parse(localStorage.getItem(OWED) ?? '[]') as Owed[];
  } catch {
    return [];
  }
};
const keep = (list: Owed[]) => {
  try {
    localStorage.setItem(OWED, JSON.stringify(list));
  } catch {
    /* sin almacenamiento */
  }
};

/** cobra el premio de una victoria; si la red falla queda apuntado para `collectOwed` */
export async function claimWin(seed: number): Promise<{ paid: Amounts; hash: string }> {
  const id = loadWallet()?.id;
  if (id && !owed().some(o => o.id === id && o.seed === seed)) keep([...owed(), { id, seed }]);
  try {
    const r = await call(false, 'win', who(), nativeToScVal(seed, { type: 'u32' }));
    keep(owed().filter(o => o.id !== id || o.seed !== seed));
    return { paid: fromRaw(r.value as bigint[]), hash: r.hash };
  } catch (e) {
    // no hay victoria o ya se pagó: insistir no sirve
    if (e instanceof ChainError && (e.code === 1 || e.code === 2))
      keep(owed().filter(o => o.id !== id || o.seed !== seed));
    throw e;
  }
}
/** premios que quedaron pendientes; devuelve la suma de lo que llegó */
export async function collectOwed(): Promise<Amounts> {
  const id = loadWallet()?.id,
    sum: Amounts = {};
  for (const o of owed().filter(x => x.id === id)) {
    const got = await claimWin(o.seed).catch(() => null);
    if (got) for (const [c, n] of Object.entries(got.paid) as [Asset, number][]) sum[c] = (sum[c] ?? 0) + n;
  }
  return sum;
}

/** paga desde la wallet: la mitad del STAR se quema y el resto vuelve al fondo de premios */
export const spend = async (item: string, cost: Amounts): Promise<string> =>
  (await call(true, 'spend', who(), nativeToScVal(item, { type: 'string' }), vec(cost))).hash;

// Cliente del contrato Mine: lo que producen tus planetas. Extraer no pide firma, porque el contrato solo puede enviar
// los recursos a su dueño. Construir los quema, así que lo firma tu passkey.
import { Address, Contract, nativeToScVal, scValToNative, xdr } from '@stellar/stellar-sdk';
import deployment from './deployment.testnet.json';
import { ChainError, read, server, submit } from './net';
import { loadWallet } from './session';
import { tr } from '../i18n';

const contract = new Contract(deployment.contracts.mine), ONE = 1e7;
const { LITHIUM, HELIUM3, TITANIUM, ICE } = deployment.resources, TOKENS = [LITHIUM, HELIUM3, TITANIUM, ICE];
export interface Site { slug: string; kind: number; ready: number; perHour: number; cap: number; robot: boolean; satellite: boolean }
export type Craft = 'robot' | 'satellite';
const MESSAGES: Record<number, string> = {
  1: tr('Ese planeta aún no lo conquista nadie'), 2: tr('Ese planeta ya es de otro piloto'), 3: tr('Ya está construido'), 4: tr('Todavía no hay nada que extraer'),
};
const str = (s: string) => nativeToScVal(s, { type: 'string' });
const func = (method: string, ...args: xdr.ScVal[]) => (contract.call(method, ...args).body as Extract<xdr.OperationBody, { type: 'invokeHostFunction' }>).invokeHostFunctionOp.hostFunction;
const known = (e: unknown) => e instanceof ChainError && e.code && MESSAGES[e.code] ? new ChainError(MESSAGES[e.code], e.code) : null;

export async function extract(slug: string): Promise<number> {
  try { return Number((await submit(func('mine', str(slug)))).value) / ONE; } catch (e) { throw known(e) ?? new ChainError(tr('Stellar no completó el paso. Inténtalo de nuevo')); }
}
export async function build(slug: string, craft: Craft) {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  const { explain, passkeySign } = await import('./wallet');
  try {
    await submit(func('build', new Address(w.id).toScVal(), str(slug), nativeToScVal(craft === 'robot' ? 0 : 1, { type: 'u32' })), [], await passkeySign());
  } catch (e) { throw known(e) ?? explain(e); }
}

type Raw = { kind: number; ready: bigint; per_hour: bigint; cap: bigint; robot: boolean; satellite: boolean };
export async function readSites(slugs: string[]): Promise<Site[]> {
  const pages: string[][] = [];
  for (let i = 0; i < slugs.length; i += 25) pages.push(slugs.slice(i, i + 25));
  const all = await Promise.all(pages.map(p => read(contract.call('yields', nativeToScVal(p.map(str)))) as Promise<[string, Raw][]>));
  return all.flat().map(([slug, y]) => ({ slug, kind: y.kind, ready: Number(y.ready) / ONE, perHour: Number(y.per_hour) / ONE, cap: Number(y.cap) / ONE, robot: y.robot, satellite: y.satellite }));
}

/** saldo de los cuatro recursos y del USDC, en una sola consulta */
export async function readBalances(id: string): Promise<{ resources: number[]; usdc: number }> {
  const tokens = [...TOKENS, deployment.cctp.usdc], out = new Map<string, number>();
  const { entries } = await server.getLedgerEntries(...tokens.map(t => xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(t).toScAddress(), durability: xdr.ContractDataDurability.persistent, key: nativeToScVal([xdr.ScVal.scvSymbol('Balance'), new Address(id).toScVal()]),
  }))));
  for (const e of entries) if (e.val.type === 'contractData') {
    const d = e.val.contractData;
    out.set(Address.fromScAddress(d.contract).toString(), Number((scValToNative(d.val) as { amount: bigint }).amount) / ONE);
  }
  return { resources: TOKENS.map(t => out.get(t) ?? 0), usdc: out.get(deployment.cctp.usdc) ?? 0 };
}

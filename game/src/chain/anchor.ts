// Cliente del contrato Anchor, que devuelve a su precio los mercados de STAR, LMN, MTL y NRG. Cualquiera puede llamarlo y
// no pide firma: lo paga la cuenta de gas, y el contrato opera solo con su propia reserva.
import { Address, Contract, type xdr } from '@stellar/stellar-sdk';
import type { Asset, Pool } from '../world/economy';
import deployment from './deployment.testnet.json';
import { submit } from './net';

/** XLM por moneda; los mismos precios que se le dan al contrato al desplegarlo (infra/deploy-anchor.sh) */
export const PEG: Partial<Record<Asset, number>> = { STAR: 1, LMN: 0.1, MTL: 0.15, NRG: 0.25 };
const BAND = 0.02,
  WAIT = 60_000;
const id = deployment.contracts.anchor,
  last = new Map<Asset, number>();

/** monedas cuyo mercado contra XLM se alejó de su precio más de lo que el contrato deja pasar */
export const astray = (pools: Pool[]): Asset[] =>
  pools
    .filter(p => p.a === 'XLM' || p.b === 'XLM')
    .map(p => (p.a === 'XLM' ? { a: p.b, price: p.ra / p.rb } : { a: p.a, price: p.rb / p.ra }))
    .filter(({ a, price }) => PEG[a] && Math.abs(price / PEG[a] - 1) > BAND)
    .map(p => p.a);

/** pide que vuelvan a su precio; responde si alguno se movió. Un fallo no molesta al jugador: el precio se queda como estaba */
export async function steady(pools: Pool[]): Promise<boolean> {
  let moved = false;
  // de una en una: comparten la cuenta que paga
  for (const a of astray(pools)) {
    if (Date.now() - (last.get(a) ?? 0) < WAIT) continue;
    last.set(a, Date.now());
    const token = (deployment.assets as Partial<Record<Asset, string>>)[a]!;
    const { invokeHostFunctionOp: op } = new Contract(id).call('settle', new Address(token).toScVal()).body as Extract<
      xdr.OperationBody,
      { type: 'invokeHostFunction' }
    >;
    try {
      await submit(op.hostFunction);
      moved = true;
    } catch (e) {
      console.warn(`Sin corregir el precio de ${a}:`, e);
    }
  }
  return moved;
}

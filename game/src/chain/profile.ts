// Cliente del contrato Profile: el nombre y la bio que un jugador decide hacer públicos. Lo firma la passkey, porque la
// sesión de juego solo sirve para Galaxy.
import { Address, Contract, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import { tr } from '../i18n';
import { BIO_MAX, clean, NAME_MAX } from '../world/profile';
import deployment from './deployment.testnet.json';
import { ChainError, stored, submit } from './net';
import { loadWallet } from './session';

export interface PublicProfile {
  name: string;
  bio: string;
}
const ID = deployment.contracts.profile;
const MESSAGES: Record<number, string> = {
  1: tr('El contrato no aceptó ese nombre'),
  2: tr('El contrato no aceptó esa bio'),
};

async function send(method: string, ...texts: string[]): Promise<string> {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  const { explain, passkeySign } = await import('./wallet');
  const { invokeHostFunctionOp } = new Contract(ID).call(
    method,
    new Address(w.id).toScVal(),
    ...texts.map(t => nativeToScVal(t, { type: 'string' })),
  ).body as Extract<xdr.OperationBody, { type: 'invokeHostFunction' }>;
  try {
    return (await submit(invokeHostFunctionOp.hostFunction, [], await passkeySign())).hash;
  } catch (e) {
    throw e instanceof ChainError && e.code
      ? new ChainError(MESSAGES[e.code] ?? tr('Stellar no aceptó la transacción'), e.code)
      : explain(e);
  }
}
/** hace público el perfil, o cambia el que ya había */
export const publishProfile = (p: PublicProfile) => send('set', p.name, p.bio);
export const clearProfile = () => send('clear');

/** perfiles públicos de estos jugadores. Cualquiera pudo escribirlos sin pasar por el juego: se limpian al leer */
export async function readProfiles(ids: string[]): Promise<Map<string, PublicProfile>> {
  const out = new Map<string, PublicProfile>();
  for (const [[, id], v] of await stored<{ name: unknown; bio: unknown }>(
    ID,
    ids.map(id => [xdr.ScVal.scvSymbol('Profile'), new Address(id).toScVal()]),
  )) {
    const name = clean(String(v.name), NAME_MAX);
    if (name) out.set(String(id), { name, bio: clean(String(v.bio), BIO_MAX) });
  }
  return out;
}

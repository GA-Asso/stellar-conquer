// La wallet del jugador: una cuenta-contrato de OpenZeppelin cuya dueña es una passkey (huella, cara o llave física).
// Sin extensión, sin frase semilla y sin servidor nuestro.
//
// 1. `createWallet` crea la passkey y despliega la cuenta.
// 2. `claimFunds` pide a Friendbot XLM de prueba para la cuenta.
// 3. `openSession` firma con la passkey una regla en la propia cuenta: durante 24 h una llave temporal puede llamar
//    al contrato Galaxy, y a nada más. Por eso las batallas no piden la huella cada vez.
import { tr } from '../i18n';
import './buffer';
import {
  createCallContractContext,
  createEd25519Signer,
  Ed25519Signer,
  IndexedDBStorage,
  KNOWN_AUTH_DIGEST_SCHEMES,
  signAuthEntryWithSigners,
  SmartAccountKit,
} from 'smart-account-kit';
import { hash, Keypair, xdr } from '@stellar/stellar-sdk';
import deployment from './deployment.testnet.json';
import { balance, ChainError, friendbot, PASSPHRASE, RPC, server, submit, retry } from './net';
import { loadWallet, saveWallet, sessionReady, type Wallet } from './session';

const A = deployment.smartAccount,
  GALAXY = deployment.contracts.galaxy;
const HORIZON = 'https://horizon-testnet.stellar.org';
const DAY = 17_280,
  LEDGER_MS = 5_000;

let made: SmartAccountKit | null = null;
function kit(): SmartAccountKit {
  if (made) return made;
  made = new SmartAccountKit({
    rpcUrl: RPC,
    networkPassphrase: PASSPHRASE,
    accountWasmHash: A.wasm,
    webauthnVerifierAddress: A.webauthnVerifier,
    ed25519VerifierAddress: A.ed25519Verifier,
    storage: new IndexedDBStorage(),
    rpName: 'Stellar Conquer',
    relayerUrl: location.origin,
  });
  // el kit entrega {función, autorizaciones} a un relayer; en testnet ese papel lo hace la cuenta de gas
  made.relayer!.send = async (func, auth) => {
    try {
      const r = await submit(
        xdr.HostFunction.fromXdr(func, 'base64'),
        auth.map(a => xdr.SorobanAuthorizationEntry.fromXdr(a, 'base64')),
      );
      return { success: true, hash: r.hash, status: 'confirmed' };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : String(e) };
    }
  };
  // algunas llaves solo dan un secreto propio (PRF, el de la dirección de depósito) si se pide al crear la passkey
  const { webAuthn } = made as unknown as {
      webAuthn: { startRegistration(o: { optionsJSON: object }): Promise<unknown> };
    },
    register = webAuthn.startRegistration;
  webAuthn.startRegistration = o => register({ ...o, optionsJSON: { ...o.optionsJSON, extensions: { prf: {} } } });
  // al entrar desde otro dispositivo el kit exige la transacción que creó la cuenta. El indexador de testnet la devuelve
  // vacía en las cuentas nuevas, así que se busca en Horizon. El kit la comprueba igual: aquí solo se le dice cuál es.
  const indexer = made.indexer;
  if (indexer) {
    const ask = indexer.lookupWalletCandidates.bind(indexer);
    indexer.lookupWalletCandidates = async credential => {
      const answer = await ask(credential);
      if (answer.complete) return answer;
      const { contracts } = await indexer.lookupByCredentialId(credential);
      const found = await Promise.all(
        contracts.map(c => birth(credential, c.contract_id, Number(c.first_seen_ledger))),
      );
      // la dirección se deriva de la passkey, no puede aparecer otra más tarde: la respuesta vale para el ledger actual
      return {
        schema: 2,
        complete: true,
        indexedThroughLedger: (await server.getLatestLedger()).sequence + 5,
        candidates: found.filter(c => c !== null),
      };
    };
  }
  return made;
}

interface HorizonOp {
  type: string;
  function?: string;
  salt?: string;
  transaction_hash: string;
}
/** la transacción que desplegó la cuenta de una passkey, buscada por su sal en el ledger donde apareció */
async function birth(credential: string, contractId: string, ledger: number) {
  const salt = BigInt(
    `0x${[...hash(Uint8Array.from(credential.match(/../g) ?? [], h => parseInt(h, 16)))].map(b => b.toString(16).padStart(2, '0')).join('')}`,
  ).toString();
  let url: string | null = `${HORIZON}/ledgers/${ledger}/operations?limit=200`;
  while (url) {
    const r = await fetch(url);
    if (!r.ok) return null;
    const page = (await r.json()) as { _embedded: { records: HorizonOp[] }; _links: { next: { href: string } } },
      ops = page._embedded.records;
    const op = ops.find(o => o.function?.endsWith('CreateContractV2') && o.salt === salt);
    if (op)
      return {
        contractId,
        birthWasmHash: A.wasm,
        currentWasmHash: A.wasm,
        creationTransactionHash: op.transaction_hash,
        creationLedger: ledger,
        derivedAddress: true,
        collision: false,
      };
    url = ops.length === 200 ? page._links.next.href : null;
  }
  return null;
}

/** traduce los fallos habituales de passkeys; el resto sale en la consola */
export function explain(e: unknown): Error {
  const raw = e instanceof Error ? `${e.name} ${e.message} ${(e as { cause?: Error }).cause?.name ?? ''}` : String(e);
  console.warn('Wallet:', e);
  if (/NotAllowed|cancel|timed out|abort/i.test(raw))
    return new ChainError(tr('Se canceló la passkey. Puedes intentarlo otra vez'));
  if (/InvalidState/i.test(raw))
    return new ChainError(tr('Este dispositivo ya tiene esa passkey: usa «Ya tengo wallet»'));
  if (/NotSupported/i.test(raw)) return new ChainError(tr('Este dispositivo no admite passkeys'));
  return e instanceof ChainError && !/HostError/.test(e.message)
    ? e
    : new ChainError(tr('Stellar no completó el paso. Inténtalo de nuevo'));
}
async function guard<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    throw explain(e);
  }
}

export const createWallet = (pilot: string): Promise<Wallet> =>
  guard(async () => {
    const r = await kit().createWallet('Stellar Conquer', pilot, {
      autoSubmit: true,
      authenticatorSelection: { residentKey: 'required' },
    });
    if (!r.submitResult?.success) throw r.submitResult?.error ?? new ChainError(tr('La wallet no se desplegó'));
    return saveWallet({ id: r.contractId, credential: r.credentialId, funded: false });
  });

/** entra con una passkey que ya tenía wallet, también desde otro dispositivo */
export const findWallet = (): Promise<Wallet> =>
  guard(async () => {
    const r = await kit().connectWallet({ fresh: true });
    if (!r) throw new ChainError(tr('No encontramos una wallet con esa passkey'));
    const old = loadWallet();
    return saveWallet({
      ...(old?.id === r.contractId ? old : null),
      id: r.contractId,
      credential: r.credentialId,
      funded: (await balance(r.contractId)) > 0,
    });
  });

export const claimFunds = (): Promise<Wallet> =>
  guard(async () => {
    const w = mine();
    if ((await balance(w.id)) === 0) await friendbot(w.id);
    return saveWallet({ ...w, funded: true });
  });

export const openSession = (): Promise<Wallet> =>
  guard(async () => {
    const w = mine(),
      k = await connected(w);
    const { sequence } = await server.getLatestLedger(),
      until = sequence + DAY,
      ends = Date.now() + DAY * LEDGER_MS;
    // si la llave sigue aquí se alarga su regla en vez de acumular reglas viejas en la cuenta
    if (w.session) {
      const again = await k.signAndSubmitAdmin(await k.rules.updateExpiration(w.session.rule, until));
      if (!again.success) throw again.error;
      return saveWallet({ ...w, session: { ...w.session, until, ends } });
    }
    const key = Keypair.random();
    const tx = await k.rules.add(
      createCallContractContext(GALAXY),
      'Stellar Conquer',
      [createEd25519Signer(A.ed25519Verifier, key.rawPublicKey())],
      new Map(),
      until,
    );
    const rule = tx.result.id,
      r = await k.signAndSubmitAdmin(tx);
    if (!r.success) throw r.error;
    return saveWallet({ ...w, session: { rule, secret: key.secret(), until, ends } });
  });

async function connected(w: Wallet): Promise<SmartAccountKit> {
  const k = kit();
  if (k.contractId !== w.id) await k.connectWallet({ contractId: w.id, credentialId: w.credential });
  return k;
}
/** firma con la passkey, para lo que mueve fondos */
export async function passkeySign(): Promise<
  (e: xdr.SorobanAuthorizationEntry) => Promise<xdr.SorobanAuthorizationEntry>
> {
  const k = await retry(() => connected(mine()));
  // la regla 0 es la de la passkey dueña; se indica una vez por cada llamada que cubre la firma (batalla, pago…)
  const count = (i: xdr.SorobanAuthorizedInvocation): number => 1 + i.subInvocations.reduce((n, x) => n + count(x), 0);
  return e => k.signAuthEntry(e, { contextRuleIds: Array<number>(count(e.rootInvocation)).fill(0) });
}

function mine(): Wallet {
  const w = loadWallet();
  if (!w) throw new ChainError(tr('Primero crea tu wallet'));
  return w;
}

/** la wallet lista para jugar y la firma de su sesión; solo vale para llamar a Galaxy */
export function player(): {
  id: string;
  sign: (e: xdr.SorobanAuthorizationEntry) => Promise<xdr.SorobanAuthorizationEntry>;
} {
  const w = loadWallet();
  if (!sessionReady(w)) throw new ChainError(tr('Tu sesión de juego terminó. Ábrela otra vez desde tu wallet'));
  const { session, id } = w,
    signer = Ed25519Signer.fromSecret(session.secret, A.ed25519Verifier);
  return {
    id,
    sign: async entry =>
      signAuthEntryWithSigners(entry, [signer], {
        networkPassphrase: PASSPHRASE,
        authDigestScheme: KNOWN_AUTH_DIGEST_SCHEMES[A.wasm],
        contextRuleIds: [session.rule],
        expiration: Math.min((await server.getLatestLedger()).sequence + 60, session.until),
      }),
  };
}
export { balance };

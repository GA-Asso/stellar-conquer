// Trae USDC desde otra red a la wallet del jugador con CCTP de Circle. Tres pasos: la wallet EVM quema el USDC, Circle
// firma que lo vio y en Stellar se emite USDC nativo. No hay fondos en custodia de nadie ni token envuelto.
//
// La quema se guarda en este navegador antes de esperar: si se cierra la página a medias, se termina al volver.
import { Contract, StrKey, xdr } from '@stellar/stellar-sdk';
import { allowance, approve, balanceOf, burn, CHAINS, feeFor, hookData, MESSENGER, type Chain } from './cctp';
import deployment from './deployment.testnet.json';
import { ChainError, read, submit } from './net';
import { tr } from '../i18n';

const IRIS = 'https://iris-api-sandbox.circle.com',
  PENDING = 'stellar-conquer.bridge';
export interface Call {
  to: string;
  data: string;
}
export interface Eip1193 {
  request(a: { method: string; params?: unknown[] }): Promise<unknown>;
  /** la dirección de depósito manda varias llamadas en una operación y paga la comisión en USDC. Avisa de su resumen antes de mandarla */
  batch?(calls: Call[], ready: (op: string, block: number) => void): Promise<void>;
}
export interface EvmWallet {
  name: string;
  icon: string;
  provider: Eip1193;
}
export interface Pending {
  domain: number;
  /** transacción que quemó el USDC; vacía mientras una operación no entra en la red */ hash: string;
  amount: string;
  to: string;
  op?: string;
  from?: string;
  /** bloque desde el que buscar la operación */ block?: number;
}

/** wallets EVM instaladas: cada una se anuncia sola (EIP-6963); si ninguna lo hace, la que haya en `window.ethereum` */
export async function evmWallets(): Promise<EvmWallet[]> {
  const found = new Map<string, EvmWallet>();
  const hear = (e: Event) => {
    const { info, provider } = (
      e as CustomEvent<{ info: { uuid: string; name: string; icon: string }; provider: Eip1193 }>
    ).detail;
    found.set(info.uuid, { name: info.name, icon: /^data:image\//.test(info.icon) ? info.icon : '', provider });
  };
  window.addEventListener('eip6963:announceProvider', hear);
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  await new Promise(ok => setTimeout(ok, 250));
  window.removeEventListener('eip6963:announceProvider', hear);
  const old = (window as unknown as { ethereum?: Eip1193 }).ethereum;
  if (!found.size && old) found.set('old', { name: tr('Wallet del navegador'), icon: '', provider: old });
  return [...found.values()];
}

/** conecta la wallet y la pone en la red elegida */
export async function connect(p: Eip1193, c: Chain): Promise<string> {
  const [who] = (await p.request({ method: 'eth_requestAccounts' })) as string[];
  if (!who) throw new ChainError(tr('Tu wallet no compartió ninguna cuenta'));
  const chainId = `0x${c.id.toString(16)}`,
    now = async () => Number(await p.request({ method: 'eth_chainId' }));
  if ((await now()) !== c.id) {
    try {
      await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    } catch (e) {
      if ((e as { code?: number }).code === 4001) throw e;
      await p.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId,
            chainName: c.name,
            rpcUrls: [c.rpc],
            blockExplorerUrls: [c.explorer],
            nativeCurrency: { name: c.gas, symbol: c.gas, decimals: 18 },
          },
        ],
      });
    }
    if ((await now()) !== c.id) throw new ChainError(tr('Cambia tu wallet a {0} e inténtalo otra vez', c.name));
  }
  return who;
}
const call = async (p: Eip1193, to: string, data: string) =>
  BigInt((await p.request({ method: 'eth_call', params: [{ to, data }, 'latest'] })) as string);
export const usdcOf = (p: Eip1193, c: Chain, who: string) => call(p, c.usdc, balanceOf(who));

async function send(p: Eip1193, from: string, to: string, data: string): Promise<string> {
  const hash = (await p.request({ method: 'eth_sendTransaction', params: [{ from, to, data }] })) as string;
  return hash;
}
async function mined(p: Eip1193, hash: string) {
  for (let i = 0; i < 90; i++) {
    const r = (await p.request({ method: 'eth_getTransactionReceipt', params: [hash] })) as { status: string } | null;
    if (r) {
      if (Number(r.status) !== 1) throw new ChainError(tr('La red de origen rechazó la transacción'));
      return;
    }
    await new Promise(ok => setTimeout(ok, 2000));
  }
  throw new ChainError(tr('La red de origen tarda más de lo normal. Revisa tu wallet'));
}

export type Step = 'approve' | 'burn' | 'attest' | 'mint';
/** quema `amount` (6 decimales) en la red de origen. Desde que hay hash, la transferencia ya se puede retomar */
export async function sendUsdc(
  p: Eip1193,
  c: Chain,
  from: string,
  amount: bigint,
  to: string,
  on: (s: Step) => void,
): Promise<Pending> {
  if (!StrKey.isValidContract(to)) throw new ChainError(tr('La dirección de tu wallet no es válida'));
  if ((await usdcOf(p, c, from)) < amount) throw new ChainError(tr('No tienes suficiente USDC en {0}', c.name));
  const r = await fetch(`${IRIS}/v2/burn/USDC/fees/${c.domain}/27`);
  if (!r.ok) throw new ChainError(tr('Circle no respondió. Inténtalo en un momento'));
  const fast = ((await r.json()) as { finalityThreshold: number; minimumFee: number }[]).find(
    f => f.finalityThreshold === 1000,
  );
  const data = burn(c, amount, feeFor(amount, fast?.minimumFee ?? 0), to);
  on('approve');
  if (p.batch) {
    let t: Pending | null = null;
    // se guarda antes de mandarla: aunque se pierda la respuesta, al volver se encuentra
    await p
      .batch(
        [
          { to: c.usdc, data: approve(amount) },
          { to: MESSENGER, data },
        ],
        (op, block) => {
          t = { domain: c.domain, hash: '', amount: String(amount), to, op, from, block };
          savePending(t);
        },
      )
      .catch(e => {
        if ((e as { code?: number }).code !== undefined) savePending(null);
        throw e;
      });
    on('burn');
    return landed(t!);
  }
  if ((await call(p, c.usdc, allowance(from))) < amount) await mined(p, await send(p, from, c.usdc, approve(amount)));
  on('burn');
  const hash = await send(p, from, MESSENGER, data);
  const pending = { domain: c.domain, hash: hash.toLowerCase(), amount: String(amount), to };
  savePending(pending);
  try {
    await mined(p, hash);
  } catch (e) {
    if (e instanceof ChainError && /rechaz|reject/i.test(e.message)) savePending(null);
    throw e;
  }
  return pending;
}

/** espera a que una operación entre en la red y averigua en qué transacción quedó */
async function landed(t: Pending): Promise<Pending> {
  const c = CHAINS.find(x => x.domain === t.domain)!,
    { outcome, usdcAt } = await import('./deposit');
  for (let i = 0; i < 40; i++) {
    const r = await outcome(c, t.op!, t.block!).catch(() => null);
    if (r) {
      if (!r.ok) {
        savePending(null);
        throw new ChainError(tr('La red de origen rechazó la transacción'));
      }
      const done = { ...t, hash: r.hash };
      savePending(done);
      return done;
    }
    await new Promise(ok => setTimeout(ok, 3000));
  }
  // si el USDC sigue en la dirección, la operación se perdió sin gastar nada: se puede repetir
  if (t.from && (await usdcAt(c, t.from)) >= BigInt(t.amount)) savePending(null);
  throw new ChainError(tr('La red de origen tarda más de lo normal. Vuelve a intentarlo'));
}

const forwarder = new Contract(deployment.cctp.forwarder),
  transmitter = new Contract(deployment.cctp.transmitter);
const bytes = (hex: string) =>
  xdr.ScVal.scvBytes(Uint8Array.from(hex.replace(/^0x/, '').match(/../g) ?? [], h => parseInt(h, 16)) as never);

interface Message {
  status: string;
  message: string;
  attestation: string;
  eventNonce: string;
}
/** espera la firma de Circle y emite el USDC en Stellar; devuelve la transacción, o null si ya estaba entregado */
export async function receive(
  t: Pending,
  on: (s: Step) => void,
  alive: () => boolean = () => true,
): Promise<string | null> {
  if (!t.hash) {
    on('burn');
    t = await landed(t);
  }
  on('attest');
  // una operación puede compartir transacción con las de otras personas: el mensaje propio es el que lleva este destinatario
  const mine = hookData(t.to);
  for (let i = 0; alive() && i < 400; i++) {
    const r = await fetch(`${IRIS}/v2/messages/${t.domain}?transactionHash=${t.hash}`).catch(() => null);
    const m = r?.ok
      ? ((await r.json()) as { messages: Message[] }).messages.find(
          x => x.status === 'complete' && x.message.toLowerCase().includes(mine),
        )
      : null;
    if (m) {
      on('mint');
      const used = async () => (await read(transmitter.call('is_nonce_used', bytes(m.eventNonce)))) === true;
      if (await used()) {
        savePending(null);
        return null;
      }
      try {
        const { invokeHostFunctionOp } = forwarder.call('mint_and_forward', bytes(m.message), bytes(m.attestation))
          .body as Extract<xdr.OperationBody, { type: 'invokeHostFunction' }>;
        const { hash } = await submit(invokeHostFunctionOp.hostFunction);
        savePending(null);
        return hash;
      } catch (e) {
        // cualquiera puede entregarlo: puede que alguien se adelantara
        if (await used()) {
          savePending(null);
          return null;
        }
        throw e;
      }
    }
    await new Promise(ok => setTimeout(ok, 3000));
  }
  throw new ChainError(
    tr('Circle aún no firma la transferencia. Tu USDC está a salvo: vuelve a abrir esta ventana para terminar'),
  );
}

export function loadPending(): Pending | null {
  try {
    return JSON.parse(localStorage.getItem(PENDING) ?? 'null') as Pending | null;
  } catch {
    return null;
  }
}
function savePending(t: Pending | null) {
  try {
    if (t) localStorage.setItem(PENDING, JSON.stringify(t));
    else localStorage.removeItem(PENDING);
  } catch {
    /* sin almacenamiento */
  }
}
/** traduce los fallos de la wallet EVM y de la red */
export function why(e: unknown, c?: Chain): string {
  const { code, message = String(e) } = (e ?? {}) as { code?: number; message?: string };
  console.warn('Puente:', e);
  if (code === 4001 || /user (rejected|denied)/i.test(message)) return tr('Cancelaste la firma. No se movió nada');
  if (/insufficient funds|gas required/i.test(message))
    return tr('Te falta {0} para pagar la comisión en {1}', c?.gas ?? 'gas', c?.name ?? '');
  return e instanceof ChainError && !/HostError/.test(message)
    ? message
    : tr('No se pudo completar. Inténtalo de nuevo');
}

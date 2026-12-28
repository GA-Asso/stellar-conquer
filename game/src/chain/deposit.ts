// Dirección de depósito: una cuenta EVM a la que el jugador manda USDC desde donde quiera, sin conectar nada. El juego
// firma por él los pasos de CCTP y el USDC solo puede ir a su wallet de Stellar.
//
// - **La llave no se guarda en ningún sitio.** Sale de la passkey del jugador (extensión PRF de WebAuthn): su huella da
//   siempre la misma, también en otro dispositivo con esa passkey. Vive en memoria mientras la ventana está abierta. En el
//   navegador solo queda la dirección, que es pública.
// - **La comisión sale del USDC que llega.** En Arc es la moneda de la red. En las demás la cobra el Paymaster de Circle
//   (ERC-4337 con EIP-7702): permiso y quema van en una sola operación que un bundler público lleva a la red.
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { balanceOf, type Chain } from './cctp';
import type { Call, Eip1193 } from './bridge';
import { ChainError } from './net';
import type { Wallet } from './session';
import { tr } from '../i18n';

const BOXES = 'stellar-conquer.deposit-address',
  SALT = 'stellar-conquer/deposit/v1';
/** gas de los dos pasos (permiso y quema) en Arc, con holgura */
const GAS = 400_000n;
/** EntryPoint 0.8, la cuenta Simple7702Account que le corresponde y el Paymaster de Circle: iguales en todas las redes */
export const ENTRY = '0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108',
  ACCOUNT = '0xe6Cae83BdE06E4c305530e199D7217f42808555B',
  PAYMASTER = '0x3BA9A96eE3eFf3A69E2B18886AcF52027EFF8966';
/** límites de gas de la operación; lo que sobra lo devuelve el Paymaster a la misma dirección */
const LIMITS = { verification: 120_000n, call: 330_000n, payVerification: 200_000n, payAfter: 35_000n };

const hex = (b: Uint8Array) => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
export const bytes = (h: string) => Uint8Array.from(h.replace(/^0x/, '').match(/../g) ?? [], x => parseInt(x, 16));
/** entero sin ceros a la izquierda, como lo pide RLP (el cero es vacío) */
const int = (n: bigint) => {
  const h = n.toString(16);
  return n ? bytes(h.length % 2 ? `0${h}` : h) : new Uint8Array();
};

type Item = Uint8Array | Item[];
export function rlp(x: Item): Uint8Array {
  const list = Array.isArray(x),
    body = list ? Uint8Array.from(x.flatMap(i => [...rlp(i)])) : x,
    at = list ? 0xc0 : 0x80;
  if (!list && body.length === 1 && body[0] < 0x80) return body;
  const size = int(BigInt(body.length));
  return Uint8Array.from([...(body.length < 56 ? [at + body.length] : [at + 55 + size.length, ...size]), ...body]);
}

/** dirección de una llave, con las mayúsculas de comprobación de EIP-55 */
export function addressOf(key: string): string {
  const low = hex(keccak_256(secp256k1.getPublicKey(bytes(key), false).slice(1)).slice(12)),
    sum = hex(keccak_256(new TextEncoder().encode(low)));
  return `0x${[...low].map((c, i) => (parseInt(sum[i], 16) > 7 ? c.toUpperCase() : c)).join('')}`;
}

export interface Tx {
  chainId: number;
  nonce: bigint;
  tip: bigint;
  max: bigint;
  gas: bigint;
  to: string;
  data: string;
}
/** transacción EIP-1559 firmada, lista para enviar */
export function signTx(t: Tx, key: string): string {
  const body: Item[] = [
    int(BigInt(t.chainId)),
    int(t.nonce),
    int(t.tip),
    int(t.max),
    int(t.gas),
    bytes(t.to),
    new Uint8Array(),
    bytes(t.data),
    [],
  ];
  const s = secp256k1.sign(keccak_256(Uint8Array.from([2, ...rlp(body)])), bytes(key), { lowS: true });
  return `0x02${hex(rlp([...body, int(BigInt(s.recovery)), int(s.r), int(s.s)]))}`;
}

const pad = (x: string | bigint) =>
  (typeof x === 'bigint' ? x.toString(16) : x.replace(/^0x/, '').toLowerCase()).padStart(64, '0');
const hash = (h: string) => hex(keccak_256(bytes(h)));
const sized = (h: string) => pad(BigInt(h.length / 2)) + h.padEnd(Math.ceil(h.length / 64) * 64, '0');
const signed = (digest: string, key: string) => {
  const s = secp256k1.sign(bytes(digest), bytes(key), { lowS: true });
  return { r: s.r, s: s.s, v: s.recovery, text: `0x${pad(s.r)}${pad(s.s)}${(27 + s.recovery).toString(16)}` };
};

/** executeBatch((address,uint256,bytes)[]) */
export function batchData(calls: Call[]): string {
  const items = calls.map(c => pad(c.to) + pad(0n) + pad(96n) + sized(c.data.slice(2)));
  let at = BigInt(items.length * 32);
  const heads = items.map(i => {
    const h = pad(at);
    at += BigInt(i.length / 2);
    return h;
  });
  return `0x34fcd5be${pad(32n)}${pad(BigInt(items.length))}${heads.join('')}${items.join('')}`;
}
/** UserOperationEvent(bytes32,address,address,uint256,bool,uint256,uint256) */
const EVENT = '0x49628fd1471006c1482da88028e9ce4dbb080b815c9b0344d39e5a8e6ec1419f';
export interface Op {
  sender: string;
  nonce: bigint;
  callData: string;
  pre: bigint;
  max: bigint;
  tip: bigint;
  /** la cuenta todavía no delega en Simple7702Account */ fresh: boolean;
  payData: string;
}
const pair = (a: bigint, b: bigint) => a.toString(16).padStart(32, '0') + b.toString(16).padStart(32, '0');
/** resumen EIP-712 que firma la cuenta y que comprueba el EntryPoint 0.8 */
export function opHash(o: Op, chain: number): string {
  const domain = hash(
    `8b73c3c69bb8fe3d512ecc4cf759cc79239f7b179b0ffacaa9a75d522b39400f${hex(keccak_256(new TextEncoder().encode('ERC4337')))}${hex(keccak_256(new TextEncoder().encode('1')))}${pad(BigInt(chain))}${pad(ENTRY)}`,
  );
  const pay = PAYMASTER.slice(2).toLowerCase() + pair(LIMITS.payVerification, LIMITS.payAfter) + o.payData.slice(2);
  const body = hash(
    `29a0bca4af4be3421398da00295e58e6d7de38cb492214754cb6a47507dd6f8e${pad(o.sender)}${pad(o.nonce)}${hash(o.fresh ? ACCOUNT.slice(2).toLowerCase() : '')}${hash(o.callData.slice(2))}${pair(LIMITS.verification, LIMITS.call)}${pad(o.pre)}${pair(o.tip, o.max)}${hash(pay)}`,
  );
  return hash(`1901${domain}${body}`);
}
/** permiso EIP-2612 para que el Paymaster cobre como mucho `value` */
export function permitHash(separator: string, owner: string, value: bigint, nonce: bigint): string {
  return hash(
    `1901${pad(separator)}${hash(`6e71edae12b1b97f4d1f60370fef10105fa2faae0126114a169c64845d6126c9${pad(owner)}${pad(PAYMASTER)}${pad(value)}${pad(nonce)}${'f'.repeat(64)}`)}`,
  );
}
/** autorización EIP-7702: la cuenta usa el código de Simple7702Account */
export function delegation(chain: number, nonce: bigint, key: string) {
  const s = signed(
      hex(keccak_256(Uint8Array.from([5, ...rlp([int(BigInt(chain)), bytes(ACCOUNT), int(nonce)])]))),
      key,
    ),
    h = (n: bigint) => `0x${n.toString(16)}`;
  return {
    chainId: h(BigInt(chain)),
    address: ACCOUNT,
    nonce: h(nonce),
    r: `0x${pad(s.r)}`,
    s: `0x${pad(s.s)}`,
    yParity: h(BigInt(s.v)),
  };
}
/** lo máximo que cobra el Paymaster, en unidades de USDC: la misma cuenta que hace su contrato */
export function charge(p: { price: bigint; extra: bigint; spread: bigint }, pre: bigint, max: bigint): bigint {
  const gas = LIMITS.verification + LIMITS.call + LIMITS.payVerification + LIMITS.payAfter + pre + p.extra,
    base = (gas * max * p.price) / 10n ** 18n + 1n;
  return base + (base * p.spread) / 10_000n;
}

/** lo que se recuerda de cada wallet: su dirección de depósito y la red en la que se espera el USDC */
interface Saved {
  address: string;
  chain?: number;
}
const saved = (): Record<string, Saved> => {
  try {
    return JSON.parse(localStorage.getItem(BOXES) ?? '{}') as Record<string, Saved>;
  } catch {
    return {};
  }
};
export const knownBox = (wallet: string): Saved | undefined => saved()[wallet];
export function waitOn(wallet: string, address: string, chain: number | undefined) {
  try {
    localStorage.setItem(BOXES, JSON.stringify({ ...saved(), [wallet]: { address, chain } }));
  } catch {
    /* sin almacenamiento: con la huella sale la misma */
  }
}

/** llave de depósito a partir del secreto que da la passkey */
export const keyFrom = (secret: Uint8Array) =>
  hex(keccak_256(Uint8Array.from([...secret, ...new TextEncoder().encode(SALT)])));

const url64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export interface Box {
  address: string;
  on(c: Chain): Eip1193;
}
/** pide la huella y abre la dirección de depósito de esta wallet */
export async function openBox(w: Wallet): Promise<Box> {
  let got: PublicKeyCredential | null;
  try {
    got = (await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: url64(w.credential) }],
        userVerification: 'required',
        extensions: { prf: { eval: { first: new TextEncoder().encode(SALT) } } },
      },
    })) as PublicKeyCredential | null;
  } catch (e) {
    console.warn('Depósito:', e);
    throw new ChainError(tr('Se canceló la passkey. Puedes intentarlo otra vez'));
  }
  const secret = got?.getClientExtensionResults().prf?.results?.first;
  if (!secret)
    throw new ChainError(
      tr('Tu dispositivo no puede crear la dirección con la passkey. Conecta tu wallet o cambia XLM por USDC'),
    );
  const key = keyFrom(new Uint8Array(secret as ArrayBuffer)),
    address = addressOf(key),
    old = knownBox(w.id);
  if (old && old.address !== address) throw new ChainError(tr('Esa no es la passkey de esta dirección de depósito'));
  return { address, on: c => account(c, key, address) };
}

async function rpc<T>(url: string, method: string, params: unknown[]): Promise<T> {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const j = (await r.json()) as { result?: T; error?: { code: number; message: string } };
  if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code });
  return j.result as T;
}
const pause = (ms: number) => new Promise(ok => setTimeout(ok, ms));
const call = (c: Chain, to: string, data: string) => rpc<string>(c.rpc, 'eth_call', [{ to, data }, 'latest']);
/** lleva las operaciones a la red; es público, sin cuenta ni clave */
export const bundler = (chain: number) => `https://public.pimlico.io/v2/${chain}/rpc`;

/** la cuenta de depósito como una wallet más (EIP-1193) */
export function account(c: Chain, key: string, address: string): Eip1193 {
  let next = 0n;
  async function send({ to, data }: Call) {
    let gas = 0n;
    // recién confirmado el permiso, algún servidor de la red puede no haberlo visto aún
    for (let i = 0; !gas; i++)
      try {
        gas = (BigInt(await rpc<string>(c.rpc, 'eth_estimateGas', [{ from: address, to, data }])) * 13n) / 10n;
      } catch (e) {
        if (i === 4) throw e;
        await pause(2000);
      }
    const [count, price, tip] = await Promise.all([
      rpc<string>(c.rpc, 'eth_getTransactionCount', [address, 'pending']).then(BigInt),
      rpc<string>(c.rpc, 'eth_gasPrice', []).then(BigInt),
      rpc<string>(c.rpc, 'eth_maxPriorityFeePerGas', []).then(BigInt, () => 0n),
    ]);
    const nonce = count > next ? count : next,
      max = price * 2n > tip ? price * 2n : tip;
    const sent = await rpc<string>(c.rpc, 'eth_sendRawTransaction', [
      signTx({ chainId: c.id, nonce, tip, max, gas, to, data }, key),
    ]);
    next = nonce + 1n;
    return sent;
  }
  /** varias llamadas en una operación, con la comisión en USDC */
  async function batch(calls: Call[], ready: (op: string, block: number) => void) {
    const [rates, code, count, nonce, separator, permits, block] = await Promise.all([
      ratesOn(c),
      rpc<string>(c.rpc, 'eth_getCode', [address, 'latest']),
      rpc<string>(c.rpc, 'eth_getTransactionCount', [address, 'latest']).then(BigInt),
      call(c, ENTRY, `0x35567e1a${pad(address)}${pad(0n)}`).then(BigInt),
      call(c, c.usdc, '0x3644e515'),
      call(c, c.usdc, `0x7ecebe00${pad(address)}`).then(BigInt),
      rpc<string>(c.rpc, 'eth_blockNumber', []).then(Number),
    ]);
    const fresh = !code.toLowerCase().endsWith(ACCOUNT.slice(2).toLowerCase()),
      value = charge(rates, rates.pre, rates.max);
    const o: Op = {
      sender: address,
      nonce,
      callData: batchData(calls),
      pre: rates.pre,
      max: rates.max,
      tip: rates.tip,
      fresh,
      payData: `0x00${c.usdc.slice(2).toLowerCase()}${pad(value)}${signed(permitHash(separator, address, value, permits), key).text.slice(2)}`,
    };
    const h = (n: bigint) => `0x${n.toString(16)}`,
      digest = opHash(o, c.id);
    ready(`0x${digest}`, block);
    const ask = [
      {
        sender: address,
        nonce: h(nonce),
        callData: o.callData,
        callGasLimit: h(LIMITS.call),
        verificationGasLimit: h(LIMITS.verification),
        preVerificationGas: h(o.pre),
        maxFeePerGas: h(o.max),
        maxPriorityFeePerGas: h(o.tip),
        paymaster: PAYMASTER,
        paymasterVerificationGasLimit: h(LIMITS.payVerification),
        paymasterPostOpGasLimit: h(LIMITS.payAfter),
        paymasterData: o.payData,
        signature: signed(digest, key).text,
        ...(fresh ? { factory: '0x7702', factoryData: '0x', eip7702Auth: delegation(c.id, count, key) } : {}),
      },
      ENTRY,
    ];
    // el servidor limita las peticiones por minuto; repetir la misma operación no la hace dos veces
    for (let i = 0; ; i++)
      try {
        await rpc(bundler(c.id), 'eth_sendUserOperation', ask);
        return;
      } catch (e) {
        const said = (e as { code?: number }).code !== undefined,
          need = /preVerificationGas.*required: (\d+)/.exec(String(e))?.[1];
        // no llegó a entrar: al reintentar se aparta la comisión con el gas que pide ahora
        if (need) {
          before.set(c.id, (BigInt(need) * 6n) / 5n);
          known.delete(c.id);
        }
        if (said && i) return; // un intento anterior sí llegó: lo dirá la red
        if (said || i === 3) throw e;
        await pause(8000);
      }
  }
  return {
    ...(usdcGas(c) ? {} : { batch }),
    request: ({ method, params = [] }) =>
      method === 'eth_requestAccounts'
        ? Promise.resolve([address])
        : method === 'eth_chainId'
          ? Promise.resolve(`0x${c.id.toString(16)}`)
          : method === 'eth_sendTransaction'
            ? send(params[0] as Call)
            : rpc(c.rpc, method, params),
  };
}

/** cómo terminó una operación, leído de la red; null si todavía no entra */
export async function outcome(c: Chain, op: string, block: number): Promise<{ ok: boolean; hash: string } | null> {
  const now = Number(await rpc<string>(c.rpc, 'eth_blockNumber', [])),
    h = (n: number) => `0x${n.toString(16)}`;
  const [log] = await rpc<{ transactionHash: string; data: string }[]>(c.rpc, 'eth_getLogs', [
    { address: ENTRY, topics: [EVENT, op], fromBlock: h(block), toBlock: h(Math.min(now, block + 2000)) },
  ]);
  // datos del evento: nonce, éxito, costo y gas
  return log ? { ok: BigInt(`0x${log.data.slice(66, 130)}`) === 1n, hash: log.transactionHash.toLowerCase() } : null;
}

interface Rates {
  price: bigint;
  extra: bigint;
  spread: bigint;
  max: bigint;
  tip: bigint;
  pre: bigint;
}
/** gas previo que pide el bundler en una red, si rechazó una operación por quedarse corta */
const before = new Map<number, bigint>();
const known = new Map<number, { at: number; rates: Promise<Rates> }>();
/** precios de la red, recordados un minuto */
function ratesOn(c: Chain): Promise<Rates> {
  const had = known.get(c.id);
  if (had && Date.now() - had.at < 60_000) return had.rates;
  const rates = readRates(c);
  known.set(c.id, { at: Date.now(), rates });
  // si falla, se puede volver a preguntar a los diez segundos
  rates.catch(() => {
    known.set(c.id, { at: Date.now() - 50_000, rates });
  });
  return rates;
}
async function readRates(c: Chain): Promise<Rates> {
  const [price, extra, spread, gas] = await Promise.all([
    call(c, PAYMASTER, '0x0fdb11cf').then(BigInt),
    call(c, PAYMASTER, '0x1c704f2e').then(BigInt),
    call(c, PAYMASTER, '0x37876f0d').then(BigInt),
    rpc<{ standard: { maxFeePerGas: string; maxPriorityFeePerGas: string } }>(
      bundler(c.id),
      'pimlico_getUserOperationGasPrice',
      [],
    ),
  ]);
  return {
    price,
    extra,
    spread,
    pre: before.get(c.id) ?? 130_000n,
    max: BigInt(gas.standard.maxFeePerGas),
    tip: BigInt(gas.standard.maxPriorityFeePerGas),
  };
}
/** en Arc la moneda de la red es el propio USDC */
export const usdcGas = (c: Chain) => c.gas === 'USDC';
/**
 * Redes donde la dirección no se ofrece, porque recibiría USDC sin poder moverlo: Avalanche todavía no tiene EIP-7702 y en
 * Ethereum Sepolia el bundler público descarta las operaciones. Ahí se conecta una wallet.
 */
const CLOSED = [43113, 11155111];
export const canBox = (c: Chain) => !CLOSED.includes(c.id);
/** lo que hay que apartar del USDC que llega para pagar la red de origen, con margen por si sube */
export async function feeOn(c: Chain): Promise<bigint> {
  if (usdcGas(c)) return (BigInt(await rpc<string>(c.rpc, 'eth_gasPrice', [])) * 2n * GAS) / 1_000_000_000_000n + 1n;
  const r = await ratesOn(c);
  return (charge(r, r.pre, r.max) * 5n) / 4n + 1n;
}
/** USDC que hay en la dirección; solo lee */
export const usdcAt = (c: Chain, address: string) => call(c, c.usdc, balanceOf(address)).then(BigInt);

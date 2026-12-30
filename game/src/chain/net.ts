// Conexión con testnet y pago de comisiones.
//
// Una wallet-contrato no puede pagar comisiones: alguien tiene que ser la cuenta de origen de la transacción. Aquí lo
// hace una cuenta de gas desechable que se fondea con Friendbot. No tiene ningún permiso sobre la wallet ni sobre el
// mapa: solo paga. En mainnet su lugar lo toma un relayer (OpenZeppelin Relayer) detrás de un servidor.
import { tr } from '../i18n';
import { sturdy } from './sturdy';
import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Keypair,
  nativeToScVal,
  Operation,
  rpc,
  scValToNative,
  TransactionBuilder,
  xdr,
  type Transaction,
} from '@stellar/stellar-sdk';

export const RPC = 'https://soroban-testnet.stellar.org';
/** el que responde cuando el de arriba se cae o se demora; está en la lista oficial de proveedores de Stellar */
export const RPC_SPARE = 'https://rpc.ankr.com/stellar_testnet_soroban';
export const PASSPHRASE = 'Test SDF Network ; September 2015';
const FRIENDBOT = 'https://friendbot.stellar.org';
const GAS = 'stellar-conquer.testnet-gas';
// el SDK y el kit de la wallet crean por dentro sus propias conexiones a `RPC`: aquí se cubren todas a la vez
globalThis.fetch = sturdy(globalThis.fetch.bind(globalThis), RPC, RPC_SPARE);
export const server = new rpc.Server(RPC);

export class ChainError extends Error {
  constructor(
    message: string,
    readonly code = 0,
  ) {
    super(message);
  }
}
const contractCode = (raw: string) => Number(/Error\(Contract, #(\d+)\)/.exec(raw)?.[1] ?? 0);

/** pide XLM de prueba para una cuenta (G…) o una wallet-contrato (C…) */
export async function friendbot(address: string) {
  const r = await retry(() => fetch(`${FRIENDBOT}?addr=${address}`, { signal: AbortSignal.timeout(25_000) }), 2);
  if (r.ok) return;
  const body = await r.text();
  // ya tenía fondos: para nosotros es lo mismo
  if (r.status === 400 && /already|exist/i.test(body)) return;
  throw new ChainError(tr('Friendbot no respondió. Prueba otra vez en unos segundos'));
}

/** una batalla llega a costar más de 100 XLM cuando testnet va llena */
const MIN_GAS = 600;
let gas: Keypair | null = null;
async function gasStation(): Promise<Keypair> {
  if (!gas) {
    let secret: string | null = null;
    try {
      secret = localStorage.getItem(GAS);
    } catch {
      /* sin almacenamiento */
    }
    gas = secret ? Keypair.fromSecret(secret) : Keypair.random();
    try {
      localStorage.setItem(GAS, gas.secret());
    } catch {
      /* sin almacenamiento */
    }
  }
  const left = await server.getAccountEntry(gas.publicKey()).then(
    a => Number(a.balance) / 1e7,
    () => null,
  );
  // no existe todavía, o testnet se reinició
  if (left === null) await friendbot(gas.publicKey());
  // se está acabando: Friendbot solo fondea cuentas nuevas
  else if (left < MIN_GAS) {
    const next = Keypair.random();
    await friendbot(next.publicKey());
    gas = next;
    try {
      localStorage.setItem(GAS, gas.secret());
    } catch {
      /* sin almacenamiento */
    }
  }
  return gas;
}

/** repite una lectura si la red falla; nunca se usa para enviar transacciones */
export async function retry<T>(f: () => Promise<T>, times = 3): Promise<T> {
  for (let n = 1; ; n++) {
    try {
      return await f();
    } catch (e) {
      if (n >= times) throw e;
      await new Promise(ok => setTimeout(ok, 500 * n));
    }
  }
}

/** la red la devolvió sin probarla: se puede volver a mandar sin riesgo de hacerla dos veces */
export const busy = (r: Pick<rpc.Api.SendTransactionResponse, 'status' | 'errorResult'>) =>
  r.status === 'TRY_AGAIN_LATER' ||
  (r.status === 'ERROR' && /tx_bad_seq|tx_insufficient_fee/.test(JSON.stringify(r.errorResult ?? '')));

/** ¿ya está en la red una transacción que un nodo dijo no aceptar? */
export const landed = (hash: string): Promise<boolean> =>
  server.getTransaction(hash).then(
    r => r.status !== 'NOT_FOUND',
    () => false,
  );

export interface Sent {
  hash: string;
  ledger: number;
  value: unknown;
}
type Sign = (entry: xdr.SorobanAuthorizationEntry) => Promise<xdr.SorobanAuthorizationEntry>;

/**
 * Envía una llamada pagada por la cuenta de gas. Con `sign`, primero simula para saber qué hay que autorizar, firma
 * cada autorización y vuelve a simular con las firmas: así la red cobra también lo que cuesta comprobarlas.
 */
export function submit(
  func: xdr.HostFunction,
  auth: xdr.SorobanAuthorizationEntry[] = [],
  sign?: Sign,
  /** cuánto más de lo simulado se reserva, para contratos cuyo costo cambia de un ledger a otro */ slack = 1,
  /** ya va camino de la red: su comprobante, antes de confirmarse */ onSent?: (hash: string) => void,
): Promise<Sent> {
  // de una en una: comparten la cuenta que paga, y Stellar rechaza dos transacciones suyas a la vez
  const turn = line.then(() => deliver(func, auth, sign, slack, onSent));
  line = turn.catch(() => {
    /* lo recibe quien la pidió; las demás siguen */
  });
  return turn;
}
let line: Promise<unknown> = Promise.resolve();

/** reserva más recursos de los que calculó la simulación; lo que no se usa de la renta se devuelve */
export function widen(sim: rpc.Api.SimulateTransactionSuccessResponse, k: number) {
  const { resources: r } = sim.transactionData.build(),
    up = (n: number, extra = 0) => Math.ceil(n * k) + extra;
  sim.minResourceFee = String(up(Number(sim.minResourceFee)));
  sim.transactionData
    .setResources(up(r.instructions), up(r.diskReadBytes), up(r.writeBytes, 200))
    .setResourceFee(sim.minResourceFee);
}

async function deliver(
  func: xdr.HostFunction,
  auth: xdr.SorobanAuthorizationEntry[],
  sign?: Sign,
  slack = 1,
  onSent?: (hash: string) => void,
): Promise<Sent> {
  const kp = await gasStation();
  let source = await retry(() => server.getAccount(kp.publicKey()));
  const build = (entries: xdr.SorobanAuthorizationEntry[]) => {
    // la cuenta se copia: construir una transacción avanza su número de secuencia
    const from = Object.assign(Object.create(Object.getPrototypeOf(source)), source) as typeof source;
    return new TransactionBuilder(from, { fee: String(Number(BASE_FEE) * 100), networkPassphrase: PASSPHRASE })
      .addOperation(Operation.invokeHostFunction({ func, auth: entries }))
      .setTimeout(60)
      .build();
  };
  const simulate = async (tx: Transaction) => {
    const sim = await retry(() => server.simulateTransaction(tx));
    if (rpc.Api.isSimulationError(sim)) throw new ChainError(sim.error, contractCode(sim.error));
    return sim;
  };
  if (sign) {
    const first = await simulate(build([]));
    auth = await Promise.all((first.result?.auth ?? []).map(sign));
  }
  const send = async () => {
    const tx = build(auth),
      sim = await simulate(tx);
    if (slack > 1) widen(sim, slack);
    const ready = rpc.assembleTransaction(tx, sim).build() as Transaction;
    ready.sign(kp);
    return server.sendTransaction(ready);
  };
  /** una transacción rechazada no mueve nada ni gasta la firma: se puede volver a calcular y enviar */
  const attempt = async () => {
    let sent = await send();
    // no llegó a entrar en la red (otra pestaña usó la misma cuenta, o va llena): con la secuencia nueva sirve la misma firma
    for (let n = 1; n < 4 && busy(sent); n++) {
      await new Promise(ok => setTimeout(ok, 2500 * n));
      // con un nodo lento se envía por dos sitios: puede que la primera ya haya entrado
      if (await landed(sent.hash)) break;
      source = await retry(() => server.getAccount(kp.publicKey()));
      sent = await send();
    }
    if ((sent.status === 'ERROR' || sent.status === 'TRY_AGAIN_LATER') && !(await landed(sent.hash)))
      throw new ChainError(tr('Stellar no aceptó la transacción'));
    onSent?.(sent.hash);
    return retry(() => server.pollTransaction(sent.hash, { attempts: 30, sleepStrategy: () => 1000 }), 5);
  };
  let done = await attempt();
  // entre calcularla y confirmarla, otro jugador movió lo mismo (un mercado, una apuesta), o Blend cambió de segundo: la red la
  // descarta entera. Calculada otra vez con los datos nuevos, pasa. Si el fallo es de verdad, lo dirá la simulación
  for (let n = 0; n < 2 && done.status === 'FAILED'; n++) {
    source = await retry(() => server.getAccount(kp.publicKey()));
    done = await attempt();
  }
  if (done.status !== 'SUCCESS') throw new ChainError(tr('La transacción no se confirmó'));
  return { hash: done.txHash, ledger: done.ledger, value: done.returnValue ? scValToNative(done.returnValue) : null };
}

const PAGE = 60,
  LANES = 3;

/** datos que un contrato guarda bajo estas claves, leídos sin llamarlo; las que no existen no salen */
export async function stored<V>(contract: string, keys: xdr.ScVal[][]): Promise<[unknown[], V][]> {
  const ledgerKeys = keys.map(k =>
    xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract: new Address(contract).toScAddress(),
        key: xdr.ScVal.scvVec(k),
        durability: xdr.ContractDataDurability.persistent,
      }),
    ),
  );
  // el servidor corta las peticiones que tardan más de 5 s en llegarle: con internet lento, páginas chicas y pocas a la vez
  const pages: xdr.LedgerKey[][] = [];
  for (let i = 0; i < ledgerKeys.length; i += PAGE) pages.push(ledgerKeys.slice(i, i + PAGE));
  const got: rpc.Api.GetLedgerEntriesResponse[] = [];
  const worker = async (_: unknown, first: number) => {
    for (let i = first; i < pages.length; i += LANES) got[i] = await retry(() => server.getLedgerEntries(...pages[i]));
  };
  await Promise.all(Array.from({ length: LANES }, worker));
  return got
    .flatMap(r => r.entries)
    .flatMap(({ val }) =>
      val.type === 'contractData'
        ? [
            [scValToNative(val.contractData.key) as unknown[], scValToNative(val.contractData.val) as V] as [
              unknown[],
              V,
            ],
          ]
        : [],
    );
}

/** resultado de una función que solo lee: no cuesta nada ni pide firma */
export async function read(op: xdr.Operation): Promise<unknown> {
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), '0'), {
    fee: BASE_FEE,
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(op)
    .setTimeout(30)
    .build();
  const sim = await retry(() => server.simulateTransaction(tx));
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result)
    throw new ChainError(rpc.Api.isSimulationError(sim) ? sim.error : 'sin resultado');
  return scValToNative(sim.result.retval);
}

/** XLM de una wallet-contrato */
export async function balance(id: string): Promise<number> {
  const r = await server.getSACBalance(id, Asset.native(), PASSPHRASE);
  return Number(r.balanceEntry?.amount ?? 0) / 1e7;
}

/** saldos de varios tokens para una wallet-contrato, en una sola consulta y en el orden pedido */
export async function balances(id: string, tokens: string[]): Promise<number[]> {
  const out = new Map<string, number>();
  const { entries } = await server.getLedgerEntries(
    ...tokens.map(t =>
      xdr.LedgerKey.contractData(
        new xdr.LedgerKeyContractData({
          contract: new Address(t).toScAddress(),
          durability: xdr.ContractDataDurability.persistent,
          key: nativeToScVal([xdr.ScVal.scvSymbol('Balance'), new Address(id).toScVal()]),
        }),
      ),
    ),
  );
  for (const e of entries)
    if (e.val.type === 'contractData') {
      const d = e.val.contractData;
      out.set(
        Address.fromScAddress(d.contract).toString(),
        Number((scValToNative(d.val) as { amount: bigint }).amount) / 1e7,
      );
    }
  return tokens.map(t => out.get(t) ?? 0);
}

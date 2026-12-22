// Cliente del contrato Galaxy en testnet: lee el mapa compartido, abre batallas y envía las victorias. Se carga
// aparte (import dinámico) porque el SDK de Stellar pesa.
//
// La cuenta es de prueba: la crea el navegador, la fondea Friendbot y su clave queda en localStorage. Sirve
// porque en testnet nada tiene valor; en mainnet tendría que firmar la wallet del jugador.
import { Account, Address, BASE_FEE, Contract, Keypair, nativeToScVal, rpc, scValToNative, TransactionBuilder, xdr, type Transaction } from '@stellar/stellar-sdk';
import catalog from './catalog.json';
import deployment from './deployment.testnet.json';
import { merkle, type CatalogEntry } from './merkle';

const RPC = 'https://soroban-testnet.stellar.org';
const FRIENDBOT = 'https://friendbot.stellar.org';
const PASSPHRASE = 'Test SDF Network ; September 2015';
/** una cuenta por bando: en el contrato un piloto no puede cambiar de bando */
const KEY = 'stellar-conquer.testnet-key.';
export const CONTRACT = deployment.contracts.galaxy;
export const PLANETS = catalog.planets as unknown as CatalogEntry[];

const server = new rpc.Server(RPC);
const contract = new Contract(CONTRACT);

export interface ChainPlanet { faction: number; player: string; since: number; conquests: number }
export interface Receipt { hash: string; ledger: number; planet: ChainPlanet }

const MESSAGES: Record<number, string> = {
  1: 'Ese bando no existe', 2: 'Este planeta no está en el catálogo del contrato', 3: 'Ese planeta ya es de tu bando en el mapa compartido',
  4: 'La batalla caducó: tienes una hora para enviarla', 5: 'El contrato rechazó una de las órdenes', 6: 'Al repetir la batalla, el contrato no te da la victoria',
  7: 'La batalla se envió demasiado pronto', 8: 'Esta cuenta ya juega con otro bando',
};
export class ChainError extends Error {
  constructor(message: string, readonly code = 0) { super(message); }
}
function fail(raw: string): ChainError {
  const code = Number(/Error\(Contract, #(\d+)\)/.exec(raw)?.[1] ?? 0);
  return new ChainError(MESSAGES[code] ?? 'Stellar no aceptó la transacción', code);
}

const keys = new Map<number, Keypair>();
/** la cuenta de prueba guardada en este navegador para un bando, si ya existe */
export function savedAccount(faction: number): string | null {
  try { const s = localStorage.getItem(KEY + faction); return s ? Keypair.fromSecret(s).publicKey() : null; } catch { return null; }
}
/** la cuenta del jugador en un bando; la crea y la fondea la primera vez */
async function account(faction: number): Promise<Keypair> {
  let keypair = keys.get(faction);
  if (!keypair) {
    let secret: string | null = null;
    try { secret = localStorage.getItem(KEY + faction); } catch { /* sin almacenamiento: la cuenta dura lo que la pestaña */ }
    keypair = secret ? Keypair.fromSecret(secret) : Keypair.random();
    keys.set(faction, keypair);
    try { localStorage.setItem(KEY + faction, keypair.secret()); } catch { /* igual que arriba */ }
  }
  try { await server.getAccount(keypair.publicKey()); } catch {
    // no existe todavía, o testnet se reinició
    const r = await fetch(`${FRIENDBOT}?addr=${keypair.publicKey()}`);
    if (!r.ok) throw new ChainError('No se pudo crear la cuenta de prueba en testnet');
  }
  return keypair;
}

async function invoke(kp: Keypair, method: string, ...args: xdr.ScVal[]) {
  const source: Account = await server.getAccount(kp.publicKey());
  const tx = new TransactionBuilder(source, { fee: String(Number(BASE_FEE) * 100), networkPassphrase: PASSPHRASE })
    .addOperation(contract.call(method, ...args)).setTimeout(60).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw fail(sim.error);
  const ready = rpc.assembleTransaction(tx, sim).build() as Transaction;
  ready.sign(kp);
  const sent = await server.sendTransaction(ready);
  if (sent.status === 'ERROR') throw new ChainError('Stellar no aceptó la transacción');
  const done = await server.pollTransaction(sent.hash, { attempts: 30, sleepStrategy: () => 1000 });
  if (done.status !== 'SUCCESS') throw new ChainError('La transacción no se confirmó');
  return { hash: sent.hash, ledger: done.ledger, value: done.returnValue ? scValToNative(done.returnValue) : null };
}
const str = (s: string) => nativeToScVal(s, { type: 'string' });
const u32 = (n: number) => nativeToScVal(n, { type: 'u32' });
const player = (kp: Keypair) => new Address(kp.publicKey()).toScVal();
const toPlanet = (v: { faction: number; player: string; since: bigint; conquests: number }): ChainPlanet => ({ ...v, since: Number(v.since) });

/** abre una batalla en el contrato y devuelve la semilla que sacó la red */
export async function startBattle(slug: string, faction: number, onAccount?: () => void): Promise<{ seed: number; hash: string }> {
  const i = PLANETS.findIndex(p => p[0] === slug);
  if (i < 0) throw new ChainError(MESSAGES[2], 2);
  const [, level, initial] = PLANETS[i], { proof } = await merkle(PLANETS, i);
  const kp = await account(faction);
  onAccount?.();
  const r = await invoke(kp, 'start', player(kp), u32(faction), str(slug), u32(level), u32(initial), nativeToScVal(proof.map(p => xdr.ScVal.scvBytes(p as never))));
  return { seed: Number(r.value), hash: r.hash };
}

/** envía las órdenes de la batalla; el contrato la repite y, si ganas, cambia el dueño del planeta */
export async function conquer(faction: number, orders: Uint8Array): Promise<Receipt> {
  const kp = await account(faction);
  const send = async () => invoke(kp, 'conquer', player(kp), xdr.ScVal.scvBytes(orders as never));
  let r;
  try { r = await send(); } catch (e) {
    // el reloj de la red puede ir un ledger por detrás del nuestro
    if (!(e instanceof ChainError) || e.code !== 7) throw e;
    await new Promise(ok => setTimeout(ok, 6000));
    r = await send();
  }
  return { hash: r.hash, ledger: r.ledger, planet: toPlanet(r.value) };
}

/** dueños de los planetas conquistados por cualquier jugador (los demás siguen como en el catálogo) */
export async function readMap(): Promise<Map<string, ChainPlanet>> {
  const out = new Map<string, ChainPlanet>(), keys = PLANETS.map(([slug]) => xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(CONTRACT).toScAddress(), key: nativeToScVal([xdr.ScVal.scvSymbol('Planet'), str(slug)]), durability: xdr.ContractDataDurability.persistent,
  })));
  const pages: xdr.LedgerKey[][] = [];
  for (let i = 0; i < keys.length; i += 200) pages.push(keys.slice(i, i + 200));
  for (const page of await Promise.all(pages.map(p => server.getLedgerEntries(...p)))) for (const e of page.entries) {
    if (e.val.type !== 'contractData') continue;
    const { key, val } = e.val.contractData;
    out.set(String((scValToNative(key) as unknown[])[1]), toPlanet(scValToNative(val)));
  }
  return out;
}

export const txUrl = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const accountUrl = (id: string) => `https://stellar.expert/explorer/testnet/account/${id}`;

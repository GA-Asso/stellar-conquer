// Cliente del contrato Galaxy en testnet: lee el mapa compartido, abre batallas y envía las victorias. Se carga
// aparte (import dinámico) porque el SDK de Stellar pesa. El jugador es su wallet-contrato con passkey (wallet.ts).
import { tr } from '../i18n';
import { Address, Contract, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import catalog from './catalog.json';
import before from './catalog.before.json';
import deployment from './deployment.testnet.json';
import { hex, merkle, type CatalogEntry } from './merkle';
import { useCatalog } from '../world/factions';
import { mapOf } from '../conquest/sim';
import { ChainError, read, stored, submit, type Sent } from './net';
import { loadWallet, saveWallet } from './session';

export const CONTRACT = deployment.contracts.galaxy;
export const PLANETS = catalog.planets as unknown as CatalogEntry[];
const contract = new Contract(CONTRACT);

/** catálogo vigente en el contrato: el de ahora o, hasta que se aplique el cambio anunciado, el anterior */
async function liveCatalog(): Promise<CatalogEntry[]> {
  const root = hex((await read(contract.call('catalog'))) as Uint8Array);
  useCatalog(root);
  return root === before.root
    ? PLANETS.map(([slug, , initial], i) => [slug, Number(before.levels[i]), initial])
    : PLANETS;
}

export interface ChainPlanet {
  faction: number;
  player: string;
  since: number;
  conquests: number;
}
export interface Receipt {
  hash: string;
  ledger: number;
  planet: ChainPlanet;
}

export const MESSAGES: Record<number, string> = {
  1: tr('Ese bando no existe'),
  2: tr('Este planeta no está en el catálogo del contrato'),
  3: tr('Ese planeta ya es de tu bando en el mapa compartido'),
  4: tr('La batalla caducó: tienes una hora para enviarla'),
  5: tr('El contrato rechazó una de las órdenes'),
  6: tr('Al comprobar la batalla, el contrato no te da la victoria'),
  7: tr('La batalla se envió demasiado pronto'),
  8: tr('Esta cuenta ya juega con otro bando'),
};
interface Player {
  id: string;
  sign: (e: xdr.SorobanAuthorizationEntry) => Promise<xdr.SorobanAuthorizationEntry>;
}
let guest: Player | null = null;
/** juega con otra cuenta en vez de la wallet; lo usan los scripts, que no tienen passkeys */
export function playAs(p: Player) {
  guest = p;
}
async function invoke(method: string, ...args: xdr.ScVal[]): Promise<Sent> {
  const me = guest ?? (await import('./wallet')).player();
  const { invokeHostFunctionOp } = contract.call(method, new Address(me.id).toScVal(), ...args).body as Extract<
    xdr.OperationBody,
    { type: 'invokeHostFunction' }
  >;
  try {
    return await submit(invokeHostFunctionOp.hostFunction, [], me.sign);
  } catch (e) {
    throw e instanceof ChainError && e.code
      ? new ChainError(MESSAGES[e.code] ?? tr('Stellar no aceptó la transacción'), e.code)
      : e;
  }
}
const str = (s: string) => nativeToScVal(s, { type: 'string' });
const u32 = (n: number) => nativeToScVal(n, { type: 'u32' });
const toPlanet = (v: { faction: number; player: string; since: bigint; conquests: number }): ChainPlanet => ({
  ...v,
  since: Number(v.since),
});

/** argumentos de `start` después del jugador: bando, planeta y su prueba en el catálogo */
export async function battleArgs(slug: string, faction: number): Promise<xdr.ScVal[]> {
  const i = PLANETS.findIndex(p => p[0] === slug);
  if (i < 0) throw new ChainError(MESSAGES[2], 2);
  const list = await liveCatalog(),
    [, level, initial] = list[i],
    { proof } = await merkle(list, i);
  return [
    u32(faction),
    str(slug),
    u32(level),
    u32(initial),
    nativeToScVal(proof.map(p => xdr.ScVal.scvBytes(p as never))),
  ];
}

/** abandona la batalla abierta, para que quien apostó pueda cobrar sin esperar la hora */
export const resign = () => invoke('resign');

/** abre una batalla en el contrato y devuelve la semilla que sacó la red */
export async function startBattle(
  slug: string,
  faction: number,
  onReady?: () => void,
): Promise<{ seed: number; hash: string }> {
  const args = await battleArgs(slug, faction);
  if (!guest) await import('./wallet');
  onReady?.();
  const r = await invoke('start', ...args);
  const w = loadWallet();
  if (w) saveWallet({ ...w, faction });
  return { seed: Number(r.value), hash: r.hash };
}

/** mapa que el contrato usará con una semilla. La versión de Galaxy anterior a los mapas no tiene `maps`: siempre es el 0 */
export async function mapOnChain(seed: number): Promise<number> {
  for (let i = 0; ; i++) {
    try {
      await read(contract.call('maps'));
      return mapOf(seed);
    } catch (e) {
      if (e instanceof ChainError && /non-existent contract function|MissingValue/i.test(e.message)) return 0;
      if (i === 3) throw e;
      await new Promise(ok => setTimeout(ok, 1500));
    }
  }
}

/** envía las órdenes de la batalla; el contrato la repite y, si ganas, cambia el dueño del planeta */
export async function conquer(orders: Uint8Array): Promise<Receipt> {
  const send = async () => invoke('conquer', xdr.ScVal.scvBytes(orders as never));
  let r;
  try {
    r = await send();
  } catch (e) {
    // el reloj de la red puede ir un ledger por detrás del nuestro
    if (!(e instanceof ChainError) || e.code !== 7) throw e;
    await new Promise(ok => setTimeout(ok, 6000));
    r = await send();
  }
  return { hash: r.hash, ledger: r.ledger, planet: toPlanet(r.value as Parameters<typeof toPlanet>[0]) };
}

/** dueños de los planetas conquistados por cualquier jugador (los demás siguen como en el catálogo) */
export async function readMap(): Promise<Map<string, ChainPlanet>> {
  // sin la raíz se sigue con la última conocida: al abrir una batalla se vuelve a leer
  const [all] = await Promise.all([
    stored<Parameters<typeof toPlanet>[0]>(
      CONTRACT,
      PLANETS.map(([slug]) => [xdr.ScVal.scvSymbol('Planet'), str(slug)]),
    ),
    liveCatalog().catch(() => null),
  ]);
  return new Map(all.map(([[, slug], v]) => [String(slug), toPlanet(v)]));
}

/** bando y victorias de cada jugador, según el contrato; quien nunca abrió una batalla no aparece */
export async function readPilots(ids: string[]): Promise<Map<string, { faction: number; wins: number }>> {
  const all = await stored<{ faction: number; wins: number }>(
    CONTRACT,
    ids.map(id => [xdr.ScVal.scvSymbol('Pilot'), new Address(id).toScVal()]),
  );
  return new Map(all.map(([[, id], { faction, wins }]) => [String(id), { faction, wins }]));
}
/** bando con el que una wallet ya juega en el contrato, o null si es nueva */
export const readPilot = async (id: string): Promise<number | null> =>
  (await readPilots([id])).get(id)?.faction ?? null;

export const txUrl = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const accountUrl = (id: string) =>
  `https://stellar.expert/explorer/testnet/${id.startsWith('C') ? 'contract' : 'account'}/${id}`;

// Cuántas monedas del juego existen y quién las tiene, leído de Stellar en el momento. Nada de esto está escrito a mano:
// el total sale de Horizon y cada saldo, de la cuenta o el contrato que lo guarda.
import { GAME_ASSETS, type Asset } from '../world/economy';
import deployment from './deployment.testnet.json';
import { TOKEN } from './dex';
import { balances, retry } from './net';

const HORIZON = 'https://horizon-testnet.stellar.org';
/** lo que se creó de STAR al principio; su emisor está bloqueado, así que solo puede bajar */
export const STAR_MINTED = 100_000_000;
export type Holder = 'treasury' | 'conquest' | 'rewards' | 'anchor' | 'pool' | 'players';
export interface Supply {
  asset: Asset;
  total: number;
  held: Record<Holder, number>;
  /** XLM al otro lado del mercado */ poolXlm: number;
}

const { conquest, rewards, anchor } = deployment.contracts,
  pairs = deployment.dex.pairs as Partial<Record<Asset, string>>;
/** dónde se puede comprobar cada saldo */
export const holderId = (h: Holder, a: Asset): string | null =>
  ({ treasury: deployment.treasury, conquest, rewards, anchor, pool: pairs[a] ?? null, players: null })[h];

interface AssetRow {
  asset_code: string;
  balances: Record<string, string>;
  claimable_balances_amount: string;
  liquidity_pools_amount: string;
  contracts_amount: string;
}
interface AccountRow {
  balances: { asset_code?: string; asset_issuer?: string; balance: string }[];
}
const get = <T>(path: string) =>
  retry(async () => {
    const r = await fetch(HORIZON + path);
    if (!r.ok) throw new Error(`Horizon ${r.status}`);
    return (await r.json()) as T;
  });
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

/** lo que no está en ninguna de nuestras cuentas lo tienen los jugadores */
export function split(
  asset: Asset,
  total: number,
  known: Omit<Record<Holder, number>, 'players'>,
  poolXlm: number,
): Supply {
  return { asset, total, held: { ...known, players: Math.max(0, total - sum(Object.values(known))) }, poolXlm };
}

export async function readSupply(): Promise<Supply[]> {
  const tokens = GAME_ASSETS.map(a => TOKEN[a]),
    of = (id: string, list = tokens) => retry(() => balances(id, list));
  const [assets, treasury, inConquest, inRewards, inAnchor, [starsInUsdc], ...pools] = await Promise.all([
    get<{ _embedded: { records: AssetRow[] } }>(`/assets?asset_issuer=${deployment.issuer}&limit=50`),
    get<AccountRow>(`/accounts/${deployment.treasury}`),
    of(conquest),
    of(rewards),
    of(anchor),
    of(deployment.dex.usdcPairs.STAR, [TOKEN.STAR]),
    ...GAME_ASSETS.map(a => of(pairs[a]!, [TOKEN[a], TOKEN.XLM])),
  ] as const);
  return GAME_ASSETS.map((a, i) => {
    const row = assets._embedded.records.find(r => r.asset_code === a);
    if (!row) throw new Error(`Horizon no conoce ${a}`);
    const total = sum(
      [
        ...Object.values(row.balances),
        row.claimable_balances_amount,
        row.liquidity_pools_amount,
        row.contracts_amount,
      ].map(Number),
    );
    const ours = Number(
      treasury.balances.find(b => b.asset_code === a && b.asset_issuer === deployment.issuer)?.balance ?? 0,
    );
    return split(
      a,
      total,
      {
        treasury: ours,
        conquest: inConquest[i],
        rewards: inRewards[i],
        anchor: inAnchor[i],
        pool: pools[i][0] + (a === 'STAR' ? starsInUsdc : 0),
      },
      pools[i][1],
    );
  });
}

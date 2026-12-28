// Las cuentas del mercado que enseña la pantalla. Van aparte, sin red ni DOM, para poder probarlas. Lo que se cobra de
// verdad lo decide siempre el contrato.
export interface Order {
  id: number;
  owner: string;
  price: number;
  shares: number;
  cash: number;
}
export interface Book {
  bids: Order[];
  asks: Order[];
}
export interface Position {
  shares: number[];
  cash: number;
  lp: number;
}
export interface Quote {
  shares: number;
  cash: number;
  fee: number;
  order: number;
}
export interface Trade {
  t: number;
  who: string;
  side: number;
  buy: boolean;
  shares: number;
  cash: number;
  pool: number[];
  hash: string;
}
export interface Market {
  id: number;
  planet: string;
  sponsor: string;
  opened: number;
  closes: number;
  ends: number;
  pool: number[];
  supply: number;
  sets: number;
  volume: number;
  /** de quién era al abrir; 3 si estaba libre */
  start: number;
  /** el último dueño observado; al decidirse, el que contó */
  holder: number;
  /** de quién es ahora mismo según Galaxy; 3 si nadie lo ha conquistado y empezó libre */
  owner: number;
  /** `split`: no se pudo saber quién lo tenía, o no era de nadie; cada acción vale 1/3 */
  state: 'open' | 'won' | 'split';
  books: Book[];
  /** lo de esta wallet que no está en órdenes */
  mine: Position | null;
}

/** probabilidad de cada bando según el AMM, de 0 a 1 */
export function odds(pool: number[]): number[] {
  if (pool.some(p => p <= 0)) return pool.map(() => 1 / pool.length);
  const inv = pool.map(p => 1 / p),
    sum = inv.reduce((a, b) => a + b, 0);
  return inv.map(v => v / sum);
}
/** cómo abrió el mercado: el dueño al 60 % y los demás al 20 %, o partes iguales si el planeta estaba libre */
export const opening = (start: number) => [0, 1, 2].map(i => (start > 2 ? 1 / 3 : i === start ? 0.6 : 0.2));

/** la historia de las tres probabilidades, lista para dibujar en escalones */
export function historyOf(
  m: Pick<Market, 'opened' | 'closes' | 'start'>,
  trades: Trade[],
  now: number,
): { t: number; p: number[] }[] {
  const end = Math.max(m.opened + 1, Math.min(now, m.closes)),
    list = [
      { t: m.opened, p: opening(m.start) },
      ...trades.map(x => ({ t: Math.max(m.opened, Math.min(end, x.t)), p: odds(x.pool) })),
    ];
  return [...list, { t: end, p: list.at(-1)!.p }];
}

/** órdenes del mismo precio juntas, y cuánto se acumula hasta ahí */
export function levels(list: Order[], who?: string): { price: number; shares: number; total: number; mine: boolean }[] {
  const out: { price: number; shares: number; total: number; mine: boolean }[] = [];
  let total = 0;
  for (const o of list) {
    total += o.shares;
    const last = out.at(-1);
    if (last?.price === o.price) {
      last.shares += o.shares;
      last.total = total;
      last.mine ||= o.owner === who;
    } else out.push({ price: o.price, shares: o.shares, total, mine: o.owner === who });
  }
  return out;
}
export const ordersOf = (m: Market, who?: string) =>
  m.books
    .flatMap((b, side) => [
      ...b.bids.map(o => ({ ...o, side, buy: true })),
      ...b.asks.map(o => ({ ...o, side, buy: false })),
    ])
    .filter(o => o.owner === who);

/** todo lo que esta wallet tiene en el mercado si cada acción vale lo que dice `worth`; igual que `claim` en el contrato */
export function worthOf(m: Market, worth: number[], who?: string): number {
  const p = m.mine ?? { shares: [0, 0, 0], cash: 0, lp: 0 },
    part = m.supply ? p.lp / m.supply : 0,
    open = ordersOf(m, who);
  const shares = p.shares.map(
    (n, i) => n + m.pool[i] * part + open.filter(o => o.side === i && !o.buy).reduce((s, o) => s + o.shares, 0),
  );
  return (
    p.cash + open.filter(o => o.buy).reduce((s, o) => s + o.cash, 0) + shares.reduce((s, n, i) => s + n * worth[i], 0)
  );
}
/** cuánto vale cada acción una vez decidido */
export const settled = (m: Market) => [0, 1, 2].map(i => (m.state === 'split' ? 1 / 3 : i === m.holder ? 1 : 0));

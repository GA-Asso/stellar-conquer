// Economía del Universo Stellar: wallet, DEX con pools AMM, path payments, tienda, mercado P2P,
// encargos comerciales y recompensas. Lógica pura y determinista (sin DOM ni Three.js) que imita lo
// que hará la red: los pools siguen la fórmula x·y=k con la comisión de 0,30 % de los pools nativos de
// Stellar, las rutas son path payments de hasta 3 saltos y la tienda quema la mitad del pago como
// Armory. Hoy corre en local; el adaptador de testnet sustituirá estas funciones por transacciones.
import type { MissionLog } from './missions';
import { LOCALE, tr } from '../i18n';
import type { FactionId } from './factions';
import { Rng } from '../sim/rng';

export type Asset = 'XLM' | 'USDC' | 'STAR' | 'LMN' | 'MTL' | 'NRG';
export const ASSETS: Asset[] = ['XLM', 'USDC', 'STAR', 'LMN', 'MTL', 'NRG'];
/** `use` y `get` son lo que el jugador necesita saber: para qué le sirve y cómo se consigue */
export const ASSET_INFO: Record<Asset, { name: string; color: string; use: string; get: string }> = {
  STAR: {
    name: tr('Star'),
    color: '#fdda24',
    use: tr('Compra cascos, escuadras y planos.'),
    get: tr('Conquista planetas: 10 por cada uno.'),
  },
  LMN: {
    name: tr('Oro estelar'),
    color: '#ff9d3d',
    use: tr('Fabrica planos. Las estaciones lo compran.'),
    get: tr('Conquista planetas o gana la Guerra total.'),
  },
  MTL: {
    name: tr('Metal'),
    color: '#c98a62',
    use: tr('Fabrica escuadras. Las estaciones lo compran.'),
    get: tr('Conquista planetas o guarda lo que te sobre en la Guerra total.'),
  },
  NRG: {
    name: tr('Energía'),
    color: '#5cc8ff',
    use: tr('Fabrica escuadras. Las estaciones la compran.'),
    get: tr('Conquista planetas o guarda lo que te sobre en la Guerra total.'),
  },
  XLM: {
    name: tr('Lumen (XLM)'),
    color: '#e8e8f0',
    use: tr('La moneda de Stellar. Sirve para apostar y para cambiar por las demás.'),
    get: tr('Al crear tu wallet te llegan gratis.'),
  },
  USDC: {
    name: tr('USD Coin'),
    color: '#4d96e0',
    use: tr('Dólar digital. Sirve para comprar STAR y para apostar.'),
    get: tr('Cámbialo en el DEX o tráelo de otra red.'),
  },
};
/** lo que se gana y se gasta jugando. XLM y USDC solo existen en la wallet: aquí quedan como referencia de precio */
export const GAME_ASSETS: Asset[] = ['STAR', 'LMN', 'MTL', 'NRG'];

/** comisión de los pools de liquidez nativos de Stellar: 30 puntos básicos */
export const POOL_FEE = 0.003;
export const MAX_HOPS = 3;
/** igual que Vault: como mucho 3 ítems consumibles por partida y 500 de sobrante por recurso */
export const MAX_LOADOUT = 3;
export const LEFTOVER_CAP = 500;
/** la Guerra total no paga STAR: Stellar no puede comprobarla. Ganar da LMN para fabricar y puntos de rango, según la dificultad */
export const LOOT_LMN = 100;
export const WAR_POINTS = { facil: 1, normal: 2, dificil: 3 } as const;
/** igual que Armory: regalía del mercado */
export const ROYALTY = 0.05;

export interface Pool<T extends string = Asset> {
  a: T;
  b: T;
  ra: number;
  rb: number;
}
export type Wallet = Record<Asset, number>;
/** lo que hace falta para cotizar: sirve igual con la partida simulada y con lo leído de Stellar */
export interface Market<T extends string = Asset> {
  wallet: Record<T, number>;
  pools: Pool<T>[];
}

export type ItemCategory = 'skin' | 'squadron' | 'blueprint';
export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  price: number;
  desc: string;
  color?: string;
}
export const ITEMS: ItemDef[] = [
  {
    id: 'casco-dorado',
    name: tr('Casco Dorado'),
    category: 'skin',
    price: 40,
    desc: tr('Pinta tu nave de oro Stellar en el universo.'),
    color: '#fdda24',
  },
  {
    id: 'casco-violeta',
    name: tr('Casco Violeta'),
    category: 'skin',
    price: 25,
    desc: tr('Acabado violeta de nebulosa.'),
    color: '#8b5cff',
  },
  {
    id: 'casco-cian',
    name: tr('Casco Cian'),
    category: 'skin',
    price: 15,
    desc: tr('El clásico de los pilotos de la Frontera.'),
    color: '#2ee6ff',
  },
  {
    id: 'escuadra-interceptores',
    name: tr('Escuadra de Interceptores'),
    category: 'squadron',
    price: 30,
    desc: tr('Empiezas la partida con 3 interceptores. Se consume al despegar.'),
  },
  {
    id: 'escuadra-mechas',
    name: tr('Escuadra de Mechas'),
    category: 'squadron',
    price: 45,
    desc: tr('Empiezas con 2 mechas que ya pueden conquistar planetas. Se consume.'),
  },
  {
    id: 'plano-reservas',
    name: tr('Plano de Reservas'),
    category: 'blueprint',
    price: 20,
    desc: tr('Empiezas con +300 STAR y +200 de metal. Se consume.'),
  },
];
/** lo que cuesta fabricar un ítem con los recursos que sobran de la Guerra total: algo menos que en la tienda */
export const RECIPES: Record<string, Partial<Record<Asset, number>>> = {
  'escuadra-interceptores': { MTL: 80, NRG: 50 },
  'escuadra-mechas': { MTL: 140, NRG: 60 },
  'plano-reservas': { LMN: 160 },
};
export const itemDef = (id: string) => ITEMS.find(i => i.id === id)!;

export interface Listing {
  id: number;
  item: string;
  price: number;
  /** índice en NPCS: se guarda el número, no el nombre, para no fijar el idioma */ seller: number;
  mine: boolean;
  listedAt: number;
}
export interface Order {
  id: number;
  /** índice en STATIONS */ station: number;
  want: Asset;
  amount: number;
  pay: Asset;
  reward: number;
  expires: number;
}
export interface Sector {
  id: string;
  name: string;
  difficulty: 'facil' | 'normal' | 'dificil';
  owner: 'player' | 'rival';
}

export interface WorldState {
  version: 1;
  ledger: number;
  rng: number;
  wallet: Wallet;
  pools: Pool[];
  inventory: Record<string, number>;
  skin: string | null;
  loadout: string[];
  /** naves compradas en el Astillero y la que se pilota; sin nada, la primera */
  ships?: string[];
  ship?: string;
  listings: Listing[];
  orders: Order[];
  sectors: Sector[];
  discovered: string[];
  /** proyectos del atlas que la nave ya visitó (slugs) */
  visited?: string[];
  /** misiones de cada galaxia y la que se está haciendo */
  missions?: Record<string, MissionLog>;
  mission?: string;
  /** bando elegido y planetas conquistados (slug → bando) */
  faction?: FactionId;
  owners?: Record<string, FactionId>;
  stats: { burned: number; treasury: number; swaps: number; orders: number; wins: number; losses: number };
  /** Guerras totales ganadas y sus puntos; falta en las partidas guardadas antes del 24 de diciembre */
  war?: { wins: number; points: number };
  nextId: number;
  log: string[];
}

const NPCS = [tr('Vega-7'), tr('Orión'), tr('Lyra'), tr('Kepler'), tr('Altair'), tr('Nova-3'), tr('Sirio')];
const STATIONS = [
  tr('Estación Vega'),
  tr('Puerto Andrómeda'),
  tr('Astillero Kepler'),
  tr('Colonia Lyra'),
  tr('Refinería Altair'),
];
export const sellerName = (l: Pick<Listing, 'seller' | 'mine'>) => (l.mine ? tr('Tú') : NPCS[l.seller % NPCS.length]);
export const stationName = (o: Pick<Order, 'station'>) => STATIONS[o.station % STATIONS.length];

/** sectores de la Frontera. El `id` se guarda en la partida: nunca se traduce */
const newSectors = (): Sector[] => [
  { id: 'umbral', name: tr('Sector Umbral'), difficulty: 'facil', owner: 'rival' },
  { id: 'cinturon', name: tr('Cinturón de Cristal'), difficulty: 'facil', owner: 'rival' },
  { id: 'voragine', name: tr('Vorágine Roja'), difficulty: 'normal', owner: 'rival' },
  { id: 'bastion', name: tr('Bastión Quórum'), difficulty: 'normal', owner: 'rival' },
  { id: 'abismo', name: tr('Abismo Galáctico'), difficulty: 'dificil', owner: 'rival' },
];

/** alcanza para el primer casco */
export const START_STAR = 20;

export function createWorld(seed = 2026): WorldState {
  const w: WorldState = {
    version: 1,
    ledger: 0,
    rng: seed >>> 0,
    wallet: { XLM: 0, USDC: 0, STAR: START_STAR, LMN: 200, MTL: 200, NRG: 100 },
    pools: [
      { a: 'XLM', b: 'USDC', ra: 200_000, rb: 50_000 },
      { a: 'STAR', b: 'XLM', ra: 100_000, rb: 100_000 },
      { a: 'LMN', b: 'XLM', ra: 400_000, rb: 40_000 },
      { a: 'MTL', b: 'XLM', ra: 300_000, rb: 45_000 },
      { a: 'NRG', b: 'XLM', ra: 200_000, rb: 50_000 },
      { a: 'LMN', b: 'USDC', ra: 100_000, rb: 2_400 },
    ],
    inventory: {},
    skin: null,
    loadout: [],
    listings: [],
    orders: [],
    sectors: newSectors(),
    discovered: [],
    stats: { burned: 0, treasury: 0, swaps: 0, orders: 0, wins: 0, losses: 0 },
    nextId: 1,
    log: [],
  };
  for (let i = 0; i < 4; i++) npcListing(w);
  for (let i = 0; i < 3; i++) newOrder(w);
  return w;
}

const rngOf = (w: WorldState) => {
  const r = new Rng(w.rng);
  return {
    r,
    done: () => {
      w.rng = r.state;
    },
  };
};
export const round = (n: number, d = 4) => Math.round(n * 10 ** d) / 10 ** d;
export function note(w: WorldState, msg: string) {
  w.log.unshift(`L${w.ledger} · ${msg}`);
  w.log.length = Math.min(w.log.length, 30);
}

// ---------- DEX: pools AMM y path payments ----------

export function poolOf(w: Market, x: Asset, y: Asset): Pool | undefined {
  return w.pools.find(p => (p.a === x && p.b === y) || (p.a === y && p.b === x));
}

/** salida de un salto x·y=k con la comisión cobrada sobre la entrada */
export function hopOut<T extends string>(p: Pool<T>, from: T, amountIn: number): number {
  const [rin, rout] = p.a === from ? [p.ra, p.rb] : [p.rb, p.ra];
  const x = amountIn * (1 - POOL_FEE);
  return (rout * x) / (rin + x);
}

export interface Route<T extends string = Asset> {
  path: T[];
  out: number;
}

/** todas las rutas de `from` a `to` (hasta MAX_HOPS saltos), de la que más entrega a la que menos */
export function routes<T extends string = Asset>(
  w: Pick<Market<T>, 'pools'>,
  from: T,
  to: T,
  amountIn: number,
): Route<T>[] {
  if (from === to || amountIn <= 0) return [];
  const all: Route<T>[] = [];
  const walk = (at: T, amount: number, path: T[]) => {
    if (at === to) {
      all.push({ path: [...path], out: amount });
      return;
    }
    if (path.length > MAX_HOPS) return;
    for (const p of w.pools) {
      if (p.a !== at && p.b !== at) continue;
      const next = p.a === at ? p.b : p.a;
      if (path.includes(next)) continue;
      path.push(next);
      walk(next, hopOut(p, at, amount), path);
      path.pop();
    }
  };
  walk(from, amountIn, [from]);
  return all.sort((a, b) => b.out - a.out);
}
/** la mejor, como el path finding de Horizon */
export const bestRoute = <T extends string = Asset>(w: Market<T>, from: T, to: T, amountIn: number): Route<T> | null =>
  routes(w, from, to, amountIn)[0] ?? null;

/** cuánto `from` hace falta para recibir exactamente `amountOut` de `to` (path payment strict-receive) */
export function quoteReceive(w: Market, from: Asset, to: Asset, amountOut: number): (Route & { in: number }) | null {
  if (from === to) return { path: [from], out: amountOut, in: amountOut };
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 60; i++) {
    const r = bestRoute(w, from, to, hi);
    if (r && r.out >= amountOut) break;
    hi *= 2;
    if (hi > 1e12) return null;
  }
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const r = bestRoute(w, from, to, mid);
    if (r && r.out >= amountOut) hi = mid;
    else lo = mid;
  }
  const r = bestRoute(w, from, to, hi);
  return r ? { ...r, in: hi } : null;
}

/** precio spot de `x` expresado en `y` por la mejor ruta, sin impacto */
export function spotPrice<T extends string = Asset>(w: Market<T>, x: T, y: T): number {
  if (x === y) return 1;
  const r = bestRoute(w, x, y, 1e-6);
  return r ? r.out / 1e-6 : 0;
}

/** lo que falta en la partida para pagar algo; sale de la wallet si alcanza */
export function shortfall(w: WorldState, cost: Partial<Record<Asset, number>>): Partial<Record<Asset, number>> {
  return Object.fromEntries(
    (Object.entries(cost) as [Asset, number][])
      .map(([a, n]) => [a, round(Math.max(0, n - w.wallet[a]), 7)] as const)
      .filter(([, n]) => n > 0),
  );
}

export type Result = { ok: true; msg: string } | { ok: false; msg: string };

/** ejecuta un swap (path payment strict-send) con protección de deslizamiento `minOut` */
export function swap(w: WorldState, from: Asset, to: Asset, amountIn: number, minOut = 0): Result {
  if (!(amountIn > 0)) return { ok: false, msg: tr('Indica una cantidad') };
  if (w.wallet[from] < amountIn - 1e-9) return { ok: false, msg: `${tr('No tienes {0} {1}', amountIn, from)}` };
  const route = bestRoute(w, from, to, amountIn);
  if (!route) return { ok: false, msg: `${tr('No hay ruta de {0} a {1}', from, to)}` };
  if (route.out < minOut) return { ok: false, msg: tr('El precio se movió más que tu tolerancia') };
  let amount = amountIn;
  for (let i = 0; i < route.path.length - 1; i++) {
    const x = route.path[i],
      y = route.path[i + 1];
    const p = poolOf(w, x, y)!;
    const out = hopOut(p, x, amount);
    if (p.a === x) {
      p.ra += amount;
      p.rb -= out;
    } else {
      p.rb += amount;
      p.ra -= out;
    }
    amount = out;
  }
  w.wallet[from] = round(w.wallet[from] - amountIn);
  w.wallet[to] = round(w.wallet[to] + amount);
  w.stats.swaps++;
  const msg = `${tr('Swap {0} {1} → {2} {3} vía {4}', fmt(amountIn), from, fmt(amount), to, route.path.join(' › '))}`;
  note(w, msg);
  return { ok: true, msg };
}

export function fmt(n: number): string {
  return n.toLocaleString(LOCALE, { maximumFractionDigits: n >= 1000 ? 0 : n >= 10 ? 1 : n >= 1 ? 2 : 4 });
}

// ---------- Tienda y mercado (Armory) ----------

export function buyFromShop(w: WorldState, id: string): Result {
  const def = itemDef(id);
  if (w.wallet.STAR < def.price)
    return { ok: false, msg: `${tr('Necesitas {0} STAR. Conquista planetas o entrega encargos.', def.price)}` };
  w.wallet.STAR = round(w.wallet.STAR - def.price);
  // igual que Armory.buy: la mitad se quema y la otra va al tesoro
  w.stats.burned += def.price / 2;
  w.stats.treasury += def.price / 2;
  w.inventory[id] = (w.inventory[id] ?? 0) + 1;
  note(w, `${tr('Compraste {0} por {1} STAR ({2} quemados)', def.name, def.price, def.price / 2)}`);
  return { ok: true, msg: `${tr('{0} es tuyo. Se quemaron {1} STAR.', def.name, def.price / 2)}` };
}

/** fabrica un ítem gastando recursos en vez de STAR */
export function craft(w: WorldState, id: string): Result {
  const cost = Object.entries(RECIPES[id] ?? {}) as [Asset, number][];
  if (!cost.length) return { ok: false, msg: tr('Ese ítem no se puede fabricar') };
  const short = cost.find(([a, n]) => w.wallet[a] < n);
  if (short) return { ok: false, msg: `${tr('Te faltan {0} {1}', fmt(short[1] - w.wallet[short[0]]), short[0])}` };
  for (const [a, n] of cost) w.wallet[a] = round(w.wallet[a] - n);
  w.inventory[id] = (w.inventory[id] ?? 0) + 1;
  note(w, `${tr('Fabricaste {0}', itemDef(id).name)}`);
  return {
    ok: true,
    msg: `${tr('Fabricaste {0}. Está en tu inventario: añade el ítem a la carga antes de la próxima Guerra total.', itemDef(id).name)}`,
  };
}

export function buyListing(w: WorldState, listingId: number): Result {
  const l = w.listings.find(x => x.id === listingId);
  if (!l || l.mine) return { ok: false, msg: tr('Esa oferta ya no está') };
  if (w.wallet.STAR < l.price) return { ok: false, msg: `${tr('Necesitas {0} STAR', l.price)}` };
  w.wallet.STAR = round(w.wallet.STAR - l.price);
  w.stats.treasury += l.price * ROYALTY;
  w.inventory[l.item] = (w.inventory[l.item] ?? 0) + 1;
  w.listings = w.listings.filter(x => x !== l);
  note(w, `${tr('Compraste {0} a {1} por {2} STAR', itemDef(l.item).name, sellerName(l), l.price)}`);
  return { ok: true, msg: `${tr('Compraste {0} a {1}.', itemDef(l.item).name, sellerName(l))}` };
}

/** pone un ítem propio en custodia del mercado; un comprador lo puede tomar en ledgers posteriores */
export function listItem(w: WorldState, id: string, price: number): Result {
  if (!((w.inventory[id] ?? 0) > 0)) return { ok: false, msg: tr('No tienes ese ítem') };
  if (!(price > 0)) return { ok: false, msg: tr('Pon un precio') };
  takeItem(w, id);
  w.listings.push({ id: w.nextId++, item: id, price: round(price, 2), seller: 0, mine: true, listedAt: w.ledger });
  note(w, `${tr('Publicaste {0} a {1} STAR', itemDef(id).name, price)}`);
  return { ok: true, msg: tr('Publicado. El ítem queda en custodia hasta que se venda o lo retires.') };
}

export function cancelListing(w: WorldState, listingId: number): Result {
  const l = w.listings.find(x => x.id === listingId && x.mine);
  if (!l) return { ok: false, msg: tr('Esa oferta no es tuya') };
  w.listings = w.listings.filter(x => x !== l);
  w.inventory[l.item] = (w.inventory[l.item] ?? 0) + 1;
  return { ok: true, msg: tr('Oferta retirada; el ítem vuelve a tu inventario.') };
}

function takeItem(w: WorldState, id: string) {
  w.inventory[id]--;
  if (w.inventory[id] <= 0) {
    delete w.inventory[id];
    if (w.skin === id) w.skin = null;
    w.loadout = w.loadout.filter(x => x !== id || (w.inventory[id] ?? 0) > 0);
  }
}

export function equipSkin(w: WorldState, id: string | null): Result {
  if (id && !((w.inventory[id] ?? 0) > 0)) return { ok: false, msg: tr('No tienes ese casco') };
  w.skin = id;
  return { ok: true, msg: id ? `${tr('Equipado: {0}', itemDef(id).name)}` : tr('Casco por defecto') };
}

export function removeFromLoadout(w: WorldState, index: number): Result {
  if (!w.loadout[index]) return { ok: false, msg: tr('No hay nada en ese hueco') };
  w.loadout.splice(index, 1);
  return { ok: true, msg: tr('Quitado de la carga') };
}

export function addToLoadout(w: WorldState, id: string): Result {
  const def = itemDef(id);
  if (def.category === 'skin') return { ok: false, msg: tr('Los cascos se equipan, no se cargan') };
  const owned = w.inventory[id] ?? 0;
  if (w.loadout.filter(x => x === id).length >= owned)
    return { ok: false, msg: tr('No tienes más unidades de ese ítem') };
  if (w.loadout.length >= MAX_LOADOUT) return { ok: false, msg: `${tr('Máximo {0} ítems por partida', MAX_LOADOUT)}` };
  w.loadout.push(id);
  return { ok: true, msg: `${tr('{0} irá contigo a la próxima partida', def.name)}` };
}

function npcListing(w: WorldState) {
  const { r, done } = rngOf(w);
  const def = ITEMS[r.int(0, ITEMS.length - 1)];
  w.listings.push({
    id: w.nextId++,
    item: def.id,
    price: round(def.price * r.range(0.7, 1.15), 1),
    seller: r.int(0, NPCS.length - 1),
    mine: false,
    listedAt: w.ledger,
  });
  done();
}

// ---------- Encargos comerciales ----------

function newOrder(w: WorldState) {
  const { r, done } = rngOf(w);
  const want = (['LMN', 'MTL', 'NRG'] as Asset[])[r.int(0, 2)];
  const amount = r.int(4, 20) * 25;
  const pay: Asset = 'STAR';
  // paga un 15–35 % por encima del valor de mercado: el margen es el negocio del comerciante
  const value = spotPrice(w, want, pay) * amount;
  w.orders.push({
    id: w.nextId++,
    station: r.int(0, STATIONS.length - 1),
    want,
    amount,
    pay,
    reward: round(value * r.range(1.15, 1.35), 2),
    expires: w.ledger + r.int(60, 140),
  });
  done();
}

export function fulfillOrder(w: WorldState, orderId: number): Result {
  const o = w.orders.find(x => x.id === orderId);
  if (!o) return { ok: false, msg: tr('Ese encargo ya no está') };
  if (w.wallet[o.want] < o.amount)
    return { ok: false, msg: `${tr('Te faltan {0} {1}', fmt(o.amount - w.wallet[o.want]), o.want)}` };
  w.wallet[o.want] = round(w.wallet[o.want] - o.amount);
  w.wallet[o.pay] = round(w.wallet[o.pay] + o.reward);
  w.orders = w.orders.filter(x => x !== o);
  w.stats.orders++;
  note(w, `${tr('Entregaste {0} {1} a {2} por {3} {4}', o.amount, o.want, stationName(o), fmt(o.reward), o.pay)}`);
  return { ok: true, msg: `${tr('{0} te pagó {1} {2}.', stationName(o), fmt(o.reward), o.pay)}` };
}

/** cuánto más paga un encargo que el precio normal de lo que pide (0,2 = 20 %) */
export const premium = (w: WorldState, o: Order) => o.reward / (spotPrice(w, o.want, o.pay) * o.amount) - 1;

export interface Sourcing {
  from: Asset;
  in: number;
  out: number;
  path: Asset[];
  /** ganancia estimada en la moneda que das */ gain: number;
}

/** la forma más barata de conseguir lo que falta para un encargo con lo que ya tienes */
export function sourceOrder(w: WorldState, o: Order): Sourcing | null {
  const need = o.amount - w.wallet[o.want];
  if (need <= 0) return null;
  let best: Sourcing | null = null,
    bestCost = Infinity;
  for (const from of GAME_ASSETS) {
    if (from === o.want) continue;
    const q = quoteReceive(w, from, o.want, need * 1.002);
    if (!q || q.in > w.wallet[from]) continue;
    const cost = q.in * spotPrice(w, from, 'STAR');
    if (cost >= bestCost) continue;
    bestCost = cost;
    const used = Math.max(0, w.wallet[o.want]) * spotPrice(w, o.want, from);
    best = { from, in: q.in, out: q.out, path: q.path, gain: o.reward * spotPrice(w, o.pay, from) - q.in - used };
  }
  return best;
}

/** cambia lo que falta y entrega el encargo en un solo paso */
export function sourceAndFulfill(w: WorldState, orderId: number): Result {
  const o = w.orders.find(x => x.id === orderId);
  if (!o) return { ok: false, msg: tr('Ese encargo ya no está') };
  const s = sourceOrder(w, o);
  if (!s)
    return {
      ok: false,
      msg: `${tr('No te alcanza para conseguir {0} {1}', fmt(Math.max(0, o.amount - w.wallet[o.want])), o.want)}`,
    };
  const r = swap(w, s.from, o.want, s.in);
  return r.ok ? fulfillOrder(w, orderId) : r;
}

// ---------- Paso del mundo (un ledger ≈ 5 s) ----------

export function tickLedger(w: WorldState) {
  w.ledger++;
  const { r, done } = rngOf(w);
  const roll = r.next(),
    roll2 = r.next();
  done();
  // compradores del mercado: una oferta tuya razonable se vende con el tiempo
  for (const l of w.listings.filter(x => x.mine)) {
    const fair = itemDef(l.item).price;
    const chance = l.price <= fair ? 0.12 : l.price <= fair * 1.5 ? 0.04 : 0.005;
    if (roll < chance && w.ledger > l.listedAt) {
      const net = l.price * (1 - ROYALTY);
      w.wallet.STAR = round(w.wallet.STAR + net);
      w.stats.treasury += l.price * ROYALTY;
      w.listings = w.listings.filter(x => x !== l);
      note(w, `${tr('{0} compró tu {1}: +{2} STAR', NPCS[w.ledger % NPCS.length], itemDef(l.item).name, fmt(net))}`);
      break;
    }
  }
  if (w.listings.filter(l => !l.mine).length < 6 && roll2 < 0.15) npcListing(w);
  w.orders = w.orders.filter(o => o.expires > w.ledger);
  if (w.orders.length < 3 && roll2 > 0.8) newOrder(w);
}

// ---------- Descubrimiento y Frontera ----------

export function discover(w: WorldState, nodeId: string, reward: { asset: Asset; amount: number }): Result {
  if (w.discovered.includes(nodeId)) return { ok: false, msg: tr('Ya descubriste este nodo') };
  w.discovered.push(nodeId);
  w.wallet[reward.asset] = round(w.wallet[reward.asset] + reward.amount);
  note(w, `${tr('Nodo descubierto: +{0} {1}', reward.amount, reward.asset)}`);
  return { ok: true, msg: `${tr('¡Nodo descubierto! +{0} {1}', reward.amount, reward.asset)}` };
}

/** apunta la primera visita a un proyecto. No paga: lo que cuenta el navegador no se puede comprobar */
export function visitProject(w: WorldState, slug: string): boolean {
  w.visited ??= [];
  if (w.visited.includes(slug)) return false;
  w.visited.push(slug);
  return true;
}

export interface MatchLoadout {
  interceptors: number;
  mechas: number;
  bonus: { lumens: number; metal: number };
}

/** como Vault.open: quema los ítems cargados y devuelve lo que aportan a la partida */
export function consumeLoadout(w: WorldState): MatchLoadout {
  const out: MatchLoadout = { interceptors: 0, mechas: 0, bonus: { lumens: 0, metal: 0 } };
  for (const id of w.loadout) {
    if (!((w.inventory[id] ?? 0) > 0)) continue;
    if (id === 'escuadra-interceptores') out.interceptors += 3;
    if (id === 'escuadra-mechas') out.mechas += 2;
    if (id === 'plano-reservas') {
      out.bonus.lumens += 300;
      out.bonus.metal += 200;
    }
    takeItem(w, id);
  }
  w.loadout = [];
  return out;
}

/** guerras ganadas y puntos de rango. En una partida vieja se cuentan los sectores que ya eran tuyos */
export function warRecord(w: WorldState): { wins: number; points: number } {
  if (w.war) return w.war;
  const own = w.sectors.filter(s => s.owner === 'player');
  return { wins: own.length, points: own.reduce((n, s) => n + WAR_POINTS[s.difficulty], 0) };
}

export interface MatchOutcome {
  sector: string;
  won: boolean;
  res: { lumens: number; metal: number; energy: number };
}

/** guarda en el juego el metal y la energía que sobraron (con tope) y, si ganaste, suma el botín y los puntos de rango */
export function settleMatch(w: WorldState, o: MatchOutcome): string {
  const s = w.sectors.find(x => x.id === o.sector);
  const mtl = Math.min(LEFTOVER_CAP, Math.floor(o.res.metal / 10));
  const nrg = Math.min(LEFTOVER_CAP, Math.floor(o.res.energy / 10));
  w.wallet.MTL += mtl;
  w.wallet.NRG += nrg;
  let msg = tr('Lo que guardaste para fabricar: +{0} MTL, +{1} NRG.', mtl, nrg);
  if (o.won) {
    const mult = WAR_POINTS[s?.difficulty ?? 'facil'],
      before = warRecord(w);
    w.war = { wins: before.wins + 1, points: before.points + mult };
    w.wallet.LMN += LOOT_LMN * mult;
    msg += ` ${tr('Botín: +{0} LMN.', LOOT_LMN * mult)} ${mult === 1 ? tr('+1 punto de rango.') : tr('+{0} puntos de rango.', mult)}`;
    w.stats.wins++;
    if (s) s.owner = 'player';
    msg = (s ? `${tr('¡{0} conquistado!', s.name)} ` : tr('¡Victoria!') + ' ') + msg;
  } else {
    w.stats.losses++;
    msg = `${tr('Retirada de {0}.', s?.name ?? tr('la Frontera'))} ` + msg;
  }
  note(w, msg);
  return msg;
}

// ---------- Persistencia ----------

const KEY = 'stellar-conquer.world.v1';

/**
 * Rehace los sectores de una partida guardada y conserva los que ya ganaste. El 22 de diciembre «vorágine» se guardó
 * con su id traducido, así que cambiar de idioma dejaba el juego sin ese sector y no abría.
 */
export function repair(w: WorldState): WorldState {
  const old = new Map(
    (w.sectors ?? []).map(s => [['vorágine', 'maelstrom'].includes(s.id) ? 'voragine' : s.id, s.owner]),
  );
  w.sectors = newSectors().map(s => ({ ...s, owner: old.get(s.id) ?? s.owner }));
  // las partidas viejas guardaron estos nombres ya traducidos: se cambian por un número
  for (const l of w.listings) if (typeof l.seller !== 'number') l.seller = l.id;
  for (const o of w.orders) if (typeof o.station !== 'number') o.station = o.id;
  // antes había XLM y USDC simulados, que se confundían con los de la wallet: pasan a STAR al precio del juego
  for (const a of ['XLM', 'USDC'] as Asset[]) {
    if (w.wallet[a] > 0) {
      w.wallet.STAR = round(w.wallet.STAR + w.wallet[a] * spotPrice(w, a, 'STAR'), 2);
      w.wallet[a] = 0;
    }
  }
  for (const o of w.orders)
    if (o.pay !== 'STAR') {
      o.reward = round(o.reward * spotPrice(w, o.pay, 'STAR'), 2);
      o.pay = 'STAR';
    }
  return w;
}

export function loadWorld(): WorldState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const w = JSON.parse(raw) as WorldState;
      if (w.version === 1) return repair(w);
    }
  } catch {
    /* almacenamiento bloqueado: se empieza de cero */
  }
  return createWorld((Math.random() * 2 ** 31) >>> 0);
}

/** partida guardada, sin crear una nueva si no existe (para el menú de entrada) */
export function savedWorld(): WorldState | null {
  try {
    const raw = localStorage.getItem(KEY);
    const w = raw ? (JSON.parse(raw) as WorldState) : null;
    return w?.version === 1 ? repair(w) : null;
  } catch {
    return null;
  }
}

export function resetWorld() {
  try {
    // con el progreso se va lo hecho a pie en los mundos y el recorrido rápido
    for (const k of [KEY, 'stellar-conquer.walks', 'stellar-conquer.tour']) localStorage.removeItem(k);
  } catch {
    /* sin almacenamiento */
  }
}

export function saveWorld(w: WorldState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(w));
  } catch {
    /* sin almacenamiento */
  }
}

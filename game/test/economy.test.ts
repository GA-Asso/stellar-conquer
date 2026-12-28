import { describe, expect, it } from 'vitest';
import {
  bestRoute,
  buyFromShop,
  buyListing,
  consumeLoadout,
  createWorld,
  discover,
  fulfillOrder,
  hopOut,
  listItem,
  removeFromLoadout,
  repair,
  sellerName,
  stationName,
  poolOf,
  quoteReceive,
  settleMatch,
  warRecord,
  swap,
  visitProject,
  tickLedger,
  addToLoadout,
  MAX_LOADOUT,
  POOL_FEE,
  START_STAR,
  ASSETS,
  RECIPES,
  craft,
  itemDef,
  premium,
  sourceAndFulfill,
  sourceOrder,
  spotPrice,
} from '../src/world/economy';
import { NODES } from '../src/world/ecosystem';

describe('DEX', () => {
  it('un salto respeta x·y=k con la comisión de 0,30 %', () => {
    const w = createWorld(1);
    const p = poolOf(w, 'XLM', 'USDC')!;
    const k = p.ra * p.rb;
    const out = hopOut(p, 'XLM', 1000);
    expect((p.ra + 1000 * (1 - POOL_FEE)) * (p.rb - out)).toBeCloseTo(k, 0);
  });

  it('encuentra rutas de varios saltos (path payment)', () => {
    const w = createWorld(1);
    // MTL solo tiene pool contra XLM: para llegar a USDC hay que pasar por XLM
    const r = bestRoute(w, 'MTL', 'USDC', 100)!;
    expect(r.path[0]).toBe('MTL');
    expect(r.path.at(-1)).toBe('USDC');
    expect(r.path.length).toBeGreaterThan(2);
  });

  it('el swap mueve saldos y reservas y rechaza deslizamiento excesivo', () => {
    const w = createWorld(1);
    w.wallet.XLM = 100;
    w.wallet.STAR = 0;
    expect(swap(w, 'XLM', 'STAR', 10, 1e9).ok).toBe(false);
    const before = poolOf(w, 'STAR', 'XLM')!.rb;
    const r = swap(w, 'XLM', 'STAR', 10);
    expect(r.ok).toBe(true);
    expect(w.wallet.XLM).toBe(90);
    expect(w.wallet.STAR).toBeGreaterThan(9.9);
    expect(poolOf(w, 'STAR', 'XLM')!.rb).toBe(before + 10);
    expect(swap(w, 'XLM', 'STAR', 1e6).ok).toBe(false);
  });

  it('strict-receive calcula la entrada exacta', () => {
    const w = createWorld(1);
    const q = quoteReceive(w, 'USDC', 'MTL', 150)!;
    expect(bestRoute(w, 'USDC', 'MTL', q.in)!.out).toBeGreaterThanOrEqual(150);
    expect(bestRoute(w, 'USDC', 'MTL', q.in * 0.99)!.out).toBeLessThan(150);
  });
});

describe('Armory en el universo', () => {
  it('la tienda quema la mitad del pago', () => {
    const w = createWorld(1);
    w.wallet.STAR = 0;
    expect(buyFromShop(w, 'casco-cian').ok).toBe(false);
    w.wallet.STAR = 100;
    expect(buyFromShop(w, 'casco-cian').ok).toBe(true);
    expect(w.wallet.STAR).toBe(85);
    expect(w.stats.burned).toBe(7.5);
    expect(w.inventory['casco-cian']).toBe(1);
  });

  it('el mercado custodia, cobra regalía y vende con el tiempo', () => {
    const w = createWorld(1);
    w.wallet.STAR = 100;
    const npc = w.listings.find(l => !l.mine)!;
    expect(buyListing(w, npc.id).ok).toBe(true);
    expect(w.inventory[npc.item]).toBeGreaterThanOrEqual(1);
    expect(listItem(w, npc.item, 1).ok).toBe(true);
    const star = w.wallet.STAR;
    for (let i = 0; i < 400 && w.listings.some(l => l.mine); i++) tickLedger(w);
    expect(w.listings.some(l => l.mine)).toBe(false);
    expect(w.wallet.STAR).toBeCloseTo(star + 0.95);
  });

  it('la carga de partida tiene tope y se quema al despegar', () => {
    const w = createWorld(1);
    w.inventory = { 'escuadra-interceptores': 2, 'plano-reservas': 3 };
    expect(addToLoadout(w, 'escuadra-interceptores').ok).toBe(true);
    expect(addToLoadout(w, 'escuadra-interceptores').ok).toBe(true);
    expect(addToLoadout(w, 'escuadra-interceptores').ok).toBe(false);
    expect(addToLoadout(w, 'plano-reservas').ok).toBe(true);
    expect(w.loadout).toHaveLength(MAX_LOADOUT);
    expect(addToLoadout(w, 'plano-reservas').ok).toBe(false);
    expect(removeFromLoadout(w, 2).ok).toBe(true);
    expect(addToLoadout(w, 'plano-reservas').ok).toBe(true);
    const l = consumeLoadout(w);
    expect(l).toEqual({ interceptors: 6, mechas: 0, bonus: { lumens: 300, metal: 200 } });
    expect(w.inventory).toEqual({ 'plano-reservas': 2 });
  });
});

describe('comercio, descubrimiento y Frontera', () => {
  it('un encargo paga por encima del mercado', () => {
    const w = createWorld(3);
    const o = w.orders[0];
    w.wallet[o.want] = o.amount;
    const before = w.wallet[o.pay];
    expect(fulfillOrder(w, o.id).ok).toBe(true);
    expect(w.wallet[o.pay]).toBeCloseTo(before + o.reward);
    expect(w.wallet[o.want]).toBe(0);
  });

  it('conseguir lo que falta y entregar deja la ganancia anunciada', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const w = createWorld(seed),
        o = w.orders[0];
      for (const a of ASSETS) w.wallet[a] = a === 'STAR' ? 500 : 0;
      const q = sourceOrder(w, o)!;
      expect(q.from).toBe('STAR');
      expect(o.pay).toBe('STAR');
      expect(premium(w, o)).toBeGreaterThan(0.1);
      expect(q.gain).toBeGreaterThan(0);
      const before = w.wallet.STAR;
      expect(sourceAndFulfill(w, o.id).ok).toBe(true);
      // es una estimación: el propio cambio mueve un poco el precio con el que se valora el pago
      expect(Math.abs(w.wallet.STAR - before - q.gain)).toBeLessThan(q.gain * 0.1);
      expect(w.orders.some(x => x.id === o.id)).toBe(false);
    }
  });

  it('sin saldo no cambia nada ni entrega', () => {
    const w = createWorld(3);
    for (const a of ASSETS) w.wallet[a] = 0;
    const before = structuredClone(w);
    expect(sourceOrder(w, w.orders[0])).toBeNull();
    expect(sourceAndFulfill(w, w.orders[0].id).ok).toBe(false);
    expect(w).toEqual(before);
  });

  it('fabricar gasta recursos, da el ítem y cuesta menos que la tienda', () => {
    for (const [id, cost] of Object.entries(RECIPES)) {
      const w = createWorld(1);
      const value = Object.entries(cost).reduce((t, [a, n]) => t + n * spotPrice(w, a as 'MTL', 'STAR'), 0);
      expect(value).toBeLessThan(itemDef(id).price);
      expect(craft(w, id).ok).toBe(true);
      expect(w.inventory[id]).toBe(1);
      expect(Object.values(w.wallet).every(n => n >= 0)).toBe(true);
      while (craft(w, id).ok);
      const wallet = { ...w.wallet };
      expect(craft(w, id).ok).toBe(false);
      expect(w.wallet).toEqual(wallet);
    }
    expect(craft(createWorld(1), 'casco-cian').ok).toBe(false);
  });

  it('cada nodo se descubre una sola vez', () => {
    const w = createWorld(1);
    expect(discover(w, 'freighter', { asset: 'XLM', amount: 5 }).ok).toBe(true);
    expect(discover(w, 'freighter', { asset: 'XLM', amount: 5 }).ok).toBe(false);
    expect(w.wallet.XLM).toBe(5);
  });

  it('ganar un sector da progreso y recursos para fabricar, nunca STAR', () => {
    const w = createWorld(1);
    settleMatch(w, { sector: 'voragine', won: true, res: { lumens: 99_999, metal: 1000, energy: 0 } });
    expect(w.sectors.find(s => s.id === 'voragine')!.owner).toBe('player');
    expect(w.wallet.STAR).toBe(START_STAR);
    expect(w.war).toEqual({ wins: 1, points: 2 });
    expect(w.wallet.LMN).toBe(200 + 200);
    expect(w.wallet.MTL).toBe(200 + 100);
  });

  it('perder no da puntos, y una partida vieja conserva los sectores que ya tenía', () => {
    const w = createWorld(1);
    settleMatch(w, { sector: 'umbral', won: false, res: { lumens: 0, metal: 0, energy: 0 } });
    expect(warRecord(w)).toEqual({ wins: 0, points: 0 });
    w.sectors.find(s => s.id === 'abismo')!.owner = 'player';
    expect(warRecord(w)).toEqual({ wins: 1, points: 3 });
    settleMatch(w, { sector: 'umbral', won: true, res: { lumens: 0, metal: 0, energy: 0 } });
    expect(warRecord(w)).toEqual({ wins: 2, points: 4 });
  });

  it('es reproducible con la misma semilla', () => {
    const a = createWorld(9),
      b = createWorld(9);
    for (let i = 0; i < 50; i++) {
      tickLedger(a);
      tickLedger(b);
    }
    expect(a).toEqual(b);
  });
});

describe('partidas guardadas', () => {
  it('todo sector del mapa existe en la partida y su id no depende del idioma', () => {
    const ids = createWorld(1).sectors.map(s => s.id);
    expect(ids.every(id => /^[a-z]+$/.test(id))).toBe(true);
    expect(
      NODES.filter(n => n.kind === 'frontier')
        .map(n => n.sector)
        .sort(),
    ).toEqual([...ids].sort());
  });
  it('abre una partida guardada en el otro idioma y conserva los sectores ganados', () => {
    for (const viejo of ['vorágine', 'maelstrom']) {
      const w = createWorld(1);
      const s = w.sectors.find(x => x.id === 'voragine')!;
      s.id = viejo;
      s.owner = 'player';
      expect(repair(w).sectors.find(x => x.id === 'voragine')?.owner).toBe('player');
      expect(w.sectors).toHaveLength(5);
    }
  });
});

describe('una sola cuenta de monedas', () => {
  it('una partida vieja pasa su XLM y su USDC simulados a STAR una sola vez', () => {
    const w = createWorld(3),
      usdc = spotPrice(w, 'USDC', 'STAR');
    Object.assign(w.wallet, { XLM: 100, USDC: 20, STAR: 5 });
    Object.assign(w.orders[0], { pay: 'USDC', reward: 10 });
    repair(w);
    expect(w.wallet.STAR).toBeGreaterThan(5 + 99);
    expect(w.wallet).toMatchObject({ XLM: 0, USDC: 0 });
    expect(w.orders[0].pay).toBe('STAR');
    expect(w.orders[0].reward).toBeCloseTo(10 * usdc, 1);
    const star = w.wallet.STAR;
    expect(repair(w).wallet.STAR).toBe(star);
  });
});

describe('idioma de la partida guardada', () => {
  it('no guarda nombres traducidos de estaciones ni vendedores', () => {
    const w = createWorld(3);
    expect(w.orders.every(o => typeof o.station === 'number')).toBe(true);
    expect(w.listings.every(l => typeof l.seller === 'number')).toBe(true);
  });
  it('una partida vieja con nombres en español se abre en el idioma actual', () => {
    const w = createWorld(3);
    (w.orders[0] as unknown as { station: string }).station = 'Puerto Andrómeda';
    (w.listings[0] as unknown as { seller: string }).seller = 'Orión';
    repair(w);
    expect(typeof w.orders[0].station).toBe('number');
    expect(stationName(w.orders[0])).toBeTruthy();
    expect(sellerName(w.listings[0])).toBeTruthy();
  });
});

it('visitar un proyecto se apunta una sola vez y no paga nada', () => {
  const w = createWorld(7),
    before = { ...w.wallet };
  expect(visitProject(w, 'blend')).toBe(true);
  expect(visitProject(w, 'blend')).toBe(false);
  expect(w.visited).toEqual(['blend']);
  expect(w.wallet).toEqual(before);
});

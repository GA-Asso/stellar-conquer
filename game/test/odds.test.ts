import { expect, test } from 'vitest';
import { historyOf, levels, odds, opening, settled, worthOf, type Market } from '../src/world/odds';

const market = (more: Partial<Market> = {}): Market => ({
  id: 1,
  planet: 'blend',
  sponsor: 'S',
  opened: 1000,
  closes: 4000,
  ends: 5000,
  pool: [100, 100 / 3, 100],
  supply: 100,
  sets: 100,
  volume: 0,
  start: 1,
  holder: 1,
  owner: 1,
  state: 'open',
  books: [0, 1, 2].map(() => ({ bids: [], asks: [] })),
  mine: null,
  ...more,
});

test('la probabilidad sale del pozo y siempre suma 1', () => {
  // los mismos números que it_opens_leaning_to_the_owner en contracts/market/src/test.rs
  odds([100, 100 / 3, 100]).forEach((p, i) => expect(p).toBeCloseTo(opening(1)[i]));
  odds([5, 5, 5]).forEach((p, i) => expect(p).toBeCloseTo(opening(3)[i]));
  expect(odds([12, 80, 7]).reduce((a, b) => a + b)).toBeCloseTo(1);
  expect(odds([0, 0, 0])).toEqual([1 / 3, 1 / 3, 1 / 3]);
});
test('la gráfica empieza al abrir, pasa por cada operación y no sigue después del cierre', () => {
  const trade = { t: 2000, who: 'A', side: 0, buy: true, shares: 1, cash: 1, pool: [10, 40, 40], hash: 'x' };
  const h = historyOf(market(), [trade], 9000);
  expect(h.map(p => p.t)).toEqual([1000, 2000, 4000]);
  expect(h[0].p).toEqual([0.2, 0.6, 0.2]);
  expect(h[1].p[0]).toBeCloseTo(2 / 3);
  expect(h[2].p).toEqual(h[1].p);
});
test('el libro junta las órdenes del mismo precio', () => {
  const o = (id: number, owner: string, price: number, shares: number) => ({ id, owner, price, shares, cash: 0 });
  expect(levels([o(1, 'A', 30, 10), o(2, 'B', 30, 5), o(3, 'A', 28, 2)], 'B')).toEqual([
    { price: 30, shares: 15, total: 15, mine: true },
    { price: 28, shares: 2, total: 17, mine: false },
  ]);
});
test('lo que se cobra cuenta acciones, liquidez, órdenes y lo pendiente', () => {
  // igual que claim_returns_waiting_orders: 20 juegos, con 20 acciones del ganador en venta y 8 XLM en una compra
  const books = market().books;
  books[0].bids.push({ id: 1, owner: 'A', price: 5, shares: 160, cash: 8 });
  books[1].asks.push({ id: 2, owner: 'A', price: 95, shares: 20, cash: 0 });
  const m = market({ state: 'won', books, mine: { shares: [20, 0, 20], cash: 0, lp: 0 } });
  expect(worthOf(m, settled(m), 'A')).toBeCloseTo(28);
  expect(
    worthOf(market({ state: 'won', mine: { shares: [0, 200 / 3, 0], cash: 0, lp: 100 } }), [0, 1, 0], 'S'),
  ).toBeCloseTo(100);
  expect(settled(market({ state: 'split', holder: 3 }))).toEqual([1 / 3, 1 / 3, 1 / 3]);
});

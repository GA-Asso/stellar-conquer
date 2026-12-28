// Las cuentas de Blend sin red: cuánto vale un depósito, a qué ritmo crece y cuándo corre peligro un préstamo.

const YEAR = 31_536_000;
export interface Curve {
  util: number;
  base: number;
  one: number;
  two: number;
  three: number;
  /** corrector que Blend ajusta solo */ mod: number;
}
/** interés anual que pagan los préstamos con el pool usado a `u` (de 0 a 1): la misma curva por tramos del contrato */
export function borrowRate(c: Curve, u: number): number {
  if (u <= c.util) return c.mod * (c.base + (c.one * u) / c.util);
  if (u <= 0.95) return c.mod * (c.base + c.one + (c.two * (u - c.util)) / (0.95 - c.util));
  return c.mod * (c.base + c.one + c.two) + (c.three * (u - 0.95)) / 0.05;
}
/** lo que gana quien deposita: lo que pagan los préstamos, menos la parte del fondo de respaldo */
export const supplyRate = (c: Curve, u: number, backstop: number) => borrowRate(c, u) * u * (1 - backstop);
/** lo que habrá ganado un depósito dentro de `days` días si el uso del pool se queda en `u` */
export const ahead = (c: Curve, u: number, backstop: number, amount: number, days: number) =>
  (amount * supplyRate(c, u, backstop) * days) / 365;
export const perSecond = (lent: number, yearly: number) => (lent * yearly) / YEAR;

/** un depósito que se sigue en vivo: la última lectura de la red y lo que habrá crecido desde entonces */
export interface Growth {
  lent: number;
  earned: number;
  rate: number;
  at: number;
}
export const grownTo = (g: Growth, now: number) => {
  const more = g.rate * Math.max(0, Math.min(120, (now - g.at) / 1000));
  return { lent: g.lent + more, earned: g.earned + more };
};

export const JARS = 5;
/** cuánto cabe en cada frasquito: un número redondo que se llena entre unos 8 y 20 segundos */
export function jarSize(rate: number): number {
  if (!(rate > 0)) return 0;
  const want = rate * 20,
    ten = 10 ** Math.floor(Math.log10(want));
  return [5, 2, 1].map(k => k * ten).find(x => x <= want * 1.0001) ?? ten;
}
/** la tanda de frasquitos que se está llenando: cuántos van llenos en total y el nivel de cada uno (0 a 1) */
export function fillJars(earned: number, size: number): { full: number; levels: number[] } {
  if (!size) return { full: 0, levels: Array<number>(JARS).fill(0) };
  const n = earned / size + 1e-9,
    row = n % JARS;
  return { full: Math.floor(n), levels: Array.from({ length: JARS }, (_, i) => Math.min(1, Math.max(0, row - i))) };
}

export interface Loan {
  /** XLM de garantía y dólares que se deben */ collateral: number;
  debt: number;
  /** precio de XLM en el oráculo del pool */ price: number;
  /** cuánto cuenta de la garantía y de la deuda, de 0 a 1 */ c: number;
  l: number;
}
/** altura del líquido: 10 XLM se ven y 1.000 caben */
export const level = (lent: number) =>
  lent > 0 ? Math.min(0.92, Math.max(0.16, 0.3 + 0.21 * Math.log10(lent / 10))) : 0.05;
/** por debajo de 1, cualquiera puede abrir una subasta */
export const health = (o: Loan) => (o.debt > 0 ? (o.collateral * o.price * o.c * o.l) / o.debt : Infinity);
/** precio de XLM en el que el préstamo queda a merced de una subasta */
export const dangerPrice = (o: Loan) => (o.collateral > 0 ? o.debt / (o.collateral * o.c * o.l) : 0);
/** garantía para pedir `debt` con margen, redondeada a 5 XLM */
export const enough = (o: Pick<Loan, 'price' | 'c' | 'l'>, debt: number, margin = 1.8) =>
  Math.ceil((debt * margin) / (o.price * o.c * o.l) / 5) * 5;

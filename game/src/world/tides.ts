// Las cuentas de Aquarius, sin red ni Three.js: cuánto ICE da bloquear AQUA, qué premio logra un mercado con sus votos y cuánto
// lleva ganado quien aporta. Reglas de docs.aqua.network, consultadas el 28 dic 2026.

export const AQUA_TINT = '#b748ff';
/** el dibujo de la moneda AQUA en el juego: una gota nuestra, no su logo */
export const drop = (size = 24) =>
  `<svg class="coin" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#10131f" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="${AQUA_TINT}" stroke="none"/><circle cx="12" cy="12" r="10.200" stroke-opacity="0.280" stroke-width="0.900"/><path d="M12 5c2.900 3.500 4.500 5.700 4.500 8.100a4.500 4.500 0 0 1-9 0C7.500 10.700 9.100 8.500 12 5z" fill="#fff" stroke="none"/><path d="M9.700 13.400a2.500 2.500 0 0 0 2.300 2.300" stroke-width="1.200"/></svg>`;

/** tres años: a partir de ahí no se gana más ICE */
export const FULL_LOCK = 36;
/** por cuánto se multiplica el AQUA bloqueado, según los meses que faltan para recuperarlo: de 1 a 10. Baja con el tiempo */
export const iceFor = (months: number) => 1 + 9 * Math.min(1, Math.max(0, months) / FULL_LOCK);

/** mínimo de votos para recibir premios y máximo que cuenta para un solo mercado, en % del total */
export const FLOOR = 0.5,
  CAP = 10;
/** parte del premio del día que recibe un mercado con ese % de los votos */
export const prizeFor = (votes: number) => (votes < FLOOR ? 0 : Math.min(CAP, votes));

/** premios que van cayendo: lo ganado al leer la red más el ritmo por segundo */
export interface Drip {
  earned: number;
  rate: number;
  at: number;
  /** hasta cuándo hay premios programados, en ms */ ends: number;
}
export const drippedTo = (d: Drip, now: number) =>
  d.earned + (d.rate * Math.max(0, Math.min(now, d.ends) - d.at)) / 1000;
/** cuánto AQUA hace falta para acompañar a estos XLM sin mover el precio, y al revés si el AQUA es lo que falta */
export function pairUp(xlm: number, aqua: number, pool: { xlm: number; aqua: number }) {
  if (!(pool.xlm > 0 && pool.aqua > 0)) return { xlm: 0, aqua: 0 };
  const k = pool.aqua / pool.xlm;
  return xlm * k <= aqua ? { xlm, aqua: xlm * k } : { xlm: aqua / k, aqua };
}

// Los activos con los que se juega en Blend: los cuatro que acepta el mercado de pruebas que usa el USDC de Circle.
import { tr } from '../i18n';
import { coin } from './coinsPanel';
import cetes from './tokens/cetes.webp?inline';
import tesouro from './tokens/tesouro.webp?inline';

export type BlendCoin = 'XLM' | 'USDC' | 'CETES' | 'TESOURO';
export const BLEND_COINS: BlendCoin[] = ['XLM', 'USDC', 'CETES', 'TESOURO'];
/** el color del líquido en los frascos */
export const LIQUID: Record<BlendCoin, string> = {
  XLM: '#f3c83c',
  USDC: '#3a8df0',
  CETES: '#e0559a',
  TESOURO: '#2fc2b4',
};
/** qué son los que casi nadie conoce */
export const about = (c: BlendCoin) =>
  c === 'CETES'
    ? tr('CETES: bonos del gobierno de México, en una versión de prueba de Etherfuse.')
    : c === 'TESOURO'
      ? tr('TESOURO: bonos del gobierno de Brasil, en una versión de prueba de Etherfuse.')
      : '';

const LOGO = { CETES: cetes, TESOURO: tesouro };
/** el dibujo de una moneda; los bonos llevan el logo oficial que Etherfuse publica en su ficha de Stellar, sin retocar */
export const token = (c: BlendCoin, size = 24): string =>
  c !== 'CETES' && c !== 'TESOURO'
    ? coin(c, size)
    : `<svg class="coin" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><clipPath id="round-${c}"><circle cx="12" cy="12" r="12"/></clipPath><image href="${LOGO[c]}" width="24" height="24" clip-path="url(#round-${c})"/></svg>`;
/** decimales con los que se ve moverse algo que crece a este ritmo por segundo */
export const digits = (rate: number) => (rate > 0 ? Math.min(12, Math.max(4, Math.ceil(-Math.log10(rate)))) : 4);

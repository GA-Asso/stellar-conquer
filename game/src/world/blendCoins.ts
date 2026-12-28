// Los activos con los que se juega en Blend: los cuatro que acepta el mercado de pruebas que usa el USDC de Circle.
import { tr } from '../i18n';
import { coin } from './coinsPanel';

export type BlendCoin = 'XLM' | 'USDC' | 'CETES' | 'TESOURO';
export const BLEND_COINS: BlendCoin[] = ['XLM', 'USDC', 'CETES', 'TESOURO'];
/** el color del líquido en los frascos */
export const LIQUID: Record<BlendCoin, string> = { XLM: '#f3c83c', USDC: '#3a8df0', CETES: '#e0559a', TESOURO: '#2fc2b4' };
/** qué son los que casi nadie conoce */
export const about = (c: BlendCoin) => c === 'CETES' ? tr('CETES: bonos del gobierno de México, en una versión de prueba de Etherfuse.') : c === 'TESOURO' ? tr('TESOURO: bonos del gobierno de Brasil, en una versión de prueba de Etherfuse.') : '';

// un bono: papel con esquina doblada, renglones y sello. El de Brasil lleva el sello en rombo
const PAPER = '<path d="M7.200 5.200h6.600l3 3v10.600H7.200z M13.800 5.200v3h3 M9.300 9.800h3.200 M9.300 12.200h5.400" fill="none" stroke-width="1.350"/>';
const MARK = { CETES: `${PAPER}<circle cx="13.700" cy="15.600" r="1.500" fill="#10131f" stroke="none"/>`, TESOURO: `${PAPER}<path d="M13.700 13.700 15.600 15.600 13.700 17.500 11.800 15.600z" fill="#10131f" stroke="none"/>` };
/** el dibujo de una moneda */
export const token = (c: BlendCoin, size = 24): string => c !== 'CETES' && c !== 'TESOURO' ? coin(c, size)
  : `<svg class="coin" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#10131f" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="${LIQUID[c]}" stroke="none"/><circle cx="12" cy="12" r="10.200" stroke-opacity="0.280" stroke-width="0.900"/>${MARK[c]}</svg>`;
/** decimales con los que se ve moverse algo que crece a este ritmo por segundo */
export const digits = (rate: number) => rate > 0 ? Math.min(12, Math.max(4, Math.ceil(-Math.log10(rate)))) : 4;

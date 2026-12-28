// Los activos con los que se juega en Blend: los cuatro que acepta su pool de pruebas y STAR, que se puede cambiar por ellos.
import { coin } from './coinsPanel';

export type BlendCoin = 'XLM' | 'USDC' | 'wETH' | 'wBTC';
/** lo que se puede cambiar en Soroswap sin salir de Blend. Aquí USDC es el de Blend, que no es el de Circle */
export type TradeCoin = BlendCoin | 'STAR';
export const BLEND_COINS: BlendCoin[] = ['XLM', 'USDC', 'wETH', 'wBTC'];
export const TRADE_COINS: TradeCoin[] = [...BLEND_COINS, 'STAR'];
/** el color del líquido en los frascos */
export const LIQUID: Record<TradeCoin, string> = { XLM: '#f3c83c', USDC: '#3a8df0', wETH: '#9a84f5', wBTC: '#f7931a', STAR: '#ffe98a' };

const MARK = {
  wETH: '<path d="M12 3.600 17.300 12.300 12 15.500 6.700 12.300z M12 20.400 6.900 13.700 12 16.800 17.100 13.700z" fill="#10131f" stroke="none"/>',
  wBTC: '<path d="M8.300 6.500h4.700a2.700 2.700 0 0 1 0 5.400H9.800h3.800a2.800 2.800 0 0 1 0 5.600H8.300M9.800 6.500v11M11 4.600v1.900M13.400 4.600v1.900M11 17.500v1.900M13.400 17.500v1.900" stroke-width="1.600"/>',
};
/** el dibujo de una moneda */
export const token = (c: TradeCoin, size = 24): string => c !== 'wETH' && c !== 'wBTC' ? coin(c, size)
  : `<svg class="coin" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#10131f" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="${LIQUID[c]}" stroke="none"/><circle cx="12" cy="12" r="10.200" stroke-opacity="0.280" stroke-width="0.900"/>${MARK[c]}</svg>`;
/** decimales con los que se ve moverse algo que crece a este ritmo por segundo */
export const digits = (rate: number) => rate > 0 ? Math.min(12, Math.max(4, Math.ceil(-Math.log10(rate)))) : 4;

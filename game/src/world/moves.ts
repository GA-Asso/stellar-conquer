// Los últimos movimientos reales del jugador en Blend, Soroswap, Aquarius y DeFindex, con su comprobante. Solo en este navegador: la red guarda los de verdad.
import { LOCALE, tr } from '../i18n';
import { esc } from '../ui/esc';
import type { BlendCoin } from './blendCoins';

export type MoveCoin = BlendCoin | 'AQUA';
/** en Blend: depósito, retiro, préstamo y devolución; en Soroswap: cambio; en Aquarius: conseguir AQUA, aportar, retirar y cobrar premios; en DeFindex: guardar en la bóveda y sacarlo */
export type MoveKind = 'in' | 'out' | 'loan' | 'back' | 'swap' | 'get' | 'join' | 'leave' | 'claim' | 'save' | 'take';
export interface Done {
  kind: string;
  coin: MoveCoin;
  amount: number;
  got?: { coin: MoveCoin; amount: number };
  hash: string;
  at: number;
}
const KEY = 'stellar-conquer.moves',
  KEEP = 6;
export const txUrl = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const shortTx = (hash: string) => `${hash.slice(0, 6)}…${hash.slice(-6)}`;
export function lastMoves(): Done[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Done[];
    return Array.isArray(all) ? all.filter(m => /^[0-9a-f]{64}$/.test(m?.hash) && typeof m.amount === 'number') : [];
  } catch {
    return [];
  }
}
export function keepMove(m: Done) {
  try {
    localStorage.setItem(KEY, JSON.stringify([m, ...lastMoves().filter(x => x.hash !== m.hash)].slice(0, KEEP)));
  } catch {
    /* sin almacenamiento: queda el comprobante de la pantalla */
  }
}

/** cantidades de cualquier activo: 0,0012 wBTC y 1.200 XLM */
export const some = (x: number) => x.toLocaleString(LOCALE, { maximumFractionDigits: x >= 100 ? 2 : x >= 1 ? 4 : 7 });
/** la lista de los últimos, para el pie de una hoja */
export function moveLog(kinds: string[]): string {
  const all = lastMoves().filter(m => kinds.includes(m.kind)),
    name: Record<string, string> = {
      in: tr('Depósito'),
      out: tr('Retiro'),
      old: tr('Retiro'),
      loan: tr('Préstamo'),
      back: tr('Devolución'),
      swap: tr('Cambio'),
      get: tr('Cambio'),
      join: tr('Aporte'),
      leave: tr('Retiro'),
      claim: tr('Premio'),
      save: tr('Depósito'),
      take: tr('Retiro'),
    };
  return all.length
    ? `<section class="bl-log"><h3>${tr('Tus últimos movimientos')}</h3><ul>${all.map(m => `<li><b>${name[m.kind]}</b><span>${some(m.amount)} ${esc(m.coin)}${m.got ? ` ${m.kind === 'swap' || m.kind === 'get' ? '→' : '+'} ${some(m.got.amount)} ${esc(m.got.coin)}` : ''}</span><a href="${txUrl(m.hash)}" target="_blank" rel="noopener" aria-label="${tr('Ver la transacción en Stellar')}">${shortTx(m.hash)}</a></li>`).join('')}</ul></section>`
    : '';
}
/** el enlace mientras se confirma: la red tarda unos segundos en mostrarla */
export const onItsWay = (hash: string) =>
  `<p class="bl-tx" role="status"><a href="${txUrl(hash)}" target="_blank" rel="noopener">${tr('Ver la transacción en Stellar')}</a> <small>${shortTx(hash)} · ${tr('aparece en unos segundos')}</small></p>`;

// Los últimos movimientos reales del jugador en Blend y Soroswap, con su comprobante. Solo en este navegador: la red guarda los de verdad.
import type { BlendCoin } from './blendCoins';

export interface Done { kind: string; coin: BlendCoin; amount: number; got?: { coin: BlendCoin; amount: number }; hash: string; at: number }
const KEY = 'stellar-conquer.moves', KEEP = 6;
export const txUrl = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const shortTx = (hash: string) => `${hash.slice(0, 6)}…${hash.slice(-6)}`;
export function lastMoves(): Done[] {
  try { const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Done[]; return Array.isArray(all) ? all.filter(m => /^[0-9a-f]{64}$/.test(m?.hash) && typeof m.amount === 'number') : []; } catch { return []; }
}
export function keepMove(m: Done) { try { localStorage.setItem(KEY, JSON.stringify([m, ...lastMoves().filter(x => x.hash !== m.hash)].slice(0, KEEP))); } catch { /* sin almacenamiento: queda el comprobante de la pantalla */ } }

// Lo que este navegador recuerda de la wallet del jugador. Va aparte y sin el SDK de Stellar para que el menú y el
// HUD sepan en qué paso está sin descargar nada pesado.
//
// Aquí NO hay ninguna llave de la wallet: la dueña es la passkey, que vive en el dispositivo. `secret` es la llave
// de la sesión de juego: el contrato de la wallet solo la acepta para llamar a Galaxy y caduca sola.
const KEY = 'stellar-conquer.wallet';

export interface GameSession {
  rule: number;
  secret: string;
  /** ledger en el que caduca */ until: number;
  /** hora aproximada (ms) */ ends: number;
}
export interface Wallet {
  id: string;
  credential: string;
  funded: boolean;
  /** bando con el que ya juega en el contrato */ faction?: number;
  session?: GameSession;
}

export function loadWallet(): Wallet | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Wallet | null;
  } catch {
    return null;
  }
}
export function saveWallet(w: Wallet): Wallet {
  try {
    localStorage.setItem(KEY, JSON.stringify(w));
  } catch {
    /* sin almacenamiento: dura lo que la pestaña */
  }
  return w;
}
export function forgetWallet() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nada que borrar */
  }
}

/** una batalla dura hasta una hora: la sesión tiene que cubrirla entera */
const MARGIN = 70 * 60_000;
export const sessionReady = (w: Wallet | null): w is Wallet & { session: GameSession } =>
  !!w?.session && w.session.ends - MARGIN > Date.now();
export const canPlayOnChain = (w: Wallet | null) => !!w?.funded && sessionReady(w);
/** las passkeys van ligadas a un dominio: no existen en una dirección IP ni sin conexión segura */
export const passkeysHere = () =>
  window.isSecureContext && 'PublicKeyCredential' in window && !/^[\d.]+$|^\[/.test(location.hostname);
export const short = (id: string) => `${id.slice(0, 4)}…${id.slice(-4)}`;

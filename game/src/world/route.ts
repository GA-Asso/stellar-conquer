// Ruta de prueba: los cuatro pasos que enseñan el juego completo sobre Stellar. Cada uno se marca solo, con lo que ya
// está en la red, para que quien evalúa no tenga que creernos.
import { loadWallet } from '../chain/session';
import { tr } from '../i18n';

const KEY = 'stellar-conquer.route', BET = 'stellar-conquer.route.bet';
interface Bet { id: number; planet: string; ends: number }
/** al cobrar, el contrato borra la apuesta: se recuerda aquí para saber que ese paso ya se hizo */
const lastBet = (): Bet | null => { try { return JSON.parse(sessionStorage.getItem(BET) ?? 'null'); } catch { return null; } };
/** se pide con ?ruta en la dirección y dura lo que la pestaña, aunque entre batallas se recargue la página */
export function onRoute(): boolean {
  try {
    if (new URLSearchParams(location.search).has('ruta')) sessionStorage.setItem(KEY, '1');
    return sessionStorage.getItem(KEY) !== null;
  } catch { return false; }
}
export const leaveRoute = () => { try { sessionStorage.removeItem(KEY); sessionStorage.removeItem(BET); } catch { /* sin almacenamiento */ } };

export interface RouteOptions {
  /** planetas que esta wallet conquistó en el contrato */
  held(): string[];
  onWallet(): void; /** `bet`: ya hay una apuesta, basta con enseñar la lista */ onMarket(bet: boolean): void; onPlanet(slug?: string): void; onLeave(): void; onBridge(): void; onSwap(): void;
}
/** devuelve la función que la apaga */
export function routePanel(root: HTMLElement, o: RouteOptions): () => void {
  let bet = lastBet(), paid = false, alive = true;
  const explorer = (id: string) => `<a href="https://stellar.expert/explorer/testnet/contract/${id}" target="_blank" rel="noopener">${tr('Ver en Stellar')}</a>`;
  function draw() {
    const w = loadWallet(), ready = !!w?.funded, held = o.held(), late = !!bet && Date.now() / 1000 > bet.ends;
    const steps: [boolean, string, string, string, string][] = [
      [ready, tr('Crea tu wallet'), tr('Una huella, sin extensión ni frase secreta. Llega con monedas de prueba.'), 'wallet', tr('Crear wallet')],
      [!!bet, tr('Haz un pronóstico'), tr('Abre un mercado de 10 minutos en un planeta ajeno y compra acciones de tu bando.'), 'market', tr('Ir al mercado')],
      [paid || (!!bet && held.includes(bet.planet)), tr('Conquista ese planeta'), tr('Una batalla de 3 a 5 minutos. El contrato la repite entera antes de cambiar el dueño.'), 'planet', tr('Ir al planeta')],
      [paid, tr('Cobra'), late ? tr('Ya llegó la hora: cierra el mercado y cobra.') : tr('Al llegar la hora, el contrato mira quién tiene el planeta y paga.'), 'market', tr('Ir al mercado')],
    ];
    const next = steps.findIndex(s => !s[0]);
    root.innerHTML = `<h2>${tr('Compruébalo en 15 minutos')}</h2><p class="u-lead">${tr('Cuatro pasos sobre Stellar testnet. Se marcan solos con lo que ya está en la red.')}</p>
      <ol class="t-steps">${steps.map(([ok, title, text, go, label], i) => `<li class="${ok ? 'ok' : i === next ? 'now' : ''}"><div><b>${title}</b><p>${text}</p>${ok && i === 0 ? explorer(w!.id) : ''}</div>${ok ? `<em>${tr('Hecho')}</em>` : i === next ? `<button class="u-cta" data-step="${go}">${label}</button>` : ''}</li>`).join('')}</ol>
      <div class="t-more"><b>${tr('¿Con tiempo para más?')}</b><p>${tr('Trae USDC desde otra red con CCTP de Circle, con USDC de prueba gratis, o cámbialo en Soroswap y mira la gráfica del mercado.')}</p><button class="u-btn" id="t-bridge" ${ready ? '' : 'disabled'}>${tr('Traer USDC de otra red')}</button> <button class="u-btn" id="t-swap">${tr('Cambiar monedas')}</button></div>
      <div class="u-foot"><button class="u-btn" id="t-leave">${tr('Salir de la ruta')}</button></div>`;
    root.querySelector('#t-bridge')!.addEventListener('click', o.onBridge); root.querySelector('#t-swap')!.addEventListener('click', o.onSwap);
    root.querySelector('#t-leave')!.addEventListener('click', () => { leaveRoute(); o.onLeave(); });
    root.querySelectorAll<HTMLElement>('[data-step]').forEach(b => b.addEventListener('click', () => b.dataset.step === 'wallet' ? o.onWallet() : b.dataset.step === 'market' ? o.onMarket(!!bet) : o.onPlanet(bet?.planet)));
  }
  draw();
  void import('../chain/market').then(c => c.readMarkets()).then(l => { 
    const f = l.find(x => x.mine) ?? l.find(x => x.id === bet?.id);
    if (!f) return;
    bet = { id: f.id, planet: f.planet, ends: f.ends }; paid = !f.mine && f.state !== 'open';
    try { sessionStorage.setItem(BET, JSON.stringify(bet)); } catch { /* sin almacenamiento */ }
    if (alive) draw();
  }).catch(e => console.warn('Ruta:', e));
  return () => { alive = false; };
}

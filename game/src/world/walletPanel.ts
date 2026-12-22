// Pantalla de la wallet: tres pasos seguidos, cada uno con su botón (el navegador solo deja usar la passkey tras un
// clic). El SDK de Stellar se descarga al abrirla, no antes.
import { canPlayOnChain, forgetWallet, loadWallet, passkeysHere, sessionReady, short, type Wallet } from '../chain/session';
import logo from '../assets/logo.svg';

export interface WalletPanelOptions {
  pilot: string;
  /** hay una batalla esperando */
  battle: string | null;
  onChange(): void;
  onPlay(): void;
  onPractice(): void;
}

const step = (w: Wallet | null) => !w ? 0 : !w.funded ? 1 : !sessionReady(w) ? 2 : 3;
const STEPS = [
  { title: 'Crea tu wallet', text: 'Con tu huella, tu cara o el PIN del equipo. Sin extensión ni frase secreta.', cta: 'Crear con passkey', busy: 'Creando tu wallet en Stellar…' },
  { title: 'Reclama XLM de prueba', text: 'Friendbot, el grifo de la red de pruebas, los envía a tu wallet. No valen dinero.', cta: 'Reclamar XLM', busy: 'Friendbot está enviando tus XLM…' },
  { title: 'Abre tu sesión de juego', text: 'Firmas una vez y juegas 24 horas sin más huellas. La sesión solo puede usar el contrato del juego, no tus fondos.', cta: 'Abrir sesión', busy: 'Guardando el permiso en tu wallet…' },
];

export function walletPanel(root: HTMLElement, o: WalletPanelOptions) {
  const chain = import('../chain/wallet');
  chain.catch(() => { /* se avisa al pulsar */ });
  let busy = false, error = '', funds: number | null = null;

  const ask = async () => { const w = loadWallet(); if (w?.funded) { funds = await (await chain).balance(w.id).catch(() => null); if (!busy) draw(); } };
  const run = async (f: (c: Awaited<typeof chain>) => Promise<unknown>) => {
    if (busy) return;
    busy = true; error = ''; draw();
    try { await f(await chain); } catch (e) { error = e instanceof Error ? e.message : 'No se pudo completar'; }
    busy = false; draw(); o.onChange(); void ask();
  };

  function draw() {
    const w = loadWallet(), now = step(w), here = passkeysHere();
    const local = `http://localhost${location.port ? `:${location.port}` : ''}${location.pathname}`;
    root.innerHTML = `
      <div class="w-id"><img src="${logo}" alt="" width="64" height="64"><div><h2>${now === 3 ? 'Listo para conquistar' : 'Tu wallet de piloto'}</h2>
        ${w ? `<p><a href="https://stellar.expert/explorer/testnet/contract/${w.id}" target="_blank" rel="noopener">${short(w.id)}</a>${funds !== null ? ` <b>${funds.toLocaleString('es', { maximumFractionDigits: 2 })} XLM</b> de prueba` : ''}</p>` : '<p>Con ella firmas tus conquistas en Stellar testnet.</p>'}</div></div>
      <ol class="w-steps">${STEPS.map((s, i) => `<li class="${i < now ? 'done' : i === now ? 'now' : ''}"><i>${i < now ? '✓' : i + 1}</i><div><strong>${s.title}</strong><span>${i === now && busy ? s.busy : s.text}</span></div>
        ${i === now ? `<button class="u-cta" id="w-go" ${busy || (!here && i !== 1) ? 'disabled' : ''}>${busy ? '<em class="w-spin"></em>' : s.cta}</button>` : ''}</li>`).join('')}</ol>
      ${error ? `<p class="w-error" role="alert">${error}</p>` : ''}
      ${here ? '' : `<p class="w-error">Las passkeys necesitan un dominio. ${/^127\.|^\[/.test(location.hostname) ? `<a href="${local}">Abrir el juego en localhost</a>` : 'Abre el juego con HTTPS en un navegador actual.'}</p>`}
      <div class="u-foot">${now === 3 ? `<button class="u-cta" id="w-play">${o.battle ? `Conquistar ${o.battle}` : 'Volver al universo'}</button>` : ''}
        ${!w ? `<button class="u-btn" id="w-find" ${busy || !here ? 'disabled' : ''}>Ya tengo wallet</button>` : ''}
        ${o.battle && now < 3 ? '<button class="u-btn" id="w-practice">Practicar sin wallet</button>' : ''}
        ${w && !o.battle ? '<button class="u-btn" id="w-out">Salir en este navegador</button>' : ''}</div>`;
    const on = (id: string, f: () => void) => root.querySelector(id)?.addEventListener('click', f);
    on('#w-go', () => void run(c => now === 0 ? c.createWallet(o.pilot) : now === 1 ? c.claimFunds() : c.openSession()));
    on('#w-find', () => void run(c => c.findWallet()));
    on('#w-play', () => { if (canPlayOnChain(loadWallet())) o.onPlay(); else draw(); });
    on('#w-practice', () => o.onPractice());
    on('#w-out', () => { forgetWallet(); funds = null; o.onChange(); draw(); });
  }
  draw();
  void ask();
}

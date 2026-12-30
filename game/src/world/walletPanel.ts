// La wallet del jugador en dos pantallas. Sin wallet: un solo botón que hace todo seguido (crearla, fondearla y abrir la
// sesión de juego). Con wallet: cuánto tienes y qué puedes hacer. El SDK de Stellar se descarga al abrirla, no antes.
import { esc } from '../ui/esc';
import { LOCALE, tr } from '../i18n';
import {
  canPlayOnChain,
  forgetWallet,
  loadWallet,
  passkeysHere,
  sessionReady,
  short,
  type Wallet,
} from '../chain/session';
import type { Funds } from '../chain/dex';
import type { Asset } from './economy';
import { coin } from './coinsPanel';
import { ICON } from './goalIcons';
import logo from '../assets/logo.svg';

export interface WalletPanelOptions {
  pilot: string;
  /** hay una batalla esperando */
  battle: string | null;
  onChange(): void;
  onPlay(): void;
  onPractice(): void;
  /** cerrar y seguir jugando sin wallet */
  onSkip(): void;
  onBridge(): void;
  onSwap(): void;
}

const step = (w: Wallet | null) => (!w ? 0 : !w.funded ? 1 : !sessionReady(w) ? 2 : 3);
const DOING = [
  tr('Creando tu wallet en Stellar'),
  tr('Recibiendo tus monedas de prueba'),
  tr('Preparando tus partidas de hoy'),
];
const SHOWN: Asset[] = ['USDC', 'XLM', 'STAR'];

export function walletPanel(root: HTMLElement, o: WalletPanelOptions) {
  const chain = import('../chain/wallet');
  chain.catch(() => {
    /* se avisa al pulsar */
  });
  let busy = false,
    slow = false,
    setup = false,
    error = '',
    funds: Funds | null = null,
    address = false,
    copied = false;

  const ask = async () => {
    const w = loadWallet();
    if (!w?.funded) return;
    funds = await import('../chain/dex').then(c => c.readFunds(w.id)).catch(() => funds);
    if (!busy) draw();
  };
  const run = async (f: (c: Awaited<typeof chain>) => Promise<unknown>) => {
    if (busy) return;
    busy = true;
    error = '';
    draw();
    // con la red sana todo cabe en ese tiempo: si no, se dice y se deja seguir jugando mientras termina
    const late = setTimeout(() => {
      slow = true;
      draw();
    }, 20_000);
    try {
      await f(await chain);
    } catch (e) {
      error = e instanceof Error ? esc(e.message) : tr('No se pudo completar');
    }
    clearTimeout(late);
    busy = slow = false;
    if (step(loadWallet()) === 3) setup = false;
    draw();
    o.onChange();
    void ask();
  };
  /** todo lo que falte, seguido. Si el navegador exige otro toque para la segunda huella, queda un botón y nada se repite */
  const prepare = () => {
    setup = true;
    void run(async c => {
      const first = step(loadWallet());
      if (step(loadWallet()) === 0) {
        await c.createWallet(o.pilot);
        draw();
      }
      if (step(loadWallet()) === 1) {
        await c.claimFunds();
        draw();
        o.onChange();
      }
      if (step(loadWallet()) === 2)
        await c.openSession().catch(e => {
          if (first === 2) throw e;
        });
    });
  };

  const noPasskeys = () => {
    const local = `http://localhost${location.port ? `:${location.port}` : ''}${location.pathname}`;
    return `<p class="w-error">${tr('Este navegador no puede usar tu huella aquí.')} ${/^127\.|^\[/.test(location.hostname) ? `<a href="${local}">${tr('Abrir el juego en localhost')}</a>` : tr('Abre el juego con HTTPS en un navegador actual.')}</p>`;
  };
  const skip = () =>
    `<button class="u-btn" id="${o.battle ? 'w-practice' : 'w-skip'}">${o.battle ? tr('Saltar y jugar sin wallet') : tr('Ahora no, seguir jugando')}</button>`;

  /** primera vez, o a medias */
  function welcome(w: Wallet | null, here: boolean) {
    const now = step(w);
    if (busy || w)
      return `<div class="w-id"><img src="${logo}" alt="" width="64" height="64"><div><h2>${busy ? tr('Un momento…') : tr('Falta un toque')}</h2><p>${busy ? tr('Todo tarda alrededor de medio minuto. Confirma con tu huella cuando te la pida.') : now === 2 ? tr('Confirma con tu huella y juegas 24 horas sin que te la vuelva a pedir. Ese permiso no puede mover tus monedas.') : tr('Tu wallet ya está creada. Sigamos donde se quedó.')}</p></div></div>
      <ol class="w-steps">${DOING.map((text, i) => `<li class="${i < now ? 'done' : i === now ? 'now' : ''}"><i>${i < now ? '✓' : i + 1}</i><div><strong>${text}</strong></div>${i === now && busy ? '<em class="b-spin"></em>' : ''}</li>`).join('')}</ol>
      ${error ? `<p class="w-error" role="alert">${error}</p>` : ''}${busy ? (slow ? `<p class="u-note" role="status">${tr('Stellar está tardando más de lo normal. Si ya confirmaste con tu huella, puedes seguir jugando: esto termina solo.')}</p><div class="u-foot"><button class="u-btn" id="w-skip">${tr('Seguir jugando mientras tanto')}</button></div>` : '') : `<button class="u-cta w-main" id="w-go" ${here || now === 1 ? '' : 'disabled'}>${now === 2 ? tr('Confirmar con mi huella') : tr('Continuar')}</button>${here ? '' : noPasskeys()}<div class="u-foot">${skip()}</div>`}`;
    return `<div class="w-id"><img src="${logo}" alt="" width="64" height="64"><div><h2>${tr('Crea tu wallet')}</h2><p>${tr('Es tu cuenta en el juego: ahí quedan tus monedas y los planetas que ganes.')}</p></div></div>
      <ul class="w-why"><li>${ICON.finger}<b>${tr('Sin contraseñas')}</b><span>${tr('Usas tu huella, tu cara o el PIN de tu equipo.')}</span></li><li>${ICON.gift}<b>${tr('Gratis')}</b><span>${tr('Llega con 10,000 XLM de prueba para jugar.')}</span></li><li>${ICON.lock}<b>${tr('Solo tuya')}</b><span>${tr('Nadie más puede mover lo que hay dentro, ni nosotros.')}</span></li></ul>
      ${error ? `<p class="w-error" role="alert">${error}</p>` : ''}
      <button class="u-cta w-main" id="w-go" ${here ? '' : 'disabled'}>${tr('Crear mi wallet')}</button>${here ? '' : noPasskeys()}
      <div class="u-foot"><button class="u-btn" id="w-find" ${here ? '' : 'disabled'}>${tr('Ya tengo wallet')}</button>${skip()}</div>
      <p class="u-note">${tr('Son monedas de prueba de Stellar: sirven para aprender y jugar, y no valen dinero.')}</p>`;
  }

  /** la wallet lista: saldos y acciones */
  function home(w: Wallet, here: boolean) {
    const n = (x: number) => x.toLocaleString(LOCALE, { maximumFractionDigits: 2 }),
      open = sessionReady(w);
    const act = (id: string, icon: string, title: string, text: string) =>
      `<button id="${id}">${icon}<b>${title}</b><span>${text}</span></button>`;
    return `<div class="w-id"><img src="${logo}" alt="" width="64" height="64"><div><h2>${tr('Tu wallet')}</h2><p>${tr('Monedas de prueba en Stellar')} · ${short(w.id)}</p></div></div>
      <div class="w-funds">${SHOWN.map(a => `<div>${coin(a, 34)}<b>${funds ? n(funds.coins[a]) : '…'}</b><span>${a === 'USDC' ? tr('dólares digitales (USDC)') : a === 'XLM' ? tr('XLM, la moneda de Stellar') : tr('STAR, la moneda del juego')}</span></div>`).join('')}</div>
      ${open ? '' : `<div class="w-open"><p>${tr('Para conquistar planetas hoy, confirma con tu huella. Dura 24 horas.')}</p><button class="u-cta" id="w-go" ${here ? '' : 'disabled'}>${tr('Activar')}</button></div>`}
      ${error ? `<p class="w-error" role="alert">${error}</p>` : ''}
      <div class="w-acts">${act('w-bridge', ICON.plus, tr('Agregar USDC'), tr('Desde otra red o con tus XLM'))}${act('w-swap', ICON.swap, tr('Cambiar monedas'), tr('Una por otra, en segundos'))}${act('w-get', ICON.receive, tr('Recibir'), tr('Tu dirección para que te envíen'))}</div>
      ${address ? `<div class="w-address"><label for="w-id">${tr('Tu dirección en Stellar testnet')}</label><div><input id="w-id" readonly value="${w.id}"><button class="u-btn" id="w-copy">${copied ? tr('Copiada') : tr('Copiar')}</button></div></div>` : ''}
      <div class="u-foot">${open ? `<button class="u-cta" id="w-play">${o.battle ? `${tr('Conquistar {0}', o.battle)}` : tr('Volver al universo')}</button>` : ''}<a class="u-btn" href="https://stellar.expert/explorer/testnet/contract/${w.id}" target="_blank" rel="noopener">${tr('Ver mis movimientos')}</a>${o.battle ? (open ? '' : skip()) : `<button class="u-btn" id="w-out">${tr('Salir en este navegador')}</button>`}</div>`;
  }

  function draw() {
    const w = loadWallet(),
      here = passkeysHere();
    root.innerHTML = w?.funded && !setup ? home(w, here) : welcome(w, here);
    const on = (id: string, f: () => void) => root.querySelector(id)?.addEventListener('click', f);
    on('#w-go', prepare);
    on('#w-find', () => void run(c => c.findWallet()));
    on('#w-play', () => {
      if (canPlayOnChain(loadWallet())) o.onPlay();
      else draw();
    });
    on('#w-bridge', () => o.onBridge());
    on('#w-swap', () => o.onSwap());
    on('#w-get', () => {
      address = !address;
      copied = false;
      draw();
    });
    on('#w-copy', () => {
      const field = root.querySelector<HTMLInputElement>('#w-id')!;
      field.select();
      void navigator.clipboard?.writeText(field.value).then(
        () => {
          copied = true;
          draw();
        },
        () => {
          /* queda seleccionada para copiarla a mano */
        },
      );
    });
    on('#w-practice', () => o.onPractice());
    on('#w-skip', () => o.onSkip());
    on('#w-out', () => {
      forgetWallet();
      funds = null;
      setup = address = false;
      o.onChange();
      draw();
    });
  }
  draw();
  void ask();
}

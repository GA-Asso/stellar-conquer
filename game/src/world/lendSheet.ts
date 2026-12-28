// La hoja de Blend, Soroswap, Aquarius o DeFindex cuando no hay HUD del universo alrededor: se abre dentro de su mundo a pie, con la wallet incluida.
import { tr } from '../i18n';
import { canPlayOnChain, loadWallet } from '../chain/session';
import { aquaPanel } from './aquaPanel';
import { blendPanel, type BlendOptions } from './blendPanel';
import { vaultPanel } from './vaultPanel';
import { walletPanel } from './walletPanel';

export function lendSheet(
  host: HTMLElement,
  o: Pick<BlendOptions, 'onState' | 'onMoved'> & {
    tab?: BlendOptions['tab'] | 'aqua' | 'vault';
    /** en qué mundo se abre */ world: string;
    pilot: string;
    onClose(): void;
  },
): () => void {
  const only = o.world === 'soroswap' || o.world === 'etherfuse' ? ('swap' as const) : undefined,
    el = document.createElement('div'),
    before = document.activeElement as HTMLElement | null;
  el.className = 'u-hud bl-over';
  el.innerHTML = `<div class="u-modal on"><div class="u-card" role="dialog" aria-modal="true" aria-label="${o.tab === 'aqua' ? 'Aquarius' : o.tab === 'vault' ? 'DeFindex' : only ? 'Soroswap' : 'Blend'}"><div class="sh-bar"><button class="u-x" aria-label="${tr('Cerrar')}">×</button></div><div data-body></div></div></div>`;
  let stop = () => {
      /* todavía nada que parar */
    },
    open = true;
  const close = () => {
    if (!open) return;
    open = false;
    stop();
    el.remove();
    removeEventListener('keydown', keys, true);
    before?.focus?.();
    o.onClose();
  };
  // lo que se teclea aquí no mueve al robot
  const keys = (e: KeyboardEvent) => {
    e.stopImmediatePropagation();
    if (e.key === 'Escape') close();
  };
  /** cada pantalla estrena su caja: lo que la anterior aún esté leyendo no pinta encima */
  const page = (name: string) => {
    stop();
    stop = () => {
      /* la wallet no deja nada en marcha */
    };
    const box = document.createElement('div');
    box.className = name;
    el.querySelector('[data-body]')!.replaceChildren(box);
    return box;
  };
  const lend = () => {
    stop =
      o.tab === 'aqua'
        ? aquaPanel(page('bl-panel'), { onWallet: wallet, onMoved: o.onMoved })
        : o.tab === 'vault'
          ? vaultPanel(page('bl-panel'), { onWallet: wallet, onMoved: o.onMoved })
          : blendPanel(page('bl-panel'), {
              tab: o.tab,
              only,
              want: o.world === 'etherfuse' ? 'CETES' : undefined,
              onWallet: wallet,
              onState: o.onState,
              onMoved: o.onMoved,
            });
  };
  const wallet = () =>
    walletPanel(page('w-panel'), {
      pilot: o.pilot,
      battle: null,
      onChange: () => {
        if (canPlayOnChain(loadWallet())) lend();
      },
      onPlay: lend,
      onPractice: lend,
      onSkip: lend,
      onBridge: lend,
      onSwap: lend,
    });
  addEventListener('keydown', keys, true);
  host.append(el);
  el.querySelector('.u-x')!.addEventListener('click', close);
  el.querySelector('.u-modal')!.addEventListener('pointerdown', e => {
    if (e.target === e.currentTarget) close();
  });
  lend();
  el.querySelector<HTMLElement>('.u-x')!.focus({ preventScroll: true });
  return close;
}

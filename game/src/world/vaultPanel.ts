// La hoja de la bóveda de DeFindex: depositar XLM, ver las participaciones que da a cambio y retirarlo.
import { esc } from '../ui/esc';
import { LOCALE, tr } from '../i18n';
import { loadWallet } from '../chain/session';
import type { VaultState } from '../chain/vault';
import type { Moved } from '../chain/blend';
import deployment from '../chain/deployment.testnet.json';
import { token } from './blendCoins';
import { keepMove, moveLog, onItsWay, some, txUrl, type MoveKind } from './moves';
import './blend.css';

const AMOUNTS = [25, 100, 250],
  EVERY = 8000;
export function vaultPanel(
  root: HTMLElement,
  o: { onWallet(): void; onMoved?(kind: MoveKind, r: Moved): void },
): () => void {
  let now: VaultState | null = null,
    amount = 100,
    busy: 'save' | 'take' | null = null,
    signed = false,
    going = '',
    error = '',
    done: { kind: 'save' | 'take'; r: Moved; shares?: number } | null = null,
    open = true,
    offline = false,
    drawn = '';
  const chain = import('../chain/vault');
  chain.catch(() => {
    offline = true;
    if (open) draw();
  });
  const load = async () => {
    try {
      now = await (await chain).readVault(loadWallet()?.funded ? loadWallet()!.id : null);
      offline = false;
    } catch {
      offline = true;
    }
    if (open && !busy && !root.querySelector('button:active')) draw();
  };
  const move = async (kind: 'save' | 'take') => {
    if (busy) return;
    busy = kind;
    signed = false;
    going = error = '';
    done = null;
    draw();
    try {
      const m = await chain,
        tell = (hash?: string) => {
          signed = true;
          going = hash ?? going;
          if (open) draw();
        },
        r: Moved & { shares?: number } = kind === 'save' ? await m.save(amount, tell) : await m.take(tell);
      done = { kind, r, shares: r.shares };
      keepMove({ kind, coin: 'XLM', amount: r.amount, hash: r.hash, at: Date.now() });
      o.onMoved?.(kind, r);
    } catch (e) {
      error = e instanceof Error ? e.message : tr('No se pudo completar');
    }
    busy = null;
    if (open) {
      draw();
      void load();
    }
  };
  const wait = (kind: 'save' | 'take') =>
      busy !== kind
        ? ''
        : `<em class="b-spin"></em>${signed ? tr('Confirmando en Stellar…') : tr('Confirma con tu huella…')}`,
    part = (n: number) => n.toLocaleString(LOCALE, { maximumSignificantDigits: 4 });
  function draw() {
    const ready = !!loadWallet()?.funded,
      s = now,
      sign = JSON.stringify([
        busy,
        signed,
        going,
        amount,
        error,
        done?.r.hash,
        ready,
        offline,
        s && [
          s.wallet.toFixed(2),
          s.total.toPrecision(5),
          s.working.toPrecision(4),
          String(s.shares),
          s.mine.toPrecision(6),
        ],
      ]);
    if (sign === drawn) return;
    drawn = sign;
    const each = s && s.supply ? s.total / s.supply : 0,
      mine = !!s && s.shares > 0n;
    root.innerHTML = `<h2>DeFindex</h2>${done ? `<div class="c-done" role="status"><i>✓</i><span>${done.kind === 'save' ? tr('Depositaste {0} y recibiste {1} participaciones', `${some(done.r.amount)} XLM`, part(done.shares ?? 0)) : tr('Volvieron {0} a tu wallet', `${some(done.r.amount)} XLM`)}<small>${tr('Confirmado en el ledger {0}.', done.r.ledger.toLocaleString(LOCALE))}</small></span><a href="${txUrl(done.r.hash)}" target="_blank" rel="noopener">${tr('Ver en Stellar')}</a></div>` : ''}${error ? `<p class="u-warn" role="alert">${esc(error)}</p>` : ''}
      <p class="u-lead">${tr('Depositas XLM en la bóveda y ella anota participaciones a tu nombre. Al retirar, las devuelves y recibes tu parte.')}</p>
      ${mine ? `<div class="bl-mine vt">${token('XLM', 92)}<div><small>${tr('Tu parte de la bóveda')}</small><b>${s.mine.toLocaleString(LOCALE, { maximumFractionDigits: 4 })} XLM</b><p>${tr('{0} participaciones. Cada una vale hoy {1} XLM.', part(Number(s.shares) / 1e7), some(each))}</p></div><div class="aq-do"><button class="u-btn" data-take ${busy ? 'disabled' : ''}>${wait('take') || tr('Retirar todo')}</button></div></div>` : ''}
      ${
        !ready
          ? `<button class="u-cta" data-wallet>${tr('Crear mi wallet gratis')}</button><p class="u-note">${tr('Llega con XLM de prueba, así que puedes empezar enseguida.')}</p>`
          : !s
            ? `<p class="u-note">${offline ? tr('Sin conexión con Stellar. Volvemos a intentarlo en unos segundos.') : tr('Leyendo la bóveda en Stellar…')}</p>`
            : `<div class="bl-pick" role="group" aria-label="${tr('Cuántos XLM depositar')}">${AMOUNTS.map(a => `<button data-n="${a}" aria-pressed="${a === amount}" ${busy || a > s.wallet ? 'disabled' : ''}>${token('XLM', 22)}${a}</button>`).join('')}</div>
        <button class="u-cta" data-save ${busy || amount > s.wallet ? 'disabled' : ''}>${wait('save') || tr('Depositar {0}', `${amount} XLM`)}</button>${each ? `<p class="u-note">${tr('Recibirás cerca de {0} participaciones.', part(amount / each))}</p>` : ''}`
      }
      ${busy && going ? onItsWay(going) : ''}
      ${s ? `<div class="bl-pool"><span><small>${tr('En la bóveda')}</small><b>${some(Math.round(s.total))} XLM</b></span><span><small>${tr('Trabajando en estrategias')}</small><b>${s.working >= 1 ? `${some(Math.round(s.working))} XLM` : tr('Nada por ahora')}</b></span></div>` : ''}
      ${moveLog(['save', 'take'])}
      <p class="u-note">${tr('Es una bóveda de pruebas de DeFindex, no una nuestra, y todo es dinero de prueba. Su encargado decide cuándo mueve los fondos a una estrategia: mientras no lo haga, no ganan intereses.')} <a target="_blank" rel="noopener" href="https://stellar.expert/explorer/testnet/contract/${deployment.defindex.vault}">${tr('Ver la bóveda en Stellar')}</a></p>`;
    root.querySelectorAll<HTMLElement>('[data-n]').forEach(b =>
      b.addEventListener('click', () => {
        amount = Number(b.dataset.n);
        draw();
      }),
    );
    for (const kind of ['save', 'take'] as const)
      root.querySelector(`[data-${kind}]`)?.addEventListener('click', () => void move(kind));
    root.querySelector('[data-wallet]')?.addEventListener('click', () => o.onWallet());
  }
  draw();
  void load();
  const timer = setInterval(() => {
    if (!document.hidden && !busy) void load();
  }, EVERY);
  return () => {
    open = false;
    clearInterval(timer);
  };
}

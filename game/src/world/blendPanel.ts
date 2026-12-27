// Depositar XLM de prueba en Blend sin salir del juego. Se abre desde la ficha de Blend y desde el frasco de su mundo.
import { esc } from '../ui/esc';
import { LOCALE, tr } from '../i18n';
import { loadWallet } from '../chain/session';
import type { BlendState, Moved } from '../chain/blend';
import deployment from '../chain/deployment.testnet.json';
import { coin } from './coinsPanel';
import './blend.css';

const AMOUNTS = [10, 100, 500], EVERY = 6000;
export interface BlendOptions { onWallet(): void; /** la red confirmó un depósito o un retiro */ onMoved?(kind: 'in' | 'out'): void }

export function blendPanel(root: HTMLElement, o: BlendOptions): () => void {
  let now: BlendState | null = null, busy: 'in' | 'out' | null = null, signed = false, amount = 100, error = '', done: { kind: 'in' | 'out'; r: Moved } | null = null, open = true, offline = false;
  const chain = import('../chain/blend');
  chain.catch(() => { offline = true; if (open) draw(); });
  const n = (x: number, d = 2) => x.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d }), big = (x: number) => x.toLocaleString(LOCALE, { notation: 'compact', maximumFractionDigits: 1 });

  const load = async () => {
    try { now = await (await chain).readBlend(loadWallet()?.funded ? loadWallet()!.id : null); offline = false; } catch { offline = true; }
    if (open && !busy && !root.querySelector('button:active')) draw();
  };
  const move = async (kind: 'in' | 'out') => {
    if (busy) return;
    busy = kind; signed = false; error = ''; done = null; draw();
    try {
      const c = await chain, tell = () => { signed = true; if (open) draw(); };
      done = { kind, r: await (kind === 'in' ? c.lend(amount, tell) : c.takeBack(tell)) };
      o.onMoved?.(kind);
    } catch (e) { error = e instanceof Error ? e.message : tr('No se pudo completar'); }
    busy = null;
    if (open) { draw(); void load(); }
  };

  function draw() {
    const at = document.activeElement as HTMLElement | null, had = root.contains(at) ? ['data-in', 'data-out', 'data-n'].find(k => at!.hasAttribute(k)) : null, which = had && at!.getAttribute(had);
    const w = loadWallet(), ready = !!w?.funded, s = now, max = s ? s.wallet : 0;
    const wait = (kind: 'in' | 'out') => busy !== kind ? '' : `<em class="b-spin"></em>${signed ? tr('Confirmando en Stellar…') : tr('Confirma con tu huella…')}`;
    root.innerHTML = `<h2>${tr('Deposita en Blend')}</h2><p class="u-lead">${tr('Tus XLM de prueba van al pool de Blend en Stellar. Otras personas los piden prestados y tú ganas los intereses.')}</p>
      ${s?.lent ? `<div class="bl-mine"><small>${tr('Tu depósito')}</small><b>${n(s.lent, 5)} <span>XLM</span></b>${s.earned !== null ? `<p>${tr('Intereses: {0} XLM', `<strong>+${n(s.earned, 5)}</strong>`)}</p>` : ''}
        <button class="u-btn" data-out ${busy ? 'disabled' : ''}>${wait('out') || tr('Retirar todo')}</button></div>` : ''}
      ${done ? `<div class="c-done" role="status"><i>✓</i><span>${done.kind === 'in' ? tr('Depositaste {0} XLM en Blend', `<b>${n(done.r.amount)}</b>`) : tr('Volvieron {0} XLM a tu wallet', `<b>${n(done.r.amount, 5)}</b>`)}<small>${tr('Confirmado en el ledger {0}.', done.r.ledger.toLocaleString(LOCALE))}</small></span><a href="https://stellar.expert/explorer/testnet/tx/${done.r.hash}" target="_blank" rel="noopener">${tr('Ver en Stellar')}</a></div>` : ''}
      ${error ? `<p class="u-warn" role="alert">${esc(error)}</p>` : ''}
      ${ready ? `<div class="bl-sum"><div class="bl-pick" role="group" aria-label="${tr('Cuánto depositar')}">${AMOUNTS.map(a => `<button data-n="${a}" aria-pressed="${a === amount}" ${busy || (s && a > max) ? 'disabled' : ''}>${coin('XLM', 20)}${a}</button>`).join('')}</div>
        <button class="u-cta" data-in ${busy || !s || amount > max ? 'disabled' : ''}>${wait('in') || (s?.lent ? tr('Depositar {0} XLM más', amount) : tr('Depositar {0} XLM', amount))}</button>
        <small>${s ? tr('Tienes {0} XLM en tu wallet. Puedes retirarlos cuando quieras.', n(max)) : offline ? tr('Sin conexión con Stellar. Volvemos a intentarlo en unos segundos.') : tr('Leyendo el pool en Stellar…')}</small></div>`
        : `<button class="u-cta" data-wallet>${tr('Crear mi wallet gratis')}</button><p class="u-note">${tr('Llega con XLM de prueba, así que puedes depositar enseguida.')}</p>`}
      ${s ? `<div class="bl-pool"><span><small>${tr('Depositado en el pool')}</small><b>${big(s.supplied)} XLM</b></span><span><small>${tr('Prestado ahora')}</small><b>${big(s.borrowed)} XLM</b></span></div>` : ''}
      <p class="u-note">${tr('Es el pool de pruebas de Blend, no una copia nuestra. Son monedas de prueba y su interés no refleja el de la red real.')} <a target="_blank" rel="noopener" href="https://stellar.expert/explorer/testnet/contract/${deployment.blend.pool}">${tr('Ver el pool en Stellar')}</a></p>`;
    root.querySelectorAll<HTMLElement>('[data-n]').forEach(b => b.addEventListener('click', () => { amount = Number(b.dataset.n); draw(); }));
    root.querySelector('[data-in]')?.addEventListener('click', () => void move('in'));
    root.querySelector('[data-out]')?.addEventListener('click', () => void move('out'));
    if (had) root.querySelector<HTMLElement>(`[${had}${which ? `="${which}"` : ''}]`)?.focus({ preventScroll: true });
    root.querySelector('[data-wallet]')?.addEventListener('click', () => o.onWallet());
  }
  draw(); void load();
  // un ledger cada 5 segundos: el depósito crece a la vista
  const timer = setInterval(() => { if (!document.hidden && !busy) void load(); }, EVERY);
  return () => { open = false; clearInterval(timer); };
}

// Blend sin salir del juego: depositar XLM de prueba y ver crecer los intereses, o pedir un préstamo con garantía. Se abre desde
// la ficha de Blend y desde su mundo. Los frascos se dibujan una vez y solo se mueve su nivel.
import { esc } from '../ui/esc';
import { LOCALE, tr } from '../i18n';
import { loadWallet } from '../chain/session';
import type { BlendState, Moved } from '../chain/blend';
import deployment from '../chain/deployment.testnet.json';
import { coin } from './coinsPanel';
import { dangerPrice, fillJars, grownTo, health, JARS, jarSize, level, type Loan } from './yield';
import './blend.css';

const AMOUNTS = [10, 100, 500], EVERY = 6000, ASK = 10, BLUE = '#3aa7e8', ORANGE = '#f0913a', GOLD = '#f3c83c', GREEN = '#46d873';
export type BlendTab = 'lend' | 'loan';
export type Move = 'in' | 'out' | 'loan' | 'back';
export interface BlendOptions { tab?: BlendTab; onWallet(): void; /** cada lectura de la red */ onState?(s: BlendState): void; /** la red confirmó un movimiento */ onMoved?(kind: Move): void }

let count = 0;
const flask = 'M22 5H38V20C38 25 53 29 53 40V63Q53 70 46 70H14Q7 70 7 63V40C7 29 22 25 22 20Z';
/** un frasco cuyo líquido sube hasta `--v` (0 a 1) */
function jar(color: string, name = ''): string {
  const id = `fl${++count}`;
  return `<svg class="fl" ${name} viewBox="0 0 60 74" style="--c:${color}" aria-hidden="true"><clipPath id="${id}"><path d="${flask}"/></clipPath><path class="fl-in" d="${flask}"/><g clip-path="url(#${id})"><g class="fl-up"><path class="fl-wave" d="M-60 3Q-52.5 -1 -45 3T-30 3T-15 3T0 3T15 3T30 3T45 3T60 3T75 3T90 3T105 3T120 3V90H-60Z"/><circle cx="19" cy="24" r="2.4"/><circle cx="36" cy="38" r="3.2"/><circle cx="27" cy="13" r="1.7"/></g></g><path class="fl-out" d="${flask}"/><path class="fl-cork" d="M23 1H37V6H23Z"/></svg>`;
}

export function blendPanel(root: HTMLElement, o: BlendOptions): () => void {
  let tab: BlendTab = o.tab ?? 'lend', now: BlendState | null = null, busy: Move | null = null, signed = false, amount = 100, error = '', done: { kind: Move; r: Moved } | null = null, open = true, offline = false, drawn = '', full = -1, drop = 100;
  const chain = import('../chain/blend');
  chain.catch(() => { offline = true; if (open) draw(); });
  const n = (x: number, d = 2) => x.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d }), big = (x: number) => x.toLocaleString(LOCALE, { notation: 'compact', maximumFractionDigits: 1 });

  const load = async () => {
    try { now = await (await chain).readBlend(loadWallet()?.funded ? loadWallet()!.id : null); offline = false; if (open) o.onState?.(now); } catch { offline = true; }
    if (open && !busy && !root.querySelector('button:active')) draw();
  };
  const move = async (kind: Move) => {
    if (busy) return;
    busy = kind; signed = false; error = ''; done = null; draw();
    try {
      const c = await chain, tell = () => { signed = true; if (open) draw(); };
      done = { kind, r: await (kind === 'in' ? c.lend(amount, tell) : kind === 'out' ? c.takeBack(tell) : kind === 'loan' ? c.borrow(tell) : c.repay(tell)) };
      o.onMoved?.(kind);
    } catch (e) { error = e instanceof Error ? e.message : tr('No se pudo completar'); }
    busy = null;
    if (open) { draw(); void load(); }
  };
  const wait = (kind: Move) => busy !== kind ? '' : `<em class="b-spin"></em>${signed ? tr('Confirmando en Stellar…') : tr('Confirma con tu huella…')}`;
  const needWallet = () => `<button class="u-cta" data-wallet>${tr('Crear mi wallet gratis')}</button><p class="u-note">${tr('Llega con XLM de prueba, así que puedes empezar enseguida.')}</p>`;
  const reading = () => offline ? tr('Sin conexión con Stellar. Volvemos a intentarlo en unos segundos.') : tr('Leyendo el pool en Stellar…');

  function lendTab(ready: boolean, s: BlendState | null) {
    const max = s?.wallet ?? 0;
    return `<p class="u-lead">${tr('Tus XLM de prueba van al pool de Blend en Stellar. Otras personas los piden prestados y tú ganas los intereses.')}</p>
      ${s?.lent ? `<div class="bl-mine">${jar(GOLD, 'data-main')}<div><small>${tr('Tu depósito')}</small><b data-lent></b><p><strong data-earned></strong> ${s.since ? tr('de intereses') : tr('de intereses desde ahora')}</p><button class="u-btn" data-out ${busy ? 'disabled' : ''}>${wait('out') || tr('Retirar todo')}</button></div>
        <div class="bl-row">${Array.from({ length: JARS }, () => jar(GREEN, 'data-small')).join('')}</div><p class="bl-count" data-count></p></div>` : ''}
      ${ready ? `<div class="bl-sum"><div class="bl-pick" role="group" aria-label="${tr('Cuánto depositar')}">${AMOUNTS.map(a => `<button data-n="${a}" aria-pressed="${a === amount}" ${busy || (s && a > max) ? 'disabled' : ''}>${coin('XLM', 20)}${a}</button>`).join('')}</div>
        <button class="u-cta" data-in ${busy || !s || amount > max ? 'disabled' : ''}>${wait('in') || (s?.lent ? tr('Depositar {0} XLM más', amount) : tr('Depositar {0} XLM', amount))}</button>
        <small>${s ? tr('Tienes {0} XLM en tu wallet. Puedes retirar tu depósito cuando quieras.', n(max)) : reading()}</small></div>` : needWallet()}
      ${s ? `<div class="bl-pool"><span><small>${tr('Depositado en el pool')}</small><b>${big(s.supplied)} XLM</b></span><span><small>${tr('Prestado ahora')}</small><b>${big(s.borrowed)} XLM</b></span><span><small>${tr('Ritmo de hoy')}</small><b>${tr('{0} % al año', n(s.yearly * 100, 0))}</b></span></div>` : ''}`;
  }

  /** la balanza dibujada: se inclina hacia lo que más pesa */
  const scale = () => `<div class="bl-scale" data-scale><div class="bl-beam"><span>${jar(BLUE, 'data-coll')}</span><span>${jar(ORANGE, 'data-debt')}</span></div><i></i></div>`;
  function loanTab(ready: boolean, s: BlendState | null) {
    if (!s) return `<p class="u-note">${reading()}</p>`;
    const l = s.loan;
    if (!s.owes) return `<p class="u-lead">${tr('Dejas XLM de garantía y Blend te presta dólares de prueba. La garantía vale más que el préstamo: así quien depositó está cubierto.')}</p>
      <div class="bl-swap"><div>${jar(BLUE)}<b>${s.lock} XLM</b><small>${tr('Dejas de garantía')}</small></div><div>${jar(ORANGE)}<b>${ASK} USDC</b><small>${tr('Recibes prestado')}</small></div></div>
      ${l.debt > 1e-6 ? `<p class="u-note">${tr('De tu préstamo anterior quedan {0} USDC de intereses, con {1} XLM de garantía.', n(l.debt, 7), n(l.collateral))}</p>` : ''}
      ${ready ? `<div class="bl-sum"><button class="u-cta" data-loan ${busy || s.wallet < s.lock ? 'disabled' : ''}>${wait('loan') || tr('Pedir {0} USDC con {1} XLM de garantía', ASK, s.lock)}</button><small>${tr('Tienes {0} XLM en tu wallet. Al devolver el préstamo recuperas la garantía.', n(s.wallet))}</small></div>` : needWallet()}`;
    return `<p class="u-lead">${tr('Este préstamo es real y vive en Blend. Mueve el precio de XLM para ver qué pasaría; tu préstamo no cambia.')}</p>${scale()}
      <div class="bl-two"><span><small>${tr('Tu garantía')}</small><b data-worth></b><small>${n(l.collateral)} XLM</small></span><span><small>${tr('Tu deuda')}</small><b>${n(l.debt, 4)} USDC</b><small>${tr('crece con los intereses')}</small></span></div>
      <label class="bl-what"><span>${tr('¿Y si XLM vale {0}?', '<b data-price></b>')}</span><input type="range" min="30" max="120" value="${drop}" data-drop></label><p class="bl-verdict" data-verdict role="status"></p>
      <div class="bl-sum"><button class="u-cta" data-back ${busy ? 'disabled' : ''}>${wait('back') || tr('Devolver y recuperar mi garantía')}</button><small>${tr('Tienes {0} USDC de Blend. Los intereses que falten quedan pendientes con una pizca de garantía.', n(s.usdc))}</small></div>`;
  }

  function receipt() {
    if (!done) return '';
    const { kind, r } = done, text = { in: tr('Depositaste {0} XLM en Blend', `<b>${n(r.amount)}</b>`), out: tr('Volvieron {0} XLM a tu wallet', `<b>${n(r.amount, 5)}</b>`), loan: tr('Recibiste {0} USDC prestados', `<b>${n(r.amount)}</b>`), back: tr('Recuperaste {0} XLM de garantía', `<b>${n(r.amount)}</b>`) }[kind];
    return `<div class="c-done" role="status"><i>✓</i><span>${text}<small>${tr('Confirmado en el ledger {0}.', r.ledger.toLocaleString(LOCALE))}</small></span><a href="https://stellar.expert/explorer/testnet/tx/${r.hash}" target="_blank" rel="noopener">${tr('Ver en Stellar')}</a></div>`;
  }

  /** redibuja solo si cambió algo más que los intereses; lo demás lo mueve `tick` */
  function draw() {
    const w = loadWallet(), ready = !!w?.funded, s = now;
    const sign = JSON.stringify([tab, busy, signed, amount, error, done?.r.hash, ready, offline, s && [s.lent > 0, s.since, s.owes, s.wallet.toFixed(1), s.usdc.toFixed(2), big(s.supplied), big(s.borrowed), s.lock, s.loan.collateral.toFixed(1), s.loan.debt.toFixed(3), s.yearly.toFixed(2)]]);
    if (sign === drawn) return;
    drawn = sign;
    const at = document.activeElement as HTMLElement | null, had = root.contains(at) ? ['data-in', 'data-out', 'data-loan', 'data-back', 'data-drop', 'data-n', 'data-tab'].find(k => at!.hasAttribute(k)) : null, which = had && at!.getAttribute(had);
    root.innerHTML = `<h2>Blend</h2><div class="pf-tabs" role="tablist">${([['lend', tr('Depositar')], ['loan', tr('Pedir prestado')]] as const).map(([id, name]) => `<button role="tab" data-tab="${id}" aria-selected="${tab === id}" ${busy ? 'disabled' : ''}>${name}</button>`).join('')}</div>
      ${receipt()}${error ? `<p class="u-warn" role="alert">${esc(error)}</p>` : ''}${tab === 'lend' ? lendTab(ready, s) : loanTab(ready, s)}
      <p class="u-note">${tr('Es el pool de pruebas de Blend 2.1, no uno nuestro. Son monedas de prueba y sus intereses no reflejan los de la red real.')} <a target="_blank" rel="noopener" href="https://stellar.expert/explorer/testnet/contract/${deployment.blend.pool}">${tr('Ver el pool en Stellar')}</a></p>`;
    root.querySelectorAll<HTMLElement>('[data-n]').forEach(b => b.addEventListener('click', () => { amount = Number(b.dataset.n); draw(); }));
    root.querySelectorAll<HTMLElement>('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab as BlendTab; done = null; error = ''; draw(); }));
    for (const kind of ['in', 'out', 'loan', 'back'] as const) root.querySelector(`[data-${kind}]`)?.addEventListener('click', () => void move(kind));
    root.querySelector<HTMLInputElement>('[data-drop]')?.addEventListener('input', e => { drop = Number((e.target as HTMLInputElement).value); tick(); });
    if (had) root.querySelector<HTMLElement>(`[${had}${which ? `="${which}"` : ''}]`)?.focus({ preventScroll: true });
    root.querySelector('[data-wallet]')?.addEventListener('click', () => o.onWallet());
    full = -1; tick();
  }

  const fill = (el: Element | null | undefined, v: number) => (el as SVGElement | null)?.style.setProperty('--v', v.toFixed(3));
  function tick() {
    if (!now || document.hidden) return;
    if (tab === 'lend' && now.lent) {
      const g = grownTo(now, Date.now()), size = jarSize(now.rate), j = fillJars(g.earned, size), set = (q: string, text: string) => { const e = root.querySelector(q); if (e) e.textContent = text; };
      set('[data-lent]', `${n(g.lent, 5)} XLM`); set('[data-earned]', `+${n(g.earned, 6)} XLM`);
      set('[data-count]', tr('Frasquitos llenos: {0}. En cada uno caben {1} XLM', j.full, size.toLocaleString(LOCALE, { maximumFractionDigits: 7 })));
      fill(root.querySelector('[data-main]'), level(g.lent));
      const small = root.querySelectorAll('[data-small]');
      small.forEach((e, i) => fill(e, j.levels[i]));
      if (full >= 0 && j.full > full) { const e = small[(j.full - 1) % JARS]; e?.classList.remove('pop'); void (e as SVGElement | undefined)?.getBoundingClientRect(); e?.classList.add('pop'); }
      full = j.full;
    }
    if (tab === 'loan' && now.owes) {
      const l: Loan = { ...now.loan, price: now.loan.price * drop / 100 }, h = health(l), value = l.collateral * l.price, real = drop === 100, box = root.querySelector<HTMLElement>('[data-scale]');
      if (!box) return;
      box.style.setProperty('--tilt', `${Math.max(-13, Math.min(13, (1 - h) * 14)).toFixed(2)}deg`); box.classList.toggle('bad', h < 1);
      fill(box.querySelector('[data-coll]'), Math.min(0.95, value / l.debt * 0.4)); fill(box.querySelector('[data-debt]'), 0.4);
      root.querySelector('[data-worth]')!.textContent = `$${n(value)}`; root.querySelector('[data-price]')!.textContent = `$${n(l.price, 3)}`;
      const v = root.querySelector<HTMLElement>('[data-verdict]')!; v.classList.toggle('bad', h < 1);
      const text = h < 1 ? tr('Con ese precio cualquiera podría abrir una subasta por tu garantía.') : real ? tr('Precio de ahora. Tu préstamo está sano hasta que XLM baje de {0}.', `$${n(dangerPrice(l), 3)}`) : tr('Sigue sano. El límite está en {0}.', `$${n(dangerPrice(l), 3)}`);
      if (v.textContent !== text) v.textContent = text;
    }
  }
  draw(); void load();
  // un ledger cada 5 segundos; entre lectura y lectura se calcula con el ritmo del pool
  const timer = setInterval(() => { if (!document.hidden && !busy) void load(); }, EVERY), live = setInterval(tick, 125);
  return () => { open = false; clearInterval(timer); clearInterval(live); };
}

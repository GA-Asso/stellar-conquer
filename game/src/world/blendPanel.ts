// Blend sin salir del juego: depositar un activo de prueba y ver crecer los intereses, cambiar unos por otros o pedir un préstamo. Se abre desde
// la ficha de Blend y desde su mundo. Los frascos se dibujan una vez y solo se mueve su nivel.
import { esc } from '../ui/esc';
import { LOCALE, tr } from '../i18n';
import { loadWallet } from '../chain/session';
import type { BlendState, Moved } from '../chain/blend';
import deployment from '../chain/deployment.testnet.json';
import type { TradeMarket } from '../chain/trade';
import { about, BLEND_COINS, digits, LIQUID, token, type BlendCoin } from './blendCoins';
import { bestRoute, spotPrice } from './economy';
import { dangerPrice, fillJars, grownTo, health, JARS, jarSize, level, type Loan } from './yield';
import { keepMove, moveLog, onItsWay, some, type MoveKind } from './moves';
import './blend.css';

const AMOUNTS = [10, 100, 500],
  EVERY = 6000,
  ASK = 10,
  /** si el precio empeora más que esto al firmar, el cambio se cancela */ SLIP = 0.01,
  GREEN = '#46d873';
export type BlendTab = 'lend' | 'swap' | 'loan';
type Move = 'in' | 'out' | 'loan' | 'back' | 'swap' | 'old';
export interface BlendOptions {
  tab?: BlendTab;
  /** en los mundos de Soroswap y Etherfuse solo se cambia */ only?: 'swap';
  /** lo que se quiere recibir al abrir */ want?: BlendCoin;
  onWallet(): void;
  /** cada lectura de la red */ onState?(s: BlendState): void;
  /** la red confirmó un movimiento */ onMoved?(kind: MoveKind, r: Moved): void;
}

let count = 0;
const flask = 'M22 5H38V20C38 25 53 29 53 40V63Q53 70 46 70H14Q7 70 7 63V40C7 29 22 25 22 20Z';
/** un frasco cuyo líquido sube hasta `--v` (0 a 1) */
function jar(color: string, name = ''): string {
  const id = `fl${++count}`;
  return `<svg class="fl" ${name} viewBox="0 0 60 74" style="--c:${color}" aria-hidden="true"><clipPath id="${id}"><path d="${flask}"/></clipPath><path class="fl-in" d="${flask}"/><g clip-path="url(#${id})"><g class="fl-up"><path class="fl-wave" d="M-60 3Q-52.5 -1 -45 3T-30 3T-15 3T0 3T15 3T30 3T45 3T60 3T75 3T90 3T105 3T120 3V90H-60Z"/><circle cx="19" cy="24" r="2.4"/><circle cx="36" cy="38" r="3.2"/><circle cx="27" cy="13" r="1.7"/></g></g><path class="fl-out" d="${flask}"/><path class="fl-cork" d="M23 1H37V6H23Z"/></svg>`;
}

export function blendPanel(root: HTMLElement, o: BlendOptions): () => void {
  let tab: BlendTab = o.tab ?? 'lend',
    now: BlendState | null = null,
    busy: Move | null = null,
    signed = false,
    /** comprobante de lo que se está confirmando */ going = '',
    amount = 100,
    error = '',
    done: { kind: Move; r: Moved } | null = null,
    open = true,
    offline = false,
    drawn = '',
    full = -1,
    drop = 100,
    pick: BlendCoin | null = null,
    market: TradeMarket | null = null,
    /** quedó algo en el mercado que usábamos antes */ behind = false;
  /** lo que se va a cambiar; `quote` es lo último que vio el jugador y lo que se le garantiza */
  const form: { from: BlendCoin; to: BlendCoin; amount: string } = { from: 'XLM', to: o.want ?? 'USDC', amount: '50' };
  let quote: { path: BlendCoin[]; out: number } | null = null;
  const vault = () => (now ? now.vaults[pick ?? 'XLM'] : null);
  const chain = import('../chain/blend');
  chain.catch(() => {
    offline = true;
    if (open) draw();
  });
  const n = (x: number, d = 2) => x.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d }),
    big = (x: number) => x.toLocaleString(LOCALE, { notation: 'compact', maximumFractionDigits: 1 });

  /** los intereses de este mercado son bajos: sin decimales, casi todos serían 0 */
  const pct = (yearly: number) =>
    tr(
      '{0} % al año',
      yearly < 0.1 ? (yearly * 100).toLocaleString(LOCALE, { maximumSignificantDigits: 2 }) : n(yearly * 100, 0),
    );
  const look = () => {
    if (loadWallet()?.funded)
      void chain
        .then(c => c.leftBehind())
        .then(
          b => {
            behind = b;
            if (open && !busy) draw();
          },
          () => {
            /* se vuelve a mirar al abrir */
          },
        );
  };
  const load = async () => {
    const id = loadWallet()?.funded ? loadWallet()!.id : null;
    try {
      const [s, m] = await Promise.all([
        (await chain).readBlend(id),
        tab === 'swap' ? import('../chain/trade').then(t => t.readTrade(id)) : market,
      ]);
      now = s;
      market = m;
      pick ??= s.main.lent ? s.main.coin : s.vaults.USDC.wallet >= 1 ? 'USDC' : 'XLM';
      offline = false;
      if (open) o.onState?.(now);
    } catch {
      offline = true;
    }
    if (open && !busy && !root.querySelector('button:active')) draw();
  };
  const move = async (kind: Move) => {
    if (busy) return;
    busy = kind;
    signed = false;
    going = '';
    error = '';
    done = null;
    draw();
    try {
      const c = await chain,
        tell = (hash?: string) => {
          signed = true;
          going = hash ?? going;
          if (open) draw();
        };
      done = {
        kind,
        r: await (kind === 'in'
          ? c.lend(pick ?? 'XLM', amount, tell)
          : kind === 'out'
            ? c.takeBack(pick ?? 'XLM', tell)
            : kind === 'swap'
              ? c.swap(quote!.path, Number(form.amount), quote!.out * (1 - SLIP), tell)
              : kind === 'loan'
                ? c.borrow(tell)
                : kind === 'old'
                  ? c.bringBack(tell)
                  : c.repay(tell)),
      };
      keepMove({ kind, coin: done.r.coin, amount: done.r.amount, got: done.r.got, hash: done.r.hash, at: Date.now() });
      if (kind === 'old') look();
      if (kind === 'swap') form.amount = '';
      if (pick !== 'XLM') amount = 0;
      if (kind !== 'old') o.onMoved?.(kind, done.r);
    } catch (e) {
      error = e instanceof Error ? e.message : tr('No se pudo completar');
    }
    busy = null;
    if (open) {
      draw();
      void load();
    }
  };
  const wait = (kind: Move) =>
    busy !== kind
      ? ''
      : `<em class="b-spin"></em>${signed ? tr('Confirmando en Stellar…') : tr('Confirma con tu huella…')}`;
  const needWallet = () =>
    `<button class="u-cta" data-wallet>${tr('Crear mi wallet gratis')}</button><p class="u-note">${tr('Llega con XLM de prueba, así que puedes empezar enseguida.')}</p>`;
  const reading = () =>
    offline
      ? tr('Sin conexión con Stellar. Volvemos a intentarlo en unos segundos.')
      : tr('Leyendo el pool en Stellar…');

  function lendTab(ready: boolean, s: BlendState | null) {
    const v = vault(),
      c = v?.coin ?? pick ?? 'XLM',
      max = v?.wallet ?? 0,
      down = (x: number) => Math.floor(x * 1e7) / 1e7;
    // de XLM hay de sobra: cantidades redondas. De lo demás, una parte de lo que se tenga
    const picks: [number, string][] =
      c === 'XLM'
        ? AMOUNTS.map(a => [a, String(a)])
        : [0.25, 0.5, 1].map(p => [down(max * p), p === 1 ? tr('Todo') : `${p * 100} %`]);
    if (c !== 'XLM' && !picks.some(([a]) => a === amount)) amount = picks[1][0];
    if (c === 'XLM' && !AMOUNTS.includes(amount)) amount = 100;
    return `<p class="u-lead">${tr('Lo que depositas va al pool de Blend en Stellar. Otras personas lo piden prestado y tú ganas los intereses.')}</p>
      <div class="bl-coins" role="group" aria-label="${tr('Qué depositar')}">${BLEND_COINS.map(x => {
        const a = s?.vaults[x];
        return `<button data-coin="${x}" aria-pressed="${x === c}" ${busy ? 'disabled' : ''}>${token(x, 30)}<b>${x}</b><small>${a ? (a.lent ? tr('{0} dentro', some(a.lent)) : pct(a.yearly)) : '…'}</small></button>`;
      }).join('')}</div>${about(c) ? `<p class="u-note">${about(c)}</p>` : ''}
      ${behind ? `<div class="bl-sum"><button class="u-btn" data-old ${busy ? 'disabled' : ''}>${wait('old') || tr('Traer de vuelta lo que dejé en el mercado anterior')}</button><small>${tr('Antes usábamos otro mercado de Blend. Lo que depositaste allí sigue siendo tuyo.')}</small></div>` : ''}
      ${
        v?.lent
          ? `<div class="bl-mine">${jar(LIQUID[c], 'data-main')}<div><small>${tr('Tu depósito')}</small><b data-lent></b><p><strong data-earned></strong> ${v.since ? tr('de intereses') : tr('de intereses desde ahora')}</p><button class="u-btn" data-out ${busy ? 'disabled' : ''}>${wait('out') || tr('Retirar todo')}</button></div>
        <div class="bl-row">${Array.from({ length: JARS }, () => jar(GREEN, 'data-small')).join('')}</div><p class="bl-count" data-count></p></div>`
          : ''
      }
      ${
        !ready
          ? needWallet()
          : v && c !== 'XLM' && max < 1e-6
            ? `<div class="bl-sum"><button class="u-cta" data-get="${c}">${token(c, 22)}${tr('Conseguir {0}', c)}</button><small>${tr('No tienes {0} de prueba. Cámbialo por otro activo y vuelve a depositarlo.', c)}</small></div>`
            : `<div class="bl-sum"><div class="bl-pick" role="group" aria-label="${tr('Cuánto depositar')}">${picks.map(([a, label]) => `<button data-n="${a}" aria-pressed="${a === amount}" ${busy || (s && (a > max || !a)) ? 'disabled' : ''}>${label}</button>`).join('')}</div>
        <button class="u-cta" data-in ${busy || !s || amount > max || !amount ? 'disabled' : ''}>${wait('in') || (v?.lent ? tr('Depositar {0} más', `${some(amount)} ${c}`) : tr('Depositar {0}', `${some(amount)} ${c}`))}</button>
        <small>${s ? tr('Tienes {0} en tu wallet. Puedes retirar tu depósito cuando quieras.', `${some(max)} ${c}`) : reading()}</small></div>`
      }
      ${v ? `<div class="bl-pool"><span><small>${tr('Depositado en el pool')}</small><b>${big(v.supplied)} ${c}</b></span><span><small>${tr('Prestado ahora')}</small><b>${big(v.borrowed)} ${c}</b></span><span><small>${tr('Ritmo de hoy')}</small><b>${pct(v.yearly)}</b></span></div>` : ''}`;
  }

  /** dos frascos: lo que sale de uno entra en el otro */
  function swapTab(ready: boolean, s: BlendState | null) {
    if (!market || !s) return `<p class="u-note">${reading()}</p>`;
    const side = (
      k: 'from' | 'to',
    ) => `<div class="bl-side">${jar(LIQUID[form[k]], `data-jar="${k}"`)}<label>${k === 'from' ? tr('Das') : tr('Recibes')}<select data-${k} ${busy ? 'disabled' : ''}>${BLEND_COINS.map(c => `<option ${c === form[k] ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      ${k === 'from' ? `<input data-amount type="number" inputmode="decimal" min="0" step="any" placeholder="0" value="${esc(form.amount)}" aria-label="${tr('Cuánto das')}" ${busy ? 'disabled' : ''}>` : '<output data-gets></output>'}<small data-have="${k}"></small></div>`;
    return `<p class="u-lead">${o.only ? tr('Elige qué entregas y qué quieres recibir. El cambio es real, en los mercados de Soroswap en testnet.') : tr('Cambia unos activos por otros en Soroswap y luego deposítalos en Blend.')}</p>
      <div class="bl-trade ${busy === 'swap' ? 'going' : ''}" style="--a:${LIQUID[form.from]};--b:${LIQUID[form.to]}">${side('from')}<button class="bl-flip" data-flip aria-label="${tr('Invertir')}" ${busy ? 'disabled' : ''}><i></i><i></i><i></i><span>⇄</span></button>${side('to')}</div>
      <p class="bl-path" data-path aria-live="polite"></p>
      ${ready ? `<div class="bl-sum"><button class="u-cta" data-swap></button></div>` : needWallet()}`;
  }
  /** la cotización, sin redibujar: así no se pierde lo que se está escribiendo */
  function price() {
    const box = root.querySelector('.bl-trade');
    if (!box || !market) return;
    const x = Number(form.amount),
      have = market.wallet[form.from],
      r = x > 0 ? bestRoute(market, form.from, form.to, x) : null,
      lacks = x > have + 1e-9;
    if (!busy) quote = r;
    box.querySelector('[data-gets]')!.textContent = r ? some(r.out) : '0';
    for (const k of ['from', 'to'] as const)
      box.querySelector(`[data-have="${k}"]`)!.textContent = tr(
        'Tienes {0}',
        `${some(market.wallet[form[k]])} ${form[k]}`,
      );
    // el frasco que da se vacía según la parte que se entrega; el otro sube igual
    const part = have > 0 ? Math.min(1, x / have) : 0;
    fill(box.querySelector('[data-jar="from"]'), 0.9 - (r ? 0.2 + part * 0.5 : 0));
    fill(box.querySelector('[data-jar="to"]'), r ? 0.35 + part * 0.5 : 0.08);
    const impact = r ? Math.max(0, 1 - r.out / (spotPrice(market, form.from, form.to) * x)) : 0;
    root.querySelector('[data-path]')!.innerHTML = !r
      ? ''
      : `<span class="bl-hops">${r.path.map(c => `${token(c, 22)}<b>${c}</b>`).join('<i>→</i>')}</span><span>${tr('Recibes como mínimo {0}. Comisión del mercado: 0,30 % por paso.', `<b>${some(r.out * (1 - SLIP))} ${form.to}</b>`)}</span>${impact > 0.05 ? `<span class="bad">${tr('Es mucho para este mercado: recibes un {0} % menos que con un cambio pequeño. Prueba con una cantidad menor.', Math.round(impact * 100))}</span>` : ''}`;
    const go = root.querySelector<HTMLButtonElement>('[data-swap]');
    if (!go) return;
    go.disabled = !!busy || !r || lacks;
    if (busy === 'swap') go.innerHTML = wait('swap');
    else
      go.textContent = !(x > 0)
        ? tr('Escribe cuánto das')
        : lacks
          ? tr('No tienes suficiente {0}', form.from)
          : tr('Cambiar {0} por {1}', `${some(x)} ${form.from}`, `${some(r?.out ?? 0)} ${form.to}`);
  }

  /** la balanza dibujada: se inclina hacia lo que más pesa */
  const scale = () =>
    `<div class="bl-scale" data-scale><div class="bl-beam"><span>${jar(LIQUID.XLM, 'data-coll')}</span><span>${jar(LIQUID.USDC, 'data-debt')}</span></div><i></i></div>`;
  function loanTab(ready: boolean, s: BlendState | null) {
    if (!s) return `<p class="u-note">${reading()}</p>`;
    const l = s.loan;
    if (!s.owes)
      return `<p class="u-lead">${tr('Dejas XLM de garantía y Blend te presta dólares de prueba. La garantía vale más que el préstamo: así quien depositó está cubierto.')}</p>
      <div class="bl-swap"><div>${jar(LIQUID.XLM)}<b>${s.lock} XLM</b><small>${tr('Dejas de garantía')}</small></div><div>${jar(LIQUID.USDC)}<b>${ASK} USDC</b><small>${tr('Recibes prestado')}</small></div></div>
      ${l.debt > 1e-6 ? `<p class="u-note">${tr('De tu préstamo anterior quedan {0} USDC de intereses, con {1} XLM de garantía.', n(l.debt, 7), n(l.collateral))}</p>` : ''}
      ${ready ? `<div class="bl-sum"><button class="u-cta" data-loan ${busy || s.vaults.XLM.wallet < s.lock ? 'disabled' : ''}>${wait('loan') || tr('Pedir {0} USDC con {1} XLM de garantía', ASK, s.lock)}</button><small>${tr('Tienes {0} XLM en tu wallet. Al devolver el préstamo recuperas la garantía.', n(s.vaults.XLM.wallet))}</small></div>` : needWallet()}`;
    return `<p class="u-lead">${tr('Este préstamo es real y vive en Blend. Mueve el precio de XLM para ver qué pasaría; tu préstamo no cambia.')}</p>${scale()}
      <div class="bl-two"><span><small>${tr('Tu garantía')}</small><b data-worth></b><small>${n(l.collateral)} XLM</small></span><span><small>${tr('Tu deuda')}</small><b>${n(l.debt, 4)} USDC</b><small>${tr('crece con los intereses')}</small></span></div>
      <label class="bl-what"><span>${tr('¿Y si XLM vale {0}?', '<b data-price></b>')}</span><input type="range" min="30" max="120" value="${drop}" data-drop></label><p class="bl-verdict" data-verdict role="status"></p>
      <div class="bl-sum"><button class="u-cta" data-back ${busy ? 'disabled' : ''}>${wait('back') || tr('Devolver y recuperar mi garantía')}</button><small>${tr('Tienes {0} USDC. Los intereses que falten quedan pendientes con una pizca de garantía.', n(s.vaults.USDC.wallet))}</small></div>`;
  }

  function receipt() {
    if (!done) return '';
    const { kind, r } = done,
      text = {
        in: tr('Depositaste {0} en Blend', `<b>${some(r.amount)}</b> ${r.coin}`),
        out: tr('Volvieron {0} a tu wallet', `<b>${some(r.amount)}</b> ${r.coin}`),
        old: tr('Tus fondos del mercado anterior volvieron a tu wallet'),
        swap: tr(
          'Cambiaste {0} por {1}',
          `<b>${some(r.amount)}</b> ${r.coin}`,
          `<b>${some(r.got?.amount ?? 0)}</b> ${r.got?.coin}`,
        ),
        loan: tr('Recibiste {0} USDC prestados', `<b>${n(r.amount)}</b>`),
        back: tr('Recuperaste {0} XLM de garantía', `<b>${n(r.amount)}</b>`),
      }[kind];
    return `<div class="c-done" role="status"><i>✓</i><span>${text}<small>${tr('Confirmado en el ledger {0}.', r.ledger.toLocaleString(LOCALE))}</small>${kind === 'swap' && r.got && !o.only ? `<button class="u-btn" data-put="${r.got.coin}">${tr('Depositar {0} en Blend', r.got.coin)}</button>` : ''}</span><a href="https://stellar.expert/explorer/testnet/tx/${r.hash}" target="_blank" rel="noopener">${tr('Ver en Stellar')}</a></div>`;
  }

  const pending = () => (busy && going ? onItsWay(going) : '');
  const history = () => moveLog(o.only ? ['swap'] : ['in', 'out', 'old', 'loan', 'back', 'swap']);

  /** redibuja solo si cambió algo más que los intereses; lo demás lo mueve `tick` */
  function draw() {
    const w = loadWallet(),
      ready = !!w?.funded,
      s = now;
    const sign = JSON.stringify([
      tab,
      busy,
      signed,
      going,
      amount,
      error,
      done?.r.hash,
      ready,
      offline,
      pick,
      behind,
      form.from,
      form.to,
      !!market,
      s && [
        s.owes,
        s.lock,
        s.loan.collateral.toFixed(1),
        s.loan.debt.toFixed(3),
        BLEND_COINS.map(c => {
          const v = s.vaults[c];
          return [
            v.lent.toPrecision(3),
            v.since,
            v.wallet.toPrecision(4),
            big(v.supplied),
            big(v.borrowed),
            v.yearly.toFixed(2),
          ];
        }),
      ],
    ]);
    if (sign === drawn) {
      price();
      return;
    }
    drawn = sign;
    const at = document.activeElement as HTMLElement | null,
      had = root.contains(at)
        ? [
            'data-in',
            'data-out',
            'data-loan',
            'data-back',
            'data-drop',
            'data-n',
            'data-tab',
            'data-coin',
            'data-from',
            'data-to',
            'data-amount',
            'data-flip',
            'data-swap',
            'data-old',
          ].find(k => at!.hasAttribute(k))
        : null,
      which = had && at!.getAttribute(had);
    root.innerHTML = `<h2>${o.only ? 'Soroswap' : 'Blend'}</h2>${
      o.only
        ? ''
        : `<div class="pf-tabs" role="tablist">${(
            [
              ['lend', tr('Depositar')],
              ['swap', tr('Intercambiar')],
              ['loan', tr('Préstamo')],
            ] as const
          )
            .map(
              ([id, name]) =>
                `<button role="tab" data-tab="${id}" aria-selected="${tab === id}" ${busy ? 'disabled' : ''}>${name}</button>`,
            )
            .join('')}</div>`
    }
      ${receipt()}${error ? `<p class="u-warn" role="alert">${esc(error)}</p>` : ''}${tab === 'lend' ? lendTab(ready, s) : tab === 'swap' ? swapTab(ready, s) : loanTab(ready, s)}${pending()}${history()}
      <p class="u-note">${tab === 'swap' ? tr('Los mercados son de Soroswap y el USDC es el de Circle, el mismo que llega por el puente. Todo es dinero de prueba y sus precios no son los reales.') : `${tr('Es un mercado de pruebas de Blend con el USDC de Circle, no uno nuestro. Son monedas de prueba y sus intereses no reflejan los de la red real.')} <a target="_blank" rel="noopener" href="https://stellar.expert/explorer/testnet/contract/${deployment.blend.pool}">${tr('Ver el pool en Stellar')}</a>`}</p>`;
    root.querySelectorAll<HTMLElement>('[data-n]').forEach(b =>
      b.addEventListener('click', () => {
        amount = Number(b.dataset.n);
        draw();
      }),
    );
    root
      .querySelectorAll<HTMLElement>('[data-tab]')
      .forEach(b => b.addEventListener('click', () => go(b.dataset.tab as BlendTab)));
    root.querySelectorAll<HTMLElement>('[data-coin]').forEach(b =>
      b.addEventListener('click', () => {
        pick = b.dataset.coin as BlendCoin;
        amount = pick === 'XLM' ? 100 : 0;
        draw();
      }),
    );
    root.querySelector<HTMLElement>('[data-get]')?.addEventListener('click', e => {
      form.to = (e.currentTarget as HTMLElement).dataset.get as BlendCoin;
      if (form.from === form.to) form.from = 'XLM';
      go('swap');
    });
    root.querySelector<HTMLElement>('[data-put]')?.addEventListener('click', e => {
      pick = (e.currentTarget as HTMLElement).dataset.put as BlendCoin;
      amount = 0;
      go('lend');
    });
    wireTrade();
    for (const kind of ['in', 'out', 'loan', 'back', 'swap', 'old'] as const)
      root.querySelector(`[data-${kind}]`)?.addEventListener('click', () => void move(kind));
    root.querySelector<HTMLInputElement>('[data-drop]')?.addEventListener('input', e => {
      drop = Number((e.target as HTMLInputElement).value);
      tick();
    });
    if (had) root.querySelector<HTMLElement>(`[${had}${which ? `="${which}"` : ''}]`)?.focus({ preventScroll: true });
    root.querySelector('[data-wallet]')?.addEventListener('click', () => o.onWallet());
    full = -1;
    tick();
    price();
  }
  const go = (to: BlendTab) => {
    tab = to;
    done = null;
    error = '';
    draw();
    if (to === 'swap') void load();
  };
  function wireTrade() {
    // elegir la misma moneda en los dos lados las intercambia, en vez de dar un error
    for (const k of ['from', 'to'] as const)
      root.querySelector<HTMLSelectElement>(`select[data-${k}]`)?.addEventListener('change', e => {
        const c = (e.target as HTMLSelectElement).value as BlendCoin,
          other = k === 'from' ? 'to' : 'from';
        if (form[other] === c) form[other] = form[k];
        form[k] = c;
        done = null;
        draw();
      });
    root.querySelector<HTMLInputElement>('[data-amount]')?.addEventListener('input', e => {
      form.amount = (e.target as HTMLInputElement).value;
      price();
    });
    root.querySelector('[data-flip]')?.addEventListener('click', () => {
      const out = quote?.out ?? 0;
      [form.from, form.to] = [form.to, form.from];
      form.amount = out ? String(Math.floor(Math.min(out, market?.wallet[form.from] || out) * 1e7) / 1e7) : '';
      done = null;
      draw();
    });
  }

  const fill = (el: Element | null | undefined, v: number) =>
    (el as SVGElement | null)?.style.setProperty('--v', v.toFixed(3));
  function tick() {
    if (!now || document.hidden) return;
    const v = vault();
    if (tab === 'lend' && v?.lent) {
      const g = grownTo(v, Date.now()),
        size = jarSize(v.rate),
        d = digits(v.rate),
        j = fillJars(g.earned, size),
        set = (q: string, text: string) => {
          const e = root.querySelector(q);
          if (e) e.textContent = text;
        };
      set('[data-lent]', `${n(g.lent, v.lent >= 1 ? 5 : 7)} ${v.coin}`);
      set('[data-earned]', `+${n(g.earned, d)} ${v.coin}`);
      set(
        '[data-count]',
        tr(
          'Frasquitos llenos: {0}. Con tu depósito, cada uno se llena en unos {1} segundos',
          j.full,
          Math.round(size / v.rate),
        ),
      );
      fill(root.querySelector('[data-main]'), level((g.lent * v.price) / now.vaults.XLM.price));
      const small = root.querySelectorAll('[data-small]');
      small.forEach((e, i) => fill(e, j.levels[i]));
      if (full >= 0 && j.full > full) {
        const e = small[(j.full - 1) % JARS];
        e?.classList.remove('pop');
        void (e as SVGElement | undefined)?.getBoundingClientRect();
        e?.classList.add('pop');
      }
      full = j.full;
    }
    if (tab === 'loan' && now.owes) {
      const l: Loan = { ...now.loan, price: (now.loan.price * drop) / 100 },
        h = health(l),
        value = l.collateral * l.price,
        real = drop === 100,
        box = root.querySelector<HTMLElement>('[data-scale]');
      if (!box) return;
      box.style.setProperty('--tilt', `${Math.max(-13, Math.min(13, (1 - h) * 14)).toFixed(2)}deg`);
      box.classList.toggle('bad', h < 1);
      fill(box.querySelector('[data-coll]'), Math.min(0.95, (value / l.debt) * 0.4));
      fill(box.querySelector('[data-debt]'), 0.4);
      root.querySelector('[data-worth]')!.textContent = `$${n(value)}`;
      root.querySelector('[data-price]')!.textContent = `$${n(l.price, 3)}`;
      const v = root.querySelector<HTMLElement>('[data-verdict]')!;
      v.classList.toggle('bad', h < 1);
      const text =
        h < 1
          ? tr('Con ese precio cualquiera podría abrir una subasta por tu garantía.')
          : real
            ? tr('Precio de ahora. Tu préstamo está sano hasta que XLM baje de {0}.', `$${n(dangerPrice(l), 3)}`)
            : tr('Sigue sano. El límite está en {0}.', `$${n(dangerPrice(l), 3)}`);
      if (v.textContent !== text) v.textContent = text;
    }
  }
  draw();
  void load();
  look();
  // un ledger cada 5 segundos; entre lectura y lectura se calcula con el ritmo del pool
  const timer = setInterval(() => {
      if (!document.hidden && !busy) void load();
    }, EVERY),
    live = setInterval(tick, 125);
  return () => {
    open = false;
    clearInterval(timer);
    clearInterval(live);
  };
}

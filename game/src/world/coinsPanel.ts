// «Monedas»: todos los saldos en un lugar (los de tu wallet en testnet y los simulados del juego), el cambio en el DEX
// explicado paso a paso y la fabricación de ítems. El formulario de cambio es el mismo que usa la estación del DEX.
import { LOCALE, tr } from '../i18n';
import {
  ASSETS, ASSET_INFO, GAME_ASSETS, POOL_FEE, RECIPES, bestRoute, craft, fmt, itemDef, spotPrice, swap,
  type Asset, type Result, type WorldState,
} from './economy';
import { gem, RESOURCES } from './resources';

const dot = (a: Asset) => `<i class="c-dot" style="background:${ASSET_INFO[a].color}"></i>`;

/** renglón compacto con lo que tienes */
export const amounts = (w: WorldState, assets: Asset[] = ASSETS) =>
  `<div class="u-sim"><small>${tr('Lo que tienes en el juego')}</small>${assets.map(a => `<span title="${ASSET_INFO[a].name}: ${ASSET_INFO[a].use}">${dot(a)}${fmt(w.wallet[a])} ${a}</span>`).join('')}</div>`;

/** por qué mercados pasa un cambio */
export const routeHtml = (path: Asset[]) => `<span class="c-route">${path.map(a => `<span>${dot(a)}${a}</span>`).join('<b>→</b>')}</span>`;

// ---------- cambiar en el DEX ----------

export interface SwapForm { from: Asset; to: Asset; amount: string }
export const newSwap = (): SwapForm => ({ from: 'XLM', to: 'STAR', amount: '10' });
/** si el precio se mueve más que esto entre ver y pulsar, el cambio se cancela */
const TOLERANCE = 0.01;

export function swapHtml(w: WorldState, f: SwapForm): string {
  const options = (sel: Asset) => ASSETS.map(a => `<option value="${a}" ${a === sel ? 'selected' : ''}>${a}</option>`).join('');
  return `<div class="c-swap">
    <div class="c-side"><header><label for="dx-amt">${tr('Das')}</label><span id="dx-have"></span></header>
      <div><input id="dx-amt" type="number" inputmode="decimal" min="0" step="any" value="${f.amount}"><select id="dx-from" aria-label="${tr('Moneda que das')}">${options(f.from)}</select></div>
      <footer>${[25, 50, 100].map(p => `<button data-part="${p}">${p === 100 ? tr('Todo') : `${p} %`}</button>`).join('')}</footer></div>
    <button class="c-flip" id="dx-flip" title="${tr('Invertir')}" aria-label="${tr('Invertir')}">⇅</button>
    <div class="c-side"><header><span>${tr('Recibes')}</span><span id="dx-gets"></span></header>
      <div><output id="dx-out"></output><select id="dx-to" aria-label="${tr('Moneda que recibes')}">${options(f.to)}</select></div></div>
    <div id="dx-quote" aria-live="polite"></div>
    <button class="u-cta big" id="dx-go"></button>
    <details class="c-how" ${w.stats.swaps ? '' : 'open'}><summary>${tr('¿Cómo funciona?')}</summary><ol>
      <li>${tr('Elige qué das y qué quieres. El precio sale de cuánto hay de cada moneda en el mercado.')}</li>
      <li>${tr('Si no hay un mercado directo, el cambio pasa por otra moneda, casi siempre XLM. Es una sola operación.')}</li>
      <li>${tr('Cada mercado cobra 0,30 %. Si el precio empeora más de 1 %, el cambio se cancela y no pierdes nada.')}</li></ol>
      <p>${tr('Es una práctica en tu navegador, con las mismas reglas que los pools de Stellar. No toca los fondos de tu wallet.')}</p></details></div>`;
}

export function wireSwap(root: HTMLElement, w: WorldState, f: SwapForm, act: (r: Result) => void) {
  const go = root.querySelector<HTMLButtonElement>('#dx-go');
  if (!go) return;
  const el = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const from = el<HTMLSelectElement>('#dx-from'), to = el<HTMLSelectElement>('#dx-to'), amt = el<HTMLInputElement>('#dx-amt');
  let shown = 0;  // lo último que vio el jugador: es lo que se le garantiza
  const refresh = () => {
    from.value = f.from; to.value = f.to;
    const x = Number(f.amount), have = w.wallet[f.from], r = bestRoute(w, f.from, f.to, x);
    shown = r?.out ?? 0;
    el('#dx-have').textContent = tr('Tienes {0} {1}', fmt(have), f.from);
    el('#dx-gets').textContent = tr('Tienes {0} {1}', fmt(w.wallet[f.to]), f.to);
    el('#dx-out').textContent = r ? `≈ ${fmt(r.out)}` : '0';
    const lacks = x > have + 1e-9;
    go.disabled = !r || lacks;
    go.textContent = !(x > 0) ? tr('Escribe cuánto das') : lacks ? tr('No tienes suficiente {0}', f.from) : r ? tr('Cambiar {0} por {1}', `${fmt(x)} ${f.from}`, `${fmt(r.out)} ${f.to}`) : tr('Elige dos monedas distintas');
    if (!r) { el('#dx-quote').innerHTML = ''; return; }
    const hops = r.path.length - 1, spot = spotPrice(w, f.from, f.to), fee = 1 - (1 - POOL_FEE) ** hops;
    // el precio de referencia ya descuenta la comisión, así que lo que falta es solo el efecto del tamaño del cambio
    const impact = Math.max(0, 1 - r.out / (spot * x));
    el('#dx-quote').innerHTML = `<div class="c-path">${routeHtml(r.path)}<small>${hops === 1 ? tr('Mercado directo') : tr('Pasa por {0} mercados en una sola operación', hops)}</small></div>
      <dl class="u-spec"><div><dt>${tr('Precio')}</dt><dd>1 ${f.from} = ${fmt(r.out / x)} ${f.to}</dd></div>
      <div><dt>${tr('Comisión')}</dt><dd>${fmt(x * fee)} ${f.from}</dd></div>
      ${impact > 0.005 ? `<div><dt>${tr('Tu cambio mueve el precio')}</dt><dd class="warn">${(impact * 100).toFixed(1)} %</dd></div>` : ''}
      <div><dt>${tr('Mínimo garantizado')}</dt><dd>${fmt(r.out * (1 - TOLERANCE))} ${f.to}</dd></div></dl>`;
  };
  // elegir la misma moneda en los dos lados las intercambia, en vez de dar un error
  const pick = (side: 'from' | 'to', a: Asset) => {
    const other = side === 'from' ? 'to' : 'from';
    if (f[other] === a) f[other] = f[side];
    f[side] = a; refresh();
  };
  from.addEventListener('change', () => pick('from', from.value as Asset));
  to.addEventListener('change', () => pick('to', to.value as Asset));
  amt.addEventListener('input', () => { f.amount = amt.value; refresh(); });
  const setAmount = (n: number) => { amt.value = f.amount = String(Math.floor(n * 1e4) / 1e4); refresh(); };
  root.querySelectorAll<HTMLButtonElement>('[data-part]').forEach(b => b.addEventListener('click', () => setAmount(w.wallet[f.from] * Number(b.dataset.part) / 100)));
  el('#dx-flip').addEventListener('click', () => {
    const out = bestRoute(w, f.from, f.to, Number(f.amount))?.out ?? 0;
    [f.from, f.to] = [f.to, f.from];
    setAmount(Math.min(out, w.wallet[f.from]));
  });
  go.addEventListener('click', () => act(swap(w, f.from, f.to, Number(f.amount), shown * (1 - TOLERANCE))));
  refresh();
}

// ---------- ventana ----------

export type CoinsTab = 'saldo' | 'cambiar' | 'fabricar';
export interface CoinsOptions {
  tab: CoinsTab;
  wallet: boolean;
  funds: { xlm: number; usdc: number; resources: number[] } | null;
  act(r: Result): void;
  onWallet(): void;
  onMine(): void;
}

export function coinsPanel(root: HTMLElement, w: WorldState, form: SwapForm, o: CoinsOptions) {
  let tab = o.tab;
  const n = (x: number) => x.toLocaleString(LOCALE, { maximumFractionDigits: 2 });
  const done = (r: Result) => { o.act(r); draw(); };

  const row = (a: Asset) => `<div class="c-coin"><div class="c-name">${dot(a)}<b>${a}</b><small>${ASSET_INFO[a].name}</small></div>
    <p>${ASSET_INFO[a].use}<small>${ASSET_INFO[a].get}</small></p>
    <div class="c-qty"><b>${fmt(w.wallet[a])}</b>${a === 'XLM' ? '' : `<small>≈ ${fmt(w.wallet[a] * spotPrice(w, a, 'XLM'))} XLM</small>`}</div>
    <button class="u-btn" data-swap="${a}">${tr('Cambiar')}</button></div>`;

  const balances = () => `<section class="c-real"><header><h4>${tr('En tu wallet, en Stellar testnet')}</h4><button class="u-btn" data-wallet>${o.wallet ? tr('Abrir wallet') : tr('Crear wallet')}</button></header>
      ${o.funds ? `<div class="c-line"><span><b>${n(o.funds.xlm)}</b> XLM</span><span><b>${n(o.funds.usdc)}</b> USDC</span>${RESOURCES.map((r, i) => `<span>${gem(i, 16)}<b>${n(o.funds!.resources[i])}</b> ${r.name}</span>`).join('')}</div>
      <p>${tr('Con XLM y USDC apuestas en los duelos. Los minerales salen de tus planetas.')} <button data-mine>${tr('Mis planetas')}</button></p>`
      : `<p>${o.wallet ? tr('Todavía no se leen tus fondos. Abre tu wallet para revisarla.') : tr('Crea tu wallet gratis para apostar en duelos y ganar minerales con tus planetas.')}</p>`}</section>
    <h4>${tr('Monedas del juego')} <small>${tr('simuladas, solo en este navegador')}</small></h4>${GAME_ASSETS.map(row).join('')}
    <h4>${tr('XLM y USDC de práctica')} <small>${tr('no son los de tu wallet')}</small></h4>${(['XLM', 'USDC'] as Asset[]).map(row).join('')}`;

  const forge = () => `<p class="u-lead">${tr('Gasta lo que te sobró de la Guerra total. Sale más barato que en la tienda y te da ventaja en la siguiente.')}</p>${Object.entries(RECIPES).map(([id, cost]) => {
    const parts = Object.entries(cost) as [Asset, number][], ready = parts.every(([a, k]) => w.wallet[a] >= k), d = itemDef(id), own = w.inventory[id] ?? 0;
    return `<div class="c-make"><div><b>${d.name}</b>${own ? `<em>${tr('tienes {0}', own)}</em>` : ''}<p>${d.desc}</p>
      <div class="c-cost">${parts.map(([a, k]) => `<span class="${w.wallet[a] >= k ? '' : 'bad'}">${dot(a)}${fmt(w.wallet[a])} / ${k} ${a}</span>`).join('')}</div></div>
      <button class="${ready ? 'u-cta' : 'u-btn'}" data-make="${id}" ${ready ? '' : 'disabled'}>${tr('Fabricar')}</button></div>`;
  }).join('')}`;

  function draw() {
    const tabs: [CoinsTab, string][] = [['saldo', tr('Tus monedas')], ['cambiar', tr('Cambiar')], ['fabricar', tr('Fabricar')]];
    root.innerHTML = `<h2>${tr('Monedas')}</h2><div class="u-tabs">${tabs.map(([id, label]) => `<button data-c="${id}" class="${id === tab ? 'on' : ''}">${label}</button>`).join('')}</div>
      ${tab === 'saldo' ? balances() : tab === 'cambiar' ? swapHtml(w, form) : forge()}`;
    const on = (q: string, f: (b: HTMLElement) => void) => root.querySelectorAll<HTMLElement>(q).forEach(b => b.addEventListener('click', () => f(b)));
    on('[data-c]', b => { tab = b.dataset.c as CoinsTab; draw(); });
    on('[data-swap]', b => {
      const a = b.dataset.swap as Asset, some = w.wallet[a] > 0;
      // con saldo, se parte de esa moneda; sin saldo, lo útil es conseguirla
      if (some) { form.from = a; if (form.to === a) form.to = a === 'STAR' ? 'XLM' : 'STAR'; } else { form.to = a; if (form.from === a) form.from = 'XLM'; }
      form.amount = String(Math.floor(Math.min(w.wallet[form.from], 10) * 1e4) / 1e4);
      tab = 'cambiar'; draw();
    });
    on('[data-make]', b => done(craft(w, b.dataset.make!)));
    on('[data-wallet]', o.onWallet);
    on('[data-mine]', o.onMine);
    wireSwap(root, w, form, done);
  }
  draw();
}

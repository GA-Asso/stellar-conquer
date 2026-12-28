// Las monedas del juego en dos ventanas. «Monedas»: una fila por moneda, con lo que hay en tu wallet, debajo el
// saldo del juego, y la fabricación de ítems. «DEX»: el cambio, siempre contra los mercados de Soroswap en Stellar testnet, con sus
// reservas a la vista para que se entienda de dónde sale cada precio.
import { LOCALE, tr } from '../i18n';
import {
  ASSETS,
  ASSET_INFO,
  GAME_ASSETS,
  POOL_FEE,
  RECIPES,
  bestRoute,
  fmt,
  itemDef,
  spotPrice,
  type Asset,
  type Market,
  type Pool,
  type WorldState,
} from './economy';
import deployment from '../chain/deployment.testnet.json';
import type { Funds } from '../chain/dex';
import { loadWallet } from '../chain/session';
import { gem, RESOURCES } from './resources';
import { supplyBox } from './supplyPanel';
import { changeIn, drawChart, percent, windowOf, type ChartView } from './poolChart';

const MARK: Record<Asset, string> = {
  // el símbolo de Stellar
  XLM: '<path transform="translate(4.300 4.200) scale(.642)" d="M12.283 1.851A10.154 10.154 0 001.846 12.002c0 .259.01.516.03.773A1.847 1.847 0 01.872 14.56L0 15.005v2.074l2.568-1.309.832-.424.82-.417 14.71-7.496 1.653-.842L24 4.85V2.776l-3.387 1.728-2.89 1.473-13.955 7.108a8.376 8.376 0 01-.07-1.086 8.313 8.313 0 0112.366-7.247l1.654-.843.247-.126a10.154 10.154 0 00-5.682-1.932zM24 6.925L5.055 16.571l-1.653.844L0 19.15v2.072L3.378 19.5l2.89-1.473 13.97-7.117a8.474 8.474 0 01.07 1.092A8.313 8.313 0 017.93 19.248l-.101.054-1.793.914a10.154 10.154 0 0016.119-8.214c0-.26-.01-.522-.03-.78a1.848 1.848 0 011.003-1.785L24 8.992V6.925z" fill="#10131f" stroke="none"/>',
  USDC: '<path d="M15 8.6c-.6-1-1.700-1.500-3-1.500-1.700 0-3 .9-3 2.300 0 3.200 6 1.800 6 5 0 1.500-1.300 2.500-3 2.500-1.500 0-2.700-.6-3.200-1.700M12 5v14" stroke-width="1.700"/>',
  STAR: '<path d="m12 5.200 2 4.600 5 .4-3.800 3.300 1.200 4.900-4.400-2.600-4.400 2.600 1.200-4.900L5 10.200l5-.4z" fill="#10131f" stroke="none"/>',
  LMN: '<path d="M8.500 8h7l3 8h-13z" fill="#10131f" stroke="none"/>',
  MTL: '<path d="m12 5.500 5.600 3.250v6.500L12 18.500l-5.600-3.250v-6.500z" stroke-width="2"/>',
  NRG: '<path d="M13.500 5 7 13.300h4.300L10.500 19 17 10.700h-4.300z" fill="#10131f" stroke="none"/>',
};
/** la ficha de cada moneda, dibujada aquí para que se reconozca igual en todas las pantallas */
export const coin = (a: Asset, size = 28) =>
  `<svg class="coin" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#10131f" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="${ASSET_INFO[a].color}" stroke="none"/><circle cx="12" cy="12" r="10.200" stroke-opacity="0.28" stroke-width="0.900"/>${MARK[a]}</svg>`;

/** renglón compacto con lo que tienes */
export const amounts = (purse: (a: Asset) => number, assets: Asset[] = GAME_ASSETS) =>
  `<div class="u-sim"><small>${tr('Para gastar')}</small>${assets.map(a => `<span title="${ASSET_INFO[a].name}: ${ASSET_INFO[a].use}">${coin(a, 18)}${fmt(purse(a))} ${a}</span>`).join('')}</div>`;

// ---------- DEX ----------

export interface SwapForm {
  from: Asset;
  to: Asset;
  amount: string;
}
/** lo escrito en el cambio; vive mientras dure el Universo */
export const newSwap = (): SwapForm => ({ from: 'XLM', to: 'STAR', amount: '10' });
/** si el precio se mueve más que esto entre ver y pulsar, el cambio se cancela */
const TOLERANCE = 0.01;
const EXPERT = 'https://stellar.expert/explorer/testnet';

export interface DexOptions {
  onWallet(): void;
  onSupply(): void;
  /** los fondos de la wallet cambiaron en la red */
  onFunds(): void;
}

const side = (id: 'from' | 'to', f: SwapForm) =>
  `<label class="dx-tok"><span data-badge="${id}">${coin(f[id], 26)}</span><select id="dx-${id}" aria-label="${id === 'from' ? tr('Moneda que das') : tr('Moneda que recibes')}">${ASSETS.map(a => `<option ${a === f[id] ? 'selected' : ''}>${a}</option>`).join('')}</select></label>`;

const swapHtml = (
  f: SwapForm,
) => `<div class="c-side"><header><label for="dx-amt">${tr('Das')}</label><span id="dx-have"></span></header>
    <div><input id="dx-amt" type="number" inputmode="decimal" min="0" step="any" placeholder="0" value="${f.amount}">${side('from', f)}</div>
    <footer>${[25, 50, 100].map(p => `<button data-part="${p}">${p === 100 ? tr('Todo') : `${p} %`}</button>`).join('')}</footer></div>
  <button class="c-flip" id="dx-flip" title="${tr('Invertir')}" aria-label="${tr('Invertir')}">⇅</button>
  <div class="c-side"><header><span>${tr('Recibes')}</span><span id="dx-gets"></span></header><div><output id="dx-out"></output>${side('to', f)}</div></div>
  <p class="dx-path" id="dx-path"></p><div id="dx-quote" aria-live="polite"></div>
  <button class="u-cta big" id="dx-go"></button>`;

/** un mercado: cuánto guarda de cada moneda y el precio que sale de dividirlas */
function poolHtml(p: Pool): string {
  const { a, b, ra, rb } = p,
    id = ((b === 'XLM' ? deployment.dex.pairs : deployment.dex.usdcPairs) as Partial<Record<Asset, string>>)[a];
  return `<li data-pool="${a}/${b}"><button data-pick="${a}" data-with="${b}" title="${tr('Cambiar en este mercado')}"><span class="dx-pair">${coin(a, 30)}${coin(b, 30)}</span>
    <span><b>${a} / ${b}</b><small>${tr('Guarda {0} y {1}', `${fmt(ra)} ${a}`, `${fmt(rb)} ${b}`)}</small></span>
    <span class="dx-price"><b>${fmt(rb / ra)}</b><small>${tr('{0} por {1}', b, a)}</small></span></button>
    <a href="${EXPERT}/contract/${id}" target="_blank" rel="noopener" title="${tr('Ver el contrato de este mercado')}" aria-label="${tr('Ver el contrato de este mercado')}">↗</a></li>`;
}

const HOW = () => `<details class="c-how"><summary>${tr('¿Quién decide los precios?')}</summary>
  <p>${tr('Nadie los escribe a mano. Cada mercado guarda dos monedas y el precio es una división: con 100 XLM y 100 STAR, 1 STAR vale 1 XLM. Si alguien compra STAR, quedan menos y suben.')}</p>
  <p>${tr('Los mercados viven en Soroswap, un exchange que ya existía en Stellar. Nosotros abrimos los de STAR, LMN, MTL y NRG, y lo que pusimos al inicio fijó su primer precio. El de USDC contra XLM no es nuestro.')}</p>
  <p>${tr('Para que no se dispare ni se hunda, un contrato nuestro con reserva propia lo devuelve a su valor cuando se aleja más de 2 %: 1 XLM por STAR, 0,10 por LMN, 0,15 por MTL y 0,25 por NRG. El valor es en XLM, no en dólares, y aguanta mientras dure la reserva.')} <a href="${EXPERT}/contract/${deployment.contracts.anchor}" target="_blank" rel="noopener">${tr('Ver el contrato')}</a></p>
  <p>${tr('Cada mercado cobra 0,30 %. Si el precio empeora más de 1 % mientras firmas, el cambio se cancela y no pierdes nada. Todo es dinero de prueba: no vale nada fuera del juego.')}</p></details>`;

/** marca los mercados por los que pasa el cambio y mantiene al día los números */
function wireSwap(
  root: HTMLElement,
  m: Market,
  f: SwapForm,
  act: (path: Asset[], amount: number, min: number) => void,
  /** cambió el par elegido */ seen: () => void,
) {
  const el = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const go = el<HTMLButtonElement>('#dx-go'),
    from = el<HTMLSelectElement>('#dx-from'),
    to = el<HTMLSelectElement>('#dx-to'),
    amt = el<HTMLInputElement>('#dx-amt');
  let shown: { path: Asset[]; out: number } | null = null; // lo último que vio el jugador: es lo que se le garantiza
  const refresh = () => {
    from.value = f.from;
    to.value = f.to;
    seen();
    for (const s of ['from', 'to'] as const) el(`[data-badge="${s}"]`).innerHTML = coin(f[s], 26);
    const x = Number(f.amount),
      have = m.wallet[f.from],
      r = (shown = bestRoute(m, f.from, f.to, x)),
      lacks = x > have + 1e-9;
    el('#dx-have').textContent = tr('Tienes {0} {1}', fmt(have), f.from);
    el('#dx-gets').textContent = tr('Tienes {0} {1}', fmt(m.wallet[f.to]), f.to);
    el('#dx-out').textContent = r ? fmt(r.out) : '0';
    root
      .querySelectorAll<HTMLElement>('[data-pool]')
      .forEach(li =>
        li.classList.toggle(
          'on',
          !!r?.path.some(
            (a, i) => i > 0 && [`${a}/${r.path[i - 1]}`, `${r.path[i - 1]}/${a}`].includes(li.dataset.pool!),
          ),
        ),
      );
    go.disabled = !r || lacks;
    go.textContent = !(x > 0)
      ? tr('Escribe cuánto das')
      : lacks
        ? tr('No tienes suficiente {0}', f.from)
        : tr('Cambiar {0} por {1}', `${fmt(x)} ${f.from}`, `${fmt(r?.out ?? 0)} ${f.to}`);
    // sin mercado directo, o si sale mejor, se pasa por otra moneda en la misma transacción
    el('#dx-path').innerHTML =
      r && r.path.length > 2
        ? `${r.path.map(a => `<b>${coin(a, 20)}${a}</b>`).join('→')}<span>${tr('Pasa por {0} en un solo paso: firmas una vez.', r.path.slice(1, -1).join(', '))}</span>`
        : '';
    if (!r) {
      el('#dx-quote').innerHTML = '';
      return;
    }
    // el precio de referencia ya descuenta la comisión, así que lo que falta es solo el efecto del tamaño del cambio
    const fee = 1 - (1 - POOL_FEE) ** (r.path.length - 1),
      impact = Math.max(0, 1 - r.out / (spotPrice(m, f.from, f.to) * x));
    const open = !!root.querySelector<HTMLDetailsElement>('.dx-more')?.open;
    el('#dx-quote').innerHTML =
      `<details class="dx-more" ${open ? 'open' : ''}><summary>${tr('Comisión {0}. Recibes {1} como mínimo.', `${fmt(x * fee)} ${f.from}`, `${fmt(r.out * (1 - TOLERANCE))} ${f.to}`)}</summary><dl class="u-spec"><div><dt>${tr('Precio')}</dt><dd>1 ${f.from} = ${fmt(r.out / x)} ${f.to}</dd></div>
      <div><dt>${tr('Camino')}</dt><dd>${r.path.join(' → ')}</dd></div>
      <div><dt>${tr('Comisión')}</dt><dd>${fmt(x * fee)} ${f.from}</dd></div>
      ${impact > 0.005 ? `<div><dt>${tr('Tu cambio mueve el precio')}</dt><dd class="warn">${(impact * 100).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} %</dd></div>` : ''}
      <div><dt>${tr('Mínimo garantizado')}</dt><dd>${fmt(r.out * (1 - TOLERANCE))} ${f.to}</dd></div></dl></details>${impact > 0.05 ? `<p class="dx-big">${tr('Es mucho para este mercado: recibes un {0} % menos que con un cambio pequeño. Prueba con una cantidad menor.', Math.round(impact * 100))}</p>` : ''}`;
  };
  // elegir la misma moneda en los dos lados las intercambia, en vez de dar un error
  const pick = (s: 'from' | 'to', a: Asset) => {
    const other = s === 'from' ? 'to' : 'from';
    if (f[other] === a) f[other] = f[s];
    f[s] = a;
    refresh();
  };
  const setAmount = (n: number) => {
    amt.value = f.amount = String(Math.floor(n * 1e4) / 1e4);
    refresh();
  };
  from.addEventListener('change', () => pick('from', from.value as Asset));
  to.addEventListener('change', () => pick('to', to.value as Asset));
  amt.addEventListener('input', () => {
    f.amount = amt.value;
    refresh();
  });
  root
    .querySelectorAll<HTMLElement>('[data-part]')
    .forEach(b => b.addEventListener('click', () => setAmount((m.wallet[f.from] * Number(b.dataset.part)) / 100)));
  // los mercados quedan debajo del cambio: al elegir uno se vuelve arriba y el cambio se enciende un momento
  root.querySelectorAll<HTMLElement>('[data-pick]').forEach(b =>
    b.addEventListener('click', () => {
      f.from = b.dataset.with as Asset;
      f.to = b.dataset.pick as Asset;
      if (!(Number(f.amount) > 0)) amt.value = f.amount = String(Math.min(10, Math.floor(m.wallet[f.from])) || 10);
      refresh();
      const box = el('.c-swap'),
        calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      box.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
      box.classList.remove('picked');
      void box.offsetWidth;
      box.classList.add('picked');
    }),
  );
  el('#dx-flip').addEventListener('click', () => {
    const out = shown?.out ?? 0;
    [f.from, f.to] = [f.to, f.from];
    setAmount(Math.min(out, m.wallet[f.from]));
  });
  go.addEventListener('click', () => {
    if (shown) act(shown.path, Number(f.amount), shown.out * (1 - TOLERANCE));
  });
  refresh();
}

/** el cambio y los mercados. Los precios se ven sin wallet; para cambiar hace falta una con fondos */
export function dexBox(root: HTMLElement, f: SwapForm, o: DexOptions) {
  let last = '',
    busy = false,
    pools = false,
    view: ChartView = { kind: 'price', days: 7 },
    drawn = '',
    /** el mercado elegido, cuando el cambio pasa por dos */ leg: Asset | null = null;
  // en computadora la gráfica sale abierta al lado del cambio; en el teléfono y en la ficha, a un toque
  let chart = innerWidth > 900 && !root.closest('.u-panel');
  /** la moneda cuyo mercado se enseña: la que no es XLM */
  const shown = () => (leg && (leg === f.from || leg === f.to) ? leg : f.to === 'XLM' ? f.from : f.to);
  const plot = async (fresh = false) => {
    const a = shown(),
      pair = `${f.from}${f.to}${a}`,
      side = root.querySelector<HTMLElement>('.dx-chart');
    if (!side || (!fresh && drawn === pair)) return;
    drawn = pair;
    const legs = side.querySelector<HTMLElement>('.dx-legs')!;
    legs.innerHTML =
      f.from !== 'XLM' && f.to !== 'XLM'
        ? [f.from, f.to].map(x => `<button data-leg="${x}" aria-pressed="${x === a}">${x} / XLM</button>`).join('')
        : '';
    legs.querySelectorAll<HTMLElement>('[data-leg]').forEach(b =>
      b.addEventListener('click', () => {
        leg = b.dataset.leg as Asset;
        void plot();
      }),
    );
    side.querySelector('.dx-pair')!.innerHTML = coin(a, 30) + coin('XLM', 30);
    side.querySelector('summary b')!.textContent = `${a} / XLM`;
    const box = side.querySelector<HTMLElement>('.ch')!,
      note = side.querySelector<HTMLElement>('summary small')!;
    const all = await import('../chain/history')
      .then(h => h.readHistory(fresh))
      .catch(e => {
        console.warn('Historia de los mercados:', e);
        return null;
      });
    if (!side.isConnected || shown() !== a) return;
    if (!all) {
      drawn = '';
      note.textContent = tr('No se pudo leer la historia');
      box.innerHTML = '';
      return;
    }
    const moves = all[a] ?? [],
      c = changeIn(windowOf(moves, 'price', 7, Date.now()));
    note.textContent = tr('{0} en 7 días', percent(c));
    const paint = () => {
      if (side.isConnected && (side as HTMLDetailsElement).open)
        drawChart(box, a, moves, view, v => {
          view = v;
          paint();
        });
    };
    paint();
    side.ontoggle = () => {
      chart = (side as HTMLDetailsElement).open;
      paint();
    };
  };
  const draw = async () => {
    const wallet = loadWallet(),
      ready = !!wallet?.funded;
    if (!root.firstElementChild) root.innerHTML = `<p class="u-note">${tr('Leyendo los precios en Stellar…')}</p>`;
    const chain = await import('../chain/dex'),
      market = await chain.readMarket(ready ? wallet.id : null).catch(() => null);
    if (!root.isConnected) return;
    if (!market) {
      root.innerHTML = `<div class="c-gate"><p>${tr('No se pudieron leer los mercados. Revisa tu conexión.')}</p><button class="u-btn" data-go>${tr('Reintentar')}</button></div>`;
      root.querySelector('[data-go]')!.addEventListener('click', () => {
        root.innerHTML = '';
        void draw();
      });
      return;
    }
    root.innerHTML = `<div class="dx"><section class="c-swap">${swapHtml(f)}${last}</section>
      <div class="dx-side"><details class="dx-chart" ${chart ? 'open' : ''}><summary><span class="dx-pair"></span><span><b></b><small>${tr('Leyendo 7 días de movimientos…')}</small></span><em>${tr('Gráfica')}</em></summary><div class="dx-legs"></div><div class="ch"></div></details>
      <details class="dx-pools" ${pools ? 'open' : ''}><summary><span class="dx-pair">${(['STAR', 'USDC', 'LMN'] as const).map(a => coin(a, 30)).join('')}</span><span><b>${tr('Ver los mercados')}</b><small>${tr('Elige un par y mira de dónde sale su precio')}</small></span></summary><ul>${market.pools.map(poolHtml).join('')}</ul>${HOW()}<button class="u-btn dx-supply" data-supply>${tr('Oferta y reparto')}</button></details></div></div>`;
    drawn = '';
    root.querySelector('.dx-pools')!.addEventListener('toggle', e => {
      pools = (e.currentTarget as HTMLDetailsElement).open;
    });
    root.querySelector('[data-supply]')!.addEventListener('click', o.onSupply);
    // un precio que se alejó del suyo se corrige mientras el jugador mira; si no está cambiando nada, se vuelve a dibujar
    void import('../chain/anchor')
      .then(x => x.steady(market.pools))
      .then(moved => {
        if (moved && !busy && root.isConnected) void draw();
      });
    const go = root.querySelector<HTMLButtonElement>('#dx-go')!;
    wireSwap(
      root,
      market,
      f,
      async (path, amount, min) => {
        root.querySelectorAll<HTMLButtonElement>('button, input, select').forEach(b => {
          b.disabled = true;
        });
        busy = true;
        go.textContent = tr('Confirma con tu huella…');
        root.querySelector('.c-done, .u-warn')?.remove();
        try {
          const r = await chain.swapOnChain(path, amount, min, () => {
            go.textContent = tr('Stellar lo está confirmando…');
          });
          last = `<div class="c-done" role="status"><i>✓</i><span>${tr('Listo. Recibiste {0}', `<b>${fmt(r.received)} ${path.at(-1)}</b>`)}<small>${tr('Confirmado en el ledger {0}. El explorador puede tardar un minuto en mostrarlo.', r.ledger.toLocaleString(LOCALE))}</small></span><a href="${EXPERT}/tx/${r.hash}" target="_blank" rel="noopener">${tr('Ver en Stellar')}</a></div>`;
          f.amount = '';
          o.onFunds();
        } catch (e) {
          last = `<p class="u-warn">${(e as Error).message}</p>`;
        }
        busy = false;
        if (root.isConnected) void draw().then(() => plot(true));
      },
      () => void plot(),
    );
    if (ready) return;
    const gate = document.createElement('div');
    gate.className = 'c-gate';
    gate.innerHTML = `<p>${wallet ? tr('Reclama tus XLM de prueba y podrás cambiarlos por las demás monedas.') : tr('Para cambiar necesitas una wallet. Es gratis, se crea con tu huella y trae XLM de prueba.')}</p><button class="u-cta big">${wallet ? tr('Abrir wallet') : tr('Crear wallet')}</button>`;
    gate.querySelector('button')!.addEventListener('click', o.onWallet);
    go.replaceWith(gate);
  };
  void draw();
}

// ---------- monedas ----------

export type CoinsTab = 'saldo' | 'fabricar' | 'reparto';
export interface CoinsOptions {
  tab?: CoinsTab;
  /** wallet y juego juntos */
  purse(a: Asset): number;
  make(item: string): Promise<boolean>;
  funds(): Funds | null;
  onWallet(): void;
  onMine(): void;
  onDex(): void;
}

export function coinsPanel(root: HTMLElement, w: WorldState, o: CoinsOptions) {
  let tab: CoinsTab = o.tab ?? 'saldo';
  const n = (x: number) => x.toLocaleString(LOCALE, { maximumFractionDigits: 2 });

  const balances = () => {
    const have = o.funds(),
      wallet = loadWallet();
    return `<table class="c-table"><thead><tr><th>${tr('Moneda')}</th><th>${tr('En tu wallet')}<small>${tr('Stellar testnet')}</small></th></tr></thead>
      <tbody>${ASSETS.map(
        a => `<tr><td>${coin(a, 32)}<div><b>${a}</b> <span>${ASSET_INFO[a].name}</span><small>${ASSET_INFO[a].use} ${ASSET_INFO[a].get}</small></div></td>
        <td>${have ? n(have.coins[a]) : '—'}</td></tr>`,
      ).join('')}</tbody></table>
      <p class="u-note">${tr('Cada planeta que conquistas te paga 10 STAR, 20 LMN, 20 MTL y 10 NRG, directo a tu wallet, cuando Stellar comprueba la batalla.')}</p>
      <div class="c-game"><h4>${tr('Saldo del juego')}</h4><div class="c-line">${GAME_ASSETS.map(a => `<span>${coin(a, 18)}<b>${fmt(w.wallet[a])}</b> ${a}</span>`).join('')}</div>
        <p>${tr('Lo dan la Guerra total, los encargos y las estaciones. Se gasta primero en la tienda y al fabricar. No pasa a tu wallet, porque Stellar no puede comprobar cómo se ganó.')}</p></div>
      ${have ? `<h4>${tr('Minerales de tus planetas')}</h4><div class="c-line">${RESOURCES.map((r, i) => `<span>${gem(i, 16)}<b>${n(have.resources[i])}</b> ${r.name}</span>`).join('')}</div>` : ''}
      <div class="u-foot"><button class="u-cta" data-dex>${tr('Abrir el DEX')}</button>${have ? `<button class="u-btn" data-mine>${tr('Mis planetas')}</button>` : ''}<button class="u-btn" data-wallet>${wallet ? tr('Abrir wallet') : tr('Crear wallet')}</button></div>`;
  };

  const forge = () =>
    `<p class="u-lead">${tr('Gasta lo que te sobró de la Guerra total. Sale más barato que en la tienda y te da ventaja en la siguiente.')}</p>${Object.entries(
      RECIPES,
    )
      .map(([id, cost]) => {
        const parts = Object.entries(cost) as [Asset, number][],
          ready = parts.every(([a, k]) => o.purse(a) >= k),
          d = itemDef(id),
          own = w.inventory[id] ?? 0;
        return `<div class="c-make"><div><b>${d.name}</b>${own ? `<em>${tr('tienes {0}', own)}</em>` : ''}<p>${d.desc}</p>
      <div class="c-cost">${parts.map(([a, k]) => `<span class="${o.purse(a) >= k ? '' : 'bad'}">${coin(a, 18)}${fmt(o.purse(a))} / ${k} ${a}</span>`).join('')}</div></div>
      <button class="${ready ? 'u-cta' : 'u-btn'}" data-make="${id}" ${ready ? '' : 'disabled'}>${tr('Fabricar')}</button></div>`;
      })
      .join('')}`;

  function draw() {
    root.innerHTML = `<h2>${tr('Monedas')}</h2><div class="u-tabs">${(
      [
        ['saldo', tr('Tus monedas')],
        ['fabricar', tr('Fabricar')],
        ['reparto', tr('Oferta y reparto')],
      ] as const
    )
      .map(([id, label]) => `<button data-c="${id}" class="${id === tab ? 'on' : ''}">${label}</button>`)
      .join('')}</div>
      ${tab === 'saldo' ? balances() : tab === 'fabricar' ? forge() : '<div data-supply></div>'}`;
    if (tab === 'reparto') supplyBox(root.querySelector<HTMLElement>('[data-supply]')!);
    const on = (q: string, f: (b: HTMLElement) => void) =>
      root.querySelectorAll<HTMLElement>(q).forEach(b => b.addEventListener('click', () => f(b)));
    on('[data-c]', b => {
      tab = b.dataset.c as typeof tab;
      draw();
    });
    on('[data-make]', b => {
      void o.make(b.dataset.make!).then(() => {
        if (root.isConnected) draw();
      });
    });
    on('[data-wallet]', o.onWallet);
    on('[data-mine]', o.onMine);
    on('[data-dex]', o.onDex);
  }
  draw();
}

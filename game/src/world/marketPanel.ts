// Mercado de planetas: qué bando controlará un planeta a cierta hora. Cada bando tiene acciones que pagan 1 XLM si acierta,
// así que su precio es la probabilidad que le da la gente. Se compran y venden al momento o con órdenes a un precio.
import { loadWallet, short } from '../chain/session';
import { LOCALE, tr } from '../i18n';
import { esc } from '../ui/esc';
import { FACTIONS, type FactionId } from './factions';
import { historyOf, levels, odds, ordersOf, settled, worthOf, type Market, type Quote, type Trade } from './odds';

export interface MarketPanelOptions {
  planet(slug: string): string;
  /** planeta para el que se abre el formulario; sin él solo se ve la lista */
  slug?: string;
  /** bando del jugador, y dueño de ahora de un planeta */
  side: FactionId | null;
  owner(slug: string): FactionId | null;
  onWallet(): void;
  /** empieza la batalla por ese planeta */
  onConquer(slug: string): void;
  /** vuela al planeta, para pelear por él o para abrirle un mercado */
  onPlanet(slug?: string): void;
}
const num = (n: number, max = 2) => n.toLocaleString(LOCALE, { maximumFractionDigits: max }),
  xlm = (n: number) => `${num(n)} XLM`,
  pct = (p: number) => `${num(p * 100, p < 0.1 ? 1 : 0)} %`;
const AMOUNTS = [5, 10, 25, 100],
  POOLS = [25, 100, 500];
const TIMES: [number, string][] = [
  [600, tr('10 min')],
  [3600, tr('1 hora')],
  [43_200, tr('12 horas')],
];
/** cuánto de cada duración se puede comprar y vender: cuatro quintas partes */
const TRADED: Record<number, string> = { 600: tr('8 minutos'), 3600: tr('48 minutos'), 43_200: tr('9 h 36 min') };
/** lo que puede durar una batalla, en segundos */
const BATTLE = 300;
/** lo que se acepta que cambie el precio entre verlo y firmarlo */
const SLIP = 0.97;
const txUrl = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const clockTo = (at: number, now = Date.now() / 1000) => {
  const s = Math.max(0, Math.ceil(at - now)),
    h = Math.floor(s / 3600),
    two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};

/** las tres probabilidades en el tiempo; cada línea lleva su nombre al final */
function drawOdds(plot: HTMLElement, m: Market, trades: Trade[]) {
  const pts = historyOf(m, trades, Date.now() / 1000),
    W = Math.max(260, plot.clientWidth),
    H = 180,
    L = 48,
    R = 86,
    T = 10,
    B = 24,
    from = pts[0].t,
    to = pts.at(-1)!.t;
  const top = Math.min(1, Math.ceil(Math.max(...pts.flatMap(p => p.p)) * 5 + 0.3) / 5),
    x = (t: number) => L + ((t - from) / (to - from)) * (W - L - R),
    y = (v: number) => T + (1 - v / top) * (H - T - B);
  const time = (t: number) => new Date(t * 1000).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' }),
    last = pts.at(-1)!.p;
  // los nombres se separan si dos líneas terminan juntas
  const names = last.map((v, i) => ({ i, v, at: y(v) })).sort((a, b) => a.at - b.at);
  names.forEach((n, k) => {
    if (k) n.at = Math.max(n.at, names[k - 1].at + 16);
  });
  const over = names[2].at - (H - B);
  if (over > 0)
    names.forEach((n, k) => {
      n.at = Math.min(n.at, H - B - (2 - k) * 16);
    });
  plot.setAttribute('aria-label', FACTIONS.map((f, i) => `${f.name} ${pct(last[i])}`).join(', '));
  plot.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    ${[0, top / 2, top].map(v => `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${num(v * 100, 0)} %</text>`).join('')}
    <text x="${L}" y="${H - 5}">${time(from)}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">${Date.now() / 1000 < m.closes ? tr('ahora') : time(to)}</text>
    ${FACTIONS.map((f, i) => `<path class="mk-line" stroke="${f.color}" d="${pts.map((p, k) => `${k ? `H${x(p.t).toFixed(1)}V` : `M${x(p.t).toFixed(1)} `}${y(p.p[i]).toFixed(1)}`).join('')}"/>`).join('')}
    ${names.map(n => `<circle cx="${W - R}" cy="${y(n.v)}" r="4" fill="${FACTIONS[n.i].color}"/><text class="mk-name" x="${W - R + 9}" y="${n.at + 4}">${FACTIONS[n.i].name}</text>`).join('')}
    <line class="mk-at" y1="${T}" y2="${H - B}" visibility="hidden"/></svg><output class="ch-tip" hidden></output>`;
  const at = plot.querySelector<SVGLineElement>('.mk-at')!,
    tip = plot.querySelector<HTMLElement>('.ch-tip')!;
  let k = pts.length - 1;
  const show = (i: number, px?: number) => {
    k = Math.max(0, Math.min(pts.length - 1, i));
    const left = px ?? x(pts[k].t);
    at.setAttribute('visibility', 'visible');
    at.setAttribute('x1', String(left));
    at.setAttribute('x2', String(left));
    tip.hidden = false;
    tip.innerHTML = `<span>${time(px === undefined ? pts[k].t : from + ((px - L) / (W - L - R)) * (to - from))}</span>${FACTIONS.map((f, i) => `<b style="--f:${f.color}"><i></i>${f.name} ${pct(pts[k].p[i])}</b>`).join('')}`;
    tip.style.left = `${left > W / 2 ? left - tip.offsetWidth - 10 : left + 10}px`;
    tip.style.top = '14px';
  };
  const hide = () => {
    at.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  };
  plot.onpointermove = plot.onpointerdown = e => {
    const px = Math.max(L, Math.min(W - R, e.clientX - plot.getBoundingClientRect().left)),
      t = from + ((px - L) / (W - L - R)) * (to - from);
    show(pts.filter(p => p.t <= t).length - 1, px);
  };
  plot.onpointerleave = plot.onblur = hide;
  plot.onkeydown = e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    e.stopPropagation();
    show(k + (e.key === 'ArrowLeft' ? -1 : 1));
  };
}

/** devuelve la función que la apaga */
export function marketPanel(root: HTMLElement, o: MarketPanelOptions): () => void {
  const chain = import('../chain/market');
  chain.catch(() => {
    /* se avisa al leer */
  });
  let oldOpen = false,
    list: Market[] | null = null,
    failed = false,
    busy = '',
    note = '',
    hash = '',
    good = false,
    making = !!o.slug,
    pool = 100,
    seconds = 600,
    alive = true;
  // el mercado abierto y su boleto
  let open = 0,
    side = 0,
    buy = true,
    limit = false,
    amount = 10,
    price = 0,
    quote: Quote | null = null,
    trouble = '',
    asked = 0;
  const trades = new Map<number, Trade[]>();
  const now = () => Date.now() / 1000,
    who = () => loadWallet()?.id,
    $ = (s: string) => root.querySelector<HTMLElement>(s),
    current = () => list?.find(m => m.id === open);
  const me = FACTIONS.findIndex(f => f.id === o.side),
    tint = (i: number) => `<b style="color:${FACTIONS[i].color}">${FACTIONS[i].name}</b>`;
  const trading = (m: Market) => m.state === 'open' && now() < m.closes;

  const load = async () => {
    try {
      const c = await chain;
      list = await c.readMarkets();
      failed = false;
      const m = current();
      if (m) trades.set(m.id, await c.readTrades(m).catch(() => trades.get(m.id) ?? []));
    } catch (e) {
      console.warn('Mercado:', e);
      failed = true;
    }
    if (!alive) return;
    // con el boleto a medio llenar no se redibuja todo: solo cambia lo que viene de la red
    if (open && current() && $('.mk-ticket')) {
      live();
      void ask();
    } else draw();
  };
  const run = async (id: string, f: () => Promise<{ text: string; hash: string }>) => {
    if (busy) return;
    if (!loadWallet()?.funded) {
      o.onWallet();
      return;
    }
    busy = id;
    note = hash = '';
    draw();
    try {
      const r = await f();
      note = r.text;
      hash = r.hash;
      good = true;
    } catch (e) {
      note = e instanceof Error ? e.message : tr('No se pudo completar');
      good = false;
    }
    busy = '';
    if (alive) {
      draw();
      await load();
    }
  };
  const spin = (id: string, label: string) => (busy === id ? '<em class="w-spin"></em>' : label),
    off = () => (busy ? 'disabled' : '');
  const on = (sel: string, f: (d: DOMStringMap) => void) =>
    root.querySelectorAll<HTMLElement>(sel).forEach(b => b.addEventListener('click', () => f(b.dataset)));
  const pick = (name: string, label: string, values: [number, string][], v: number) =>
    `<div class="d-amt" role="group" aria-label="${label}"><span>${label}</span>${values.map(([k, t]) => `<button data-${name}="${k}" class="${k === v ? 'on' : ''}" aria-pressed="${k === v}">${t}</button>`).join('')}</div>`;
  const status = (m: Market) =>
    trading(m)
      ? `${tr('Se compra y se vende: {0}', `<b data-clock="${m.closes}">${clockTo(m.closes)}</b>`)} · ${tr('se decide en {0}', `<b data-clock="${m.ends}">${clockTo(m.ends)}</b>`)}`
      : m.state === 'won'
        ? tr('Lo tenía {0}', `<b>${FACTIONS[m.holder].name}</b>`)
        : m.state === 'split'
          ? m.owner > 2
            ? tr('Nadie lo conquistó: cada acción pagó un tercio')
            : tr('Sin dueño seguro: cada acción pagó un tercio')
          : now() <= m.ends
            ? tr('Ya no se compra. Se decide en {0}', `<b data-clock="${m.ends}">${clockTo(m.ends)}</b>`)
            : tr('Llegó la hora');
  /** quién tiene el planeta, qué pasa si nadie hace nada y el botón para cambiarlo peleando */
  const fate = (own: number, slug: string, ends = 0) => {
    const text =
      own > 2
        ? tr(
            'Si sigue libre al acabar el reloj, nadie acierta y cada acción paga solo un tercio. Alguien tiene que conquistarlo.',
          )
        : own === me
          ? tr(
              'Es tu bando. Si nadie se lo quita antes de que acabe el reloj, cada acción de {0} paga 1 XLM.',
              FACTIONS[own].name,
            )
          : tr('Si nadie lo conquista antes de que acabe el reloj, gana {0}.', FACTIONS[own].name);
    return `<section class="mk-fate" style="--f:${FACTIONS[own]?.color ?? '#8b93ab'}"><div><h4>${own > 2 ? tr('Ahora el planeta está libre') : tr('Ahora lo tiene {0}', tint(own))}</h4><p>${text}</p>${ends && own !== me && ends - now() < BATTLE ? `<p class="w-error">${tr('Una batalla dura de 3 a 5 minutos: puede que ya no alcances.')}</p>` : ''}</div>
      ${ends && own !== me ? `<button class="u-cta" data-conquer="${esc(slug)}">${me < 0 ? tr('Conquistar el planeta') : tr('Conquistarlo para {0}', FACTIONS[me].name)}</button>` : ''}</section>`;
  };
  const said = () =>
    note
      ? `<p class="${good ? 'd-ok' : 'w-error'}" role="status">${esc(note)}${hash ? ` <a href="${txUrl(hash)}" target="_blank" rel="noopener">${tr('Ver en Stellar')}</a>` : ''}</p>`
      : '';
  const has = (m: Market) =>
    (!!m.mine && (m.mine.cash > 0 || m.mine.lp > 0 || m.mine.shares.some(n => n > 0))) || ordersOf(m, who()).length > 0;
  const claim = (m: Market) => {
    if (now() <= m.ends || !has(m)) return '';
    // si aún no se ha cerrado, la red decide al cobrar: aquí no se promete una cantidad
    const get = m.state === 'open' ? null : worthOf(m, settled(m), who());
    return get !== null && get < 0.005
      ? ''
      : `<button class="u-cta" data-claim="${m.id}" ${off()}>${spin(`c${m.id}`, get === null ? tr('Cerrar y cobrar') : tr('Cobrar {0}', xlm(get)))}</button>`;
  };
  /** los tres bandos con su probabilidad; al pulsar uno se abre su boleto */
  const sides = (m: Market) => {
    const p = m.state === 'open' ? odds(m.pool) : settled(m);
    return FACTIONS.map((f, i) => {
      const body = `<b>${f.name}</b><span>${pct(p[i])}</span><i style="width:${p[i] * 100}%"></i>`,
        on = open === m.id && side === i;
      return trading(m) || open === m.id
        ? `<button style="--f:${f.color}" data-side="${m.id}:${i}" aria-pressed="${on}" class="${on ? 'on' : ''}">${body}</button>`
        : `<div style="--f:${f.color}" class="${m.state === 'won' && m.holder === i ? 'won' : ''}">${body}</div>`;
    }).join('');
  };

  // ---- lista ----
  const row = (
    m: Market,
  ) => `<li><div class="f-head"><div><button class="f-name" data-open="${m.id}">${o.planet(m.planet)}</button><span>${status(m)}</span></div><p><small>${tr('Movido')}</small><b>${xlm(m.volume)}</b></p></div>
      <div class="f-sides">${sides(m)}</div>
      <div class="f-foot"><span>${has(m) ? tr('Tienes algo en este mercado') : tr('Lo abrió {0}', short(m.sponsor))}</span>${claim(m) || `<button class="u-btn" data-open="${m.id}">${trading(m) ? tr('Comprar o vender') : tr('Ver mercado')}</button>`}</div></li>`;
  /** los que ya acabaron y no te deben nada: una línea cada uno, con su fecha, para distinguir los del mismo planeta */
  const over = (m: Market) => now() > m.ends && !claim(m) && open !== m.id;
  const past = (m: Market) =>
    `<li><button data-open="${m.id}"><b>${o.planet(m.planet)}</b><span>${m.state === 'won' ? tr('Ganó {0}', FACTIONS[m.holder].name) : m.state === 'split' ? tr('Sin ganador') : tr('Sin cerrar')}</span><span>${new Date(m.ends * 1000).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}, ${new Date(m.ends * 1000).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}</span></button></li>`;
  const board = () => {
    if (!list)
      return `<p class="d-empty">${failed ? tr('No se pudieron leer los mercados') : tr('Leyendo los mercados en Stellar…')}</p>`;
    const live = list.filter(m => !over(m)),
      old = list.filter(over),
      best = old.filter(m => m.state === 'won').sort((a, b) => b.volume - a.volume)[0];
    return `${live.length ? `<ul class="f-list">${live.map(row).join('')}</ul>` : `<p class="mk-none">${tr('Ahora no hay ninguno abierto. Abre el primero con un planeta que quieras defender o atacar.')}</p>${best ? `<h4 class="mk-last">${tr('Así terminó el más movido')}</h4><ul class="f-list">${row(best)}</ul>` : ''}`}
      ${old.length ? `<details class="mk-old" ${oldOpen ? 'open' : ''}><summary>${tr('Mercados terminados: {0}', old.length)}</summary><ul>${old.map(past).join('')}</ul></details>` : ''}`;
  };
  const form = (
    slug: string,
  ) => `<section class="f-new"><h4>${tr('Nuevo mercado: {0}', o.planet(slug))}</h4>${fate(((i: number) => (i < 0 ? 3 : i))(FACTIONS.findIndex(f => f.id === o.owner(slug))), slug)}
      ${pick(
        'pool',
        tr('Liquidez'),
        POOLS.map(p => [p, xlm(p)]),
        pool,
      )}${pick('time', tr('Duración'), TIMES, seconds)}
      <p class="u-note">${tr('Se compra y se vende durante {0}. Después solo se pelea, hasta que acaba el reloj.', TRADED[seconds])}</p>
      <p class="u-note">${tr('Tu dinero permite que los demás compren y vendan desde el primer segundo. Ganas el 1 % de cada operación que pase por él, pero puedes perder una parte si el resultado sorprende.')}</p>
      <button class="u-cta" id="f-open" ${off()}>${spin('open', tr('Abrir con {0}', xlm(pool)))}</button></section>`;
  const index = () => `<h2 class="mk-title">${tr('Mercado de planetas')}</h2>
      <p class="u-lead">${tr('¿Qué bando tendrá el planeta cuando acabe el reloj?')}</p>
      <ol class="mk-steps"><li><b>${tr('Compra un bando')}</b><span>${tr('Cada acción paga 1 XLM si ese bando tiene el planeta al final.')}</span></li><li><b>${tr('Pelea por él')}</b><span>${tr('No hay batalla con horario: tú o cualquiera puede conquistarlo hasta el último segundo.')}</span></li><li><b>${tr('Cobra')}</b><span>${tr('Al acabar el reloj, el contrato mira quién lo tiene y paga.')}</span></li></ol>${said()}
      ${making && o.slug ? form(o.slug) : `<button class="u-btn" id="f-new">${tr('Abrir un mercado')}</button>`}
      ${board()}
      <p class="u-note">${tr('El dueño lo dice el contrato Galaxy, que comprueba cada victoria. Son monedas de prueba.')}</p>`;

  // ---- un mercado ----
  function bookOf(m: Market): string {
    const b = m.books[side],
      bids = levels(b.bids, who()).slice(0, 5),
      asks = levels(b.asks, who()).slice(0, 5),
      max = Math.max(1, ...bids.map(l => l.total), ...asks.map(l => l.total));
    const line = (l: (typeof bids)[number], kind: string) =>
      `<button class="${kind}" data-price="${l.price}" style="--w:${(l.total / max) * 100}%" title="${tr('Usar este precio')}"><b>${l.price} %</b><span>${num(l.shares)}${l.mine ? ` · ${tr('tuya')}` : ''}</span><span>${xlm((l.shares * l.price) / 100)}</span></button>`;
    return `<h4>${tr('Libro de órdenes: {0}', FACTIONS[side].name)}</h4><div class="mk-cols"><span>${tr('Precio')}</span><span>${tr('Acciones')}</span><span>${tr('Total')}</span></div>
      ${
        asks.length
          ? asks
              .reverse()
              .map(l => line(l, 'ask'))
              .join('')
          : `<p>${tr('Nadie vende con orden')}</p>`
      }
      <div class="mk-mid"><b>${m.supply > 0 ? pct(odds(m.pool)[side]) : '–'}</b><span>${tr('Precio del pozo automático (AMM)')}</span></div>
      ${bids.length ? bids.map(l => line(l, 'bid')).join('') : `<p>${tr('Nadie compra con orden')}</p>`}`;
  }
  function mineOf(m: Market): string {
    const p = odds(m.pool),
      worth = m.state === 'open' ? p : settled(m),
      orders = ordersOf(m, who()),
      rows: string[] = [];
    m.mine?.shares.forEach((n, i) => {
      if (n >= 0.005)
        rows.push(
          `<li><span><b style="color:${FACTIONS[i].color}">${FACTIONS[i].name}</b> ${tr('{0} acciones', num(n))}</span><span>${tr('Valen {0}', xlm(n * worth[i]))}</span>${trading(m) ? `<button class="u-btn" data-sell="${i}">${tr('Vender')}</button>` : ''}</li>`,
        );
    });
    for (const x of orders)
      rows.push(
        `<li><span>${x.buy ? tr('Orden de compra: {0}', `<b style="color:${FACTIONS[x.side].color}">${FACTIONS[x.side].name}</b>`) : tr('Orden de venta: {0}', `<b style="color:${FACTIONS[x.side].color}">${FACTIONS[x.side].name}</b>`)}</span><span>${tr('{0} acciones a {1} %', num(x.shares), x.price)}</span>${m.state === 'open' ? `<button class="u-btn" data-cancel="${x.side}:${x.id}" ${off()}>${spin(`x${x.id}`, tr('Quitar'))}</button>` : ''}</li>`,
      );
    if (m.mine && m.mine.cash >= 0.005)
      rows.push(
        `<li><span>${tr('Cobrado por tus órdenes')}</span><span>${xlm(m.mine.cash)}</span>${now() <= m.ends ? `<button class="u-btn" id="mk-cash" ${off()}>${spin('cash', tr('Retirar'))}</button>` : ''}</li>`,
      );
    if (m.mine && m.mine.lp > 0)
      rows.push(
        `<li><span>${tr('Tu liquidez')}</span><span>${tr('{0} del pozo', pct(m.mine.lp / m.supply))}</span>${m.state === 'open' ? `<button class="u-btn" id="mk-out" ${off()}>${spin('out', tr('Retirar'))}</button>` : ''}</li>`,
      );
    return rows.length ? `<h4>${tr('Lo tuyo')}</h4><ul>${rows.join('')}</ul>` : '';
  }
  function tapeOf(m: Market): string {
    const l = (trades.get(m.id) ?? []).slice(-5).reverse();
    return l.length
      ? `<h4>${tr('Últimas operaciones')}</h4><ul>${l.map(x => `<li><span>${x.who === who() ? tr('Tú') : short(x.who)}</span><span>${x.buy ? tr('compró {0}', num(x.shares)) : tr('vendió {0}', num(x.shares))} <b style="color:${FACTIONS[x.side].color}">${FACTIONS[x.side].name}</b></span><span>${xlm(x.cash)}</span><a href="${txUrl(x.hash)}" target="_blank" rel="noopener" aria-label="${tr('Ver en Stellar')}">↗</a></li>`).join('')}</ul>`
      : '';
  }
  const ticket =
    () => `<div class="ch-seg" role="group" aria-label="${tr('Operación')}"><button data-buy="1" aria-pressed="${buy}">${tr('Comprar')}</button><button data-buy="" aria-pressed="${!buy}">${tr('Vender')}</button></div>
      <div class="ch-seg" role="group" aria-label="${tr('Tipo de orden')}"><button data-limit="" aria-pressed="${!limit}">${tr('Ahora')}</button><button data-limit="1" aria-pressed="${limit}">${tr('A mi precio')}</button></div>
      <label>${buy ? tr('Cuánto pones') : tr('Cuántas acciones')}<span><input id="mk-amount" type="number" inputmode="decimal" min="0.1" step="any" value="${amount || ''}"><em>${buy ? 'XLM' : tr('acciones')}</em></span></label>
      <div class="mk-quick">${buy ? AMOUNTS.map(a => `<button data-amount="${a}">${a}</button>`).join('') : [25, 50, 100].map(a => `<button data-part="${a}">${a === 100 ? tr('Todo') : `${a} %`}</button>`).join('')}</div>
      ${limit ? `<label>${buy ? tr('Precio máximo') : tr('Precio mínimo')}<span><input id="mk-price" type="number" inputmode="numeric" min="1" max="99" step="1" value="${price || ''}"><em>%</em></span></label>` : ''}
      <div id="mk-quote" aria-live="polite"></div><button class="u-cta" id="mk-go" ${off()}></button>`;
  const detail = (
    m: Market,
  ) => `<button class="mk-back" id="mk-back">← ${tr('Todos los mercados')}</button><h2>${o.planet(m.planet)}</h2><p class="u-lead"><span id="mk-status">${status(m)}</span> · <span id="mk-vol"></span></p>${said()}
      <div id="mk-fate"></div><div class="f-sides" id="mk-sides"></div>
      <div class="mkt-grid"><div><div class="ch-plot mk-plot" id="mk-plot" tabindex="0" role="img"></div><div class="mk-mine" id="mk-mine"></div></div>
        ${trading(m) ? `<section class="mk-ticket" style="--f:${FACTIONS[side].color}"><h4>${tr('Acciones de {0}', FACTIONS[side].name)}</h4>${ticket()}</section>` : `<section class="mk-over">${claim(m)}${now() <= m.ends ? `<p>${tr('Ya no se compra ni se vende. Gana el bando que tenga el planeta cuando acabe el reloj.')}</p>` : ''}</section>`}
        <div class="mk-book" id="mk-book"></div><div class="mk-mine" id="mk-tape"></div></div>
      <div class="u-foot"><button class="u-btn" data-go="${esc(m.planet)}">${tr('Ir al planeta')}</button></div>
      <details class="mk-more"><summary>${tr('Cómo funciona y cómo aportar liquidez')}</summary>
        <p>${tr('El precio es la probabilidad: una acción al 23 % cuesta 0,23 XLM y paga 1 XLM si ese bando tiene el planeta a la hora. Si no era de nadie o no se puede demostrar, cada acción paga un tercio.')}</p>
        <p>${tr('¿Y si nadie más juega? Puedes acertar tú: compra tu bando y conquista el planeta. Lo que ganas lo ponen los demás compradores y quien aportó la liquidez. Si todo lo pusiste tú, solo recuperas lo tuyo menos la comisión.')}</p>
        <p>${tr('Cada compra o venta toma el mejor precio entre las órdenes de otros jugadores y un pozo automático (AMM) que siempre responde. Quien toma un precio paga 1 % al juego y otro 1 % a quien puso la liquidez si usa el pozo. Dejar una orden no cuesta nada.')}</p>
        ${trading(m) ? `<p>${tr('Si aportas al pozo cobras tu parte de ese 1 %. Puedes perder parte de lo que pones si el resultado sorprende.')}</p><div class="mk-quick">${POOLS.map(a => `<button data-provide="${a}" ${off()}>${spin(`p${a}`, tr('Aportar {0}', xlm(a)))}</button>`).join('')}</div>` : ''}</details>`;

  /** lo que viene de la red, sin tocar lo que se está escribiendo */
  function live() {
    const m = current();
    if (!m) return;
    $('#mk-fate')!.innerHTML = m.state === 'open' && now() <= m.ends ? fate(m.owner, m.planet, m.ends) : '';
    on('[data-conquer]', d => {
      if (!busy) o.onConquer(d.conquer!);
    });
    $('#mk-sides')!.innerHTML = sides(m);
    $('#mk-book')!.innerHTML = bookOf(m);
    $('#mk-mine')!.innerHTML = mineOf(m);
    $('#mk-tape')!.innerHTML = tapeOf(m);
    $('#mk-vol')!.textContent = tr('{0} movidos', xlm(m.volume));
    drawOdds($('#mk-plot')!, m, trades.get(m.id) ?? []);
    on('#mk-sides [data-side]', d => choose(d.side!));
    on('#mk-book [data-price]', d => {
      limit = true;
      price = Number(d.price);
      draw();
    });
    on('[data-sell]', d => {
      side = Number(d.sell);
      buy = false;
      amount = m.mine!.shares[side];
      draw();
    });
    on('[data-cancel]', d => {
      const [s, id] = d.cancel!.split(':').map(Number);
      void run(`x${id}`, async () => ({
        hash: await (await chain).cancel(m.id, s, id),
        text: tr('Orden retirada. Lo apartado volvió a ti.'),
      }));
    });
    on(
      '#mk-cash',
      () =>
        void run('cash', async () => {
          const r = await (await chain).payOut('collect', m.id);
          return { hash: r.hash, text: tr('Cobraste {0}', xlm(r.amount)) };
        }),
    );
    on(
      '#mk-out',
      () =>
        void run('out', async () => ({
          hash: await (await chain).withdraw(m.id, m.mine!.lp),
          text: tr('Liquidez retirada. Lo que no eran juegos completos quedó como acciones.'),
        })),
    );
  }
  /** pide al contrato el resultado exacto de lo que está escrito */
  async function ask() {
    const m = current(),
      turn = ++asked,
      box = $('#mk-quote'),
      go = $('#mk-go') as HTMLButtonElement | null;
    if (!m || !box || !go) return;
    const f = FACTIONS[side].name,
      most = m.mine?.shares[side] ?? 0;
    const say = (html: string, label: string, ok: boolean) => {
      box.innerHTML = html;
      go.innerHTML = busy === 'go' ? spin('go', '') : label;
      go.disabled = !ok || !!busy;
    };
    const verb = buy ? tr('Comprar {0}', f) : tr('Vender {0}', f);
    if (!buy && most < 0.1) return say(`<p>${tr('No tienes acciones de {0} para vender.', f)}</p>`, verb, false);
    if (!(amount >= 0.1) || (limit && !(price >= 1 && price <= 99)))
      return say(
        `<p>${limit && amount >= 0.1 ? tr('Escribe un precio de 1 a 99 %.') : tr('Escribe una cantidad desde 0,1.')}</p>`,
        verb,
        false,
      );
    if (!buy && amount > most + 1e-7) return say(`<p>${tr('Solo tienes {0} acciones.', num(most))}</p>`, verb, false);
    if (limit) {
      const n = buy ? (amount / price) * 100 : amount;
      return say(
        `<dl><div><dt>${buy ? tr('Acciones si se completa') : tr('Recibes si se completa')}</dt><dd>${buy ? num(n) : xlm((n * price) / 100)}</dd></div></dl><p>${tr('Lo que se pueda se cruza ya; el resto espera en el libro y lo puedes quitar cuando quieras.')}</p>`,
        tr('Dejar orden al {0} %', price),
        n >= 1,
      );
    }
    if (!quote) say(`<p>${tr('Calculando…')}</p>`, verb, false);
    await new Promise(ok => setTimeout(ok, 250));
    if (turn !== asked) return;
    try {
      quote = await (await chain).quote(m.id, side, buy, amount, buy ? 99 : 1);
      trouble = quote.shares > 0 ? '' : tr('Ahora nadie opera a ningún precio. Deja una orden a tu precio.');
    } catch (e) {
      quote = null;
      trouble = e instanceof Error ? e.message : tr('No se pudo completar');
    }
    if (turn !== asked || !alive) return;
    if (!quote || trouble) return say(`<p>${esc(trouble)}</p>`, verb, false);
    const q = quote,
      each = q.cash / q.shares;
    say(
      `<dl><div><dt>${buy ? tr('Recibes') : tr('Vendes')}</dt><dd>${tr('{0} acciones', num(q.shares))}</dd></div><div><dt>${tr('Precio medio, con comisión')}</dt><dd>${pct(each)}</dd></div>
      ${buy ? `<div class="big"><dt>${tr('Si {0} lo tiene, cobras', f)}</dt><dd>${xlm(q.shares)}</dd></div>` : `<div class="big"><dt>${tr('Recibes')}</dt><dd>${xlm(q.cash)}</dd></div>`}</dl>
      ${buy ? (q.cash < amount - 0.05 ? `<p>${tr('El mercado solo alcanza para {0}.', xlm(q.cash))}</p>` : me >= 0 && side !== me && side !== m.owner ? `<p>${tr('Ojo: si lo conquistas tú, gana {0}. {1} solo acierta si lo conquista alguien de su bando.', FACTIONS[me].name, f)}</p>` : each > odds(m.pool)[side] * 1.25 ? `<p>${tr('Es mucho para este mercado: tu propia compra sube el precio.')}</p>` : '') : ''}`,
      buy ? tr('Comprar por {0}', xlm(q.cash)) : tr('Vender por {0}', xlm(q.cash)),
      true,
    );
  }
  function choose(id: string) {
    const [m, s] = id.split(':').map(Number),
      fresh = open !== m;
    open = m;
    side = s;
    quote = null;
    note = '';
    if (fresh) {
      buy = true;
      limit = false;
      amount = 10;
      price = 0;
    } else if (!buy) amount = current()?.mine?.shares[side] ?? 0;
    draw();
    if (fresh) {
      root.closest('.u-card')?.scrollTo(0, 0);
      void load();
    }
  }

  function draw() {
    const m = current();
    root.classList.toggle('wide', !!m);
    root.innerHTML = m ? detail(m) : index();
    on(
      '[data-claim]',
      d =>
        void run(`c${d.claim}`, async () => {
          const r = await (await chain).payOut('claim', Number(d.claim));
          return {
            hash: r.hash,
            text: r.amount ? tr('Cobraste {0}', xlm(r.amount)) : tr('Mercado cerrado: esta vez no acertaste.'),
          };
        }),
    );
    on('[data-go]', d => o.onPlanet(d.go));
    if (!m) {
      on('#f-new', () => {
        if (o.slug) {
          making = true;
          draw();
        } else o.onPlanet();
      });
      on(
        '#f-open',
        () =>
          void run('open', async () => {
            const h = await (await chain).openMarket(o.slug!, pool, seconds);
            making = false;
            return { text: tr('Mercado abierto. Ya se puede comprar y vender.'), hash: h };
          }),
      );
      on('[data-pool]', d => {
        pool = Number(d.pool);
        draw();
      });
      on('[data-time]', d => {
        seconds = Number(d.time);
        draw();
      });
      root.querySelector('.mk-old')?.addEventListener('toggle', e => {
        oldOpen = (e.currentTarget as HTMLDetailsElement).open;
      });
      on('[data-open]', d => {
        const x = list!.find(k => k.id === Number(d.open))!,
          best = odds(x.pool),
          top = Math.max(...best);
        choose(`${x.id}:${me >= 0 && best[me] > top - 0.01 ? me : best.indexOf(top)}`);
      });
      on('[data-side]', d => choose(d.side!));
      return;
    }
    live();
    on('#mk-back', () => {
      open = 0;
      note = '';
      draw();
    });
    on(
      '[data-provide]',
      d =>
        void run(`p${d.provide}`, async () => ({
          hash: await (await chain).provide(m.id, Number(d.provide)),
          text: tr('Aportaste {0} al pozo', xlm(Number(d.provide))),
        })),
    );
    if (!$('.mk-ticket')) return;
    const redo = () => {
      quote = null;
      draw();
    };
    on('[data-buy]', d => {
      buy = !!d.buy;
      amount = buy ? 10 : (m.mine?.shares[side] ?? 0);
      redo();
    });
    on('[data-limit]', d => {
      limit = !!d.limit;
      if (limit && !price) price = Math.max(1, Math.min(99, Math.round(odds(m.pool)[side] * 100) + (buy ? -2 : 2)));
      redo();
    });
    on('[data-amount]', d => {
      amount = Number(d.amount);
      redo();
    });
    on('[data-part]', d => {
      amount = ((current()?.mine?.shares[side] ?? 0) * Number(d.part)) / 100;
      redo();
    });
    const typed = (id: string, put: (v: number) => void) =>
      $(id)?.addEventListener('input', e => {
        put(Number((e.target as HTMLInputElement).value));
        void ask();
      });
    typed('#mk-amount', v => {
      amount = v;
    });
    typed('#mk-price', v => {
      price = Math.round(v);
    });
    on('#mk-go', () => {
      const f = FACTIONS[side].name,
        q = quote,
        s = side,
        b = buy,
        n = amount,
        at = price;
      if (limit)
        void run('go', async () => {
          const r = await (await chain).trade(m.id, s, b, n, at, 0, true);
          return {
            hash: r.hash,
            text: r.order
              ? r.shares
                ? tr('Una parte se cruzó ya ({0} acciones) y el resto espera al {1} %', num(r.shares), at)
                : tr('Orden puesta en el libro al {0} %', at)
              : tr('Orden completada: {0} acciones de {1}', num(r.shares), f),
          };
        });
      else if (q)
        void run('go', async () => {
          const r = await (await chain).trade(m.id, s, b, n, b ? 99 : 1, (b ? q.shares : q.cash) * SLIP, false);
          return {
            hash: r.hash,
            text: b
              ? tr('Compraste {0} acciones de {1} por {2}', num(r.shares), f, xlm(r.cash))
              : tr('Vendiste {0} acciones de {1} por {2}', num(r.shares), f, xlm(r.cash)),
          };
        });
    });
    void ask();
  }
  draw();
  void load();
  const poll = setInterval(() => {
    if (!document.hidden && !busy) void load();
  }, 10_000);
  // el reloj avanza sin volver a dibujar; al llegar a cero cambia lo que se puede hacer
  const tick = setInterval(
    () =>
      root.querySelectorAll<HTMLElement>('[data-clock]').forEach(b => {
        const at = Number(b.dataset.clock);
        b.textContent = clockTo(at);
        if (at < now() && !busy) {
          b.removeAttribute('data-clock');
          draw();
        }
      }),
    1000,
  );
  return () => {
    alive = false;
    clearInterval(poll);
    clearInterval(tick);
  };
}

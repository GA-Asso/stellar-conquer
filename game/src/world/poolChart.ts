// Gráfica de un mercado: su precio o los XLM que guarda, con los movimientos reales de los últimos 7 días. Entre un cambio y
// el siguiente el precio no se mueve, así que la línea va en escalones: no se inventa nada en medio.
import { LOCALE, tr } from '../i18n';
import type { Move } from '../chain/history';
import { PEG } from '../chain/anchor';
import { fmt, type Asset } from './economy';

const DAY = 86_400_000,
  H = 190,
  TOP = 12,
  LOW = 24,
  EXPERT = 'https://stellar.expert/explorer/testnet';
export type ChartKind = 'price' | 'depth';
export interface ChartView {
  kind: ChartKind;
  days: 1 | 7;
}

/** lo que se dibuja en un plazo: empieza con el valor que ya tenía el mercado al abrirse la ventana y llega hasta ahora */
export function windowOf(all: Move[], kind: ChartKind, days: number, now: number): { t: number; v: number }[] {
  const from = now - days * DAY,
    before = all.filter(m => m.t < from).at(-1),
    inside = all.filter(m => m.t >= from && m.t <= now);
  const points = inside.map(m => ({ t: m.t, v: m[kind] }));
  if (before) points.unshift({ t: from, v: before[kind] });
  if (points.length) points.push({ t: now, v: points.at(-1)!.v });
  return points;
}
/** marcas redondas para el eje */
export function ticksOf(lo: number, hi: number): number[] {
  const half = (hi - lo) / 2,
    p = 10 ** Math.floor(Math.log10(half)),
    step = [5, 2.5, 2, 1].map(k => k * p).find(s => s <= half * (1 + 1e-9))!;
  return Array.from(
    { length: Math.floor(hi / step + 1e-9) - Math.ceil(lo / step - 1e-9) + 1 },
    (_, i) => (Math.ceil(lo / step - 1e-9) + i) * step,
  );
}
const num = (v: number, step: number) =>
  v >= 1e5
    ? v.toLocaleString(LOCALE, { notation: 'compact', maximumFractionDigits: 2 })
    : v.toLocaleString(LOCALE, { maximumFractionDigits: Math.max(0, Math.min(6, 1 - Math.floor(Math.log10(step)))) });
const ago = (t: number) => {
  const m = Math.max(1, Math.round((Date.now() - t) / 60_000));
  return new Intl.RelativeTimeFormat(LOCALE, { style: 'short' }).format(
    ...((m < 60 ? [-m, 'minute'] : m < 1440 ? [-Math.round(m / 60), 'hour'] : [-Math.round(m / 1440), 'day']) as [
      number,
      Intl.RelativeTimeFormatUnit,
    ]),
  );
};
/** cuánto cambió el precio en el plazo, de 0 a 1 */
export const changeIn = (p: { v: number }[]) => (p.length > 1 && p[0].v ? p.at(-1)!.v / p[0].v - 1 : 0);
/** «+1,2 %»; lo que se redondea a cero va sin signo */
export const percent = (c: number) => {
  const n = Math.round(c * 1000) / 10 || 0;
  return `${n > 0 ? '+' : ''}${n.toLocaleString(LOCALE)} %`;
};

export function drawChart(root: HTMLElement, a: Asset, all: Move[], view: ChartView, change: (v: ChartView) => void) {
  const now = Date.now(),
    pts = windowOf(all, view.kind, view.days, now),
    from = now - view.days * DAY;
  const seg = <K extends keyof ChartView>(key: K, label: string, list: [ChartView[K], string][]) =>
    `<div class="ch-seg" role="group" aria-label="${label}">${list.map(([id, t]) => `<button data-${key}="${id}" aria-pressed="${view[key] === id}">${t}</button>`).join('')}</div>`;
  const recent = all.filter(m => m.t >= from),
    moved = recent.reduce((s, m) => s + m.volume, 0),
    swaps = recent.filter(m => m.volume > 0),
    last = swaps.slice(-4).reverse();
  root.innerHTML = `<div class="ch-bar">${seg('kind', tr('Qué ver'), [
    ['price', tr('Precio')],
    ['depth', tr('Reserva')],
  ])}${seg('days', tr('Plazo'), [
    [1, tr('24 h')],
    [7, tr('7 días')],
  ])}</div>
    <p class="ch-what">${view.kind === 'price' ? tr('XLM por cada {0}', a) : tr('XLM guardados en este mercado')}</p>
    ${pts.length ? `<div class="ch-plot" tabindex="0" role="img"></div>` : `<p class="u-note">${tr('Sin movimientos en este plazo.')}</p>`}
    <p class="ch-sum">${tr('{0} cambios · {1} XLM movidos', swaps.length, fmt(moved))}</p>
    ${last.length ? `<table class="ch-last"><caption>${tr('Últimos cambios')}</caption><tbody>${last.map(m => `<tr><td>${ago(m.t)}</td><td>${fmt(m.volume)} XLM</td><td>${tr('a {0}', fmt(m.price))}</td><td><a href="${EXPERT}/tx/${m.hash}" target="_blank" rel="noopener" aria-label="${tr('Ver en Stellar')}" title="${tr('Ver en Stellar')}">↗</a></td></tr>`).join('')}</tbody></table>` : ''}`;
  root
    .querySelectorAll<HTMLElement>('[data-kind]')
    .forEach(b => b.addEventListener('click', () => change({ ...view, kind: b.dataset.kind as ChartKind })));
  root
    .querySelectorAll<HTMLElement>('[data-days]')
    .forEach(b => b.addEventListener('click', () => change({ ...view, days: Number(b.dataset.days) as 1 | 7 })));
  const plot = root.querySelector<HTMLElement>('.ch-plot');
  if (!plot) return;

  const W = Math.max(240, plot.clientWidth),
    peg = view.kind === 'price' ? PEG[a] : undefined,
    vs = pts.map(p => p.v);
  let lo = Math.min(...vs, peg ?? Infinity),
    hi = Math.max(...vs, peg ?? -Infinity);
  // un mercado quieto no debe parecer una montaña rusa: la ventana mide al menos el 4 % del valor
  const room = Math.max((hi - lo) * 0.12, hi * 0.02);
  lo = Math.max(0, lo - room);
  hi += room;
  const marks = ticksOf(lo, hi),
    step = marks.length > 1 ? marks[1] - marks[0] : hi,
    names = marks.map(v => num(v, step)),
    L = Math.max(...names.map(n => n.length)) * 7.4 + 12,
    R = 8;
  const x = (t: number) => L + ((t - from) / (now - from)) * (W - L - R),
    y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (H - TOP - LOW),
    base = H - LOW;
  const line = pts
    .map((p, i) => `${i ? `H${x(p.t).toFixed(1)}V` : `M${x(p.t).toFixed(1)} `}${y(p.v).toFixed(1)}`)
    .join('');
  const when = (t: number) =>
    new Date(t).toLocaleString(
      LOCALE,
      view.days === 1 ? { hour: 'numeric', minute: '2-digit' } : { day: 'numeric', month: 'short' },
    );
  const dates = [0, 1, 2, 3].map(i => from + ((now - from) * i) / 3),
    c = changeIn(pts);
  plot.setAttribute('aria-label', `${a} / XLM. ${num(vs.at(-1)!, step / 10)}, ${percent(c)}`);
  plot.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    ${marks.map((v, i) => `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${names[i]}</text>`).join('')}
    ${dates.map((t, i) => `<text x="${x(t)}" y="${H - 5}" text-anchor="${i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}">${i === 3 ? tr('ahora') : when(t)}</text>`).join('')}
    <path class="ch-area" d="${line}V${base}H${x(pts[0].t).toFixed(1)}Z"/>
    ${peg ? `<line class="ch-peg" x1="${L}" x2="${W - R}" y1="${y(peg)}" y2="${y(peg)}"/>` : ''}
    <path class="ch-line" d="${line}"/>
    <g class="ch-at" visibility="hidden"><line y1="${TOP}" y2="${base}"/><circle r="5"/></g></svg><output class="ch-tip" hidden></output>`;
  if (peg)
    root
      .querySelector('.ch-what')!
      .insertAdjacentHTML(
        'beforeend',
        ` <span class="ch-key"><i></i>${tr('valor que cuida el contrato: {0}', fmt(peg))}</span>`,
      );

  const at = plot.querySelector<SVGGElement>('.ch-at')!,
    tip = plot.querySelector<HTMLElement>('.ch-tip')!;
  let now_ = pts.length - 1;
  const show = (i: number) => {
    now_ = Math.max(0, Math.min(pts.length - 1, i));
    const p = pts[now_],
      px = x(p.t);
    at.setAttribute('visibility', 'visible');
    at.setAttribute('transform', `translate(${px} 0)`);
    at.querySelector('circle')!.setAttribute('cy', String(y(p.v)));
    tip.hidden = false;
    tip.innerHTML = `<b>${num(p.v, step / 10)} XLM</b><span>${new Date(p.t).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>`;
    tip.style.left = `${Math.max(0, Math.min(W - tip.offsetWidth, px - tip.offsetWidth / 2))}px`;
    tip.style.top = `${y(p.v) > TOP + 70 ? y(p.v) - 62 : y(p.v) + 14}px`;
  };
  const hide = () => {
    at.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  };
  // el valor vigente en ese instante es el del último movimiento anterior al cursor
  const seek = (e: PointerEvent) => {
    const t = from + ((e.clientX - plot.getBoundingClientRect().left - L) / (W - L - R)) * (now - from);
    show(pts.filter(p => p.t <= t).length - 1);
  };
  plot.addEventListener('pointermove', seek);
  plot.addEventListener('pointerdown', seek);
  plot.addEventListener('pointerleave', hide);
  plot.addEventListener('blur', hide);
  plot.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    e.stopPropagation();
    show(now_ + (e.key === 'ArrowLeft' ? -1 : 1));
  });
}

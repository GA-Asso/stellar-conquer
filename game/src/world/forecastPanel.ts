// Mercado de planetas: qué bando controlará un planeta a cierta hora. Quien acierta cobra el premio y lo del resto.
import { esc } from '../ui/esc';
import type { Forecast } from '../chain/forecast';
import { loadWallet, short } from '../chain/session';
import { LOCALE, tr } from '../i18n';
import { FACTIONS } from './factions';
import { forecastPayout } from './payout';

export interface ForecastPanelOptions {
  planet(slug: string): string;
  /** planeta para el que se abre el formulario; sin él solo se ve la lista */
  slug?: string;
  onWallet(): void;
  /** vuela al planeta, para pelear por él o para abrirle un mercado */
  onPlanet(slug?: string): void;
}
const num = (n: number) => n.toLocaleString(LOCALE, { maximumFractionDigits: 2 });
const xlm = (n: number) => `${num(n)} XLM`;
const AMOUNTS = [5, 10, 25], PRIZES = [10, 25, 100];
const TIMES: [number, string][] = [[600, tr('10 min')], [3600, tr('1 hora')], [43_200, tr('12 horas')]];
const txUrl = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const clockTo = (at: number, now = Date.now() / 1000) => {
  const s = Math.max(0, Math.ceil(at - now)), h = Math.floor(s / 3600), two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};

/** devuelve la función que la apaga */
export function forecastPanel(root: HTMLElement, o: ForecastPanelOptions): () => void {
  const chain = import('../chain/forecast');
  chain.catch(() => { /* se avisa al leer */ });
  let list: Forecast[] | null = null, failed = false, busy = '', note = '', hash = '', good = false, amount = 5, prize = 10, seconds = 600, making = !!o.slug, alive = true;
  const now = () => Date.now() / 1000;

  const load = async () => {
    try { list = await (await chain).readForecasts(); failed = false; } catch (e) { console.warn('Forecast:', e); failed = true; }
    if (alive) draw();
  };
  const run = async (id: string, f: () => Promise<{ text: string; hash: string }>) => {
    if (busy) return;
    if (!loadWallet()?.funded) { o.onWallet(); return; }
    busy = id; note = hash = ''; draw();
    try { const r = await f(); note = r.text; hash = r.hash; good = true; } catch (e) { note = e instanceof Error ? e.message : tr('No se pudo completar'); good = false; }
    busy = '';
    await load();
  };
  const spin = (id: string, label: string) => busy === id ? '<em class="w-spin"></em>' : label;

  function sides(f: Forecast, betting: boolean): string {
    const total = f.pots.reduce((a, b) => a + b, 0);
    return FACTIONS.map((x, i) => {
      const id = `${f.id}:${i}`, add = (a: number[]) => a.map((v, j) => j === i ? v + amount : v);
      const best = forecastPayout(add(f.pots), f.prize, [0, 1, 2].map(j => j === i ? amount : 0), i);
      const body = `<b>${x.name}</b><span>${xlm(f.pots[i])}</span><i style="width:${total ? f.pots[i] / total * 100 : 0}%"></i>`;
      const won = f.state === 'paid' && f.holder === i;
      return betting
        ? `<button style="--f:${x.color}" data-bet="${id}" ${busy ? 'disabled' : ''}>${body}<small>${spin(id, `${num(amount)} → ${xlm(best)}`)}</small></button>`
        : `<div style="--f:${x.color}" class="${won ? 'won' : ''}">${body}<small>${won ? tr('Acertó') : ''}</small></div>`;
    }).join('');
  }

  function row(f: Forecast): string {
    const t = now(), betting = f.state === 'open' && t < f.closes, over = f.state !== 'open' || t > f.ends, holder = FACTIONS[f.holder];
    const status = betting ? tr('Apuestas abiertas: {0}', `<b data-clock="${f.closes}">${clockTo(f.closes)}</b>`)
      : !over ? tr('Se pelea por él: {0}', `<b data-clock="${f.ends}">${clockTo(f.ends)}</b>`)
      : f.state === 'paid' ? tr('Lo tenía {0}', `<b>${holder?.name}</b>`) : f.state === 'refunded' ? tr('Se devolvió todo') : tr('Llegó la hora');
    const put = f.mine?.map((n, i) => n ? `${xlm(n)} · ${FACTIONS[i].name}` : '').filter(Boolean).join(', ');
    // si aún no se ha cerrado, la red decide al cobrar: aquí no se promete una cantidad
    const get = f.state === 'open' ? null : (f.mine ? forecastPayout(f.pots, f.prize, f.mine, f.state === 'paid' ? f.holder : -1) : 0) + (f.state === 'refunded' && f.prizeBack ? f.prize : 0);
    const owed = over && (get === null ? !!f.mine || f.prizeBack : get > 0);
    return `<li class="${over ? '' : 'open'}">
      <div class="f-head"><div><button class="f-name" data-go="${esc(f.planet)}">${o.planet(f.planet)}</button><span>${status}</span></div><p><small>${tr('Premio')}</small><b>${xlm(f.prize)}</b></p></div>
      <div class="f-sides">${sides(f, betting)}</div>
      <div class="f-foot"><span>${put ? tr('Pusiste {0}', put) : tr('Premio de {0}', short(f.sponsor))}</span>${owed ? `<button class="u-cta" data-claim="${f.id}" ${busy ? 'disabled' : ''}>${spin(`c${f.id}`, get === null ? tr('Cerrar y cobrar') : tr('Cobrar {0}', xlm(get)))}</button>` : over ? '' : `<button class="u-btn" data-go="${esc(f.planet)}">${tr('Ir al planeta')}</button>`}</div></li>`;
  }

  const pick = (name: string, label: string, values: [number, string][], on: number) => `<div class="d-amt" role="group" aria-label="${label}"><span>${label}</span>${values.map(([v, t]) => `<button data-${name}="${v}" class="${v === on ? 'on' : ''}" aria-pressed="${v === on}">${t}</button>`).join('')}</div>`;

  function form(slug: string): string {
    return `<section class="f-new"><h4>${tr('Nuevo mercado: {0}', o.planet(slug))}</h4>
      ${pick('prize', tr('Premio'), PRIZES.map(p => [p, xlm(p)]), prize)}${pick('time', tr('Duración'), TIMES, seconds)}
      <p class="u-note">${tr('Pones el premio de tu wallet. Si nadie acierta, vuelve a ti. Se apuesta durante la primera mitad del tiempo.')}</p>
      <button class="u-cta" id="f-open" ${busy ? 'disabled' : ''}>${spin('open', tr('Poner {0} de premio', xlm(prize)))}</button></section>`;
  }

  function draw() {
    root.innerHTML = `<h2>${tr('Mercado de planetas')}</h2>
      <p class="u-lead">${tr('¿Qué bando tendrá el planeta cuando llegue la hora? Apuesta y después ve a pelear por él.')}</p>
      ${note ? `<p class="${good ? 'd-ok' : 'w-error'}" role="status">${esc(note)}${hash ? ` <a href="${txUrl(hash)}" target="_blank" rel="noopener">${tr('Ver en Stellar')}</a>` : ''}</p>` : ''}
      ${making && o.slug ? form(o.slug) : `<button class="u-btn" id="f-new">${tr('Abrir un mercado')}</button>`}
      ${list?.length ? `${list.some(f => f.state === 'open' && now() < f.closes) ? pick('amt', tr('Cuánto apostar'), AMOUNTS.map(a => [a, num(a)]), amount) : ''}<ul class="f-list">${list.map(row).join('')}</ul>` : `<p class="d-empty">${failed ? tr('No se pudieron leer los mercados') : list ? tr('Todavía no hay mercados. Abre el primero con un planeta que quieras defender o atacar.') : tr('Leyendo los mercados en Stellar…')}</p>`}
      <p class="u-note">${tr('El dueño lo dice el contrato Galaxy, que repite cada batalla. Quien acierta se reparte el premio y lo que puso el resto, menos un 2 % de esa parte. Si nadie acierta o no se puede demostrar quién lo tenía, se devuelve todo. Son monedas de prueba.')}</p>`;
    const on = (sel: string, f: (d: DOMStringMap) => void) => root.querySelectorAll<HTMLElement>(sel).forEach(b => b.addEventListener('click', () => f(b.dataset)));
    on('#f-new', () => { if (o.slug) { making = true; draw(); } else o.onPlanet(); });
    on('#f-open', () => void run('open', async () => { const h = await (await chain).openForecast(o.slug!, prize, seconds); making = false; return { text: tr('Mercado abierto. Ya se puede apostar.'), hash: h }; }));
    on('[data-prize]', d => { prize = Number(d.prize); draw(); });
    on('[data-time]', d => { seconds = Number(d.time); draw(); });
    on('[data-amt]', d => { amount = Number(d.amt); draw(); });
    on('[data-go]', d => o.onPlanet(d.go));
    on('[data-bet]', d => {
      const [id, side] = d.bet!.split(':').map(Number);
      void run(d.bet!, async () => ({ hash: await (await chain).betOn(id, side, amount), text: tr('Apuesta registrada en Stellar: {0}', `${xlm(amount)} · ${FACTIONS[side].name}`) }));
    });
    on('[data-claim]', d => void run(`c${d.claim}`, async () => { const r = await (await chain).collect(Number(d.claim)); return { hash: r.hash, text: r.amount ? tr('Cobraste {0}', xlm(r.amount)) : tr('Mercado cerrado: esta vez no acertaste.') }; }));
  }
  draw(); void load();
  const poll = setInterval(() => { if (!document.hidden && !busy) void load(); }, 10_000);
  // el reloj avanza sin volver a dibujar; al llegar a cero cambia lo que se puede hacer
  const tick = setInterval(() => root.querySelectorAll<HTMLElement>('[data-clock]').forEach(b => { const at = Number(b.dataset.clock); b.textContent = clockTo(at); if (at < now() && !busy) { b.removeAttribute('data-clock'); draw(); } }), 1000);
  return () => { alive = false; clearInterval(poll); clearInterval(tick); };
}

// Duelos en vivo: batallas en las que el piloto apostó por sí mismo. Se actualiza sola mientras está abierta.
import { esc } from '../ui/esc';
import type { Coin, Duel } from '../chain/duel';
import { loadWallet, short } from '../chain/session';
import { LOCALE, tr } from '../i18n';
import { FACTIONS } from './factions';
import { payout } from './payout';

export interface DuelPanelOptions {
  planet(slug: string): string;
  onWallet(): void;
  /** elegir un planeta para apostar por uno mismo */ onBet(): void;
}
const num = (n: number) => n.toLocaleString(LOCALE, { maximumFractionDigits: 2 });
const money = (n: number, coin: Coin) => `${num(n)} ${coin}`;
const AMOUNTS = [5, 10, 25];

/** devuelve la función que la apaga */
export function duelPanel(root: HTMLElement, o: DuelPanelOptions): () => void {
  const chain = import('../chain/duel');
  let list: Duel[] | null = null,
    failed = false,
    busy = '',
    note = '',
    good = false,
    amount = 5,
    alive = true;
  const key = (d: Duel) => d.coin + d.pilot + d.id;
  const left = (d: Duel) => Math.max(0, Math.ceil(d.opened + 90 - Date.now() / 1000));

  const read = async () => {
    try {
      list = (await (await chain).readDuels()).sort(
        (a, b) => Number(b.result === 'open') - Number(a.result === 'open'),
      );
      failed = false;
    } catch {
      failed = true;
    }
    if (alive) draw();
  };
  const run = async (id: string, f: () => Promise<string>) => {
    if (busy) return;
    if (!loadWallet()?.funded) {
      o.onWallet();
      return;
    }
    busy = id;
    note = '';
    draw();
    try {
      note = await f();
      good = true;
    } catch (e) {
      note = e instanceof Error ? esc(e.message) : tr('No se pudo completar');
      good = false;
    }
    busy = '';
    await read();
  };

  function row(d: Duel): string {
    const xlm = (n: number) => money(n, d.coin),
      f = FACTIONS[d.faction],
      own = d.pilot === loadWallet()?.id,
      open = d.result === 'open',
      s = left(d),
      id = key(d),
      yes = d.stake + d.backed,
      no = d.against;
    const status = open
      ? s
        ? tr('Cierra en {0} s', s)
        : tr('En juego')
      : d.result === 'won'
        ? tr('Ganó')
        : tr('Perdió');
    let action = '';
    if (open && s && !own) {
      const b = (win: boolean) => {
        const room = d.stake - (win ? d.backed : d.against),
          a = Math.min(amount, room);
        return `<button class="d-bet ${win ? 'yes' : 'no'}" data-bet="${id}" data-win="${win ? 1 : ''}" ${busy || a < 1 ? 'disabled' : ''}><b>${win ? tr('Gana') : tr('Pierde')}</b><small>${a < 1 ? tr('lleno') : `${num(a)} → ${xlm(payout(win ? { ...d, backed: d.backed + a } : { ...d, against: d.against + a }, win ? { win: a, lose: 0 } : { win: 0, lose: a }, win))}`}</small></button>`;
      };
      action = `<div class="d-bets">${b(true)}${b(false)}</div>`;
    } else if (!open && d.mine) {
      const get = payout(d, d.mine, d.result === 'won');
      action =
        get > 0
          ? `<button class="u-cta" data-claim="${id}" ${busy ? 'disabled' : ''}>${busy === id ? '<em class="w-spin"></em>' : tr('Cobrar {0}', xlm(get))}</button>`
          : '';
    }
    const mine = d.mine
      ? `<small class="d-mine">${own ? tr('Es tu batalla: pusiste {0}', xlm(d.stake)) : tr('Tienes {0}', [d.mine.win && `${xlm(d.mine.win)} · ${tr('Gana')}`, d.mine.lose && `${xlm(d.mine.lose)} · ${tr('Pierde')}`].filter(Boolean).join(', '))}</small>`
      : '';
    return `<li class="${open ? 'open' : ''}" style="--f:${f?.color ?? '#8b93ab'}">
      <div class="d-who"><strong>${o.planet(d.planet)}</strong><span><a href="https://stellar.expert/explorer/testnet/contract/${d.pilot}" target="_blank" rel="noopener">${short(d.pilot)}</a> · ${f?.name ?? ''}</span>${mine}</div>
      <div class="d-pot"><em class="${d.result}">${status}</em><i style="--y:${(yes / (yes + no)) * 100}%"></i><span><b>${xlm(yes)}</b><b>${xlm(no)}</b></span></div>
      <div class="d-act">${action}</div></li>`;
  }

  function draw() {
    root.innerHTML = `<h2 class="mk-title">${tr('Duelos en vivo')}</h2>
      <p class="u-lead">${tr('Apuesta con monedas de prueba en las batallas cortas. Es opcional: para jugar no hace falta.')}</p>
      <ol class="d-how"><li><b>${tr('Apuesta por ti')}</b>${tr('Elige un planeta, decide cuántos XLM o USDC pones y ataca.')}</li><li><b>${tr('O por otro piloto')}</b>${tr('Durante 90 segundos puedes decir si gana o pierde.')}</li><li><b>${tr('Cobra')}</b>${tr('Al terminar la batalla, el contrato reparte lo que puso el lado perdedor.')}</li></ol>
      <button class="u-cta" id="d-self">${tr('Elegir un planeta y apostar por mí')}</button>
      <div class="d-amt" role="group" aria-label="${tr('Cuánto apostar')}"><span>${tr('Cuánto apostar')}</span>${AMOUNTS.map(a => `<button data-amt="${a}" class="${a === amount ? 'on' : ''}" aria-pressed="${a === amount}">${num(a)}</button>`).join('')}</div>
      ${note ? `<p class="${good ? 'd-ok' : 'w-error'}" role="status">${note}</p>` : ''}
      ${list?.length ? `<ul class="d-list">${list.map(row).join('')}</ul>` : `<p class="d-empty">${failed ? tr('No se pudieron leer los duelos') : list ? tr('Todavía no hay duelos. Abre el primero: elige un planeta y apuesta por ti.') : tr('Leyendo los duelos en Stellar…')}</p>`}
      <p class="u-note">${tr('El resultado lo decide el contrato Galaxy al comprobar quién ganó. El dinero sale siempre de los jugadores: quien acierta se reparte lo que puso el lado perdedor, menos un 2 % que va a la tesorería del juego. Si nadie va en contra, se devuelve todo. Un piloto puede perder a propósito: por eso cada lado acepta como máximo lo que él puso.')}</p>`;
    root.querySelector('#d-self')!.addEventListener('click', () => o.onBet());
    const find = (id?: string) => list?.find(d => key(d) === id);
    root.querySelectorAll<HTMLElement>('[data-amt]').forEach(b =>
      b.addEventListener('click', () => {
        amount = Number(b.dataset.amt);
        draw();
      }),
    );
    root.querySelectorAll<HTMLElement>('[data-bet]').forEach(b =>
      b.addEventListener('click', () => {
        const d = find(b.dataset.bet),
          win = !!b.dataset.win;
        if (!d) return;
        const a = Math.min(amount, d.stake - (win ? d.backed : d.against));
        void run(key(d), async () => {
          await (await chain).placeBet(d, win, a);
          return tr('Apuesta registrada en Stellar: {0}', money(a, d.coin));
        });
      }),
    );
    root.querySelectorAll<HTMLElement>('[data-claim]').forEach(b =>
      b.addEventListener('click', () => {
        const d = find(b.dataset.claim);
        if (!d) return;
        void run(key(d), async () =>
          tr('Cobraste {0}', money(await (await chain).claim(d.coin, d.pilot, d.id), d.coin)),
        );
      }),
    );
  }
  draw();
  void read();
  const poll = setInterval(() => {
    if (!document.hidden && !busy) void read();
  }, 5000);
  const tick = setInterval(() => {
    if (!busy && list?.some(d => d.result === 'open' && left(d) > 0) && !root.querySelector('button:active')) draw();
  }, 1000);
  return () => {
    alive = false;
    clearInterval(poll);
    clearInterval(tick);
  };
}

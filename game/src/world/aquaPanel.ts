// La hoja del manantial de Aquarius: conseguir AQUA, aportarlo junto a XLM al pool de testnet, ver caer los premios y cobrarlos. Dos pasos
// porque son dos movimientos en la red; cada uno se firma aparte.
import { esc } from '../ui/esc';
import { LOCALE, tr } from '../i18n';
import { loadWallet } from '../chain/session';
import type { AquaState } from '../chain/aqua';
import type { Moved } from '../chain/blend';
import deployment from '../chain/deployment.testnet.json';
import { digits, token } from './blendCoins';
import { keepMove, moveLog, onItsWay, some, txUrl, type MoveKind } from './moves';
import { drippedTo, drop, pairUp } from './tides';
import './blend.css';

type Move = 'get' | 'join' | 'leave' | 'claim';
const AMOUNTS = [25, 50, 100],
  EVERY = 6000;
export interface AquaOptions {
  onWallet(): void;
  onMoved?(kind: MoveKind, r: Moved): void;
}

export function aquaPanel(root: HTMLElement, o: AquaOptions): () => void {
  let now: AquaState | null = null,
    amount = 50,
    busy: Move | null = null,
    signed = false,
    going = '',
    error = '',
    done: { kind: Move; r: Moved } | null = null,
    open = true,
    offline = false,
    drawn = '',
    c: typeof import('../chain/aqua') | null = null;
  const chain = import('../chain/aqua');
  chain.then(
    m => {
      c = m;
    },
    () => {
      offline = true;
      if (open) draw();
    },
  );
  const load = async () => {
    try {
      const s = await (await chain).readAqua(loadWallet()?.funded ? loadWallet()!.id : null);
      now = s;
      offline = false;
    } catch {
      offline = true;
    }
    if (open && !busy && !root.querySelector('button:active')) draw();
  };
  const move = async (kind: Move) => {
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
        r = await (kind === 'get' ? m.getAqua(amount, tell) : m[kind](tell));
      done = { kind, r };
      keepMove({ kind, coin: r.coin, amount: r.amount, got: r.got, hash: r.hash, at: Date.now() });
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
  const wait = (kind: Move) =>
    busy !== kind
      ? ''
      : `<em class="b-spin"></em>${signed ? tr('Confirmando en Stellar…') : tr('Confirma con tu huella…')}`;
  const both = (xlm: number, aqua: number) => tr('{0} y {1}', `${some(xlm)} XLM`, `${some(aqua)} AQUA`);
  const receipt = () => {
    if (!done) return '';
    const { kind, r } = done,
      got = r.got?.amount ?? 0,
      text = {
        get: tr('Cambiaste {0} por {1}', `${some(r.amount)} XLM`, `${some(got)} AQUA`),
        join: tr('Aportaste {0}', both(r.amount, got)),
        leave: tr('Volvieron {0} a tu wallet', both(r.amount, got)),
        claim: tr('Cobraste {0} de premio', `${some(r.amount)} AQUA`),
      }[kind];
    return `<div class="c-done" role="status"><i>✓</i><span>${text}<small>${tr('Confirmado en el ledger {0}.', r.ledger.toLocaleString(LOCALE))}</small></span><a href="${txUrl(r.hash)}" target="_blank" rel="noopener">${tr('Ver en Stellar')}</a></div>`;
  };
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
          s.wallet.xlm.toPrecision(5),
          s.wallet.aqua.toPrecision(5),
          s.pool.xlm.toPrecision(4),
          String(s.mine.shares),
          s.drip.rate.toPrecision(3),
          s.drip.earned > 1e-7,
        ],
      ]);
    if (sign === drawn) return;
    drawn = sign;
    const give = s ? pairUp(s.wallet.xlm, s.wallet.aqua, s.pool) : { xlm: 0, aqua: 0 },
      has = give.xlm >= 0.01,
      gets = s && c ? c.quote(s, amount) : 0,
      mine = s && s.mine.shares > 0n,
      prize = s && (s.drip.rate > 0 || s.drip.earned > 1e-7),
      step = (n: number, on: boolean, title: string, body: string) =>
        `<li class="${on ? 'on' : ''}"><i>${n}</i><div><h3>${title}</h3>${body}</div></li>`;
    root.innerHTML = `<h2>Aquarius</h2>${receipt()}${error ? `<p class="u-warn" role="alert">${esc(error)}</p>` : ''}
      <p class="u-lead">${tr('Pones XLM y AQUA en el pool para que otras personas puedan cambiar entre ellos. A cambio ganas una parte de las comisiones y premios en AQUA.')}</p>
      ${
        mine || prize
          ? `<div class="bl-mine aq">${drop(92)}<div><small>${tr('Premios sin cobrar')}</small><b data-prize></b><p>${mine ? tr('Aportaste {0}: el {1} % del pool.', both(s!.mine.xlm, s!.mine.aqua), (s!.mine.part * 100).toLocaleString(LOCALE, { maximumSignificantDigits: 2 })) : tr('Ya retiraste tu aporte. Este premio sigue siendo tuyo.')}</p></div>
        <div class="aq-do"><button class="u-btn" data-claim ${busy || !prize ? 'disabled' : ''}>${wait('claim') || tr('Cobrar premios')}</button>${mine ? `<button class="u-btn" data-leave ${busy ? 'disabled' : ''}>${wait('leave') || tr('Retirar todo')}</button>` : ''}</div></div>`
          : ''
      }
      ${
        !ready
          ? `<button class="u-cta" data-wallet>${tr('Crear mi wallet gratis')}</button><p class="u-note">${tr('Llega con XLM de prueba, así que puedes empezar enseguida.')}</p>`
          : !s
            ? `<p class="u-note">${offline ? tr('Sin conexión con Stellar. Volvemos a intentarlo en unos segundos.') : tr('Leyendo el pool en Stellar…')}</p>`
            : `<ol class="aq-steps">
        ${step(1, !has, tr('Consigue AQUA'), `<div class="bl-pick" role="group" aria-label="${tr('Cuántos XLM cambiar')}">${AMOUNTS.map(a => `<button data-n="${a}" aria-pressed="${a === amount}" ${busy || a > s.wallet.xlm ? 'disabled' : ''}>${token('XLM', 22)}${a}</button>`).join('')}</div><button class="${has ? 'u-btn' : 'u-cta'}" data-get ${busy || amount > s.wallet.xlm || !gets ? 'disabled' : ''}>${wait('get') || tr('Cambiar {0} por {1}', `${amount} XLM`, `${some(gets)} AQUA`)}</button>`)}
        ${step(2, has, tr('Aporta las dos monedas'), has ? `<p>${tr('Saldrán de tu wallet {0}, en la proporción del pool.', `<b>${both(give.xlm, give.aqua)}</b>`)}</p><button class="u-cta" data-join ${busy ? 'disabled' : ''}>${wait('join') || tr('Aportar al pool')}</button>` : `<p>${tr('Se aportan juntas, en la proporción del pool. Primero consigue AQUA.')}</p>`)}</ol>`
      }
      ${busy && going ? onItsWay(going) : ''}
      ${s ? `<div class="bl-pool"><span><small>${tr('En el pool')}</small><b>${both(Math.round(s.pool.xlm), Math.round(s.pool.aqua))}</b></span><span><small>${tr('Premios del pool')}</small><b>${s.flow ? tr('{0} AQUA por hora', Math.round(s.flow * 3600).toLocaleString(LOCALE)) : tr('En pausa ahora')}</b></span></div>` : ''}
      ${moveLog(['get', 'join', 'leave', 'claim'])}
      <p class="u-note">${tr('Es un pool de pruebas de Aquarius, no uno nuestro, y todo es dinero de prueba. Puedes retirar cuando quieras; si el precio cambia, recibirás más de una moneda y menos de la otra.')} <a target="_blank" rel="noopener" href="https://stellar.expert/explorer/testnet/contract/${deployment.aquarius.pool}">${tr('Ver el pool en Stellar')}</a></p>`;
    root.querySelectorAll<HTMLElement>('[data-n]').forEach(b =>
      b.addEventListener('click', () => {
        amount = Number(b.dataset.n);
        draw();
      }),
    );
    for (const kind of ['get', 'join', 'leave', 'claim'] as const)
      root.querySelector(`[data-${kind}]`)?.addEventListener('click', () => void move(kind));
    root.querySelector('[data-wallet]')?.addEventListener('click', () => o.onWallet());
    tick();
  }
  function tick() {
    const el = root.querySelector('[data-prize]');
    if (!el || !now || document.hidden) return;
    const d = Math.min(7, digits(now.drip.rate));
    el.textContent = `${drippedTo(now.drip, Date.now()).toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d })} AQUA`;
  }
  draw();
  void load();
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

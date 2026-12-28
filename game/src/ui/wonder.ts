// Marcador de la Maravilla: cuánto le falta a cada bando para ganar con ella, siempre a la vista y con un botón para ir
// a verla. Antes la cuenta solo aparecía al elegir el edificio, y perder así parecía salir de la nada.
import { tr } from '../i18n';
import { SIDE_STYLE } from '../render/forge';
import { moduleThumb } from '../render/thumbs';
import { WONDER_NAMES } from '../render/wonders';
import { BEACON_LEDGERS_TO_WIN, LEDGER_TICKS, TICK_HZ } from '../sim/defs';
import { modules } from '../sim/sim';
import type { Module, Side, SimState } from '../sim/types';

export const wonderName = (side: Side) => WONDER_NAMES[SIDE_STYLE[side]];

/** la Maravilla de un lado: obra (0 a 1) o segundos que faltan para que gane */
export function wonderOf(s: SimState, side: Side): { module: Module; built: number; left: number; k: number } | null {
  const module = modules(s, side).find(m => m.type === 'beacon');
  if (!module) return null;
  const done = s.players[side].beaconLedgers + (module.built >= 1 ? (s.tick % LEDGER_TICKS) / LEDGER_TICKS : 0);
  return {
    module,
    built: module.built,
    left: Math.max(0, Math.ceil(((BEACON_LEDGERS_TO_WIN - done) * LEDGER_TICKS) / TICK_HZ)),
    k: Math.min(1, done / BEACON_LEDGERS_TO_WIN),
  };
}

export class WonderBoard {
  private el = document.createElement('div');
  private rows = new Map<Side, HTMLButtonElement>();
  /** qué se ha avisado ya de cada lado: 0 nada, 1 obra empezada, 2 cuenta en marcha */
  private told: Record<Side, 0 | 1 | 2> = { 0: 0, 1: 0 };
  private first = true;
  constructor(
    host: HTMLElement,
    private side: Side,
    go: (at: { x: number; z: number }) => void,
    private say: (text: string, kind: 'good' | 'bad') => void,
  ) {
    this.el.className = 'wb-wonders';
    host.appendChild(this.el);
    this.el.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest('button');
      if (b) {
        go({ x: Number(b.dataset.x), z: Number(b.dataset.z) });
        b.blur();
      }
    });
  }
  update(s: SimState) {
    for (const side of [0, 1] as Side[]) {
      const w = wonderOf(s, side),
        mine = side === this.side;
      let row = this.rows.get(side);
      if (!w) {
        if (row) {
          row.remove();
          this.rows.delete(side);
          if (s.winner === null)
            this.say(mine ? tr('Perdiste tu Maravilla') : tr('¡Cayó la Maravilla rival!'), mine ? 'bad' : 'good');
        }
        this.told[side] = 0;
        continue;
      }
      const stage = w.built < 1 ? 1 : 2;
      if (this.told[side] < stage) {
        this.told[side] = stage;
        // al recuperar una partida guardada no se repite el aviso
        if (!this.first)
          this.say(
            stage === 1
              ? mine
                ? tr('Empezaste tu Maravilla: {0}. Suma drones a la obra y protégela', wonderName(side))
                : tr('El rival empezó su Maravilla: {0}. Destrúyela antes de que la termine', wonderName(side))
              : mine
                ? tr('¡Tu Maravilla está en pie! Defiéndela 2,5 minutos y ganas')
                : tr('¡El rival terminó su Maravilla! Tienes 2,5 minutos para destruirla'),
            mine ? 'good' : 'bad',
          );
      }
      if (!row) {
        row = document.createElement('button');
        row.className = `slab wonder ${mine ? 'mine' : 'foe'}`;
        row.innerHTML = `<img src="${moduleThumb('beacon', side, 4)}" alt=""><span><b>${wonderName(side)}</b><small></small></span><em></em><i></i>`;
        row.dataset.x = String(w.module.pos.x);
        row.dataset.z = String(w.module.pos.z);
        this.el.appendChild(row);
        this.rows.set(side, row);
      }
      const text =
        w.built < 1
          ? mine
            ? tr('Tu Maravilla, en obra')
            : tr('Maravilla rival, en obra')
          : mine
            ? tr('Defiéndela y ganas')
            : tr('Destrúyela o pierdes');
      const time =
        w.built < 1
          ? `${Math.floor(w.built * 100)} %`
          : `${Math.floor(w.left / 60)}:${String(w.left % 60).padStart(2, '0')}`;
      const small = row.querySelector('small')!,
        em = row.querySelector('em')!;
      if (small.textContent !== text) small.textContent = text;
      if (em.textContent !== time) em.textContent = time;
      row.classList.toggle('hot', w.built >= 1 && w.left <= 60);
      row.querySelector<HTMLElement>(':scope > i')!.style.transform =
        `scaleX(${(w.built < 1 ? w.built : w.k).toFixed(3)})`;
    }
    this.first = false;
  }
}

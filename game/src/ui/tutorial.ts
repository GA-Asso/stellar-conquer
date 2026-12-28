// Tutorial guiado: una lista de objetivos que se marcan solos leyendo el estado de la partida.
import { tr } from '../i18n';
import { hasBuilt, modules, planets, units } from '../sim/sim';
import type { Side, SimState } from '../sim/types';
import type { GuideStep } from './guide';

export interface Step {
  title: string;
  how: string;
  // tecla del botón que conviene resaltar mientras este paso está activo
  highlight?: string | ((s: SimState, side: Side) => string);
  done: (s: SimState, side: Side, selected: Set<number>) => boolean;
}

const gathering = (s: SimState, side: Side, res: 'lumen' | 'metal') =>
  units(s, side).some(u => {
    if (u.order.kind !== 'gather') return false;
    const a = s.entities.get(u.order.target);
    return a?.kind === 'asteroid' && a.res === res;
  });

export const STEPS: Step[] = [
  {
    title: tr('Selecciona tus drones'),
    how: tr(
      'Mantén el clic izquierdo y arrastra un recuadro sobre los 4 drones que flotan junto a tu Núcleo (el edificio central con el logo de Stellar).',
    ),
    done: (s, side, sel) =>
      [...sel].some(id => {
        const e = s.entities.get(id);
        return e?.kind === 'unit' && e.side === side && e.type === 'drone';
      }),
  },
  {
    title: tr('Mina STAR'),
    how: tr(
      'Con los drones seleccionados, haz clic DERECHO sobre un asteroide con cristales dorados. Los drones minan y traen los STAR al Núcleo solos.',
    ),
    done: (s, side) => gathering(s, side, 'lumen'),
  },
  {
    title: tr('Mina metal'),
    how: tr(
      'Selecciona uno o dos drones (clic sobre uno) y haz clic derecho en un asteroide cobrizo (marrón). El metal sirve para construir módulos.',
    ),
    done: (s, side) => gathering(s, side, 'metal'),
  },
  {
    title: tr('Entrena más drones'),
    how: tr(
      'Haz clic en tu Núcleo y pulsa el botón «Dron Ancla» abajo a la derecha (o la tecla Q). Más drones = más recursos.',
    ),
    highlight: 'Q',
    done: (s, side) => units(s, side).filter(u => u.type === 'drone').length >= 5,
  },
  {
    title: tr('Acopla un Hábitat'),
    how: tr(
      'Selecciona un dron, pulsa «Hábitat» (A) y haz clic en uno de los hexágonos verdes pegados a tu estación. Cada Hábitat da +8 de población.',
    ),
    highlight: 'A',
    done: (s, side) => modules(s, side).some(m => m.type === 'habitat'),
  },
  {
    title: tr('Instala un Panel Solar'),
    how: tr(
      'Con un dron seleccionado pulsa «Panel Solar» (S) y acóplalo. La energía (azul) la piden las naves y unidades avanzadas.',
    ),
    highlight: 'S',
    done: (s, side) => modules(s, side).some(m => m.type === 'solar'),
  },
  {
    title: tr('Construye un Hangar o una Forja'),
    how: tr(
      'El Hangar (F) fabrica naves de combate. La Forja de Robots (G) fabrica robots, los únicos que conquistan planetas.',
    ),
    highlight: 'G',
    done: (s, side) => modules(s, side).some(m => m.type === 'hangar' || m.type === 'factory'),
  },
  {
    title: tr('Investiga y avanza de era'),
    how: tr(
      'Acopla un Laboratorio de Eras (H). Después selecciona el Núcleo y pulsa «Avanzar a Consenso» (U): desbloquea torretas y naves mejores.',
    ),
    highlight: (s, side) => (hasBuilt(s, side, 'lab') ? 'U' : 'H'),
    done: (s, side) => s.players[side].era >= 2,
  },
  {
    title: tr('Conquista un planeta'),
    how: tr(
      'Entrena Mechas en la Forja, selecciónalos y haz clic derecho sobre un planeta. Si se quedan en órbita sin enemigos, el planeta es tuyo y te da STAR en cada ledger.',
    ),
    highlight: 'E',
    done: (s, side) => planets(s).some(p => p.owner === side),
  },
  {
    title: tr('Destruye el Núcleo rival'),
    how: tr(
      'La estación enemiga (rosa) está en la esquina opuesta del minimapa. Junta naves y robots, selecciónalos y Ctrl+clic derecho para avanzar atacando todo lo que encuentren.',
    ),
    done: (s, side) => s.winner === side,
  },
];

export class Tutorial {
  private el: HTMLDivElement;
  private doneSet = new Set<number>();
  /** con el comandante en pantalla la lista empieza plegada: él da las instrucciones */
  collapsed = false;
  private lastHtml = '';
  current = 0;

  constructor(host: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'tutorial slab';
    host.appendChild(this.el);
    this.el.addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('.tut-toggle')) {
        this.collapsed = !this.collapsed;
        this.lastHtml = '';
      }
    });
  }

  // devuelve la tecla a resaltar en la botonera
  update(s: SimState, side: Side, selected: Set<number>): string | undefined {
    STEPS.forEach((st, i) => {
      if (!this.doneSet.has(i) && st.done(s, side, selected)) this.doneSet.add(i);
    });
    this.current = STEPS.findIndex((_, i) => !this.doneSet.has(i));
    const step = this.current >= 0 ? STEPS[this.current] : null;
    const n = this.doneSet.size;
    let html = `<div class="tut-head"><b>${tr('Objetivos')}</b><span>${n}/${STEPS.length}</span><button class="tut-toggle">${this.collapsed ? tr('Mostrar') : tr('Ocultar')}</button></div>`;
    if (!this.collapsed) {
      html +=
        '<ol>' +
        STEPS.map((st, i) => {
          const cls = this.doneSet.has(i) ? 'done' : i === this.current ? 'now' : '';
          return `<li class="${cls}"><span>${st.title}</span>${i === this.current ? `<p>${st.how}</p>` : ''}</li>`;
        }).join('') +
        '</ol>';
    } else if (step) {
      html += `<div class="tut-mini">${step.title}</div>`;
    }
    if (html !== this.lastHtml) {
      this.el.innerHTML = html;
      this.lastHtml = html;
    }
    return typeof step?.highlight === 'function' ? step.highlight(s, side) : step?.highlight;
  }

  /** los mismos objetivos, contados por el comandante */
  guideSteps(): GuideStep[] {
    const tasks = STEPS.slice(0, -1).map((st, i) => ({
      say: st.how,
      done: () => this.doneSet.has(i),
      target: i === 0 ? undefined : () => document.querySelector('.commands button.hl'),
    }));
    return [
      {
        say: tr('Esto es la Guerra total: aquí levantas una base, fabricas un ejército y destruyes el Núcleo rival.'),
        hold: true,
      },
      {
        say: tr(
          'Tranquilo, el rival está en paz: no atacará hasta que le dispares. Crece a tu ritmo y yo te digo qué hacer.',
        ),
        hold: true,
      },
      ...(matchMedia('(pointer: coarse)').matches
        ? [
            {
              say: tr(
                'Con el dedo: toca una unidad para elegirla, o arrastra para elegir varias. Luego toca el destino: ese toque es el clic derecho. Con dos dedos mueves y acercas el mapa.',
              ),
              hold: true,
            },
          ]
        : []),
      ...tasks,
      { say: STEPS[STEPS.length - 1].how },
    ];
  }

  destroy() {
    this.el.remove();
  }
}

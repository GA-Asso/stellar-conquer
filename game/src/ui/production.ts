// Lo que se está fabricando: tablero de arriba a la izquierda (toda la estación) y cola de la ficha del edificio.
// Al pulsar algo se cancela y devuelve su costo. El dibujo solo se rehace cuando cambia la cola; las barras se mueven aparte,
// para que un clic nunca se pierda a mitad de un redibujado.
import { tr } from '../i18n';
import { MODULES, QUEUE_MAX, UNITS } from '../sim/defs';
import { globalBonus, modules, popCap, popUsed } from '../sim/sim';
import type { Command, Era, Module, QueueItem, Side, SimState } from '../sim/types';
import { svgIcon } from '../render/icons';
import { moduleThumb, unitThumb } from '../render/thumbs';

type Item = QueueItem['item'];
const nameOf = (i: Item) => (i === 'era' ? tr('Avance de era') : UNITS[i].name);
const art = (i: Item, side: Side) => (i === 'era' ? svgIcon('era') : `<img src="${unitThumb(i, side)}" alt="">`);

/** la cola después de lo que se fabrica ahora, con los iguales seguidos juntos; `last` es el puesto del último */
export function waiting(queue: QueueItem[]): { item: Item; n: number; last: number }[] {
  const out: { item: Item; n: number; last: number }[] = [];
  queue.forEach((q, i) => {
    if (i === 0) return;
    const g = out.at(-1);
    if (g?.item === q.item) {
      g.n++;
      g.last = i;
    } else out.push({ item: q.item, n: 1, last: i });
  });
  return out;
}

/** avance (0 a 1) y segundos que faltan; `full`: espera sitio en la población */
export function timing(s: SimState, m: Module): { k: number; left: number | null; full: boolean } {
  if (m.built < 1) return { k: m.built, left: null, full: false };
  const room = popCap(s, m.side) - popUsed(s, m.side),
    q = m.queue[0];
  if (q) {
    const speed = q.item === 'era' ? 1 : 1 + globalBonus(s, m.side, 'trainSpeed'),
      left = Math.max(0, Math.ceil((q.total - q.progress) / speed));
    return {
      k: Math.min(1, q.progress / q.total),
      left,
      full: q.item !== 'era' && left <= 1 && UNITS[q.item].pop > room,
    };
  }
  const every = MODULES[m.type].replicate!;
  return { k: 1 - Math.max(0, m.cooldown) / every, left: Math.ceil(Math.max(0, m.cooldown)), full: room < 1 };
}

/** era de cada lado, para que las miniaturas se vean como el edificio */
export const eraNow: Record<Side, Era> = { 0: 1, 1: 1 };

const cancelData = (m: Module, index: number, item: Item | '') =>
  `data-cancel="${m.id}" data-at="${index}" data-item="${item}"`;
const bar = (m: Module) => `<span class="pd-bar" data-time="${m.id}"><i></i></span>`;
const queued = (m: Module) =>
  waiting(m.queue)
    .map(
      g =>
        `<button class="pd-tile" ${cancelData(m, g.last, g.item)} title="${tr('Quitar {0} de la cola', nameOf(g.item))}" aria-label="${tr('Quitar {0} de la cola', nameOf(g.item))}">${art(g.item, m.side)}${g.n > 1 ? `<b>${g.n}</b>` : ''}</button>`,
    )
    .join('');
const now = (m: Module, sub: string) => {
  const q = m.queue[0],
    label = tr('Cancelar {0}', q ? nameOf(q.item) : MODULES[m.type].name);
  return `<button class="pd-now" ${q ? cancelData(m, 0, q.item) : cancelData(m, -1, '')} title="${label}" aria-label="${label}">
    <span class="pd-art">${q ? art(q.item, m.side) : `<img src="${moduleThumb(m.type, m.side, eraNow[m.side])}" alt="">`}</span>
    <span class="pd-text"><b>${q ? nameOf(q.item) : MODULES[m.type].name}</b><small>${sub}</small></span><em data-left="${m.id}"></em>${bar(m)}</button>`;
};
const auto = (
  m: Module,
  sub: string,
) => `<div class="pd-now auto"><span class="pd-art"><img src="${unitThumb('drone', m.side)}" alt=""></span>
  <span class="pd-text"><b>${UNITS.drone.name}</b><small>${sub}</small></span><em data-left="${m.id}"></em>${bar(m)}</div>`;

/** cola dentro de la ficha de un edificio terminado */
export function queueHtml(m: Module): string {
  if (m.queue.length) {
    const rest = queued(m);
    return `<div class="pd-card">${now(m, tr('{0} de {1} en cola · pulsa para cancelar', m.queue.length, QUEUE_MAX))}${rest ? `<div class="pd-wait">${rest}</div>` : ''}</div>`;
  }
  return MODULES[m.type].replicate ? `<div class="pd-card">${auto(m, tr('Sale solo, sin costo'))}</div>` : '';
}

/** varios edificios del mismo tipo: lo que fabrica cada uno */
export const groupHtml = (ms: Module[]) =>
  `<div class="pd-many">${ms.map(m => (m.queue.length ? now(m, tr('{0} de {1} en cola', m.queue.length, QUEUE_MAX)) : `<div class="pd-now auto idle">${tr('Libre')}</div>`)).join('')}</div>`;

/** mueve las barras y los segundos sin rehacer el HTML */
export function paintTimes(root: HTMLElement, s: SimState) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-time]')) {
    const m = s.entities.get(Number(el.dataset.time));
    if (m?.kind === 'module')
      (el.firstElementChild as HTMLElement).style.transform = `scaleX(${timing(s, m).k.toFixed(3)})`;
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-left]')) {
    const m = s.entities.get(Number(el.dataset.left));
    if (m?.kind !== 'module') continue;
    const t = timing(s, m),
      text = t.full ? tr('falta población') : t.left === null ? `${Math.floor(t.k * 100)} %` : `${t.left} s`;
    if (el.textContent !== text) {
      el.textContent = text;
      el.classList.toggle('full', t.full);
    }
  }
}

/** pulsar algo en producción lo cancela */
export function wireCancel(root: HTMLElement, send: (c: Command) => void) {
  const run = (e: Event) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-cancel]');
    if (!b) return;
    const { cancel, at, item } = b.dataset;
    send(
      item
        ? { kind: 'cancel', module: Number(cancel), index: Number(at), item: item as Item }
        : { kind: 'cancel', module: Number(cancel), building: true },
    );
  };
  // pointerdown: la ficha se rehace con cada golpe recibido y un clic podría perderse; el clic sin ratón es el del teclado
  root.addEventListener('pointerdown', e => {
    if (e.button === 0) run(e);
  });
  root.addEventListener('click', e => {
    if (e.detail === 0) run(e);
  });
}

export class ProductionBoard {
  /** cuántos edificios están haciendo algo */
  busy = 0;
  private el = document.createElement('div');
  private html = '';
  constructor(
    host: HTMLElement,
    private side: Side,
    send: (c: Command) => void,
  ) {
    this.el.className = 'pd-board slab';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', tr('En producción'));
    host.appendChild(this.el);
    wireCancel(this.el, send);
  }
  update(s: SimState) {
    const busy = modules(s, this.side).filter(m => m.built < 1 || m.queue.length || MODULES[m.type].replicate);
    this.busy = busy.length;
    const html = busy
      .map(
        m =>
          `<div class="pd-row">${m.built < 1 ? now(m, tr('Ensamblando')) : m.queue.length ? now(m, MODULES[m.type].name) : auto(m, MODULES[m.type].name)}${m.queue.length > 1 ? `<div class="pd-wait">${queued(m)}</div>` : ''}</div>`,
      )
      .join('');
    if (html !== this.html) {
      this.html = html;
      this.el.innerHTML = html;
      this.el.hidden = !html;
    }
    paintTimes(this.el, s);
  }
}

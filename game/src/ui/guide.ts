// Tutorial hablado: el comandante de tu bando sale a un lado, habla en una viñeta y espera a que hagas lo que pide.
// Es el mismo para los tres modos; cada uno aporta sus pasos. Se ve una vez y se puede repetir desde la ayuda.
import { tr } from '../i18n';
import { hush, speak } from './audio';
import type { FactionId } from '../world/factions';
import nova from '../assets/commanders/nova.webp';
import pulsar from '../assets/commanders/pulsar.webp';
import quasar from '../assets/commanders/quasar.webp';
import './guide.css';

export const COMMANDERS: Record<FactionId, { name: string; of: string; img: string }> = {
  nova: { name: 'Zenit', of: tr('Comandante de Nova'), img: nova },
  pulsar: { name: 'Magnar', of: tr('Comandante de Pulsar'), img: pulsar },
  quasar: { name: 'Aurum', of: tr('Comandante de Quásar'), img: quasar },
};

export type Chapter = 'universe' | 'battle' | 'war';
export interface Point {
  x: number;
  y: number;
}
export interface GuideStep {
  id?: string;
  say: string;
  /** el paso espera a que esto sea cierto; sin él, se avanza con «Siguiente» */
  done?: () => boolean;
  /** la condición para seguir aquí dejó de cumplirse: vuelve al paso anterior */
  lost?: () => boolean;
  /** detiene la partida mientras se lee */
  hold?: boolean;
  /** se llama al llegar a este paso */
  enter?: () => void;
  /** qué señalar en pantalla: un botón o un círculo alrededor de un punto */
  target?: () => Element | (Point & { r: number }) | null;
  /** gesto de arrastrar que enseña la mano */
  drag?: () => [Point, Point] | null;
}

const KEY = 'stellar-conquer.guide.v1',
  DONE = -1;
type Progress = Partial<Record<Chapter, number>>;
function read(): Progress {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Progress | null) ?? {};
  } catch {
    return {};
  }
}
function write(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* sin almacenamiento: se verá otra vez */
  }
}
export const guideDone = (c: Chapter) => read()[c] === DONE;
/** vuelve a mostrar los tres tutoriales */
export const resetGuides = () => write({});

const LETTERS_PER_SECOND = 55,
  CHECK_MS = 150,
  CHEER_MS = 650;

export class Guide {
  private el = document.createElement('div');
  private ring = document.createElement('i');
  private hand = document.createElement('i');
  private i: number;
  private shown = 0;
  private cheering = false;
  /** el comandante ya empezó a decir este paso */
  private said = false;
  private timers: number[] = [];
  private abort = new AbortController();
  active = true;

  /** `resume`: el capítulo sigue donde se quedó aunque la página se recargue */
  constructor(
    private host: HTMLElement,
    private chapter: Chapter,
    private side: FactionId | null | undefined,
    private steps: GuideStep[],
    private resume = false,
  ) {
    const c = COMMANDERS[side ?? 'nova'];
    this.i = resume ? Math.min(Math.max(0, read()[chapter] ?? 0), steps.length - 1) : 0;
    this.el.className = `gd gd-${chapter} f-${side ?? 'nova'}`;
    this.el.innerHTML = `<div class="gd-who" aria-hidden="true"><div><img src="${c.img}" alt=""><i class="gd-eyes"></i><i class="gd-mouth"></i></div></div>
      <section class="gd-say" role="status"><header><b>${c.name}</b><span>${c.of}</span></header><p></p>
        <footer><button class="gd-skip">${tr('Saltar tutorial')}</button><em></em><button class="gd-next"></button></footer></section>`;
    this.ring.className = 'gd-ring';
    this.hand.className = 'gd-hand';
    this.hand.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M9 11V4.6a1.6 1.6 0 0 1 3.2 0V10l5.6 1.2c1.2.3 2 1.3 1.9 2.6l-.5 4.2A4 4 0 0 1 15.2 21.5H12a4 4 0 0 1-3-1.4l-4-4.8a1.5 1.5 0 0 1 2.200-2z"/></svg>';
    host.append(this.ring, this.hand, this.el);
    host.classList.add('gd-on');
    const o = { signal: this.abort.signal };
    this.$('.gd-skip').addEventListener('click', () => this.finish(), o);
    this.$('.gd-next').addEventListener('click', () => this.next(), o);
    this.$('.gd-say').addEventListener(
      'click',
      e => {
        if (!(e.target as HTMLElement).closest('button')) this.reveal();
      },
      o,
    );
    addEventListener(
      'keydown',
      e => {
        if (
          e.key === 'Enter' &&
          (e.target as HTMLElement).tagName !== 'INPUT' &&
          (e.target as HTMLElement).tagName !== 'BUTTON'
        )
          this.next();
      },
      o,
    );
    this.timers.push(
      window.setInterval(() => this.type(), 1000 / 30),
      window.setInterval(() => this.check(), CHECK_MS),
    );
    this.show();
  }

  private $(q: string) {
    return this.el.querySelector<HTMLElement>(q)!;
  }
  private get step() {
    return this.steps[this.i];
  }
  /** la partida debe esperar a que el jugador termine de leer */
  get holding() {
    return this.active && !!this.step.hold;
  }
  at(id: string) {
    return this.active && this.step.id === id;
  }

  private show() {
    const s = this.step;
    hush();
    this.said = false;
    this.shown = matchMedia('(prefers-reduced-motion: reduce)').matches ? s.say.length : 0;
    // el texto completo está desde el principio, con lo que falta en transparente: la viñeta no cambia de tamaño
    this.$('p').innerHTML = '<span></span><span class="rest"></span>';
    this.$('.gd-next').textContent = this.i === this.steps.length - 1 ? tr('Entendido') : tr('Siguiente');
    this.$('.gd-next').hidden = !!s.done;
    this.$('em').textContent = `${this.i + 1}/${this.steps.length}`;
    this.el.classList.toggle('task', !!s.done);
    s.enter?.();
    this.paint();
    this.check();
  }
  private paint() {
    const s = this.step.say,
      [a, b] = this.$('p').children;
    a.textContent = s.slice(0, this.shown);
    b.textContent = s.slice(this.shown);
    this.el.classList.toggle('talking', this.shown < s.length);
  }
  private type() {
    if (this.host.classList.contains('cinema')) return;
    if (!this.said) {
      this.said = true;
      speak(this.step.say, this.side ?? 'nova');
    }
    if (this.shown >= this.step.say.length) return;
    this.shown = Math.min(this.step.say.length, this.shown + LETTERS_PER_SECOND / 30);
    this.paint();
  }
  private reveal() {
    this.shown = this.step.say.length;
    this.paint();
  }

  /** el primer toque completa el texto; el segundo avanza */
  private next() {
    if (this.step.done || this.cheering) return;
    if (this.shown < this.step.say.length) this.reveal();
    else this.advance();
  }
  /** pasa al paso siguiente, o termina el capítulo */
  advance() {
    if (this.i >= this.steps.length - 1) {
      this.finish();
      return;
    }
    // lo que el jugador ya hizo por su cuenta no se vuelve a pedir
    do this.i++;
    while (this.i < this.steps.length - 1 && this.steps[this.i].done?.());
    if (this.resume) write({ ...read(), [this.chapter]: this.i });
    this.show();
  }

  private check() {
    if (!this.active) return;
    const s = this.step;
    if (!this.cheering && s.lost?.() && this.i > 0) {
      this.i--;
      this.show();
      return;
    }
    if (!this.cheering && s.done?.()) {
      this.cheering = true;
      this.el.classList.add('cheer');
      this.timers.push(
        window.setTimeout(() => {
          this.cheering = false;
          this.el.classList.remove('cheer');
          this.advance();
        }, CHEER_MS),
      );
    }
    this.point(s);
  }

  private point(s: GuideStep) {
    const t = this.cheering ? null : (s.target?.() ?? null);
    let box: { x: number; y: number; w: number; h: number } | null = null;
    if (t instanceof Element) {
      const r = t.getBoundingClientRect();
      if (r.width) box = { x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 };
    } else if (t) box = { x: t.x - t.r, y: t.y - t.r, w: t.r * 2, h: t.r * 2 };
    this.ring.classList.toggle('on', !!box);
    this.ring.classList.toggle('round', !!box && !(t instanceof Element && !t.classList.contains('stick')));
    if (box) this.ring.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px`;
    const d = this.cheering ? null : (s.drag?.() ?? null);
    this.hand.classList.toggle('on', !!d);
    if (d)
      for (const [k, v] of [
        ['--x0', d[0].x],
        ['--y0', d[0].y],
        ['--x1', d[1].x],
        ['--y1', d[1].y],
      ] as const)
        this.hand.style.setProperty(k, `${Math.round(v)}px`);
  }

  private finish() {
    write({ ...read(), [this.chapter]: DONE });
    this.destroy();
  }

  destroy() {
    if (!this.active) return;
    this.active = false;
    hush();
    this.abort.abort();
    for (const t of this.timers) {
      clearInterval(t);
      clearTimeout(t);
    }
    this.ring.remove();
    this.hand.remove();
    this.host.classList.remove('gd-on');
    this.el.classList.add('bye');
    setTimeout(() => this.el.remove(), 350);
  }
}

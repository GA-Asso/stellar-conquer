// Coloca los letreros del universo sin que parpadeen. Cada uno tiene un puesto fijo en la fila (`rank`): el que llega después se
// aparta hacia arriba (`rise`) o espera a que haya sitio. Nada aparece, se va ni cambia de lugar de golpe: hace falta que el motivo
// dure un momento, y el margen para apartarse es menor que el margen para volver.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** `x`, `y`: centro del borde de abajo, como se dibujan los letreros */
const clash = (a: Box, b: Box, gap: number) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && a.y > b.y - b.h - gap && b.y > a.y - a.h - gap;

/** cuánto hay que subir un letrero para que no toque a los ya puestos */
export function lift(box: Box, placed: readonly Box[], gap: number): number {
  let up = 0;
  for (let i = 0; i <= placed.length; i++) {
    const at = { ...box, y: box.y - up },
      hit = placed.find(p => clash(at, p, gap));
    if (!hit) break;
    up = box.y - (hit.y - hit.h - gap) + 0.01;
  }
  return up;
}

/** margen para apartarse y margen para volver */
const TIGHT = 4,
  LOOSE = 16;
/** segundos que tiene que durar un cambio para hacerle caso, y lo que tarda el fundido (`.u-labels > .off`) */
const HOLD = 0.2,
  FADE = 0.2;

interface Want extends Box {
  el: HTMLElement;
  rank: number;
  rise: boolean;
}
interface State {
  text: string;
  w: number;
  h: number;
  /** cuánto debe subir y cuánto ha subido ya */
  goal: number;
  up: number;
  on: boolean;
  /** cuánto lleva pidiendo el cambio contrario */
  held: number;
  fade: number;
}

export class Tags {
  private all = new Map<HTMLElement, State>();
  private wants: Want[] = [];

  /** ¿se está viendo? Sirve para dar algo de ventaja a los que ya están */
  shown(el: HTMLElement) {
    return !!this.all.get(el)?.on;
  }
  /** ¿ya terminó de irse? */
  gone(el: HTMLElement) {
    return !this.all.has(el);
  }
  /** pide sitio para este cuadro; el que no lo pide se va */
  want(el: HTMLElement, x: number, y: number, rank: number, rise: boolean) {
    this.wants.push({ el, x, y, w: 0, h: 0, rank, rise });
  }

  settle(dt: number) {
    const asked = new Set<HTMLElement>();
    for (const w of this.wants) {
      asked.add(w.el);
      let s = this.all.get(w.el);
      if (!s) {
        s = { text: '', w: 0, h: 0, goal: -1, up: 0, on: false, held: HOLD, fade: 0 };
        this.all.set(w.el, s);
        w.el.classList.add('off');
        w.el.style.display = 'block';
      }
      // medir obliga al navegador a recalcular: solo cuando cambia lo escrito
      const text = w.el.className.replace(' off', '') + w.el.textContent;
      if (text !== s.text || !s.w) {
        s.text = text;
        s.w = w.el.offsetWidth;
        s.h = w.el.offsetHeight;
      }
      w.w = s.w;
      w.h = s.h;
    }
    const placed: Box[] = [];
    this.wants.sort((a, b) => a.rank - b.rank);
    for (const w of this.wants) {
      const s = this.all.get(w.el)!;
      let fits = true;
      if (w.rise) {
        const need = lift(w, placed, TIGHT),
          far = lift(w, placed, LOOSE);
        if (s.goal < 0) s.goal = s.up = need;
        s.goal = Math.min(Math.max(s.goal, need), Math.max(need, far));
        const at = { ...w, y: w.y - s.goal };
        if (placed.some(p => clash(at, p, TIGHT - 1))) s.goal = need;
        s.up += (s.goal - s.up) * (1 - Math.exp(-dt * 8));
      } else {
        s.goal = s.up = 0;
        fits = !placed.some(p => clash(w, p, s.on ? 0 : LOOSE));
      }
      this.turn(s, fits, dt);
      if (s.on) placed.push({ x: w.x, y: w.y - s.goal, w: w.w, h: w.h });
      w.el.style.transform = `translate(-50%, -100%) translate(${w.x.toFixed(1)}px, ${(w.y - s.up).toFixed(1)}px)`;
    }
    for (const [el, s] of this.all) {
      if (!asked.has(el)) {
        s.on = false;
        s.held = 0;
      }
      el.classList.toggle('off', !s.on);
      s.fade = s.on ? FADE : s.fade - dt;
      if (!asked.has(el) && s.fade <= 0) {
        el.style.display = '';
        this.all.delete(el);
      }
    }
    this.wants = [];
  }

  private turn(s: State, on: boolean, dt: number) {
    if (s.on === on) s.held = 0;
    else if ((s.held += dt) >= HOLD) {
      s.on = on;
      s.held = 0;
    }
  }
}

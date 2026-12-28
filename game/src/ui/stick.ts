// Palanca táctil: un círculo que se arrastra con el pulgar. Da un vector de -1 a 1 en cada eje (arriba es +y).
import './stick.css';

const DEAD = 0.12;
/** quita el temblor del centro, limita al borde y da más finura cerca del centro que en la orilla */
export function stickVector(dx: number, dy: number, radius: number): { x: number; y: number } {
  const len = Math.hypot(dx, dy) / radius;
  if (len < DEAD) return { x: 0, y: 0 };
  const k = Math.pow(Math.min(1, (len - DEAD) / (1 - DEAD)), 1.4) / (len * radius);
  return { x: dx * k, y: -dy * k };
}

export class Stick {
  readonly el = document.createElement('div');
  private knob = document.createElement('i');
  private id: number | null = null;

  constructor(
    host: HTMLElement,
    label: string,
    private onMove: (x: number, y: number, held: boolean) => void,
  ) {
    this.el.className = 'stick';
    this.el.setAttribute('role', 'application');
    this.el.setAttribute('aria-label', label);
    this.el.append(this.knob);
    host.append(this.el);
    this.el.addEventListener('pointerdown', e => {
      if (this.id !== null) return;
      this.id = e.pointerId;
      this.el.setPointerCapture(e.pointerId);
      this.el.classList.add('on');
      this.move(e);
    });
    this.el.addEventListener('pointermove', e => {
      if (e.pointerId === this.id) this.move(e);
    });
    // también si la palanca se oculta o el sistema se queda con el gesto: la nave nunca sigue sola
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      this.el.addEventListener(t, e => {
        if (e.pointerId === this.id) this.release();
      });
  }

  private move(e: PointerEvent) {
    const box = this.el.getBoundingClientRect(),
      r = box.width / 2;
    const dx = e.clientX - box.left - r,
      dy = e.clientY - box.top - r,
      reach = r * 0.62,
      k = Math.min(1, reach / (Math.hypot(dx, dy) || 1));
    this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    const v = stickVector(dx, dy, reach);
    this.el.classList.toggle('full', Math.hypot(v.x, v.y) > 0.97);
    this.onMove(v.x, v.y, true);
  }
  release() {
    this.id = null;
    this.el.classList.remove('on', 'full');
    this.knob.style.transform = '';
    this.onMove(0, 0, false);
  }
}

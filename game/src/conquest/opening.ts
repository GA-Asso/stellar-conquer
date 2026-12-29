// Entrada a la batalla: la cámara pasa junto a tu Núcleo, cruza el campo hasta el del rival y sube a ver el mapa entero.
// La partida espera. Cualquier toque o tecla la salta.
import * as THREE from 'three';
import { tr } from '../i18n';
import { esc } from '../ui/esc';
import type { State } from './sim';
import type { ConquestView, Shot } from './view';

const HOME = 1.5,
  CROSS = 3.1,
  END = 4.3;

export class Opening {
  private el = document.createElement('div');
  private t = 0;
  private over = false;
  private keys: [number, Shot][];
  private quit = new AbortController();

  constructor(
    host: HTMLElement,
    private view: ConquestView,
    state: State,
    names: { me: string; foe: string },
    private onEnd: () => void,
  ) {
    const [mine, foe] = [state.planets[0], state.planets[1]],
      a = view.spot(mine),
      b = view.spot(foe),
      r = view.radius(mine),
      far = innerWidth < innerHeight ? 1.5 : 1,
      yaw = Math.atan2(a.x - b.x, a.z - b.z);
    this.keys = [
      [0, { ...a, yaw: yaw + 1.05, pitch: 0.2, distance: r * 8.5 * far }],
      [HOME, { ...a, yaw: yaw + 0.5, pitch: 0.28, distance: r * 7.6 * far }],
      [CROSS, { ...b, yaw: yaw - 0.45, pitch: 0.34, distance: r * 8.6 * far }],
      [END, view.wideShot()],
    ];
    this.el.className = 'op';
    this.el.innerHTML = `<i class="fn-bar top"></i><i class="fn-bar low"></i>
      <p class="op-me"><span>${tr('Tu Núcleo')}</span><b>${esc(names.me)}</b></p>
      <p class="op-foe"><span>${tr('Núcleo rival')}</span><b>${esc(names.foe)}</b></p>
      <button class="fn-skip">${tr('Saltar')}</button>`;
    host.appendChild(this.el);
    host.classList.add('opening');
    const o = { signal: this.quit.signal, capture: true };
    addEventListener('pointerdown', () => this.end(), o);
    addEventListener('keydown', () => this.end(), o);
    this.update(0);
  }

  update(dt: number) {
    if (this.over) return;
    const t = (this.t += dt);
    if (t >= END) return this.end();
    const i = this.keys.findIndex(([at]) => at > t),
      [t0, a] = this.keys[i - 1],
      [t1, b] = this.keys[i],
      k = (t - t0) / (t1 - t0),
      // el primer plano gira parejo; los otros arrancan y frenan
      e = i === 1 ? k : THREE.MathUtils.smootherstep(k, 0, 1),
      mix = (x: number, y: number) => x + (y - x) * e,
      turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)),
      hop = i === 2 ? Math.sin(e * Math.PI) : 0; // al cruzar pasa por encima de los planetas
    this.view.shoot({
      x: mix(a.x, b.x),
      z: mix(a.z, b.z),
      yaw: a.yaw + turn * e,
      pitch: mix(a.pitch, b.pitch) + hop * 0.12,
      distance: mix(a.distance, b.distance) + hop * 26,
    });
    this.el.dataset.at = t < HOME + 0.25 ? 'me' : t > CROSS - 0.75 && t < CROSS + 0.5 ? 'foe' : '';
  }

  end() {
    if (this.over) return;
    this.over = true;
    this.quit.abort();
    this.el.parentElement?.classList.remove('opening');
    this.el.remove();
    this.view.frameCamera(this.t < END); // si se saltó, sin viaje
    this.onEnd();
  }
  destroy() {
    this.over = true;
    this.quit.abort();
    this.el.remove();
  }
}

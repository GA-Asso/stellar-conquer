// El final de una batalla, contado con la cámara: el Núcleo que cae, la repetición a cámara rápida mientras Stellar
// comprueba la victoria, y los resultados. Solo dibuja: no decide nada.
import { LOCALE, tr } from '../i18n';
import type { FactionId } from '../world/factions';
import nova from '../world/img/nova.webp';
import pulsar from '../world/img/pulsar.webp';
import quasar from '../world/img/quasar.webp';
import * as THREE from 'three';
import { speak } from '../ui/audio';
import { COMMANDERS } from '../ui/guide';
import { apply, createState, MAX_TICKS, step, type LoggedCommand, type Planet, type State } from './sim';
import type { ConquestView } from './view';

const FIGURE: Record<FactionId, string> = { nova, pulsar, quasar };
const FALL = 3.4,
  REPLAY = 13,
  STAMP = 2.2;
const LINES = {
  won: [
    tr('¡El Núcleo es nuestro! Buen trabajo, piloto.'),
    tr('Así se conquista un planeta. Que lo vea toda la galaxia.'),
    tr('Ninguna defensa aguanta una flota bien mandada.'),
  ],
  lost: [
    tr('Hoy cayó nuestro Núcleo. Mañana caerá el suyo.'),
    tr('Retirada. Ya sabemos cómo pelean: la próxima es nuestra.'),
    tr('Una batalla no es la guerra. Prepara otra flota.'),
  ],
  tie: [tr('Nadie cedió. Esto se decide en la próxima.')],
};
export type Ending = 'won' | 'lost' | 'tie';
type Phase = 'fall' | 'replay' | 'hold' | 'stamp' | 'rest';

/** la misma batalla, vuelta a jugar desde la semilla con las órdenes guardadas */
class Replay {
  readonly state: State;
  private i = 0;
  private acc = 0;
  constructor(
    seed: number,
    map: number,
    private log: LoggedCommand[],
    private rate: number,
  ) {
    this.state = createState(seed, map);
  }
  get done() {
    return this.state.winner !== null || this.state.tick >= MAX_TICKS;
  }
  get alpha() {
    return this.done ? 0 : this.acc;
  }
  run(dt: number, hurry: boolean, view: ConquestView) {
    this.acc += dt * this.rate * (hurry ? 3 : 1);
    while (this.acc >= 1 && !this.done) {
      this.acc--;
      const s = this.state;
      while (this.log[this.i]?.tick === s.tick) {
        apply(s, this.log[this.i].side, this.log[this.i].cmd);
        this.i++;
      }
      step(s);
      // a esta velocidad solo se celebran las capturas: lo demás sería ruido
      s.events = s.events.filter(e => e.kind === 'captured');
      view.events(s);
      s.events = [];
    }
  }
}

export class Finale {
  private el = document.createElement('div');
  private phase: Phase = 'fall';
  private t = 0;
  private clock = 0;
  private boom = 0;
  private turn = 0;
  private replay: Replay | null = null;
  private confirmed: number | null = null;
  private from: { yaw: number; pitch: number; distance: number; x: number; z: number };
  private color: THREE.Color;
  private at: THREE.Vector3;
  private r: number;
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** `chain`: hay una comprobación en la red, y mientras tanto se enseña la repetición. `onRest` pide los resultados */
  constructor(
    host: HTMLElement,
    private view: ConquestView,
    private state: State,
    planet: Planet,
    private ending: Ending,
    side: FactionId,
    colors: { me: string; foe: string },
    private chain: boolean,
    private onRest: () => void,
  ) {
    this.color = new THREE.Color(ending === 'lost' ? colors.foe : colors.me);
    const spot = view.spot(planet);
    this.at = new THREE.Vector3(spot.x, 0, spot.z);
    this.r = view.radius(planet);
    this.from = view.shot;
    const lines = LINES[ending],
      line = lines[state.seed % lines.length],
      word = ending === 'won' ? tr('Victoria') : ending === 'lost' ? tr('Derrota') : tr('Empate');
    this.el.className = `fn fn-${ending}`;
    this.el.innerHTML = `<i class="fn-flash"></i><i class="fn-bar top"></i><i class="fn-bar low"></i>
      <div class="fn-hero"><img src="${FIGURE[side]}" alt=""><div><h2>${[...word].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</h2><p>${line}<small>${COMMANDERS[side].name}</small></p></div></div>
      <div class="fn-verify"><div><b>${tr('Stellar comprueba tu victoria')}</b><span>${tr('Tus {0} órdenes van camino a la red. Mira tu batalla a cámara rápida.', state.log.filter(l => l.side === 0).length)}</span></div><em id="fn-tick"></em><i><i id="fn-fill"></i></i></div>
      <div class="fn-stamp" role="status"></div>
      <button class="fn-skip">${tr('Saltar')}</button>`;
    host.appendChild(this.el);
    speak(line, side);
    this.el.querySelector('.fn-skip')!.addEventListener('click', () => this.rest());
    // sin movimiento: directo a los resultados
    if (this.calm) this.rest();
    else this.go('fall');
  }

  private go(p: Phase) {
    this.phase = p;
    this.t = 0;
    this.el.dataset.phase = p;
  }
  /** muestra los resultados; la cámara sigue girando despacio alrededor del planeta */
  private rest() {
    if (this.phase === 'rest') return;
    this.replay = null;
    this.from = this.view.shot;
    this.go('rest');
    this.onRest();
  }
  get resting() {
    return this.phase === 'rest';
  }
  /** estado que hay que dibujar: el de la repetición, si está en marcha */
  get shown(): { state: State; alpha: number } | null {
    return this.replay && { state: this.replay.state, alpha: this.replay.alpha };
  }

  /** la red ya respondió: `ledger` si dio la victoria, null si falló */
  answer(ledger: number | null) {
    if (this.phase === 'rest') return;
    if (ledger === null) {
      this.rest();
      return;
    }
    this.confirmed = ledger;
  }

  /** plano cercano que gira alrededor del planeta; `aside` lo aparta del centro para dejar sitio a los resultados */
  private close(k: number, near: number, aside = false) {
    const e = 1 - (1 - Math.min(1, k)) ** 3,
      f = this.from,
      mix = (a: number, b: number) => a + (b - a) * e,
      yaw = f.yaw + 0.5 * e + this.turn;
    const tall = innerWidth < 860,
      off = aside ? this.r * (tall ? 2.6 : 2.3) : 0,
      [sx, sz] = tall ? [Math.sin(yaw), Math.cos(yaw)] : [Math.cos(yaw), -Math.sin(yaw)];
    this.view.shoot({
      x: mix(f.x, this.at.x + sx * off),
      z: mix(f.z, this.at.z + sz * off),
      yaw,
      pitch: mix(f.pitch, 0.42),
      distance: mix(f.distance, this.r * near),
    });
  }
  private wide(k: number) {
    const e = 1 - (1 - Math.min(1, k)) ** 3,
      f = this.from,
      g = this.view.wideShot(),
      mix = (a: number, b: number) => a + (b - a) * e;
    this.view.shoot({
      x: mix(f.x, g.x),
      z: mix(f.z, g.z),
      yaw: mix(f.yaw, g.yaw),
      pitch: mix(f.pitch, g.pitch),
      distance: mix(f.distance, g.distance),
    });
  }
  private blast(power: number, color: THREE.Color) {
    const p = new THREE.Vector3()
      .randomDirection()
      .multiplyScalar(this.r * (1 + Math.random() * 0.5))
      .add(this.at);
    this.view.fx.explode(p, color, power);
  }

  update(dt: number) {
    this.t += dt;
    this.clock += dt;
    this.boom -= dt;
    if (this.phase === 'fall') {
      this.close(this.t / 1.9, 9);
      if (this.boom <= 0 && this.t < 2.4) {
        this.boom = 0.16;
        this.blast(9, this.color);
        if (Math.random() < 0.35) this.view.fx.wave(this.at, this.color, this.r * 5, 1.3);
      }
      if (this.t > FALL) {
        if (!this.chain) this.rest();
        else if (this.confirmed !== null) this.stamp();
        else {
          this.replay = new Replay(
            this.state.seed,
            this.state.map ?? 0,
            this.state.log,
            Math.max(40, this.state.tick / REPLAY),
          );
          this.from = this.view.shot;
          this.go('replay');
        }
      }
    } else if (this.phase === 'replay') {
      const r = this.replay!;
      this.wide(this.t / 1.2);
      r.run(dt, this.confirmed !== null, this.view);
      this.el.querySelector('#fn-tick')!.textContent = tr(
        '{0} s de {1}',
        Math.floor(r.state.tick / 10),
        Math.floor(this.state.tick / 10),
      );
      this.el.querySelector<HTMLElement>('#fn-fill')!.style.transform =
        `scaleX(${Math.min(1, r.state.tick / this.state.tick)})`;
      if (r.done) {
        this.replay = null;
        this.from = this.view.shot;
        if (this.confirmed !== null) this.stamp();
        else this.go('hold');
      }
    } else if (this.phase === 'hold') {
      // la repetición acabó y la red todavía no contesta
      this.turn += dt * 0.12;
      this.close(this.t / 2.4, 10);
      this.fireworks(0.8);
      this.el.querySelector('#fn-tick')!.textContent = tr('Esperando a que se cierre el ledger…');
      if (this.confirmed !== null) this.stamp();
    } else if (this.phase === 'stamp') {
      this.turn += dt * 0.12;
      this.close(1, 10);
      this.fireworks(0.3);
      if (this.t > STAMP) this.rest();
    } else if (!this.calm) {
      this.turn += dt * 0.07;
      this.close(this.t / 1.6, 10.5, true);
      if (this.ending === 'won' && this.t < 14) this.fireworks(1.1);
      else if (this.ending === 'lost' && this.t < 10 && this.boom <= 0) {
        this.boom = 0.7;
        this.blast(4, this.color);
      }
    }
  }
  private fireworks(every: number) {
    if (this.boom > 0) return;
    this.boom = every;
    const p = new THREE.Vector3()
      .randomDirection()
      .multiplyScalar(this.r * 2.4)
      .add(this.at);
    p.y = Math.abs(p.y) + this.r * 0.6;
    this.view.fx.explode(p, Math.random() < 0.5 ? this.color : new THREE.Color('#fdda24'), 6);
  }
  private stamp() {
    this.replay = null;
    this.from = this.view.shot;
    this.go('stamp');
    this.el.querySelector('.fn-stamp')!.innerHTML =
      `<b>${tr('Confirmado')}</b><span>${tr('Ledger {0} de Stellar', this.confirmed!.toLocaleString(LOCALE))}</span>`;
    this.view.fx.wave(this.at, new THREE.Color('#fdda24'), this.r * 7, 1.6);
  }

  destroy() {
    this.el.remove();
  }
}

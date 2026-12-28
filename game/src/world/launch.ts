// Entrada al universo: la nodriza despierta en el hangar del Observatorio, se abren las compuertas y sale al mapa.
// Dura unos doce segundos, se puede saltar y termina en el mismo encuadre con el que empieza el juego.
import * as THREE from 'three';
import './launch.css';
import { tr } from '../i18n';
import type { Effects } from '../conquest/fx';
import type { OrbitRig } from '../render/scene';
import { DEPTH, HALF, type Hangar } from './hangar';
import type { Mothership } from './mothership';

export interface LaunchScene {
  host: HTMLElement;
  scene: THREE.Scene;
  root: THREE.Group;
  rig: OrbitRig;
  fx: Effects;
  ship: Mothership;
  bay: Hangar;
  color: string;
  commander: { name: string; of: string; img: string };
  projects: number;
}

/** lugar de la nave en el hangar */
const BERTH = -13;
const ENGINES = 2.9,
  DOORS = 4.7,
  OPENED = 6.7,
  GO = 7.2,
  RUN = 1.3,
  FRONT = 6.1,
  OUTSIDE = GO + 1.12,
  TITLE = 9.1,
  HOME = 10.2,
  END = 12.4;
/** la nave acelera hasta la boca y frena, con la misma velocidad en el empalme, a esta distancia del centro */
const REST = 150,
  SPEED = ((HALF - BERTH) * 2) / RUN,
  BRAKE = ((REST - HALF) * 2) / SPEED;
const smooth = THREE.MathUtils.smoothstep,
  mix = THREE.MathUtils.lerp;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** avance por la pista a los `u` segundos de soltar la nave, y velocidad 0..1 */
export function run(u: number): { z: number; speed: number } {
  if (u <= 0) return { z: BERTH, speed: 0 };
  if (u < RUN) return { z: BERTH + (SPEED * u * u) / (2 * RUN), speed: u / RUN };
  const b = Math.min(BRAKE, u - RUN);
  return { z: HALF + SPEED * b - (SPEED * b * b) / (2 * BRAKE), speed: 1 - b / BRAKE };
}

export class Launch {
  readonly done: Promise<void>;
  over = false;
  /** lo que la escena toma de aquí mientras dura */
  speed = 0;
  fov = 50;
  alert = 0;
  private finish!: () => void;
  private t = 0;
  private line = -1;
  private leaving = false;
  private el = document.createElement('div');
  private bay: Hangar;
  private lights: { l: THREE.Light; k: number }[] = [];
  private env: number;
  private yaw: number;
  private eye = new THREE.Vector3();
  private look = new THREE.Vector3();
  private a = new THREE.Vector3();
  private v = new THREE.Vector3();
  private color: THREE.Color;
  private steam = new THREE.Color('#8fa4c8');

  constructor(private s: LaunchScene) {
    this.done = new Promise(ok => {
      this.finish = ok;
    });
    this.color = new THREE.Color(s.color);
    this.bay = s.bay;
    this.yaw = s.bay.group.rotation.y;
    this.bay.group.updateMatrixWorld();
    s.scene.traverse(o => {
      const l = o as THREE.Light;
      if (l.isLight) this.lights.push({ l, k: l.intensity });
    });
    this.env = s.scene.environmentIntensity;
    this.el.className = 'ln';
    this.el.style.setProperty('--me', s.color);
    const c = s.commander;
    this.el.innerHTML = `<ol class="ln-check">${[tr('Motores'), tr('Escudos'), tr('Compuertas')].map(x => `<li>${x}</li>`).join('')}</ol>
      <section class="ln-say" role="status"><img src="${c.img}" alt=""><div><b>${c.name}</b><span>${c.of}</span><p></p></div></section>
      <div class="ln-title"><strong>${tr('Universo Stellar')}</strong><small>${tr('{0} proyectos reales por explorar', s.projects)}</small></div>
      <button class="ln-skip">${tr('Saltar')}</button><i class="ln-curtain"></i>`;
    this.el.querySelector('button')!.addEventListener('click', () => this.skip());
    s.host.append(this.el);
    s.host.classList.add('cinema');
    addEventListener('keydown', this.key, true);
    this.update(0);
  }
  /** ninguna tecla llega al juego mientras dura; Escape, Intro y espacio la saltan */
  private key = (e: KeyboardEvent) => {
    if (document.querySelector('.ask') || e.metaKey || e.ctrlKey || e.key === 'Tab') return;
    e.stopImmediatePropagation();
    if (['Escape', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      this.skip();
    }
  };
  private skip() {
    if (this.leaving) return;
    this.leaving = true;
    this.el.classList.add('out');
    setTimeout(() => this.end(), 320); // lo que tarda el telón en cubrir la pantalla
  }
  private end() {
    if (this.over) return;
    this.t = END;
    this.place();
    this.dispose();
    this.finish();
  }

  /** punto del hangar en el mundo */
  private at(x: number, y: number, z: number, out: THREE.Vector3) {
    return this.bay.group.localToWorld(out.set(x, y, z));
  }

  private place() {
    const u = this.t - GO,
      { z, speed } = run(u),
      g = this.s.ship.group,
      up = smooth(z, HALF, REST);
    // sube del hangar al plano del mapa, con el morro arriba mientras asciende
    this.at(
      0,
      up * (4 - DEPTH) + (this.t < GO ? Math.sin(this.t * 1.6) * 0.12 * smooth(this.t, ENGINES, DOORS) : 0),
      z,
      g.position,
    );
    const climb = Math.sin(up * Math.PI) * 0.42;
    g.rotation.set(-climb, this.yaw, Math.sin(up * Math.PI) * 0.5, 'YXZ');
    this.speed = speed;
  }

  update(dt: number) {
    if (this.over) return;
    const t = (this.t += dt),
      { rig, fx } = this.s,
      tall = Math.max(0, 1 - rig.camera.aspect);
    this.place();
    const ship = this.s.ship.group.position,
      out = t >= OUTSIDE;
    const power = smooth(t, 0.5, 2.6),
      open = smooth(t, DOORS, OPENED),
      free = smooth(t, DOORS - 0.7, DOORS + 0.3);
    this.bay.update(t, power, open, free);
    this.alert = smooth(t, 1.2, 2.2) * (1 - smooth(t, GO, GO + 1));
    // a oscuras al principio; fuera vuelve la luz del sol
    // las toberas prenden con un fogonazo, se quedan al ralentí y rugen al soltar la nave
    const spark = smooth(t, ENGINES + 0.1, ENGINES + 0.45);
    this.s.ship.burn(
      t >= OUTSIDE + 1.5
        ? 1
        : spark *
            (0.42 +
              0.9 * (1 - smooth(t, ENGINES + 0.45, ENGINES + 1.3)) * (0.8 + 0.2 * Math.sin(t * 61)) +
              0.75 * smooth(t, GO - 0.5, GO + 0.2)),
    );
    const light = out ? 1 : 0.1 + power * 0.32 + open * 0.16;
    for (const { l, k } of this.lights) l.intensity = k * light;
    this.s.scene.environmentIntensity = this.env * (out ? 1 : 0.25 + power * 0.55);

    // vapor de los brazos al soltar y chispas de los motores
    if (t > DOORS - 0.8 && t < DOORS + 0.5)
      for (const s of [-1, 1]) {
        this.a.set(s * 3.6, 1.4, Math.random() < 0.5 ? -15.5 : -9);
        this.at(this.a.x, this.a.y, this.a.z, this.a);
        this.v
          .set(s * (2 + Math.random() * 4), -2 - Math.random() * 3, (Math.random() - 0.5) * 3)
          .applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
        fx.spark(this.a, this.v, this.steam, 1.3, 0.8);
      }
    if (t > ENGINES && t < GO + RUN + 1.2 && Math.random() < 0.7) {
      const k = t > GO ? 1 : 0.35;
      this.s.ship.group.localToWorld(this.a.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, -8.6));
      this.v
        .set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, -18 * k - 6)
        .applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
      fx.spark(this.a, this.v, this.color, 0.7 * k + 0.25, 0.5);
    }

    // planos: el costado mientras se encienden las luces, el fuego de las toberas, las compuertas desde atrás, la proa de
    // frente, la nave pasando por encima de la cámara y la salida vista desde fuera
    const tremble =
      smooth(t, GO - 0.3, GO + 0.6) * (out ? 0 : 1) * 0.2 +
      smooth(t, ENGINES, ENGINES + 0.25) * (1 - smooth(t, ENGINES + 0.6, ENGINES + 1.5)) * 0.08;
    let k = 1,
      fov = 50;
    if (t < ENGINES) {
      const p = t / ENGINES;
      this.at(mix(6.2, 8.4, p), mix(-3.4, -2.2, p), mix(9, -3.5, p), this.eye);
      this.at(0, mix(0.6, 0.2, p), mix(-3, -13, p), this.look);
      fov = 46 + tall * 34;
    } else if (t < DOORS) {
      const p = (t - ENGINES) / (DOORS - ENGINES);
      this.at(mix(-5.2, -4.2, p) * (1 - tall * 0.5), mix(2.2, 3, p), mix(-26.5, -28, p), this.eye);
      this.at(0, -0.2, -15, this.look);
      fov = 46 + tall * 44;
    } else if (t < FRONT) {
      const p = smooth(t, DOORS, FRONT);
      // desde el suelo y a un lado: así caben la nave, la boca y los planetas. De pie, casi en el centro
      this.at(mix(7.4, 6.4, p) * (1 - tall * 0.9), mix(-5.8, -5.2, p), mix(-28.6, -27.4, p), this.eye);
      this.at(mix(0, 1, p) * (1 - tall), mix(1.5, 2.6, p) + tall * 1.5, HALF, this.look);
      fov = 54 + tall * 40;
    } else if (t < GO) {
      const p = smooth(t, FRONT, GO);
      this.at(mix(4.8, 4, p) * (1 - tall * 0.4), mix(-2.6, -3.2, p), mix(6.5, 4.8, p), this.eye);
      this.at(0, 0.2, -9, this.look);
      fov = 52 + tall * 44;
    } else if (!out) {
      const p = t - GO;
      this.at(2.4 * (1 - tall), -6.3, mix(-3, -1, p), this.eye);
      this.at(0, mix(9, 1.2, smooth(p, 0.1, 0.95)), HALF, this.look);
      fov = 62 + tall * 34 + smooth(p, 0.3, 1.1) * 10;
    } else {
      const p = t - OUTSIDE;
      this.at((19 - p * 2.6) * (1 - tall * 0.35), 2 + p * 5.4, 78 + p * 25, this.eye);
      this.look.copy(ship);
      k = 1 - smooth(t, HOME, END);
      fov = 50 + tall * 26 * k;
    }
    this.eye.x += Math.sin(t * 71) * tremble;
    this.eye.y += Math.sin(t * 59 + 1) * tremble;
    this.fov = fov;
    rig.pose = { eye: this.eye, look: this.look, k };
    rig.lookAt(ship.x, ship.z);

    const n = t < 0.7 ? -1 : t < 3.9 ? 0 : t < 6.3 ? 1 : t < TITLE - 0.2 ? 2 : 3;
    if (n !== this.line) this.say(n);
    this.el
      .querySelectorAll('li')
      .forEach((li, i) => li.classList.toggle('on', t > [ENGINES + 0.2, DOORS - 0.8, OPENED - 0.3][i]));
    this.el.classList.toggle('title', t > TITLE && t < END - 0.7);
    if (t > END) this.end();
  }
  private say(n: number) {
    this.line = n;
    const text = [
      tr('Nodriza lista. Encendiendo motores y escudos.'),
      tr('Abriendo compuertas. Todo lo que verás ahí fuera se construye en Stellar.'),
      tr('Es hora de explorar el universo Stellar. ¡Despega!'),
    ][n];
    const box = this.el.querySelector<HTMLElement>('.ln-say')!;
    box.classList.toggle('on', !!text);
    if (text) this.el.querySelector('p')!.textContent = text;
    this.el.classList.toggle('flying', n === 3);
  }

  dispose() {
    if (this.over) return;
    this.over = true;
    removeEventListener('keydown', this.key, true);
    for (const { l, k } of this.lights) l.intensity = k;
    this.s.scene.environmentIntensity = this.env;
    this.s.rig.pose = null;
    this.s.ship.group.rotation.set(0, this.yaw, 0, 'XYZ');
    this.speed = 0;
    this.alert = 0;
    this.s.ship.burn(1);
    this.el.remove();
    this.s.host.classList.remove('cinema');
  }
}

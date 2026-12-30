// Entrada al universo: el robot mira los mundos desde el mirador del Observatorio, baja al hangar, arranca la nave desde la cabina
// y sale. La cámara se queda detrás de la nave, en la misma vista con la que se juega: no hay salto al tomar el mando.
// La primera vez en la pestaña dura unos quince segundos; las siguientes empieza en la cabina. Se puede saltar.
import * as THREE from 'three';
import './launch.css';
import { tr } from '../i18n';
import type { Effects } from '../conquest/fx';
import { materialsFor } from '../conquest/models';
import type { OrbitRig } from '../render/scene';
import { buildRobot, type Robot } from '../surface/models';
import type { Cockpit } from './cockpit';
import { buildCrew } from './crew';
import { DEPTH, HALF, type Hangar } from './hangar';
import { buildLookout, vantage, type Lookout } from './lookout';
import type { Mothership } from './mothership';

export interface LaunchScene {
  host: HTMLElement;
  scene: THREE.Scene;
  root: THREE.Group;
  rig: OrbitRig;
  fx: Effects;
  ship: Mothership;
  bay: Hangar;
  cockpit: Cockpit;
  color: string;
  commander: { name: string; of: string; img: string };
  projects: number;
  /** los mundos grandes: por el ventanal se ven los de verdad */
  worlds: THREE.Vector3[];
  /** el plano con el que se vuela: ahí termina la cinemática. En el mapa no hay ninguno y se vuelve al suyo */
  flight: { eye: THREE.Vector3; look: THREE.Vector3; seat: 'chase' | 'cabin' | 'map' };
}

/** lugar de la nave en el hangar */
const BERTH = -13;
/** cuándo empieza cada plano: la cara del robot, el hangar, la cabina, las toberas y la nave desde atrás */
const FACE = 2.8,
  WALK = 3.7,
  HALL = 5,
  CABIN = 7.1,
  FIRE = 9.3,
  BEHIND = 10.3;
/** lo que pasa mientras: se prende el motor, se abren las compuertas y se suelta la nave */
const ENGINES = 8.6,
  DOORS = 8.3,
  OPENED = 10.5,
  GO = 11,
  RUN = 1.3,
  TITLE = 13,
  HOME = 13.4,
  END = 15.6;
/** la nave acelera hasta la boca y frena, con la misma velocidad en el empalme, a esta distancia del centro */
const REST = 150,
  SPEED = ((HALF - BERTH) * 2) / RUN,
  BRAKE = ((REST - HALF) * 2) / SPEED;
/** el suelo del hangar */
const FLOOR = -6.98;
const SEEN = 'stellar-conquer.launch';
const smooth = THREE.MathUtils.smoothstep,
  mix = THREE.MathUtils.lerp;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** ¿ya se vio entera en esta pestaña? */
function again(): boolean {
  try {
    const seen = !!sessionStorage.getItem(SEEN);
    sessionStorage.setItem(SEEN, '1');
    return seen;
  } catch {
    return false;
  }
}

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
  private room: Lookout | null = null;
  private robot: Robot | null = null;
  private crew: ReturnType<typeof buildCrew>;
  private frames = 0;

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
    this.crew = buildCrew(this.color);
    s.cockpit.group.add(this.crew.group);
    if (again()) this.t = CABIN;
    else {
      const { at, yaw } = vantage(s.worlds);
      this.room = buildLookout(this.color, new THREE.Color('#9db8ff'));
      this.room.group.position.copy(at).setY(at.y - 5);
      this.room.group.rotation.y = yaw;
      this.robot = buildRobot(materialsFor(this.color), this.color);
      this.room.group.add(this.robot.group);
      s.root.add(this.room.group);
      this.room.group.updateMatrixWorld();
    }
    this.el.className = 'ln';
    this.el.style.setProperty('--me', s.color);
    const c = s.commander;
    this.el.innerHTML = `<div class="ln-place">${tr('Observatorio Raven')}</div><ol class="ln-check">${[tr('Motores'), tr('Escudos'), tr('Compuertas')].map(x => `<li>${x}</li>`).join('')}</ol>
      <section class="ln-say" role="status"><img src="${c.img}" alt=""><div><b>${c.name}</b><span>${c.of}</span><p></p></div></section>
      <div class="ln-title"><strong>${tr('Universo Stellar')}</strong><small>${tr('{0} proyectos reales por explorar', s.projects)}</small></div>
      <button class="ln-skip">${tr('Saltar')}</button><i class="ln-curtain"></i>`;
    this.el.querySelector('button')!.addEventListener('click', () => this.skip());
    s.host.append(this.el);
    s.host.classList.add('cinema');
    addEventListener('keydown', this.key, true);
    this.update(0);
  }
  /** se ve desde los ojos del robot: hay que dibujar la cabina y no el casco */
  get inside() {
    // los dos primeros cuadros van tras el telón: se dibuja todo una vez para que luego no dé tirones
    return (
      this.frames < 3 || (this.t >= CABIN && this.t < FIRE) || (this.t >= BEHIND && this.s.flight.seat === 'cabin')
    );
  }
  /** la cámara de vuelo ya puede ir con la nave */
  get riding() {
    return this.s.flight.seat !== 'map' && this.t > GO + 1;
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
      up * (4 - DEPTH) + (this.t < GO ? Math.sin(this.t * 1.6) * 0.12 * smooth(this.t, ENGINES, DOORS + 1) : 0),
      z,
      g.position,
    );
    const climb = Math.sin(up * Math.PI) * 0.3;
    g.rotation.set(-climb, this.yaw, Math.sin(up * Math.PI * 2) * 0.22, 'YXZ');
    this.speed = speed;
  }

  /** el robot mira por el ventanal, se da la vuelta y va hacia la puerta; luego cruza el hangar hasta su nave */
  private act(dt: number) {
    const { robot, room, t } = this;
    if (!robot || !room) return;
    const g = robot.group;
    if (t < HALL) {
      const turn = smooth(t, WALK - 0.15, WALK + 0.75),
        go = smooth(t, WALK + 0.35, WALK + 0.9);
      robot.pose(dt, go * 0.55, 0, 0);
      g.rotation.y = Math.PI * (1 - turn) + Math.sin(t * 0.9) * 0.05 * (1 - turn);
      g.position.set(0.5, 0, -2.1 + Math.max(0, t - WALK - 0.5) * 2);
    } else {
      if (g.parent !== this.bay.group) {
        this.bay.group.add(g);
        g.scale.setScalar(0.62);
      }
      robot.pose(dt, 0.55, 0, 0);
      g.rotation.y = Math.PI;
      g.position.set(0.7, FLOOR, 1.6 - (t - HALL) * 1.5);
    }
    g.visible = t < CABIN;
    room.group.visible = t < HALL;
    room.update(t, smooth(t, WALK + 0.2, WALK + 1.1));
  }

  update(dt: number) {
    if (this.over) return;
    const t = (this.t += dt),
      { rig, fx, cockpit, flight } = this.s,
      tall = Math.max(0, 1 - rig.camera.aspect);
    this.frames++;
    this.place();
    this.act(dt);
    const ship = this.s.ship.group.position,
      { z } = run(t - GO),
      out = z > HALF + 6;
    const power = smooth(t, HALL - 0.3, HALL + 1.7),
      open = smooth(t, DOORS, OPENED),
      free = smooth(t, GO - 0.8, GO - 0.1);
    this.bay.update(t, power, open, free);
    this.alert = smooth(t, CABIN + 0.4, CABIN + 1.4) * (1 - smooth(t, GO, GO + 1));
    // las toberas prenden con un fogonazo, se quedan al ralentí y rugen al soltar la nave
    const spark = smooth(t, ENGINES + 0.1, ENGINES + 0.45);
    this.s.ship.burn(
      out
        ? 1
        : spark *
            (0.42 +
              0.9 * (1 - smooth(t, FIRE + 0.2, FIRE + 1)) * (0.8 + 0.2 * Math.sin(t * 61)) +
              0.75 * smooth(t, GO - 0.5, GO + 0.2)),
    );
    // el tablero despierta por partes y la mano empuja la palanca
    cockpit.power(
      this.t < FIRE
        ? smooth(t, CABIN + 0.25, CABIN + 0.95) * (t < CABIN + 0.8 && Math.sin(t * 47) < -0.3 ? 0.35 : 1)
        : 1,
    );
    const push = smooth(t, ENGINES - 0.5, ENGINES + 0.25);
    this.crew.update(t, push, smooth(t, HOME, END - 0.3));
    // a oscuras en el mirador y al encenderse el hangar; fuera vuelve la luz del sol
    const light = out ? 1 : t < HALL ? 0.16 : 0.1 + power * 0.32 + open * 0.16;
    for (const { l, k } of this.lights) l.intensity = k * light;
    this.s.scene.environmentIntensity = this.env * (out ? 1 : t < HALL ? 0.4 : 0.25 + power * 0.55);

    // vapor de los brazos al soltar y chispas de los motores
    if (t > GO - 0.9 && t < GO + 0.4)
      for (const s of [-1, 1]) {
        this.a.set(s * 3.6, 1.4, Math.random() < 0.5 ? -15.5 : -9);
        this.at(this.a.x, this.a.y, this.a.z, this.a);
        this.v
          .set(s * (2 + Math.random() * 4), -2 - Math.random() * 3, (Math.random() - 0.5) * 3)
          .applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
        fx.spark(this.a, this.v, this.steam, 1.3, 0.8);
      }
    if (t > ENGINES && t < GO + RUN + 0.6 && !this.inside && Math.random() < 0.7) {
      const k = t > GO ? 1 : 0.35;
      this.s.ship.group.localToWorld(this.a.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, -8.6));
      this.v
        .set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, -18 * k - 6)
        .applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
      fx.spark(this.a, this.v, this.color, 0.7 * k + 0.25, 0.5);
    }

    const tremble =
      smooth(t, GO - 0.3, GO + 0.4) * (1 - smooth(z, HALF, HALF + 40)) * 0.09 +
      smooth(t, ENGINES, ENGINES + 0.25) * (1 - smooth(t, ENGINES + 0.9, ENGINES + 1.8)) * 0.05;
    let k = 1,
      fov = 50;
    if (t < FACE && this.room) {
      // de espaldas ante el ventanal: la cámara se acerca despacio
      const p = t / FACE,
        r = this.room.group;
      r.localToWorld(this.eye.set(mix(2.9, 2.1, p) * (1 - tall * 0.8), mix(2.5, 2.3, p), mix(6.6, 4.3, p)));
      r.localToWorld(this.look.set(mix(-0.5, -0.2, p), mix(3.1, 3.2, p), -5));
      fov = 48 + tall * 30;
    } else if (t < HALL && this.room) {
      // de frente: mira, se gira y se va hacia la puerta, que se abre
      const p = (t - FACE) / (HALL - FACE),
        r = this.room.group;
      r.localToWorld(this.eye.set(mix(-1.3, -0.9, p) * (1 - tall * 0.4), mix(2.3, 2.35, p), mix(-5, -4.6, p)));
      r.localToWorld(this.look.set(mix(0.85, 0.4, p) + tall * 0.5, mix(2.42, 2.2, p), 0));
      fov = 42 + tall * 22;
    } else if (t < CABIN) {
      // detrás del robot, a ras de suelo: la nave le queda enorme
      const p = (t - HALL) / (CABIN - HALL);
      this.at(mix(2.3, 1.7, p) * (1 - tall * 0.75), FLOOR + mix(0.75, 1.1, p), mix(5.2, 2.5, p), this.eye);
      this.at(mix(-0.5, 0, p), mix(-2.4, -1, p), -12, this.look);
      fov = 50 + tall * 34;
    } else if (this.inside) {
      // desde los ojos del robot: baja la vista a la palanca y la levanta hacia las compuertas
      const down = t < FIRE ? 0.36 * smooth(t, CABIN - 0.4, CABIN + 0.3) * (1 - smooth(t, ENGINES, ENGINES + 0.6)) : 0;
      this.ahead.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.eye.copy(ship).addScaledVector(this.ahead, 0.6).y += 0.95;
      this.look.copy(this.eye).addScaledVector(this.ahead, 70);
      this.look.y -= 70 * Math.tan(down);
      if (this.riding) {
        this.eye.lerp(flight.eye, smooth(t, HOME, END));
        this.look.lerp(flight.look, smooth(t, HOME, END));
      }
      cockpit.group.rotation.x = down;
      fov = 62 - 12 * smooth(t, GO + 1, GO + 1.9);
    } else if (t < BEHIND) {
      const p = (t - FIRE) / (BEHIND - FIRE);
      this.at(mix(-5.2, -4.2, p) * (1 - tall * 0.5), mix(2.2, 3, p), mix(-26.5, -28, p), this.eye);
      this.at(0, -0.2, -15, this.look);
      fov = 46 + tall * 44;
    } else {
      // desde atrás y abajo, con la boca abierta al fondo; la cámara sale con la nave y ya no la suelta
      const p = smooth(t, BEHIND, GO + 0.2),
        lag = smooth(t, GO, GO + 0.7) * (1 - smooth(t, GO + 1.2, GO + 3)) * 4,
        near = smooth(t, GO + 0.9, GO + 2.9);
      this.v.copy(ship);
      this.bay.group.worldToLocal(this.v);
      this.at(
        this.v.x + mix(6, 2.6, p) * (1 - near) * (1 - tall * 0.8),
        this.v.y + mix(mix(-3.6, 1.6, p), 4.2, near),
        this.v.z - mix(15.4, 13.6, p) - lag,
        this.eye,
      );
      this.at(this.v.x + mix(0.8, 0, p) * (1 - tall), this.v.y + mix(1.4, 0.6, near), this.v.z + 44, this.look);
      fov = 54 + tall * 34 * (1 - near) - 4 * near;
      if (flight.seat === 'map') k = 1 - smooth(t, HOME, END);
      else {
        this.eye.lerp(flight.eye, near);
        this.look.lerp(flight.look, near);
      }
    }
    if (!this.inside) cockpit.group.rotation.x = 0;
    this.eye.x += Math.sin(t * 71) * tremble;
    this.eye.y += Math.sin(t * 59 + 1) * tremble;
    this.fov = fov;
    rig.pose = { eye: this.eye, look: this.look, k };
    rig.lookAt(ship.x, ship.z);

    const n = t < CABIN + 0.2 ? -1 : t < FIRE ? 0 : t < GO + 0.1 ? 1 : t < TITLE - 0.2 ? 2 : 3;
    if (n !== this.line) this.say(n);
    this.el
      .querySelectorAll('li')
      .forEach((li, i) => li.classList.toggle('on', t > [ENGINES + 0.2, FIRE, OPENED - 0.3][i]));
    this.el.classList.toggle('place', t > 0.5 && t < FACE - 0.3);
    this.el.classList.toggle('aboard', t > CABIN);
    this.el.classList.toggle('title', t > TITLE && t < END - 0.6);
    if (t > END) this.end();
  }
  private ahead = new THREE.Vector3();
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
    this.crew.dispose();
    this.s.cockpit.group.rotation.x = 0;
    this.s.cockpit.power(1);
    this.robot?.group.removeFromParent();
    this.room?.dispose();
    this.el.remove();
    this.s.host.classList.remove('cinema');
  }
}

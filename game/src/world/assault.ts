// Comienzo de una conquista: la nodriza suelta sus escuadrones, rompe el escudo del planeta y empieza la guerra. Dura
// unos seis segundos, los mismos en que Stellar abre la batalla, y se puede saltar.
import { esc } from '../ui/esc';
import * as THREE from 'three';
import './assault.css';
import { tr } from '../i18n';
import type { Effects } from '../conquest/fx';
import type { OrbitRig } from '../render/scene';
import type { Mothership } from './mothership';
import { approach, Orbit, Squadron } from './squadron';

export interface AssaultScene {
  host: HTMLElement;
  root: THREE.Group;
  rig: OrbitRig;
  fx: Effects;
  ship: Mothership;
  planet: THREE.Vector3;
  size: number;
  me: { name: string; color: string; commander: string };
  foe: { name: string; color: string };
  target: string;
}

const LAUNCH = 0.7,
  BLAST = 3.5,
  DIVE = 5.4,
  END = 6.2,
  ATTACKERS = 15,
  GUARDS = 6;
const smooth = (t: number, a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Assault {
  readonly done: Promise<void>;
  private finish!: () => void;
  private t = 0;
  private shot = 0;
  private blasted = false;
  private over = false;
  private el = document.createElement('div');
  private mine: Squadron;
  private theirs: Squadron;
  private shield: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private wings: { orbit: Orbit; hangar: number; at: number }[] = [];
  private guards: { orbit: Orbit; dies: number; dead: boolean }[] = [];
  private from: { yaw: number; pitch: number; distance: number; x: number; y: number; z: number };
  private yaw: number;
  private me: THREE.Color;
  private foe: THREE.Color;
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private c = new THREE.Vector3();

  constructor(private s: AssaultScene) {
    this.done = new Promise(ok => {
      this.finish = ok;
    });
    this.me = new THREE.Color(s.me.color);
    this.foe = new THREE.Color(s.foe.color);
    this.mine = new Squadron(ATTACKERS, this.me);
    this.theirs = new Squadron(GUARDS, this.foe);
    this.shield = new THREE.Mesh(
      new THREE.SphereGeometry(s.size * 1.14, 48, 32),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uC: { value: this.foe }, uK: { value: 0 }, uT: { value: 0 } },
        vertexShader:
          'varying vec3 vN, vV, vP; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); vP = normalize(position); gl_Position = projectionMatrix * m; }',
        fragmentShader: `varying vec3 vN, vV, vP; uniform vec3 uC; uniform float uK, uT;
        void main() { float f = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))), 2.4); float g = smoothstep(0.86, 1.0, sin(vP.y * 46.0 + uT * 3.0)) * 0.22; gl_FragColor = vec4(uC * (f * 1.5 + g) * uK, 1.0); }`,
      }),
    );
    this.shield.position.copy(s.planet);
    s.root.add(this.mine.group, this.theirs.group, this.shield);
    for (let i = 0; i < ATTACKERS; i++)
      this.wings.push({
        hangar: i % 3,
        at: LAUNCH + Math.floor(i / 3) * 0.26 + (i % 3) * 0.07,
        orbit: new Orbit(
          s.planet,
          s.size * 1.3 + 1.6 + (i % 4) * 0.8,
          1.25 + (i % 5) * 0.09,
          i * 2.4,
          0.25 + (i % 5) * 0.32,
          i * 1.1,
        ),
      });
    for (let i = 0; i < GUARDS; i++)
      this.guards.push({
        dies: 2.7 + i * 0.42,
        dead: false,
        orbit: new Orbit(s.planet, s.size * 1.3 + 2.2 + (i % 3), -1.15, i * 1.05, 0.5 + i * 0.35, i * 2),
      });
    const aim = s.rig.aim,
      ship = s.ship.group.position,
      back = Math.atan2(ship.x - s.planet.x, ship.z - s.planet.z) + 0.62;
    this.from = aim;
    this.yaw = aim.yaw + Math.atan2(Math.sin(back - aim.yaw), Math.cos(back - aim.yaw)); // por el lado corto
    this.el.className = 'as';
    this.el.style.setProperty('--me', s.me.color);
    this.el.style.setProperty('--foe', s.foe.color);
    this.el.innerHTML = `<p class="as-order"><b>${s.me.commander}</b> ${tr('Todos los escuadrones, ¡al ataque!')}</p>
      <div class="as-war" role="status"></div><button class="as-skip">${tr('Saltar')}</button><i class="as-flash"></i>`;
    this.el.querySelector('button')!.addEventListener('click', () => this.end());
    s.host.append(this.el);
    s.host.classList.add('cinema');
    addEventListener('keydown', this.key);
    if (calm()) {
      this.announce();
      setTimeout(() => this.end(), 1600);
    }
  }
  private key = (e: KeyboardEvent) => {
    if (['Escape', 'Enter', ' '].includes(e.key) && !document.querySelector('.ask')) {
      e.preventDefault();
      this.end();
    }
  };

  /** cuánto brillan los hangares */
  get alert() {
    return smooth(this.t, 0.1, 0.6) * (1 - smooth(this.t, 2.4, 3));
  }

  private announce() {
    if (this.el.classList.contains('on')) return;
    const { me, foe, target } = this.s;
    this.el.querySelector('.as-war')!.innerHTML =
      `<strong>${tr('¡Empezó la guerra!')}</strong><span><b>${esc(me.name)}</b> ${tr('contra')} <em>${esc(foe.name)}</em></span><small>${tr('La batalla por {0}', esc(target))}</small>`;
    this.el.classList.add('on');
  }
  private end() {
    if (this.over) return;
    this.over = true;
    this.announce();
    this.el.classList.add('out');
    removeEventListener('keydown', this.key);
    setTimeout(() => this.finish(), 380); // lo que tarda el destello en cubrir la pantalla
  }

  update(dt: number) {
    if (calm()) return;
    const { rig, fx, ship, planet, size } = this.s,
      t = (this.t += dt),
      g = ship.group;
    // la nodriza encara el planeta y guarda distancia
    this.a.copy(planet).sub(g.position).setY(0);
    const gap = this.a.length() || 1,
      want = Math.atan2(this.a.x, this.a.z),
      turn = want - g.rotation.y,
      keep = size * 1.5 + 15;
    g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 4);
    if (gap < keep) g.position.addScaledVector(this.a, (-(keep - gap) / gap) * Math.min(1, dt * 3));
    g.updateMatrixWorld();

    for (let i = 0; i < ATTACKERS; i++) {
      const w = this.wings[i],
        u = t - w.at;
      if (u < 0) continue;
      const h = ship.hangars[w.hangar];
      this.wing(w, h, u, this.a);
      this.wing(w, h, u + 0.03, this.b);
      this.mine.set(i, this.a, this.b, 0.52 * smooth(u, 0, 0.35), Math.sin(u * 3 + i) * 0.5);
      if (u < 1.5) fx.spark(this.a, this.c.set(0, 0, 0), this.me, 0.7, 0.3);
    }
    for (let i = 0; i < GUARDS; i++) {
      const w = this.guards[i],
        u = t - 1.1 - i * 0.08;
      if (u < 0 || w.dead) continue;
      w.orbit.at(u, this.a);
      w.orbit.at(u + 0.03, this.b);
      if (t > w.dies) {
        w.dead = true;
        this.theirs.hide(i);
        fx.explode(this.a, this.foe, 3);
        continue;
      }
      const rise = smooth(u, 0, 0.8);
      this.a.lerpVectors(planet, this.a, rise);
      this.b.lerpVectors(planet, this.b, Math.min(1, rise + 0.03));
      this.theirs.set(i, this.a, this.b, 0.52);
    }
    // ráfagas de los cazas contra el escudo y, cuando cae, contra la superficie
    this.shot -= dt;
    if (t > 2 && t < END && this.shot <= 0) {
      this.shot = 0.055;
      const i = Math.floor(Math.random() * ATTACKERS),
        w = this.wings[i];
      if (t - w.at > 1.4) {
        this.wing(w, ship.hangars[w.hangar], t - w.at, this.a);
        this.b
          .randomDirection()
          .multiplyScalar(0.45)
          .add(this.c.copy(this.a).sub(planet).normalize())
          .normalize()
          .multiplyScalar(size * (this.blasted ? 1.01 : 1.14))
          .add(planet);
        fx.beam(this.a, this.b, this.me, 0.055);
        fx.explode(this.b, this.blasted ? this.me : this.foe, 0.2);
      }
    }
    // la lanza carga y dispara: el escudo revienta
    const muzzle = this.c.copy(ship.muzzle).applyMatrix4(g.matrixWorld);
    if (t > BLAST - 0.8 && t < BLAST) {
      this.a.randomDirection().multiplyScalar(2.4);
      this.b.copy(this.a).multiplyScalar(-3);
      fx.spark(this.a.add(muzzle), this.b, this.me, 0.8, 0.32);
    }
    if (t > BLAST && t < BLAST + 0.42) {
      this.a.copy(muzzle).sub(planet).normalize().multiplyScalar(size).add(planet);
      fx.beam(muzzle, this.a, this.me, 0.42);
      if (!this.blasted) {
        this.blasted = true;
        fx.explode(this.a, this.me, 13);
        fx.wave(planet, this.foe, size * 5, 1.3);
        fx.wave(planet, this.me, size * 3.2, 0.9);
        for (let i = 0; i < 90; i++) {
          this.b.randomDirection();
          fx.spark(
            this.a
              .copy(this.b)
              .multiplyScalar(size * 1.14)
              .add(planet),
            this.b.multiplyScalar(6 + Math.random() * 9),
            this.foe,
            1.1,
            0.9,
          );
        }
        rig.shake(0.75);
        this.announce();
      }
    }
    const m = this.shield.material.uniforms;
    this.shield.visible = !this.blasted || t < BLAST + 0.3;
    m.uT.value = t;
    m.uK.value = this.blasted
      ? Math.max(0, 1.6 - (t - BLAST) * 6)
      : smooth(t, 0.9, 1.7) * (0.75 + Math.random() * 0.18);

    // cámara: detrás de la nodriza, después sobre el planeta y al final cae hacia él
    const near = smooth(t, 0, 1),
      over = smooth(t, 1.5, 3.3),
      dive = smooth(t, DIVE, END + 0.3),
      mix = THREE.MathUtils.lerp;
    const x = mix(g.position.x, planet.x, 0.12 + over * 0.68 + dive * 0.2),
      z = mix(g.position.z, planet.z, 0.12 + over * 0.68 + dive * 0.2);
    rig.lookAt(mix(this.from.x, x, near), mix(this.from.z, z, near), mix(this.from.y, planet.y, near));
    rig.frame(
      mix(this.from.yaw, this.yaw, near) + over * 0.42 + t * 0.035,
      mix(this.from.pitch, 0.3, near) - over * 0.06,
      mix(mix(this.from.distance, 25, near), size * 3.4 + 17, over) *
        (1 - dive * 0.62) *
        THREE.MathUtils.clamp(1.1 / rig.camera.aspect, 1, 1.6),
    ); // en vertical, más lejos
    if (t > END) this.end();
  }
  private wing(w: { orbit: Orbit }, h: { at: THREE.Vector3; out: THREE.Vector3 }, u: number, res: THREE.Vector3) {
    const fly = 1.45;
    if (u >= fly) return w.orbit.at(u - fly, res);
    const m = this.s.ship.group.matrixWorld;
    const at = h.at.clone().applyMatrix4(m),
      out = h.out.clone().transformDirection(m);
    return approach(at, out, w.orbit, u / fly, res);
  }

  dispose() {
    removeEventListener('keydown', this.key);
    this.mine.dispose();
    this.theirs.dispose();
    this.shield.removeFromParent();
    this.shield.geometry.dispose();
    this.shield.material.dispose();
    this.el.remove();
    this.s.host.classList.remove('cinema');
  }
}

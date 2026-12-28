// Un mundo que se recorre a pie: la nave baja, salen los robots y el piloto explora a su aire. Encender las cuatro torres en
// el orden correcto enseña cómo funciona el proyecto; los datos que flotan por el mapa son los que publica Raven.
import * as THREE from 'three';
import './surface.css';
import { LOCALE, tr } from '../i18n';
import { Effects } from '../conquest/fx';
import { fighter, materialsFor } from '../conquest/models';
import type { SpaceScene } from '../render/scene';
import { chime, soundButton } from '../ui/audio';
import { esc } from '../ui/esc';
import { Stick } from '../ui/stick';
import type { RavenProject } from '../world/atlas';
import type { WorldNode } from '../world/ecosystem';
import {
  ascent,
  BOARDED,
  boardingAt,
  descent,
  disembark,
  DOOR,
  embark,
  FOOT_Z,
  GONE,
  HOVER,
  LANDED,
  RAMP,
  RAMP_WIDE,
  rampAt,
  TOUCH,
  type Act,
} from './descent';
import { EXTRAS, type Extra, type Poi, type Shot } from './extras';
import { lendSheet } from '../world/lendSheet';
import { digits } from '../world/blendCoins';
import { shortTx, some, txUrl } from '../world/moves';
import { fillJars, grownTo, jarSize } from '../world/yield';
import type { BlendState } from '../chain/blend';
import { loadWallet } from '../chain/session';
import { clearance, dice, EDGE, makeGround, PAD, stairs, type Ground } from './ground';
import { buildLandscape, type Landscape } from './land';
import { buildLander, buildRobot, buildTower, type Lander, type Robot, type Tower } from './models';
import { buildSign, logoOf, signSpot } from './sign';
import type { Stand } from './stand';
import { keepWalk, walkOf } from './progress';
import type { Ask, SurfaceWorld } from './worlds';

export interface SurfaceOptions {
  world: SurfaceWorld;
  node: WorldNode;
  project: RavenProject | null;
  /** color del bando del jugador */
  color: string;
  /** nombre con el que se crea la wallet */
  pilot: string;
  /** la pregunta se respondió bien: devuelve lo ganado, o null si ya se había cobrado */
  onSolved(): string | null;
  /** otro mundo que aún no se ha completado */
  next: { node: string; name: string } | null;
  /** ya se había completado antes */
  known: boolean;
  /** el jugador se va: al universo o directo a otro mundo */
  onLeave(to: string | null): void;
}

const RUN = 15,
  GRAVITY = 30,
  LIFT = 26,
  FUEL = 1.5,
  NEAR = 7.5,
  CORE_NEAR = 21,
  CORE_WALL = 11.5;
const WALKED = 'stellar-conquer.walked';
const touch = () => matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const smooth = THREE.MathUtils.smoothstep,
  UP = new THREE.Vector3(0, 1, 0);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const money = (n: number) => `$${n.toLocaleString(LOCALE, { maximumFractionDigits: 0 })}`;

/** lo que Raven sabe del proyecto, una frase por dato */
export function factsOf(p: RavenProject | null): string[] {
  if (!p) return [];
  return [
    p.by && tr('Lo construye {0}.', p.by),
    p.tvl && tr('Guardaba unos {0} de sus usuarios cuando se tomó el dato.', money(p.tvl)),
    p.scf && tr('Recibió {0} del Stellar Community Fund.', money(p.scf)),
    p.au && tr('Auditorías registradas: {0}. Las hizo {1}.', p.au.n, p.au.by.join(', ')),
    p.st === 'L' && tr('Ya funciona: está en producción.'),
    p.gh && tr('Su código se puede leer en GitHub.'),
  ]
    .filter((x): x is string => !!x)
    .slice(0, 5);
}

interface Mate {
  robot: Robot;
  at: THREE.Vector3;
  yaw: number;
  speed: number;
  side: number;
  down?: boolean;
  /** adónde va mientras la cámara enseña algo */ goal?: THREE.Vector3;
  /** segundos que lleva celebrando */ leap?: number;
}
interface Mark {
  el: HTMLDivElement;
  at: THREE.Vector3;
  seen: string;
}
type Phase = 'land' | 'free' | 'leave';

/** pantalla de teléfono, donde la tarjeta taparía el mundo */
const SMALL = () => matchMedia('(max-width: 760px), (max-height: 460px)').matches;

export class SurfaceGame {
  private root = new THREE.Group();
  private ground: Ground;
  private scenery: Landscape;
  private fx = new Effects();
  private lander: Lander;
  private mates: Mate[] = [];
  private wings: THREE.Group[] = [];
  private towers: { t: Tower; at: THREE.Vector3; lit: boolean; read: boolean; mark: Mark }[] = [];
  private lines: { mesh: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>; k: number }[] = [];
  private orbs: { mesh: THREE.Mesh; at: THREE.Vector3; got: boolean }[] = [];
  private extra: Extra | null = null;
  private pois: { p: Poi; mark: Mark }[] = [];
  private walls: [number, number, number, number][] = [];
  /** los muros de cada puesto que gira, con su sitio de origen */
  private turning: { s: Stand; walls: { w: [number, number, number, number]; x: number; z: number }[] }[] = [];
  /** lección de controles: paso actual (-1 = terminada), y cuánto se ha andado, girado y volado en él */
  private lesson = -1;
  private done = 0;
  private seenAt = new THREE.Vector3();
  private turned = 0;
  private finaleAt = 0;
  /** resumen final: `closed` si el jugador lo cerró junto al centro; `pinned` si salió lejos y espera a que lo lea */
  private closed = false;
  private pinned = false;
  private core: Mark;
  private dock: Mark;
  private coreAt: THREE.Vector3;
  private el = document.createElement('div');
  private keys = new Set<string>();
  private stick = { x: 0, y: 0 };
  private jump = false;
  private phase: Phase = 'land';
  private t = 0;
  private clock = 0;
  private vy = 0;
  private fuel = FUEL;
  private air = 0;
  private jet = 0;
  private yaw = 0;
  private pitch = 0.1;
  private zoom = 9.5;
  private eye = new THREE.Vector3();
  private look = new THREE.Vector3();
  private pose: { eye: THREE.Vector3; look: THREE.Vector3; k: number };
  private from: { eye: THREE.Vector3; look: THREE.Vector3; t: number } | null = null;
  private lit = 0;
  private solved = false;
  private card = '';
  private facts: string[];
  private touched = 0;
  private abort = new AbortController();
  private goTo: string | null = null;
  private left = false;
  private hidden: THREE.Object3D[];
  private before: {
    background: THREE.Scene['background'];
    fog: THREE.Scene['fog'];
    env: number;
    bloom: number;
    shadows: boolean;
    fov: number;
    mist: SpaceScene['mist']['current'];
  };
  private accent: THREE.Color;
  private smoke = new THREE.Color('#c9b8a4');
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private c = new THREE.Vector3();

  constructor(
    private host: HTMLElement,
    private space: SpaceScene,
    private o: SurfaceOptions,
  ) {
    const { scene, renderer, rig, camera } = space,
      { land } = o.world,
      mine = new THREE.Color(o.color),
      mats = materialsFor(mine);
    this.accent = new THREE.Color(land.accent);
    // el universo cede la escena: su sol y sus luces se apagan y al salir vuelven
    this.hidden = scene.children.filter(x => x.visible);
    for (const x of this.hidden) x.visible = false;
    this.before = {
      background: scene.background,
      fog: scene.fog,
      env: scene.environmentIntensity,
      bloom: space.bloom.strength,
      shadows: renderer.shadowMap.enabled,
      fov: camera.fov,
      mist: space.mist.current,
    };
    scene.environmentIntensity = 0.3;
    space.bloom.strength = 0.22;
    space.setLightBloom(true);
    space.setWarp(0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    camera.fov = 52;
    camera.updateProjectionMatrix();
    rig.lookAt(0, 0);
    rig.frame(0, 0.4, 14, true);
    this.pose = rig.pose = { eye: this.eye, look: this.look, k: 1 };

    this.ground = makeGround(land, o.world.steps.length);
    this.scenery = buildLandscape(renderer, scene, land, this.ground);
    scene.add(this.root.add(this.scenery.group, this.fx.group));
    space.mist.set(this.scenery.mist);
    this.fx.mist = space.mist;

    const y = this.ground.height(0, 0),
      own = EXTRAS[o.world.node];
    this.root.add(this.plinth(y));
    if (own) {
      this.extra = own({
        floor: (x, z) => this.terrain(x, z),
        surface: (x, z) => Math.max(this.ground.height(x, z), land.sea ?? -Infinity),
        accent: this.accent,
      });
      this.extra.power(0);
      this.root.add(this.extra.group);
    }
    this.coreAt = new THREE.Vector3(0, y + 20, 0);

    this.lander = buildLander(mats, mine);
    this.root.add(this.lander.group);
    const wing = fighter();
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      for (const [slot, geo] of Object.entries(wing) as [keyof typeof mats, THREE.BufferGeometry][])
        g.add(new THREE.Mesh(geo, mats[slot]));
      g.scale.setScalar(1.5);
      this.wings.push(g);
      this.root.add(g);
    }
    for (let i = 0; i < 3; i++) {
      const robot = buildRobot(mats, mine);
      robot.group.visible = false;
      if (i) robot.group.scale.setScalar(0.86);
      this.root.add(robot.group);
      this.mates.push({ robot, at: new THREE.Vector3(), yaw: Math.PI, speed: 0, side: i === 1 ? 1 : -1 });
    }

    this.facts = factsOf(o.project);
    this.build();
    const marks = this.$('.sf-marks');
    const mark = (at: THREE.Vector3, cls = ''): Mark => {
      const el = document.createElement('div');
      el.className = `sf-mark ${cls}`;
      el.hidden = true;
      marks.append(el);
      return { el, at, seen: '' };
    };
    this.ground.towers.forEach((s, i) => {
      const t = buildTower(mats, this.accent),
        at = new THREE.Vector3(s.x, this.ground.height(s.x, s.z), s.z);
      t.group.position.copy(at);
      t.group.rotation.y = i * 1.3;
      this.root.add(t.group);
      this.towers.push({ t, at, lit: false, read: false, mark: mark(at.clone().setY(at.y + 9.4)) });
    });
    this.core = mark(this.coreAt, 'core');
    this.dock = mark(new THREE.Vector3(PAD.x, this.ground.height(PAD.x, PAD.z) + 9, PAD.z), 'ship');
    for (const p of this.extra?.pois ?? []) this.pois.push({ p, mark: mark(p.at, 'poi') });
    const top = 1e3,
      logo = logoOf(o.world.node),
      post = signSpot((x, z) => this.terrain(x, z));
    this.signSide = logo && post.x > 0 ? 1 : -1;
    if (logo) {
      const sign = buildSign(logo, this.accent);
      sign.position.set(post.x, post.y, post.z);
      sign.rotation.y = post.turn;
      this.root.add(sign);
    }
    this.walls = [
      [0, 0, this.extra?.wall ?? CORE_WALL, this.coreAt.y],
      [PAD.x, PAD.z, 6.5, top],
      ...(logo ? post.walls : []),
      ...this.towers.map(t => [t.at.x, t.at.z, 3.3, t.at.y + 7] as [number, number, number, number]),
      ...this.pois.flatMap(({ p }) =>
        (p.walls ?? [[p.at.x, p.at.z, p.wall ?? 0]]).map(
          ([x, z, r]) => [x, z, r, p.at.y] as [number, number, number, number],
        ),
      ),
    ];
    // un muro es del puesto si está a su lado; los de más allá son del paisaje y no se mueven
    this.turning = (this.extra?.stands ?? []).map(s => ({
      s,
      walls: this.walls
        .filter(w => Math.hypot(w[0] - s.x, w[1] - s.z) < 14)
        .map(w => ({ w, x: w[0] - s.x, z: w[1] - s.z })),
    }));
    this.resume();
    this.pips();
    this.scatterFacts();
    this.bind();
    this.stage(0);
    if (calm()) this.arrive();
  }

  private $<T extends HTMLElement = HTMLElement>(q: string) {
    return this.el.querySelector<T>(q)!;
  }

  /** escalones de piedra bajo el monumento */
  private plinth(y: number): THREE.Mesh {
    const pts = [
      [13, -3],
      [13, 0.4],
      [11.6, 0.5],
      [11.6, 1],
      [10.2, 1.1],
      [10.2, 1.6],
      [0, 1.6],
    ].map(([r, h]) => new THREE.Vector2(r, h));
    const m = new THREE.Mesh(
      new THREE.LatheGeometry(pts, 8),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(this.o.world.land.ground[3]).lerp(new THREE.Color('#aab0c4'), 0.45),
        roughness: 0.85,
        flatShading: true,
      }),
    );
    m.position.y = y;
    m.receiveShadow = m.castShadow = true;
    return m;
  }

  private scatterFacts() {
    const r = dice(this.o.world.land.seed * 13),
      geo = new THREE.IcosahedronGeometry(0.62, 0),
      mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fdda24').multiplyScalar(1.35) });
    this.facts.forEach((_, i) => {
      let x = 0,
        z = 0;
      for (let n = 0; n < 40; n++) {
        const a = ((i + r()) / this.facts.length) * Math.PI * 2,
          d = 32 + r() * 82;
        x = Math.cos(a) * d;
        z = Math.sin(a) * d;
        if (!this.ground.busy(x, z)) break;
      }
      const mesh = new THREE.Mesh(geo, mat),
        at = new THREE.Vector3(
          x,
          Math.max(this.ground.height(x, z), this.o.world.land.sea ?? -Infinity) + 4 + r() * 3.5,
          z,
        );
      mesh.position.copy(at);
      this.root.add(mesh);
      this.orbs.push({ mesh, at, got: false });
    });
  }

  // ---------- pantalla ----------

  private build() {
    const { world, node } = this.o,
      logo = logoOf(world.node);
    this.el.className = 'sf landing';
    this.el.style.setProperty('--me', this.o.color);
    this.el.style.setProperty('--ac', world.land.accent);
    this.el.innerHTML = `<div class="sf-marks"></div>
      <header class="sf-top"><div class="sf-goal"><div class="sf-name">${logo ? `<img src="${logo}" alt="" width="640" height="320">` : ''}<b>${esc(node.name)}</b></div><p>${esc(world.goal)}</p><div class="sf-pips" role="img"></div></div>
        <div class="sf-tools">${soundButton('sf-btn')}<button class="sf-btn" data-do="leave">${tr('Volver a la nave')}</button></div></header>
      <div class="sf-facts" role="status"></div>
      <section class="sf-card" aria-live="polite"></section>
      <div class="sf-peek"></div>
      <div class="sf-ctl" aria-hidden="true"><div class="sf-pad">${key('w', 'W')}${key('a', 'A')}${key('s', 'S')}${key('d', 'D')}</div><span>${tr('Caminar')}</span>
        <div>${key(' ', tr('Espacio'), 'wide')}<i class="sf-fuel"><b></b></i></div><span>${tr('Mantén para volar')}</span><div>${MOUSE}</div><span>${tr('Arrastra para mirar')}</span><div>${key('e', 'E')}</div><span>${tr('Usar')}</span></div>
      <section class="sf-show" aria-live="polite"></section>
      <section class="sf-coach" aria-live="polite"></section>
      <button class="sf-jump" aria-label="${tr('Volar')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 13 7-8 7 8M5 20l7-8 7 8"/></svg><span>${tr('Volar')}</span></button>
      <div class="sf-title"><small>${tr('Aterrizando en {0}', esc(node.name))}</small><strong>${esc(world.place)}</strong></div>
      <button class="sf-skip" data-do="skip">${tr('Saltar')}</button><i class="sf-cloud"></i>`;
    this.host.append(this.el);
    this.pips();
    new Stick(this.el, tr('Palanca para caminar'), (x, y) => {
      this.stick = { x, y };
      this.touched = this.clock;
    });
  }
  private pips() {
    const box = this.$('.sf-pips'),
      n = this.towers.length || this.o.world.steps.length,
      labs = this.pois.filter(x => x.p.ask).length;
    box.innerHTML =
      Array.from({ length: n }, (_, i) => `<i class="${i < this.lit ? 'on' : ''}"></i>`).join('') +
      `<span>${this.solved ? tr('Mundo completado') : this.lit < n ? tr('Torres encendidas: {0} de {1}', this.lit, n) : tr('Ve al centro y responde')}</span>` +
      (labs ? `<em>${tr('Experimentos: {0} de {1}', this.learned.size, labs)}</em>` : '');
    box.setAttribute('aria-label', tr('Torres encendidas: {0} de {1}', this.lit, n));
  }
  /** cambia la ficha solo si es otra: si no, se perdería el botón que se está pulsando */
  private show(id: string, html = '') {
    if (this.card === id) return;
    this.card = id;
    if (id) {
      this.$('.sf-card').innerHTML =
        `<button class="sf-x" data-do="fold" aria-label="${tr('Cerrar la tarjeta')}">×</button>${html}`;
      this.peek();
    }
    this.unfold();
  }
  /** la tarjeta se puede dejar en un botón pequeño; en el teléfono empieza así, para no tapar el mundo */
  private opened = !SMALL();
  /** a qué pertenece la tarjeta de ahora: al llegar a otro sitio vuelve a empezar plegada o abierta */
  private spot = '';
  private visit(spot: string) {
    if (this.spot === spot) return;
    this.spot = spot;
    this.opened = !SMALL();
  }
  private unfold() {
    const c = this.$('.sf-card'),
      p = this.$('.sf-peek'),
      open = this.opened || this.card === 'won';
    c.classList.toggle('on', !!this.card && open);
    p.classList.toggle('on', !!this.card && !open);
    if (this.card) this.covered = (open ? c : p).offsetHeight / Math.max(1, this.el.offsetHeight);
  }
  /** el botón pequeño: el nombre abre la tarjeta y, si hay algo que hacer, se hace desde ahí mismo */
  private peek() {
    const c = this.$('.sf-card'),
      act = c.querySelector<HTMLElement>('[data-key]'),
      ask = !!c.querySelector('.qz-opts');
    this.$('.sf-peek').innerHTML =
      `<button class="sf-more" data-do="unfold" aria-expanded="false"><b>${c.querySelector('h2')?.innerHTML ?? ''}</b><small>${ask ? tr('Toca para responder') : tr('Toca para leer')}</small></button>`;
    if (act) {
      const b = act.cloneNode(true) as HTMLElement;
      b.removeAttribute('data-key');
      this.$('.sf-peek').append(b);
    }
  }

  private bind() {
    const o = { signal: this.abort.signal },
      el = this.space.renderer.domElement;
    let drag: { id: number; x: number; y: number } | null = null;
    // un dedo mira; otro que toque la escena no le quita la cámara
    el.addEventListener(
      'pointerdown',
      e => {
        if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      },
      o,
    );
    addEventListener(
      'pointermove',
      e => {
        if (drag?.id !== e.pointerId || this.phase !== 'free') return;
        this.yaw -= (e.clientX - drag.x) * 0.005;
        this.turned += Math.abs(e.clientX - drag.x);
        this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - drag.y) * 0.004, -0.25, 1.2);
        drag.x = e.clientX;
        drag.y = e.clientY;
        this.touched = this.clock;
      },
      o,
    );
    for (const t of ['pointerup', 'pointercancel'] as const)
      addEventListener(
        t,
        e => {
          if (drag?.id === e.pointerId) drag = null;
        },
        o,
      );
    el.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        this.zoom = THREE.MathUtils.clamp(
          this.zoom * Math.exp(THREE.MathUtils.clamp(e.deltaY * 0.001, -0.1, 0.1)),
          5,
          20,
        );
      },
      { ...o, passive: false },
    );
    addEventListener(
      'keydown',
      e => {
        if (e.metaKey || e.ctrlKey || document.querySelector('.ask')) return;
        const k = e.key.toLowerCase();
        if (k.startsWith('arrow') && (e.target as HTMLElement).matches?.('input')) return; // las flechas mueven el control, no al robot
        if (this.shot) {
          if (['escape', 'enter', 'e', ' '].includes(k) && !e.repeat && this.shot.t > 1.3) this.cut();
          e.preventDefault();
          return;
        }
        if (this.phase !== 'free') {
          if (['escape', 'enter', ' '].includes(k)) {
            e.preventDefault();
            this.skip();
          }
          return;
        }
        // con un botón enfocado, el espacio lo pulsa; volar manda
        if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
        if (k === 'e' && !e.repeat) this.card && this.$('.sf-card [data-key]')?.click();
        this.keys.add(k);
        this.press(k, true);
      },
      o,
    );
    addEventListener(
      'keyup',
      e => {
        this.keys.delete(e.key.toLowerCase());
        this.press(e.key.toLowerCase(), false);
        if (e.key === ' ') e.preventDefault();
      },
      o,
    );
    addEventListener(
      'blur',
      () => {
        drag = null;
        this.keys.clear();
        this.jump = false;
        this.el.querySelectorAll('.sf-ctl .down').forEach(k => k.classList.remove('down'));
      },
      o,
    );
    const fly = this.$('.sf-jump');
    fly.addEventListener(
      'pointerdown',
      e => {
        fly.setPointerCapture(e.pointerId);
        this.jump = true;
      },
      o,
    );
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      fly.addEventListener(
        t,
        () => {
          this.jump = false;
        },
        o,
      );
    this.el.addEventListener(
      'input',
      e => {
        const el = e.target as HTMLInputElement,
          out = this.pois[this.at]?.p.dial?.(el.dataset.dial ?? '', Number(el.value));
        for (const [k, text] of Object.entries(out ?? {})) {
          const x = this.el.querySelector(`[data-out="${k}"]`);
          if (x) x.textContent = text;
        }
        this.touched = this.clock;
      },
      o,
    );
    this.el.addEventListener(
      'click',
      e => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-do]');
        if (!b) return;
        const act = b.dataset.do;
        if (act !== 'answer') b.blur();
        if (act === 'skip') this.skip();
        if (act === 'leave') this.leave(null);
        if (act === 'next') this.leave(this.o.next!.node);
        if (act === 'stay') {
          this.show('');
          this.closed = true;
          this.pinned = false;
        }
        if (act === 'fold' && this.card === 'won') {
          this.show('');
          this.closed = true;
          this.pinned = false;
        } else if (act === 'fold' || act === 'unfold') {
          this.opened = act === 'unfold';
          this.unfold();
        }
        if (act === 'again') this.restart();
        if (act === 'coach') this.teach(-1);
        if (act === 'poi') this.try(this.pois[Number(b.dataset.i)].p);
        if (act === 'choose') {
          this.pois[this.at]?.p.choose?.(Number(b.dataset.i), this.fx);
          this.touched = this.clock;
        }
        if (act === 'lend') this.lend(Number(b.dataset.i));
        if (act === 'watch') {
          const { p } = this.pois[Number(b.dataset.i)];
          this.film(p.shot!(), {
            title: tr('Tus intereses en vivo'),
            text: tr('El frasco grande es tu depósito. Cada segundo gana un poco más.'),
            live: true,
            hold: Infinity,
          });
        }
        if (act === 'cut') this.cut();
        if (act === 'pick') this.pick(b);
        if (act === 'light') this.light(Number(b.dataset.i));
        if (act === 'answer') this.answer(b);
      },
      o,
    );
  }

  /** abre la hoja de Blend sobre el mundo; el robot espera quieto. Al confirmarse algo se cierra y la cámara lo enseña */
  private sheet: (() => void) | null = null;
  private lend(i: number) {
    const { p } = this.pois[i];
    if (this.sheet || !p.lends) return;
    this.still();
    const was = this.own;
    this.sheet = lendSheet(this.host, {
      pilot: this.o.pilot,
      tab: p.lends,
      world: this.o.world.node,
      onState: s => {
        if (!this.held) this.own = s;
      },
      onClose: () => {
        this.sheet = null;
        this.card = '';
      },
      onMoved: (kind, r) => {
        const got = `${some(r.got?.amount ?? 0)} ${r.got?.coin}`;
        const [title, text] = {
          in: [tr('Tu depósito está en Blend'), tr('Mira los frasquitos: se llenan con tus intereses.')],
          out: [tr('Tus {0} volvieron', r.coin), tr('El depósito y sus intereses ya están en tu wallet.')],
          loan: [
            tr('Tienes un préstamo real'),
            tr('Tu garantía pesa más que la deuda. Mientras siga así, nadie puede subastarla.'),
          ],
          back: [tr('Préstamo devuelto'), tr('Tu garantía volvió a tu wallet.')],
          swap: [
            tr('De {0} a {1}', r.coin, r.got?.coin ?? ''),
            this.o.world.node === 'blend'
              ? tr('Recibiste {0}. Ya puedes depositarlos en Blend.', got)
              : tr('Recibiste {0}. Ya están en tu wallet.', got),
          ],
          get: [tr('Ya tienes AQUA'), tr('Recibiste {0}. Ahora puedes aportarlos al manantial junto a tus XLM.', got)],
          join: [
            tr('Tu aporte ya está en Aquarius'),
            tr('Cada segundo caen premios en AQUA para quienes aportan. Mira cómo gotea tu parte.'),
          ],
          leave: [tr('Tu aporte volvió'), tr('Tus XLM y tu AQUA ya están en tu wallet.')],
          claim: [tr('Premio cobrado'), tr('Recibiste {0}. Ya están en tu wallet.', `${some(r.amount)} ${r.coin}`)],
          save: [
            tr('Tu depósito está en la bóveda'),
            tr('A cambio tienes participaciones: son la prueba de qué parte es tuya.'),
          ],
          take: [
            tr('Retiraste de la bóveda'),
            tr('Devolviste tus participaciones y {0} están en tu wallet.', `${some(r.amount)} ${r.coin}`),
          ],
        }[kind];
        // la cámara va al sitio donde pasa, aunque la hoja se abriera en otro
        const lends =
            p.lends === 'aqua' || p.lends === 'vault'
              ? p.lends
              : kind === 'swap'
                ? 'swap'
                : kind === 'loan' || kind === 'back'
                  ? 'loan'
                  : 'lend',
          where = this.pois.find(x => x.p.lends === lends)?.p ?? p;
        this.own = was;
        this.held = true;
        this.sheet?.();
        where.stage?.(kind);
        this.film(where.shot!(), {
          title,
          text,
          live: kind === 'in',
          tx: r.hash,
          hold: Infinity,
          act: () => {
            this.held = false;
            where.cheer?.(this.fx, { kind, r });
            chime();
            if (this.extra?.live) void this.askBlend();
          },
        });
      },
    });
  }
  /** lo que hay de verdad en Blend; `held`: se espera a que la cámara llegue para enseñar el cambio */
  private own: BlendState | null = null;
  private held = false;
  private askedAt = -99;
  private async askBlend() {
    const id = loadWallet()?.funded ? loadWallet()!.id : null;
    this.askedAt = this.clock;
    // sin wallet se lee el mercado igual: la máquina del tiempo usa sus intereses de hoy
    try {
      const s = await (await import('../chain/blend')).readBlend(id);
      if (!this.held && !this.sheet) this.own = s;
    } catch {
      /* sin red: se queda lo último que se leyó */
    }
  }
  private still() {
    this.keys.clear();
    this.jump = false;
    this.stick.x = this.stick.y = 0;
  }

  // ---------- planos: la cámara va a ver lo que acaba de pasar ----------

  private shot: {
    look: THREE.Vector3;
    far: number;
    up: number;
    turn: number;
    sway: boolean;
    eye0: THREE.Vector3;
    look0: THREE.Vector3;
    t: number;
    hold: number;
    act?: () => void;
  } | null = null;
  private film(
    s: Shot,
    o: {
      title?: string;
      text?: string;
      small?: string;
      live?: boolean;
      /** comprobante de lo que se está viendo */ tx?: string;
      hold: number;
      act?: () => void;
    },
  ) {
    const box = this.$('.sf-show');
    this.still();
    this.show('');
    box.innerHTML = o.title
      ? `${o.small ? `<small>${esc(o.small)}</small>` : ''}<h2>${esc(o.title)}</h2>${o.text ? `<p>${esc(o.text)}</p>` : ''}${o.live ? `<div class="sf-grow"><b>…</b><span></span></div>` : ''}<div class="sf-row"><button class="sf-main" data-do="cut" data-key>${tr('Seguir')}</button>${o.tx ? `<a class="sf-tx" href="${txUrl(o.tx)}" target="_blank" rel="noopener">${tr('Ver la transacción en Stellar')} <small>${shortTx(o.tx)}</small></a>` : ''}</div>`
      : '';
    this.el.classList.add('film');
    const from = this.shot ? this.shot.turn : (s.face ?? Math.atan2(this.eye.z - s.at.z, this.eye.x - s.at.x));
    this.shot?.act?.();
    // con los intereses en vivo y pantalla ancha, todo sube en el cuadro para que el rótulo no tape los frasquitos
    const wide = !!o.live && this.space.camera.aspect > 1;
    this.shot = {
      look: s.at.clone().setY(s.at.y + s.size * (wide ? -0.12 : 0.36)),
      far: s.size * (wide ? 2.9 : 2.5) * THREE.MathUtils.clamp(1.05 / this.space.camera.aspect, 1, 1.9),
      up: s.size * 0.55,
      turn: from,
      sway: s.face !== undefined,
      eye0: this.eye.clone(),
      look0: this.look.clone(),
      t: 0,
      hold: o.hold,
      act: o.act,
    };
    if (s.face !== undefined) this.crowd(s, !!o.title);
    if (calm()) this.shot.t = 0.9;
    box.classList.remove('on');
    box.classList.toggle('live', !!o.live);
  }
  /** vuelve al robot */
  private cut() {
    if (!this.shot) return;
    this.shot.act?.();
    this.shot = null;
    for (const m of this.mates) {
      m.goal = undefined;
      m.leap = undefined;
    }
    if (this.home) {
      const me = this.mates[0];
      me.at.copy(this.home.at);
      me.yaw = this.home.yaw;
      this.home = null;
    }
    this.el.classList.remove('film');
    this.$('.sf-show').classList.remove('on');
    this.card = '';
    this.from = { eye: this.eye.clone(), look: this.look.clone(), t: 0 };
    this.touched = this.clock;
  }
  /** donde estaba el piloto antes de apartarse: ahí vuelve, con la vista que tenía */
  private home: { at: THREE.Vector3; yaw: number } | null = null;
  /** los robots se apartan a los lados del plano para mirar lo que pasa sin taparlo; `glad`: lo celebran */
  private crowd(s: Shot, glad: boolean) {
    this.home ??= { at: this.mates[0].at.clone(), yaw: this.mates[0].yaw };
    const { far, turn, up, look } = this.shot!,
      dx = Math.cos(turn),
      dz = Math.sin(turn);
    // si hay rótulo, se colocan más atrás hasta que los pies queden por encima de él
    const tan = Math.tan(THREE.MathUtils.degToRad(this.space.camera.fov / 2)),
      tilt = Math.atan2(up, far),
      low = glad ? (this.space.camera.aspect > 1 ? -0.34 : -0.12) : -0.8;
    const height = (ahead: number) =>
      Math.tan(tilt - Math.atan2(look.y + up - this.terrain(s.at.x + dx * ahead, s.at.z + dz * ahead), far - ahead)) /
      tan;
    let front = Math.min(s.size * 0.95, 9);
    while (front > -s.size && height(front) < low) front -= 0.5;
    const wide = Math.min(9.5, tan * this.space.camera.aspect * (far - front) * 0.72);
    // el piloto no se sale del sitio: al volver, su tarjeta sigue ahí
    const near =
        Math.min(
          ...this.pois.filter(({ p }) => Math.hypot(p.at.x - s.at.x, p.at.z - s.at.z) < 6).map(({ p }) => p.near),
          14,
        ) - 0.6,
      k = Math.min(1, near / Math.hypot(front, wide));
    this.mates.forEach((m, i) => {
      const side = [-1, 1, 1.28][i] * wide * k,
        ahead = (front - (i === 2 ? 1.6 : 0)) * k;
      m.goal = new THREE.Vector3(s.at.x + dx * ahead - dz * side, 0, s.at.z + dz * ahead + dx * side);
      this.block(m.goal, Infinity);
      m.leap = glad ? -1.1 - i * 0.28 : undefined;
      if (m.at.distanceTo(m.goal) > 26) {
        m.at.copy(m.goal);
        m.at.y = this.floor(m.at.x, m.at.z);
      }
    });
  }
  /** un cuadro de los robots mientras la cámara mira otra cosa */
  private watch(dt: number, look: THREE.Vector3) {
    for (const m of this.mates) {
      if (!m.goal) {
        m.speed += -m.speed * Math.min(1, dt * 7);
        m.robot.pose(dt, m.speed, 0, 0);
        continue;
      }
      this.a.copy(m.goal).sub(m.at).setY(0);
      const d = this.a.length(),
        go = d > 0.3;
      m.speed += ((go ? Math.min(1, 0.35 + d / 6) : 0) - m.speed) * Math.min(1, dt * 8);
      if (go) {
        m.at.addScaledVector(this.a.divideScalar(d), Math.min(d, m.speed * RUN * dt));
        this.block(m.at, m.at.y);
      }
      const want = go ? Math.atan2(this.a.x, this.a.z) : Math.atan2(look.x - m.at.x, look.z - m.at.z);
      m.yaw += Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)) * Math.min(1, dt * 8);
      // dos saltos con los propulsores
      let hop = 0;
      if (m.leap !== undefined) {
        m.leap += dt;
        const t = m.leap;
        if (t > 0 && t < 1.8) hop = Math.abs(Math.sin((t / 0.9) * Math.PI)) * 1.7;
      }
      m.at.y = this.floor(m.at.x, m.at.z);
      m.robot.group.position.copy(m.at).y += hop;
      m.robot.group.rotation.y = m.yaw;
      m.robot.pose(dt, m.speed, Math.min(1, hop), hop > 0.3 ? 0.7 : 0);
    }
  }
  private roll(dt: number) {
    const s = this.shot!,
      was = s.t;
    s.t += dt;
    const turn = s.turn + (s.sway ? Math.sin(s.t * 0.35) * 0.16 : s.t * 0.09);
    const k = calm() ? 1 : smooth(s.t, 0, 1.1);
    this.a.set(s.look.x + Math.cos(turn) * s.far, s.look.y + s.up, s.look.z + Math.sin(turn) * s.far);
    this.a.y = Math.max(
      this.a.y,
      this.ground.height(this.a.x, this.a.z) + 1.5,
      (this.o.world.land.sea ?? -Infinity) + 1,
    );
    this.clear(this.a, s.look);
    this.eye.lerpVectors(s.eye0, this.a, k);
    this.look.lerpVectors(s.look0, s.look, k);
    this.watch(dt, s.look);
    if (s.t >= 1 && s.act) {
      const f = s.act;
      s.act = undefined;
      f();
    }
    if (was < 1.3 && s.t >= 1.3 && this.$('.sf-show').innerHTML) this.$('.sf-show').classList.add('on');
    if (s.t > s.hold) this.cut();
    this.touched = this.clock;
  }
  private grown = -1;
  /** los intereses, segundo a segundo, en el rótulo */
  private grow() {
    const box = this.el.querySelector<HTMLElement>('.sf-show.on .sf-grow'),
      n = Math.floor(this.clock * 8);
    if (!box || n === this.grown) return;
    this.grown = n;
    const s = this.own?.main;
    if (!s?.lent) {
      box.children[1].textContent = tr('Leyendo tu depósito en Stellar…');
      return;
    }
    const g = grownTo(s, Date.now()),
      size = jarSize(s.rate),
      f = (x: number, d: number) => x.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
    box.children[0].textContent = `+${f(g.earned, digits(s.rate))} ${s.coin}`;
    box.children[1].textContent = tr(
      'Frasquitos llenos: {0}. Con tu depósito, cada uno se llena en unos {1} segundos',
      fillJars(g.earned, size).full,
      Math.round(size / s.rate),
    );
  }

  // ---------- llegada y salida ----------

  private skip() {
    if (this.phase === 'land') this.arrive();
    else if (this.phase === 'leave') this.gone();
  }
  /** los robots en su sitio y el mando para el jugador */
  private arrive() {
    if (this.phase !== 'land') return;
    this.stage(LANDED);
    this.phase = 'free';
    this.from = { eye: this.eye.clone(), look: this.look.clone(), t: 0 };
    this.el.classList.remove('landing', 'named');
    for (const g of this.wings) g.visible = false;
    let known = false;
    try {
      known = localStorage.getItem(WALKED) !== null;
    } catch {
      /* sin almacenamiento */
    }
    if (!known) this.teach(0);
  }
  /** vuelve a la nave y despega; `to`: el mundo al que se va después, o null para el universo */
  /** en qué momento de la subida se empezó: quien ya está en la rampa sigue desde ahí */
  private began = 0;
  leave(to: string | null) {
    if (this.phase === 'leave') return;
    this.sheet?.();
    this.cut();
    this.from = null;
    this.goTo = to;
    this.phase = 'leave';
    this.t = this.began = this.aboard() ? boardingAt(this.mates[0].at.z - PAD.z) : 0;
    this.show('');
    this.el.classList.remove('landing', 'named');
    this.el.classList.add('leaving');
    for (const m of this.mates) {
      m.robot.group.rotation.set(0, 0, 0);
      m.speed = 0;
    }
    for (const w of this.wings) w.visible = false;
    if (calm()) this.gone();
  }
  private gone() {
    if (this.left) return;
    this.left = true;
    this.el.classList.add('gone');
    setTimeout(() => this.o.onLeave(this.goTo), calm() ? 0 : 420); // lo que tardan las nubes en cubrir la pantalla
  }

  /** coloca la película de llegada en el segundo `t` */
  private stage(t: number, dt = 0) {
    const floor = this.ground.height(PAD.x, PAD.z),
      ship = this.lander.group,
      now = descent(t, this.a),
      next = descent(t + 0.05, this.b),
      sink = smooth(t, HOVER, TOUCH);
    ship.position.copy(now);
    ship.position.y += floor;
    this.c.copy(next).sub(now);
    const pace = this.c.length() / 0.05,
      level = 1 - smooth(t, HOVER - 2.2, HOVER);
    if (pace > 0.5 && t < HOVER)
      ship.rotation.set(
        Math.atan2(-this.c.y, Math.hypot(this.c.x, this.c.z)) * level -
          0.16 * smooth(t, HOVER - 2.4, HOVER - 1.2) * smooth(HOVER - t, 0, 0.9),
        Math.atan2(this.c.x, this.c.z) * level,
        Math.sin(t * 1.1) * 0.12 * level,
        'YXZ',
      );
    else ship.rotation.set(0, 0, 0);
    this.lander.tick(
      t < HOVER ? 0.45 + 0.4 * smooth(t, HOVER - 2.5, HOVER) : 0.85 * (1 - smooth(t, TOUCH - 0.2, TOUCH + 0.5)),
      smooth(t, RAMP, RAMP + 0.8),
      smooth(t, HOVER - 1.4, HOVER),
    );

    // calor de la entrada y polvo al posarse
    if (dt && t < 3)
      for (let i = 0; i < 5; i++) {
        this.b
          .set((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 3 + 2.5, 5 + Math.random() * 4)
          .applyQuaternion(ship.quaternion)
          .add(ship.position);
        this.fx.spark(
          this.b,
          this.c.copy(next).sub(now).multiplyScalar(6),
          i % 2 ? HEAT : EMBER,
          2 + Math.random() * 1.6,
          0.5 * (1 - t / 3.4),
        );
      }
    if (dt && t > HOVER - 0.9 && t < TOUCH + 0.5) this.dust(floor, 0.4 + sink * 0.6);
    this.wings.forEach((g, i) => {
      const s = i ? 1 : -1,
        peel = Math.max(0, t - 4.3);
      g.position
        .set(s * (13 + peel * 12), 3 + peel * peel * 7, -9 + peel * peel * 22)
        .applyQuaternion(this.q.setFromAxisAngle(UP, ship.rotation.y))
        .add(ship.position);
      g.rotation.set(ship.rotation.x - Math.min(0.6, peel * 0.5), ship.rotation.y, -s * Math.min(1.1, peel), 'YXZ');
      g.visible = t < 7;
    });
    this.mates.forEach((m, i) => this.act(m, disembark(t, i), floor, dt));

    // planos: detrás de la nave con el mundo delante, desde el suelo, junto a la pista y frente a la rampa
    const s = ship.position;
    if (t < 3) {
      this.eye
        .set(-11 + t * 2.4, 6.5, -25 + t * 1.5)
        .applyQuaternion(this.q.setFromAxisAngle(UP, ship.rotation.y))
        .add(s);
      this.look.set(0, -5, 26).applyQuaternion(this.q).add(s);
    } else if (t < HOVER) {
      this.stand(this.signSide * -21, 71, 3.2);
      this.look.copy(s).y += 2;
    } else if (t < OUTSHOT) {
      this.stand(17 - (t - HOVER) * 1.5, PAD.z - 15, 2.2);
      this.look.set(PAD.x, floor + 3.5 + (s.y - floor) * 0.6, PAD.z);
    } else {
      const k = smooth(t, OUTSHOT, LANDED);
      this.stand(9.5 - k * 8, PAD.z - 24 - k * 4, 1.5 + k * 0.9);
      this.look.set(0, floor + 3.6 - k * 0.8, PAD.z - 10 - k * 3);
    }
    // tampoco se pierden las patas de la nave detrás de un borde
    if (t >= 3) {
      this.clear(this.eye, this.look);
      if (t >= HOVER) this.clear(this.eye, this.c.set(PAD.x, floor + 0.8, PAD.z - 6));
    }
  }
  /** pone un robot donde dice la película; las chispas y el golpe al caer salen de sus cambios */
  private act(m: Mate, a: Act, floor: number, dt: number) {
    const g = m.robot.group,
      x = PAD.x + a.x,
      z = PAD.z + a.z,
      was = m.at.y;
    g.visible = a.seen;
    m.at.set(x, a.y + (a.z < -10 ? this.floor(x, z) : floor), z);
    m.yaw = a.yaw;
    m.speed = a.speed;
    g.position.copy(m.at);
    g.rotation.y = a.yaw;
    m.robot.pose(dt, a.speed, a.air, a.jet, a.squat);
    if (!dt || !a.seen) return;
    if (a.jet > 0.2)
      for (const s of [-1, 1])
        this.fx.spark(
          this.a
            .set(s * 0.24, 1.1, -0.6)
            .applyAxisAngle(UP, a.yaw)
            .add(m.at),
          this.b.set(0, -11, 0),
          this.jetColor,
          0.6,
          0.35,
        );
    // se acaba de posar: onda, polvo y un golpe de cámara
    if (a.squat > 0.9 && was > m.at.y + 0.01 && !m.down) {
      m.down = true;
      this.fx.wave(this.a.copy(m.at).setY(m.at.y + 0.25), this.jetColor, 10, 0.6);
      this.space.rig.shake(0.22);
      for (let i = 0; i < 16; i++)
        this.fx.spark(
          this.a.copy(m.at).setY(m.at.y + 0.2),
          this.b.randomDirection().setY(0.25).multiplyScalar(9),
          this.smoke,
          1.1,
          0.6,
        );
    }
  }
  private q = new THREE.Quaternion();
  /** el lado del letrero: la película de llegada se rueda desde el otro */
  private signSide = -1;
  private stand(x: number, z: number, up: number) {
    this.eye.set(x, this.floor(x, z) + up, z);
  }
  /** sube la cámara lo justo para que ninguna loma tape lo que mira */
  private clear(eye: THREE.Vector3, look: THREE.Vector3) {
    let up = eye.y;
    for (let i = 0; i <= 14; i++) {
      const k = (i / 14) * 0.82,
        need = this.ground.height(eye.x + (look.x - eye.x) * k, eye.z + (look.z - eye.z) * k) + 1.1 * (1 - k) + 0.3;
      up = Math.max(up, (need - look.y * k) / (1 - k));
    }
    eye.y = Math.min(up, eye.y + 16);
  }
  private dust(floor: number, k: number) {
    for (let i = 0; i < 6 * k; i++) {
      const a = Math.random() * Math.PI * 2,
        r = 3 + Math.random() * 6;
      this.fx.spark(
        this.b.set(PAD.x + Math.cos(a) * r, floor + 0.4, PAD.z + Math.sin(a) * r),
        this.c.set(Math.cos(a) * 17 * k, 1 + Math.random() * 3, Math.sin(a) * 17 * k),
        this.smoke,
        1.6 + Math.random() * 1.8,
        0.8,
      );
    }
  }

  // ---------- juego ----------

  /** donde se pisa: el suelo o, en lo hondo, con el agua por las rodillas */
  private terrain(x: number, z: number) {
    return Math.max(this.ground.height(x, z), (this.o.world.land.sea ?? -Infinity) - 0.75);
  }
  /** lo mismo, contando los escalones del centro y la rampa de la nave posada */
  private floor(x: number, z: number) {
    const ramp = this.phase === 'free' ? rampAt(x - PAD.x, z - PAD.z) : 0;
    return Math.max(this.terrain(x, z) + stairs(x, z), ramp ? this.ground.height(PAD.x, PAD.z) + ramp : -Infinity);
  }
  /** al pie de la rampa o subiendo por ella */
  private aboard() {
    const me = this.mates[0].at;
    return Math.hypot(me.x - PAD.x, me.z - (PAD.z + FOOT_Z - 1.5)) < 6;
  }
  /** aparta a alguien de lo que no se atraviesa */
  private block(at: THREE.Vector3, y: number) {
    for (const [cx, cz, rad, top] of this.walls) {
      const ox = at.x - cx,
        oz = at.z - cz,
        d = Math.hypot(ox, oz);
      if (d < rad && (y < top || y === Infinity)) {
        at.x = cx + (ox / (d || 1)) * rad;
        at.z = cz + (oz / (d || 1)) * rad;
      }
    }
    // por los costados de la rampa no se sube: hay que entrar por el pie
    const x = at.x - PAD.x,
      z = at.z - PAD.z,
      wide = RAMP_WIDE + 0.45;
    if (Math.abs(x) < wide && z > FOOT_Z && z < DOOR.z && y < this.ground.height(PAD.x, PAD.z) + rampAt(0, z) - 0.8)
      at.x = PAD.x + (x < 0 ? -wide : wide);
  }

  /** enciende la tecla dibujada mientras se pulsa la de verdad */
  private press(k: string, on: boolean) {
    const name = ({ arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' } as Record<string, string>)[k] ?? k;
    this.el.querySelectorAll<HTMLElement>('kbd[data-k]').forEach(b => {
      if (b.dataset.k === name) b.classList.toggle('down', on);
    });
  }
  /** pasos de la lección: caminar, mirar y volar. Avanza cuando el jugador lo hace, no cuando lo lee */
  private teach(step: number) {
    const el = this.$('.sf-coach'),
      me = this.mates[0].at;
    this.lesson = step;
    this.done = 0;
    this.seenAt.copy(me);
    this.turned = 0;
    el.classList.toggle('on', step >= 0);
    if (step < 0) {
      try {
        localStorage.setItem(WALKED, '1');
      } catch {
        /* sin almacenamiento */
      }
      return;
    }
    const finger = touch(),
      [title, text, art] = [
        [
          tr('Camina'),
          finger
            ? tr('Arrastra la palanca hacia donde quieras ir.')
            : tr('W avanza, S retrocede, A y D van a los lados.'),
          finger ? '' : `<div class="sf-pad">${key('w', 'W')}${key('a', 'A')}${key('s', 'S')}${key('d', 'D')}</div>`,
        ],
        [
          tr('Mira alrededor'),
          finger
            ? tr('Arrastra el dedo por la pantalla.')
            : tr('Mantén el clic y arrastra. El robot camina hacia donde miras.'),
          finger ? '' : MOUSE,
        ],
        [
          tr('Usa los propulsores'),
          finger
            ? tr('Mantén el botón de volar. Se recargan al tocar el suelo.')
            : tr('Mantén Espacio para subir y muévete en el aire. Se recargan al tocar el suelo.'),
          finger ? '' : key(' ', tr('Espacio'), 'wide'),
        ],
      ][step];
    el.innerHTML = `<div class="sf-art">${art}</div><div><small>${tr('Controles: {0} de {1}', step + 1, 3)}</small><h2>${title}</h2><p>${text}</p><i class="sf-bar"><b></b></i></div><button class="sf-btn" data-do="coach">${tr('Ya sé jugar')}</button>`;
  }
  private learn(dt: number) {
    if (this.lesson < 0) return;
    const me = this.mates[0].at,
      k =
        this.lesson === 0
          ? Math.hypot(me.x - this.seenAt.x, me.z - this.seenAt.z) / 9
          : this.lesson === 1
            ? this.turned / 260
            : 0;
    this.done = this.lesson === 2 ? this.done + (this.jet > 0.5 ? dt / 1.1 : 0) : Math.max(this.done, k);
    this.$('.sf-bar b').style.transform = `scaleX(${Math.min(1, this.done)})`;
    if (this.done < 1) return;
    if (this.lesson < 2) this.teach(this.lesson + 1);
    else {
      this.teach(-1);
      this.toast(tr('¡Listo! Sigue los haces de luz: cada torre cuenta un paso.'));
    }
  }

  private walk(dt: number) {
    const me = this.mates[0],
      k = this.keys,
      has = (...x: string[]) => (x.some(v => k.has(v)) ? 1 : 0);
    let x = has('d', 'arrowright') - has('a', 'arrowleft') + this.stick.x,
      z = has('w', 'arrowup') - has('s', 'arrowdown') + this.stick.y;
    const len = Math.hypot(x, z),
      push = Math.min(1, len);
    if (len > 0.05) {
      x /= len;
      z /= len;
      const dx = Math.cos(this.yaw) * x - Math.sin(this.yaw) * z,
        dz = -Math.sin(this.yaw) * x - Math.cos(this.yaw) * z,
        want = Math.atan2(dx, dz);
      me.yaw += Math.atan2(Math.sin(want - me.yaw), Math.cos(want - me.yaw)) * Math.min(1, dt * 11);
      // al ir de lado, la cámara acompaña el giro: se puede jugar sin tocar el ratón o con dos pulgares
      if (z > -0.3) this.yaw -= x * dt * (this.stick.x ? 1.2 : 0.85);
      this.touched = this.clock;
    }
    me.speed += (push - me.speed) * Math.min(1, dt * 7);
    const go = me.speed * RUN * (1 + this.air * 0.25);
    me.at.x += Math.sin(me.yaw) * go * dt;
    me.at.z += Math.cos(me.yaw) * go * dt;
    // límites del mundo y cosas que no se atraviesan
    const r = Math.hypot(me.at.x, me.at.z);
    if (r > EDGE) {
      me.at.x *= EDGE / r;
      me.at.z *= EDGE / r;
    }
    // el pie de la rampa es estrecho: quien va hacia él entra centrado
    const ox = me.at.x - PAD.x,
      oz = me.at.z - PAD.z - FOOT_Z;
    if (push && Math.cos(me.yaw) > 0.5 && Math.abs(ox) < 3 && oz > -5 && oz < 3) me.at.x -= ox * Math.min(1, dt * 7);
    this.block(me.at, me.at.y);

    const floor = this.floor(me.at.x, me.at.z),
      fly = (k.has(' ') || this.jump) && this.fuel > 0;
    if (fly) {
      this.fuel -= dt;
      this.vy = Math.min(12, this.vy + (LIFT + GRAVITY) * dt);
      this.touched = this.clock;
    }
    this.vy -= GRAVITY * dt;
    me.at.y += this.vy * dt;
    this.jet += ((fly ? 1 : 0) - this.jet) * Math.min(1, dt * 14);
    // cuesta abajo se pega al suelo; solo despega si vuela
    if (me.at.y <= floor || (!fly && this.air < 0.5 && me.at.y - floor < 0.7 && this.vy <= 0)) {
      if (this.vy < -13) {
        this.squat = 1;
        for (let i = 0; i < 14; i++)
          this.fx.spark(
            this.a.copy(me.at).setY(floor + 0.2),
            this.b.randomDirection().setY(0.2).multiplyScalar(7),
            this.smoke,
            0.9,
            0.5,
          );
      }
      me.at.y = floor;
      this.vy = 0;
      this.fuel = Math.min(FUEL, this.fuel + dt * 1.8);
    }
    this.air += ((me.at.y - floor > 0.5 ? 1 : 0) - this.air) * Math.min(1, dt * 10);
    if (this.jet > 0.3)
      for (const s of [-1, 1])
        this.fx.spark(
          this.a
            .set(s * 0.24, 1.1, -0.6)
            .applyAxisAngle(UP, me.yaw)
            .add(me.at),
          this.b.set(0, -9, 0),
          this.jetColor,
          0.45,
          0.3,
        );
    me.robot.group.position.copy(me.at);
    me.robot.group.rotation.y = me.yaw;
    this.squat = Math.max(0, this.squat - dt * 3);
    me.robot.pose(dt, me.speed, this.air, this.jet, this.squat);
    this.el.style.setProperty('--fuel', Math.max(0, this.fuel / FUEL).toFixed(2));

    // los compañeros siguen al piloto, cada uno por su lado, y se paran a su alrededor
    for (const m of this.mates.slice(1)) {
      this.a
        .set(m.side * 5.2, 0, -1.2)
        .applyAxisAngle(UP, me.yaw)
        .add(me.at)
        .sub(m.at)
        .setY(0);
      const d = this.a.length(),
        sp = THREE.MathUtils.clamp((d - 1.4) / 5, 0, 1.25);
      m.speed += ((d > 1.6 ? sp : 0) - m.speed) * Math.min(1, dt * 5);
      const want = m.speed > 0.08 ? Math.atan2(this.a.x, this.a.z) : me.yaw;
      m.yaw += Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)) * Math.min(1, dt * 6);
      if (d > 0.01) m.at.addScaledVector(this.a.divideScalar(d), Math.min(d, m.speed * RUN * 1.1 * dt));
      this.block(m.at, m.at.y);
      const y = this.floor(m.at.x, m.at.z),
        high = me.at.y - this.floor(me.at.x, me.at.z) > 3 && d < 14 ? 2.6 : 0;
      m.at.y += (Math.max(y, y + high) - m.at.y) * Math.min(1, dt * (high ? 3 : 9));
      if (m.at.y < y) m.at.y = y;
      const up = smooth(m.at.y - y, 0.3, 1.4);
      m.robot.group.position.copy(m.at);
      m.robot.group.rotation.y = m.yaw;
      m.robot.pose(dt, Math.min(1, m.speed), up, up * 0.8);
    }
  }

  /** cuánto se abre el plano por estar junto a una actividad, y qué parte del alto ocupa su tarjeta */
  private open = 0;
  private covered = 0;
  /** los adornos que quedan detrás del piloto, por donde mira la cámara, se pliegan mientras usa una actividad */
  private fold(dt: number) {
    const me = this.mates[0].at,
      s = this.at >= 0 ? this.pois[this.at].p.at : null;
    for (const o of this.extra?.props ?? []) {
      const x = s ? o.position.x - s.x : 0,
        z = s ? o.position.z - s.z : 0,
        hide = !!s && Math.hypot(x, z) < 34 && x * (me.x - s.x) + z * (me.z - s.z) > 0,
        k = o.scale.x + ((hide ? 0 : 1) - o.scale.x) * Math.min(1, dt * 7);
      o.scale.setScalar(Math.max(0.001, k));
      o.visible = k > 0.02;
    }
  }
  private camera(dt: number) {
    const me = this.mates[0].at,
      cp = Math.cos(this.pitch); // junto a una actividad se abre el plano: caben enteras con sus letreros, por encima de la tarjeta
    this.open += ((this.at >= 0 && !this.extra?.racing?.() ? 1 : 0) - this.open) * Math.min(1, dt * 2.5);
    const tall = this.space.camera.aspect < 1;
    let far =
      this.zoom *
      THREE.MathUtils.clamp(1.15 / this.space.camera.aspect, 1, 1.5) *
      (1 + this.open * (tall ? 0.75 : 0.35));
    this.b.set(me.x, me.y + 3.5 + this.open * 0.9, me.z);
    // si una torre o el monumento quedan en medio, la cámara se pone por delante de ellos
    const dx = Math.sin(this.yaw),
      dz = Math.cos(this.yaw);
    const block = (x: number, z: number, r: number) => {
      far = Math.min(far, Math.max(2.5, (clearance(x - me.x, z - me.z, dx, dz, r) - 0.6) / Math.max(cp, 0.2)));
    };
    for (const [x, z, r] of this.walls) block(x, z, r * 0.9);
    this.a
      .set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp)
      .multiplyScalar(far)
      .add(this.b);
    this.a.y = Math.max(this.a.y, this.floor(this.a.x, this.a.z) + 1, (this.o.world.land.sea ?? -Infinity) + 0.6);
    this.clear(this.a, this.b);
    // en el teléfono la tarjeta ocupa media pantalla: se mira más abajo para que la actividad quede por encima de ella
    if (tall) this.b.y -= this.open * far * Math.min(0.28, this.covered * 0.56);
    if (this.from) {
      // del último plano de la película al hombro del robot
      this.from.t += dt / 1.3;
      const k = smooth(this.from.t, 0, 1);
      this.eye.lerpVectors(this.from.eye, this.a, k);
      this.look.lerpVectors(this.from.look, this.b, k);
      if (this.from.t >= 1) this.from = null;
      return;
    }
    this.eye.lerp(this.a, 1 - Math.exp(-dt * 14));
    this.look.lerp(this.b, 1 - Math.exp(-dt * 18));
  }

  private light(i: number) {
    const t = this.towers[i];
    if (!t || t.lit) return;
    if (i !== this.lit) {
      const p = this.$('.sf-card .sf-wrong');
      this.opened = true;
      this.unfold();
      p.textContent = tr('Todavía no: antes tiene que pasar otra cosa. Busca la torre que lo cuenta.');
      p.classList.remove('on');
      void p.offsetWidth;
      p.classList.add('on');
      return;
    }
    if (this.o.world.steps[i].ask && !this.asking) {
      this.asking = true;
      this.opened = true;
      this.card = '';
      return;
    }
    const step = this.o.world.steps[i],
      c = this.coreAt;
    this.asking = false;
    t.lit = true;
    this.lit++;
    this.keep();
    t.t.light(true);
    this.a.copy(t.at).y += 6.2;
    this.fx.explode(this.a, this.accent, 8);
    this.fx.wave(this.b.copy(t.at).setY(t.at.y + 1), this.accent, 22, 1.2);
    this.space.rig.shake(0.25);
    this.connect(this.a);
    chime();
    // la cámara sigue el hilo hasta el centro y ve cómo se llena
    this.film(
      { at: new THREE.Vector3(c.x, c.y - 17, c.z), size: 17 },
      {
        small: tr('Paso {0} de {1}', this.lit, this.towers.length),
        title: step.name,
        text:
          this.lit === this.towers.length
            ? `${step.ask?.why ?? ''} ${tr('¡Todas encendidas! El centro ya tiene energía.')}`.trim()
            : (step.ask?.why ?? tr('El centro recibe su energía. Busca la torre que sigue.')),
        hold: 8,
        act: () => {
          this.extra?.power(this.lit / this.towers.length);
          this.pips();
          this.fx.wave(this.b.copy(c).setY(c.y - 16), this.accent, 40, 1.6);
          this.fx.explode(this.b.copy(c), this.accent, 7);
        },
      },
    );
  }
  /** la torre ya hizo su pregunta y espera respuesta */
  private asking = false;
  /** el sitio que se tiene al lado, o -1 */ private at = -1;
  private learned = new Set<number>();
  private filmed = -99;
  /** toca algo de un experimento: la cámara se acerca a ver el cambio */
  private try(p: Poi) {
    if (p.shot && !p.quick) this.film(p.shot(), { hold: p.hold ?? 3.4, act: () => p.act?.(this.fx) });
    else p.act?.(this.fx);
    this.touched = this.clock;
  }
  /** respuesta a la pregunta de una torre (`t2`) o de un experimento (`p0`) */
  private pick(b: HTMLButtonElement) {
    const kind = b.dataset.for![0],
      i = Number(b.dataset.for!.slice(1)),
      ask = kind === 't' ? this.o.world.steps[i].ask! : this.pois[i].p.ask!;
    if (Number(b.dataset.i) !== ask.answer) {
      b.classList.add('wrong');
      b.disabled = true;
      return;
    }
    if (kind === 't') {
      this.light(i);
      return;
    }
    this.learned.add(i);
    this.keep();
    const all = this.pois.filter(x => x.p.ask).length,
      { p } = this.pois[i];
    this.film(p.shot!(), {
      small: tr('Experimento {0} de {1}', this.learned.size, all),
      title: this.learned.size === all ? tr('¡Laboratorio completado!') : tr('¡Experimento completado!'),
      text: ask.why,
      hold: 9,
      act: () => {
        p.cheer?.(this.fx);
        chime();
        this.space.rig.shake(0.2);
        this.pips();
        if (this.learned.size === all)
          for (const { p: x } of this.pois)
            if (x.shot) {
              const { at, size } = x.shot();
              this.fx.explode(this.a.copy(at).setY(at.y + size), this.accent, 9);
            }
      },
    });
  }
  private options(id: string, ask: Ask) {
    return `<div class="qz-opts">${ask.options.map((x, i) => `<button data-do="pick" data-for="${id}" data-i="${i}">${esc(x)}</button>`).join('')}</div>`;
  }
  /** hilo de energía de la torre al monumento */
  private connect(from: THREE.Vector3) {
    const to = this.coreAt,
      mid = from.clone().lerp(to, 0.5);
    mid.y += 16;
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.QuadraticBezierCurve3(from.clone(), mid, to.clone().setY(to.y - 4)),
        48,
        0.16,
        6,
      ),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uC: { value: this.accent }, uT: { value: 0 }, uK: { value: 0 } },
        vertexShader:
          'varying float vX; void main() { vX = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying float vX; uniform vec3 uC; uniform float uT, uK; void main() { if (vX > uK) discard; float p = smoothstep(0.7, 1.0, fract(vX * 7.0 - uT * 1.4)); gl_FragColor = vec4(uC * (0.6 + p * 2.2 + smoothstep(0.06, 0.0, uK - vX) * 2.0), 1.0); }',
      }),
    );
    this.root.add(mesh);
    this.lines.push({ mesh, k: 0 });
  }

  private answer(b: HTMLButtonElement) {
    const q = this.o.world.quiz ?? this.o.node.quiz!;
    if (Number(b.dataset.i) !== q.answer) {
      b.classList.add('wrong');
      b.disabled = true;
      return;
    }
    this.solved = true;
    this.won = this.o.onSolved();
    this.keep();
    this.extra?.solved();
    this.finaleAt = this.clock + 2.6;
    this.closed = this.pinned = false;
    for (const t of this.towers) this.fx.explode(this.a.copy(t.at).setY(t.at.y + 7), this.accent, 9);
    this.fx.explode(this.coreAt, this.accent, 14);
    this.fx.wave(this.a.copy(this.coreAt).setY(this.coreAt.y - 16), this.accent, 60, 2);
    this.space.rig.shake(0.35);
    this.pips();
    this.show('');
  }
  /** apaga las torres para volver a hacer la misión; el premio solo se cobra una vez */
  private restart() {
    this.lit = 0;
    this.solved = false;
    this.keep();
    this.won = null;
    for (const t of this.towers) {
      t.lit = false;
      t.t.light(false);
    }
    for (const l of this.lines) {
      l.mesh.removeFromParent();
      l.mesh.geometry.dispose();
      l.mesh.material.dispose();
    }
    this.lines = [];
    this.extra?.power(0);
    this.pips();
    this.show('');
  }
  /** guarda en este navegador lo hecho en este mundo, para seguir ahí al volver */
  private keep() {
    keepWalk(this.o.world.node, {
      lit: this.lit,
      learned: [...this.learned],
      again: !this.solved && (this.o.known || this.won !== null),
    });
  }
  /** deja el mundo como quedó la última vez, sin repetir las cinemáticas */
  private resume() {
    const was = walkOf(this.o.world.node),
      n = this.towers.length,
      done = this.o.known && !was?.again;
    this.lit = done ? n : Math.min(was?.lit ?? 0, n);
    for (const i of was?.learned ?? []) if (this.pois[i]?.p.ask) this.learned.add(i);
    if (!this.lit) return;
    for (const t of this.towers.slice(0, this.lit)) {
      t.lit = t.read = true;
      t.t.light(true);
      this.connect(this.a.copy(t.at).setY(t.at.y + 6.2));
    }
    for (const l of this.lines) l.k = 1;
    this.extra?.power(this.lit / n);
    if (done) {
      this.solved = true;
      this.extra?.solved();
    }
  }
  private won: string | null = null;
  private summary() {
    const won = this.won,
      web = this.o.project?.down ? null : (this.o.project?.web ?? this.o.node.url);
    this.show(
      'won',
      `<h2>${tr('Ya sabes cómo funciona {0}', esc(this.o.node.name))}</h2>${won ? `<p class="sf-won">${esc(won)}</p>` : ''}
      <ol>${this.o.world.steps.map(s => `<li>${esc(s.name)}</li>`).join('')}</ol>
      ${web ? `<a href="${esc(web)}" target="_blank" rel="noopener">${tr('Conocer el proyecto real')}</a>` : ''}
      <div class="sf-row">${this.o.next ? `<button class="sf-main" data-do="next">${tr('Ir a {0}', esc(this.o.next.name))}</button>` : `<button class="sf-main" data-do="leave">${tr('Volver al universo')}</button>`}<button class="sf-btn" data-do="stay">${tr('Seguir explorando')}</button><button class="sf-btn" data-do="again">${tr('Repetir la misión')}</button></div>`,
    );
  }

  /** qué ficha toca según lo que hay al lado */
  private around() {
    const me = this.mates[0].at,
      near = this.towers.findIndex(
        t => Math.hypot(t.at.x - me.x, t.at.z - me.z) < NEAR && Math.abs(t.at.y - me.y) < 14,
      );
    this.towers.forEach((t, i) => {
      if (i === near) t.read = true;
    });
    for (const [i, o] of this.orbs.entries())
      if (!o.got && o.at.distanceTo(this.b.copy(me).setY(me.y + 1.5)) < 2.9) {
        o.got = true;
        o.mesh.visible = false;
        this.fx.explode(o.at, GOLD, 5);
        this.toast(
          this.facts[i],
          tr('Dato {0} de {1}, según Raven', this.orbs.filter(x => x.got).length, this.orbs.length),
        );
      }
    if (near < 0) this.asking = false;
    if (near >= 0) {
      this.visit(`t${near}`);
      const t = this.towers[near],
        s = this.o.world.steps[near];
      if (this.asking && s.ask && !t.lit) {
        this.show(`ask${near}`, `<h2>${esc(s.ask.q)}</h2>${this.options(`t${near}`, s.ask)}`);
        return near;
      }
      this.show(
        `t${near}${t.lit}`,
        `<h2>${esc(s.name)}</h2><p>${esc(s.text)}</p>${t.lit ? `<p class="sf-lit">${tr('Paso {0}: encendido', near + 1)}</p>` : `<p class="sf-wrong" role="alert"></p><div class="sf-row"><button class="sf-main" data-key data-do="light" data-i="${near}">${tr('Encender')} <kbd>E</kbd></button></div>`}`,
      );
      return near;
    }
    if (this.aboard()) {
      // arriba, en la puerta, entrar es seguir andando
      if (me.z > PAD.z + DOOR.z - 0.25 && Math.abs(me.x - PAD.x) < RAMP_WIDE) {
        this.leave(null);
        return near;
      }
      this.visit('ship');
      this.show(
        'ship',
        `<h2>${tr('Tu nave')}</h2><p>${tr('Sube por la rampa y despega hacia el universo. Lo que lograste aquí queda guardado.')}</p><div class="sf-row"><button class="sf-main" data-key data-do="leave">${tr('Subir y despegar')} <kbd>E</kbd></button></div>`,
      );
      return near;
    }
    const place = this.pois.findIndex(({ p }) => Math.hypot(p.at.x - me.x, p.at.z - me.z) < p.near);
    this.at = place;
    if (place >= 0) {
      this.visit(`p${place}`);
      const { p } = this.pois[place],
        c = p.card(),
        done = this.learned.has(place);
      if (p.busy?.() && this.clock - this.filmed > 5) {
        this.filmed = this.clock;
        this.film(p.shot!(), { hold: 3.6 });
        return near;
      }
      if (p.ask && !done && p.ready?.()) {
        this.show(
          `pask${place}`,
          `<h2>${esc(p.ask.q)}</h2><p>${esc(c.text)}</p>${c.proof ?? ''}${this.options(`p${place}`, p.ask)}`,
        );
        return near;
      }
      const live = !!this.own?.main.lent && p.lends === 'lend',
        offer = p.offer?.();
      this.show(
        `p${place}:${p.id()}:${done}:${live}`,
        `<h2>${esc(p.name)}</h2><p>${esc(c.text)}</p>${c.proof ?? ''}${c.extra ?? ''}${done ? `<p class="sf-lit">${tr('Experimento completado')}</p>` : ''}<div class="sf-row">${(c.choices ?? []).map((x, i) => `<button class="sf-btn" data-do="choose" data-i="${i}">${esc(x)}</button>`).join('')}${c.action ? `<button class="sf-main" data-key data-do="poi" data-i="${place}">${esc(c.action)} <kbd>E</kbd></button>` : ''}${live ? `<button class="sf-main" data-key data-do="watch" data-i="${place}">${tr('Ver cómo se llena')} <kbd>E</kbd></button>` : ''}${offer ? `<button class="${c.action || live ? 'sf-btn' : 'sf-main'}" ${c.action || live ? '' : 'data-key'} data-do="lend" data-i="${place}">${esc(offer)}${c.action || live ? '' : ' <kbd>E</kbd>'}</button>` : ''}</div>`,
      );
      return near;
    }
    const middle = Math.hypot(me.x, me.z),
      q = this.o.world.quiz ?? this.o.node.quiz;
    // con el mundo completado, el centro sigue abierto: al alejarse y volver, enseña otra vez el resumen
    if (this.solved) {
      if (this.clock < this.finaleAt) return near;
      if (middle > CORE_NEAR + 3) {
        if (this.finaleAt) {
          this.pinned = true;
          this.summary();
        } else if (this.card !== 'won') this.pinned = false;
        if (!this.pinned) this.show('');
        this.closed = false;
      } else if (!this.closed) this.summary();
      this.finaleAt = 0;
      return near;
    }
    if (middle >= CORE_NEAR) this.visit('');
    if (middle < CORE_NEAR && q) {
      this.visit('core');
      if (this.lit < this.towers.length)
        this.show(
          'wait',
          `<h2>${tr('El centro está apagado')}</h2><p>${tr('Enciende las cuatro torres, en el orden en que pasan las cosas, y vuelve.')}</p>`,
        );
      else
        this.show(
          'quiz',
          `<h2>${esc(q.q)}</h2><div class="qz-opts">${q.options.map((x, i) => `<button data-do="answer" data-i="${i}">${esc(x)}</button>`).join('')}</div>`,
        );
    } else this.show('');
    return near;
  }
  private toastAt = 0;
  private toast(text: string, small = '') {
    const el = this.$('.sf-facts');
    el.innerHTML = `${small ? `<small>${esc(small)}</small>` : ''}<p>${esc(text)}</p>`;
    el.classList.add('on');
    this.toastAt = this.clock + 7;
  }

  /** carteles sobre las torres; fuera de cuadro se quedan en el borde para señalar el camino */
  private place(near: number) {
    const cam = this.space.camera,
      el = this.space.renderer.domElement,
      w = el.clientWidth,
      h = el.clientHeight,
      me = this.mates[0].at,
      free = this.phase === 'free' && !this.from && !this.shot,
      taken: [number, number][] = [];
    const put = (m: Mark, name: string, show: boolean) => {
      m.el.hidden = !show;
      if (!show) return;
      this.a.copy(m.at).project(cam);
      const back = this.a.z > 1;
      let x = this.a.x * (back ? -1 : 1),
        y = this.a.y * (back ? -1 : 1);
      if (back) {
        x = Math.sign(x || 1) * 2;
      }
      const px = THREE.MathUtils.clamp((x * 0.5 + 0.5) * w, 62, w - 62);
      let py = THREE.MathUtils.clamp((-y * 0.5 + 0.5) * h, w < 760 ? 190 : px < 440 ? 196 : 130, h - 190);
      const side = px === 62 ? 'l' : px === w - 62 ? 'r' : '';
      while (taken.some(([a, b]) => Math.abs(a - px) < 96 && Math.abs(b - py) < 46)) py += 48; // dos carteles en el mismo sitio: uno debajo del otro
      taken.push([px, py]);
      const text = `${side}|${name}|${Math.round(Math.hypot(m.at.x - me.x, m.at.z - me.z) / 5) * 5}`;
      if (text !== m.seen) {
        m.seen = text;
        const [s, n, d] = text.split('|');
        m.el.dataset.side = s;
        m.el.innerHTML = `<b>${esc(n)}</b><small>${tr('{0} m', d)}</small>`;
      }
      m.el.style.transform = `translate(-50%, -100%) translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
    };
    // junto a una actividad, o en plena carrera, los carteles de lo demás solo estorban
    const quiet =
      !!this.extra?.racing?.() || this.pois.some(({ p }) => Math.hypot(p.at.x - me.x, p.at.z - me.z) < p.near);
    this.towers.forEach((t, i) => {
      put(t.mark, t.read ? this.o.world.steps[i].name : tr('Torre sin leer'), free && i !== near && !t.lit && !quiet);
    });
    this.pois.forEach(({ p, mark }) => {
      const d = Math.hypot(p.at.x - me.x, p.at.z - me.z);
      put(mark, p.name, free && !quiet && d > p.near && d < 75);
    });
    const home = Math.hypot(PAD.x - me.x, PAD.z - me.z);
    put(this.dock, tr('Tu nave'), free && !this.aboard() && (this.solved || home < 50) && home > 14);
    put(this.core, tr('Centro'), free && this.lit === this.towers.length && Math.hypot(me.x, me.z) > CORE_NEAR);
  }

  /** no pasa nada: se puede dibujar a la mitad */
  get resting() {
    return (
      this.phase === 'free' &&
      !this.from &&
      !this.shot &&
      this.clock - this.touched > 1.5 &&
      this.mates.every(m => m.speed < 0.05)
    );
  }

  update(dt: number) {
    this.clock += dt;
    let near = -1;
    if (this.phase === 'land') {
      const was = this.t;
      this.t += dt;
      this.stage(this.t, dt);
      this.el.classList.toggle('named', this.t > 3.2 && this.t < 7.6);
      if (was < TOUCH && this.t >= TOUCH) {
        this.space.rig.shake(0.6);
        this.fx.wave(this.a.set(PAD.x, this.ground.height(PAD.x, PAD.z) + 0.5, PAD.z), this.smoke, 34, 1.1);
      }
      if (this.t >= LANDED) this.arrive();
    } else if (this.phase === 'free' && this.shot) {
      this.roll(dt);
      this.grow();
    } else if (this.phase === 'free') {
      this.walk(dt);
      this.learn(dt);
      this.camera(dt);
      near = this.around();
    } else {
      const t = (this.t += dt),
        floor = this.ground.height(PAD.x, PAD.z),
        g = this.lander.group;
      const u = t - BOARDED;
      ascent(t, g.position);
      g.position.y += floor;
      g.rotation.x = -0.5 * smooth(u, 1.3, 2.7);
      this.lander.tick(smooth(u, -0.3, 0.4), 1 - smooth(u, -0.75, 0), 1 - smooth(u, 0.9, 1.7));
      // la escolta sube a su ritmo, aunque el piloto ya estuviera arriba
      this.mates.forEach((m, i) => {
        const a = embark(i ? (t - this.began) * (this.began ? 1.4 : 1) : t, i);
        this.act(m, t < BOARDED ? a : { ...a, seen: false }, floor, dt);
      });
      if (u > 0 && u < 1.8) this.dust(floor, 0.8);
      if (u < 0) {
        this.stand(8.5 - t * 0.9, PAD.z - 21 + t * 1.2, 1.9);
        this.look.set(0, floor + 3.4, PAD.z - 8.5);
      } else {
        this.stand(19, PAD.z - 21, 2.4);
        this.look.copy(g.position).y += 3;
      }
      this.clear(this.eye, this.look);
      if (t > GONE - 0.5) this.gone();
    }
    // el centro late más con cada torre
    const time = this.clock;
    if (this.extra?.live && this.phase === 'free') {
      if (
        this.clock - this.askedAt > (!this.own || loadWallet()?.funded ? 9 : 60) &&
        !this.sheet &&
        !this.held &&
        this.pois.some(({ p }) => p.lends && Math.hypot(p.at.x - this.mates[0].at.x, p.at.z - this.mates[0].at.z) < 60)
      )
        void this.askBlend();
      this.extra.live(this.own, Date.now());
    }
    if (this.phase === 'free')
      for (const { s, walls } of this.turning)
        if (
          s.face(this.mates[0].at, dt, !!this.shot || this.held || !!this.sheet || !!this.extra?.racing?.(), calm())
        ) {
          const c = Math.cos(s.turned),
            n = Math.sin(s.turned);
          for (const { w, x, z } of walls) {
            w[0] = s.x + x * c - z * n;
            w[1] = s.z + x * n + z * c;
          }
        }
    this.fold(dt);
    this.extra?.tick(time, dt, this.mates[0].at, this.fx);
    this.towers.forEach((t, i) => t.t.tick(time + i, dt, i === near));
    for (const l of this.lines) {
      l.k = Math.min(1, l.k + dt * 0.8);
      l.mesh.material.uniforms.uT.value = time;
      l.mesh.material.uniforms.uK.value = l.k;
    }
    this.orbs.forEach((o, i) => {
      if (!o.got) {
        o.mesh.position.y = o.at.y + Math.sin(time * 1.4 + i) * 0.35;
        o.mesh.rotation.set(time * 0.7, time + i, 0);
      }
    });
    if (this.toastAt && time > this.toastAt) {
      this.toastAt = 0;
      this.$('.sf-facts').classList.remove('on');
    }
    this.scenery.tick(
      time,
      this.phase === 'free'
        ? this.mates[0].at
        : this.lander.group.position.y < 60
          ? this.a.set(PAD.x, this.ground.height(PAD.x, PAD.z), PAD.z)
          : this.look,
    );
    this.fx.update(dt);
    this.place(near);
    this.pose.k = 1;
  }

  private squat = 0;
  private jetColor = new THREE.Color('#ffd9a0');

  dispose() {
    this.sheet?.();
    this.abort.abort();
    this.el.remove();
    this.scenery.dispose();
    this.root.removeFromParent();
    // las piezas con varios materiales (las monedas del arco) traen su propio dibujo; los demás dibujos se comparten
    this.root.traverse(o => {
      const m = o as THREE.Mesh,
        mats = ([] as THREE.Material[]).concat(m.material ?? []);
      m.geometry?.dispose();
      for (const x of mats) {
        if (mats.length > 1) (x as THREE.MeshStandardMaterial).map?.dispose();
        x.dispose();
      }
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    const { scene, renderer, camera, rig, bloom } = this.space,
      b = this.before;
    for (const x of this.hidden) x.visible = true;
    scene.background = b.background;
    scene.fog = b.fog;
    scene.environmentIntensity = b.env;
    bloom.strength = b.bloom;
    renderer.shadowMap.enabled = b.shadows;
    this.space.mist.set(b.mist);
    camera.fov = b.fov;
    camera.updateProjectionMatrix();
    this.space.setLightBloom(false);
    rig.pose = null;
  }
}
const key = (k: string, text: string, cls = '') => `<kbd data-k="${k}" class="${cls}">${text}</kbd>`;
const MOUSE =
  '<svg class="sf-mouse" viewBox="0 0 48 34" aria-hidden="true"><path d="M17 11a7 7 0 0 1 14 0v11a7 7 0 0 1-14 0z"/><path class="fill" d="M17 14v-3a7 7 0 0 1 7-7v10z"/><path d="M10 11l-6 6 6 6M38 11l6 6-6 6"/></svg>';
const HEAT = new THREE.Color('#ff7a2e'),
  EMBER = new THREE.Color('#ffd08a'),
  GOLD = new THREE.Color('#fdda24'),
  OUTSHOT = 8.5;

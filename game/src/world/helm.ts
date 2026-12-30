// El timón de la nodriza: dónde va la cámara (detrás de la nave, en la cabina o arriba, en el mapa), cómo gira y se
// inclina la nave con el mando, y la mira que dice qué planeta hay delante. El movimiento lo aplica `universe.ts`.
import * as THREE from 'three';
import { tr } from '../i18n';
import { bump, shove, type Body } from './berth';
import './helm.css';

export type Seat = 'chase' | 'cabin' | 'map';
const SEATS: Seat[] = ['chase', 'cabin', 'map'],
  KEY = 'stellar-conquer.seat';
/** hasta dónde se sube y se baja, cuánto se acelera con el turbo y cuánto se aleja la cámara antes de pasar al mapa */
export const CEILING = 2700,
  FLOOR = -2700,
  TURBO = 3;
/** cuánto se puede apuntar hacia arriba o hacia abajo */
const STEEP = 1.45;
const NEAR = 9,
  FAR = 40,
  TURN = 1.45,
  SIGHT = 1300;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** hacia dónde apunta el morro; `yaw` usa el giro de la cámara (mira hacia -sen, -cos) y `pitch` sube si es positivo */
export function nose(yaw: number, pitch: number, out = new THREE.Vector3()): THREE.Vector3 {
  const c = Math.cos(pitch);
  return out.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c);
}

/** el astro más centrado delante de la nave; cuenta más estar en la mira que estar cerca */
export function ahead<T extends Body>(
  eye: THREE.Vector3,
  dir: THREE.Vector3,
  all: readonly T[],
  reach = SIGHT,
  /** el que ya está en la mira: hace falta que otro esté claramente mejor para quitarle el sitio */
  keep: T | null = null,
): { body: T; dist: number } | null {
  let best: T | null = null,
    score = Infinity,
    dist = 0;
  for (const b of all) {
    const x = b.x - eye.x,
      y = (b.y ?? 0) - eye.y,
      z = b.z - eye.z,
      d = Math.hypot(x, y, z);
    if (d > reach || d < b.size) continue;
    const cos = (x * dir.x + y * dir.y + z * dir.z) / d;
    if (cos < 0.9) continue;
    const off = Math.max(0, Math.acos(Math.min(1, cos)) - b.size / d),
      held = b === keep,
      s = off + (d / reach) * 0.05 - (held ? 0.02 : 0);
    if (off < (held ? 0.085 : 0.07) && s < score) {
      best = b;
      score = s;
      dist = d;
    }
  }
  return best && { body: best, dist };
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** ¿el gesto viene de un trackpad? Un ratón gira a golpes de 120; el trackpad manda pasos sueltos y también de lado */
let padAt = -1e9;
export function byTouchpad(
  e: Pick<WheelEvent, 'deltaX' | 'deltaMode' | 'timeStamp'> & { wheelDeltaY?: number },
): boolean {
  if (e.deltaMode !== 0) return false;
  // a mitad de un gesto puede caer justo un paso de 120: cuenta lo que se vio hace un momento
  if (e.deltaX !== 0 || (e.wheelDeltaY ?? 0) % 120 !== 0) {
    padAt = e.timeStamp;
    return true;
  }
  return e.timeStamp - padAt < 400;
}

const CLASS = 'stellar-conquer.flight';
type Lesson = 'go' | 'look' | 'turn' | 'turbo' | 'aim' | 'rise';
const HAND =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M19 26V11a3 3 0 0 1 6 0v11M25 21v-9a3 3 0 0 1 6 0v13M31 24a3 3 0 0 1 6 0v7c0 7-4 12-11 12-6 0-9-3-12-9l-3-6c-1-3 2-5 5-2l3 4M6 9h8M6 9l3-3M6 9l3 3M44 9h-6M44 9l-3-3M44 9l-3 3"/></svg>';
const STICK =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="26" r="17"/><circle cx="24" cy="16" r="7" fill="#fdda24" stroke="none"/></svg>';
const key = (...k: string[]) => k.map(x => `<kbd>${x}</kbd>`).join('');
/** la lección: qué hacer, cuánto hay que hacerlo para darlo por aprendido */
const LESSONS = (touch: boolean): { id: Lesson; keys: string; name: string; how: string; need: number }[] =>
  touch
    ? [
        {
          id: 'go',
          keys: STICK,
          name: tr('Deja el pulgar en la palanca'),
          how: tr('La nave avanza sola. Muévelo hacia donde quieras ir.'),
          need: 1.2,
        },
        {
          id: 'look',
          keys: HAND,
          name: tr('Mira alrededor'),
          how: tr('Arrastra con otro dedo por la pantalla.'),
          need: 160,
        },
        { id: 'aim', keys: STICK, name: tr('Ve a un planeta'), how: tr('Toca cualquiera y la nave va sola.'), need: 1 },
        {
          id: 'rise',
          keys: STICK,
          name: tr('Sube y baja'),
          how: tr('Empuja la palanca hacia arriba o hacia abajo.'),
          need: 0.7,
        },
      ]
    : [
        {
          id: 'go',
          keys: key('W'),
          name: tr('Avanza'),
          how: tr('Mantén pulsada la W o la flecha de arriba.'),
          need: 1,
        },
        {
          id: 'look',
          keys: HAND,
          name: tr('Mira alrededor'),
          how: tr('Dos dedos en el trackpad, o arrastra con el ratón.'),
          need: 260,
        },
        { id: 'turn', keys: key('A', 'D'), name: tr('Gira'), how: tr('A a la izquierda, D a la derecha.'), need: 0.6 },
        {
          id: 'turbo',
          keys: key('Shift', 'W'),
          name: tr('Turbo'),
          how: tr('Las dos a la vez para ir mucho más rápido.'),
          need: 0.8,
        },
        {
          id: 'aim',
          keys: key('F'),
          name: tr('Ve a un planeta'),
          how: tr('Pulsa F o haz clic en cualquiera: la nave va sola.'),
          need: 1,
        },
        {
          id: 'rise',
          keys: key('Space', 'C'),
          name: tr('Sube y baja'),
          how: tr('Espacio sube y C baja. También mirando arriba o abajo mientras avanzas.'),
          need: 0.7,
        },
      ];

export class Helm {
  seat: Seat = 'chase';
  yaw = 0;
  pitch = 0.02;
  /** giro del momento, -1..1: inclina la nave */
  bank = 0;
  /** tamaño de la nave: en el mapa se agranda para verla; volando con ella, los planetas tienen que verse enormes */
  get size() {
    return 0.6 - 0.3 * this.pose.k;
  }
  /** 1 = la cámara va con la nave; 0 = manda la órbita (mapa, fichas y cinemáticas) */
  k = 0;
  private aside = 0;
  private back = 14;
  private dragged = 0;
  private turn = 0;
  private eye = new THREE.Vector3();
  private look = new THREE.Vector3();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private a2 = new THREE.Vector3();
  private wasAt = new THREE.Vector3();
  readonly pose = { eye: this.eye, look: this.look, k: 0, roll: 0, turn: true };
  /** segundos que tarda la cámara en dejar la nave */
  leave = 0.6;
  private el = document.createElement('div');
  private sight: HTMLElement;
  private streaks: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private shown = '';
  private lessons = LESSONS(
    typeof matchMedia !== 'undefined' && matchMedia('(max-width: 760px), (pointer: coarse)').matches,
  );
  private step = 0;
  private got = 0;
  private card!: HTMLElement;
  private rest = 0;

  /** pinta el paso que toca y lo recuerda para la próxima visita */
  private teach() {
    const l = this.lessons[this.step];
    this.got = 0;
    this.el.classList.toggle('class', !!l);
    this.card.classList.remove('ok');
    this.card.style.setProperty('--p', '0');
    try {
      localStorage.setItem(CLASS, String(this.step));
    } catch {
      /* sin almacenamiento */
    }
    if (!l) return;
    this.card.querySelector('.k')!.innerHTML = l.keys;
    this.card.querySelector('b')!.textContent = l.name;
    this.card.querySelector('small')!.textContent = l.how;
  }
  /** el jugador hizo algo: si es lo del paso de ahora, avanza */
  passed(id: Lesson, much = 1) {
    const l = this.lessons[this.step];
    if (!l || l.id !== id || this.rest > 0) return;
    this.got += much;
    this.card.style.setProperty('--p', Math.min(1, this.got / l.need).toFixed(3));
    if (this.got >= l.need) {
      this.rest = 0.7;
      this.card.classList.add('ok');
    }
  }
  restart() {
    this.step = 0;
    this.rest = 0;
    this.teach();
  }
  learn(dt: number, going: boolean, turning: boolean, fast: boolean, rising: boolean) {
    if (rising) this.passed('rise', dt);
    if (going) this.passed('go', dt);
    if (turning) this.passed('turn', dt);
    if (going && fast) this.passed('turbo', dt);
  }

  /** ya se está dentro de la cabina: se dibuja ella y no el casco */
  get inside() {
    return this.seat === 'cabin' && this.pose.k > 0.85;
  }

  constructor(
    host: HTMLElement,
    root: THREE.Group,
    private onSeat: (s: Seat) => void,
    onGo: () => void,
  ) {
    try {
      const s = localStorage.getItem(KEY) as Seat | null;
      if (s && SEATS.includes(s)) this.seat = s;
    } catch {
      /* sin almacenamiento */
    }
    this.el.className = 'helm';
    this.el.innerHTML = `<i class="hm-dot"></i><div class="hm-sight"><i></i><button><span><b></b><small></small></span><em>${tr('Ir')} <kbd>F</kbd></em></button></div>
      <div class="hm-class" role="status"><span class="k"></span><p><b></b><small></small></p><button>${tr('Ya sé volar')}</button><i></i></div>`;
    try {
      this.step = Number(localStorage.getItem(CLASS)) || 0;
    } catch {
      /* sin almacenamiento */
    }
    this.el.querySelector('.hm-sight button')!.addEventListener('click', e => {
      (e.currentTarget as HTMLElement).blur();
      onGo();
    });
    this.card = this.el.querySelector('.hm-class')!;
    this.card.querySelector('button')!.addEventListener('click', () => {
      this.step = 99;
      this.teach();
    });
    this.teach();
    host.append(this.el);
    this.sight = this.el.querySelector('.hm-sight')!;
    root.add((this.streaks = streaks()));
    this.apply();
  }

  private apply() {
    this.el.dataset.seat = this.seat;
    this.onSeat(this.seat);
  }
  sit(s: Seat) {
    if (s === this.seat) return;
    this.seat = s;
    try {
      localStorage.setItem(KEY, s);
    } catch {
      /* sin almacenamiento */
    }
    this.apply();
  }
  next() {
    this.sit(SEATS[(SEATS.indexOf(this.seat) + 1) % SEATS.length]);
  }

  /** arrastrar: mueve la vista y, con ella, el morro */
  drag(dx: number, dy: number) {
    this.passed('look', Math.abs(dx) + Math.abs(dy));
    this.yaw -= dx * 0.0038;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.003, -STEEP, STEEP);
    this.dragged = 1.2;
  }
  /** palanca del teléfono: marca cuánto se sube o se baja; al centrarla, la nave se nivela. Si otro dedo mueve la vista, manda ese */
  tilt(dt: number, y: number) {
    if (!this.looking) this.pitch += (y * 0.72 - this.pitch) * (1 - Math.exp(-dt * 1.7));
  }
  /** acercar o alejar; devuelve false si ya no da más y toca pasar al mapa */
  zoom(f: number): boolean {
    if (f > 1 && this.seat === 'cabin') {
      this.sit('chase');
      this.back = NEAR;
      return true;
    }
    if (f > 1 && this.back >= FAR) return false;
    if (f < 1 && this.back <= NEAR && this.seat === 'chase') {
      this.sit('cabin');
      return true;
    }
    this.back = THREE.MathUtils.clamp(this.back * f, NEAR, FAR);
    return true;
  }
  /** el jugador está moviendo la vista */
  get looking() {
    return this.dragged > 0;
  }
  /** coloca el morro en un rumbo (0 = +z, como `rotation.y`) */
  head(rotation: number) {
    this.yaw = rotation + Math.PI;
  }

  /** la cámara empieza ya detrás de la nave, sin acercarse a ella */
  board() {
    this.k = this.seat === 'map' ? 0 : 1;
    this.settle = true;
  }
  private settle = false;

  /** gira con el mando; `auto` y `rise`: rumbo y subida del piloto automático, que lleva la vista si el jugador no la está moviendo */
  steer(dt: number, side: number, auto: number | null, rise = 0) {
    this.turn += (side - this.turn) * (1 - Math.exp(-dt * 6));
    this.yaw -= this.turn * TURN * dt;
    this.dragged = Math.max(0, this.dragged - dt);
    let swing = this.turn;
    if (auto !== null && !this.dragged) {
      const d = wrap(auto + Math.PI - this.yaw),
        step = d * (1 - Math.exp(-dt * 2.6));
      this.yaw += step;
      swing -= THREE.MathUtils.clamp(d, -1, 1);
      this.pitch += (rise - this.pitch) * (1 - Math.exp(-dt * 2.4));
    }
    this.bank += (THREE.MathUtils.clamp(swing, -1, 1) - this.bank) * (1 - Math.exp(-dt * 4));
  }

  /** `card`: hay una ficha abajo y lo que se mira se corre hacia arriba. `on`: la cámara puede ir con la nave. `pace`: velocidad de 0 a 1, y más con turbo */
  update(
    dt: number,
    ship: THREE.Object3D,
    on: boolean,
    pace: number,
    stars: readonly Body[],
    posts: readonly Body[] = [],
    card = false,
  ) {
    if (this.rest > 0 && (this.rest -= dt) <= 0) {
      this.step++;
      this.teach();
    }
    const fly = on && this.seat !== 'map',
      was = this.k;
    this.k = calm() ? (fly ? 1 : 0) : THREE.MathUtils.clamp(this.k + (fly ? dt / 0.9 : -dt / this.leave), 0, 1);
    this.pose.k = this.k * this.k * (3 - 2 * this.k);
    const dir = nose(this.yaw, this.pitch, this.a),
      cabin = this.seat === 'cabin';
    if (cabin) this.b.copy(ship.position).addScaledVector(dir, 0.6).add(UP3);
    else {
      // en una pantalla alta la nave taparía todo: la cámara va más atrás
      this.b
        .copy(ship.position)
        .addScaledVector(
          dir,
          -this.back *
            (typeof innerWidth !== 'undefined' && innerWidth < innerHeight ? 1.45 : 1) *
            (1 + Math.min(0.12, pace * 0.04)),
        );
      this.b.y += this.back * (0.27 + Math.min(0.1, pace * 0.04));
      // la cámara tampoco atraviesa planetas
      bump(this.b, stars, 5);
      const wall = shove(this.b.x, this.b.z, posts, 2, this.b.y);
      if (wall) {
        this.b.x = wall.x;
        this.b.z = wall.z;
      }
    }
    // la cámara acompaña a la nave y solo se retrasa un poco: a toda velocidad se tiene que ver grande
    this.a2.copy(ship.position).sub(this.wasAt);
    this.wasAt.copy(ship.position);
    // si se saltó la salida, la nave cambió de sitio de golpe: la cámara aparece ya en el suyo, sin venir desde el hangar
    const hop = this.settle && this.a2.lengthSq() >= 900,
      stick = was === 0 || cabin || hop ? 1 : 1 - Math.exp(-dt * 13);
    this.settle = false;
    if (this.a2.lengthSq() < 900) {
      this.a2.multiplyScalar(0.88);
      this.eye.add(this.a2);
      this.look.add(this.a2);
    }
    this.eye.lerp(this.b, stick);
    this.b.copy(ship.position).addScaledVector(dir, 70);
    this.b.y += cabin ? 0.9 : 3;
    this.aside += ((card ? 15 : 0) - this.aside) * (1 - Math.exp(-dt * 3));
    this.b.y -= this.aside;
    this.look.lerp(this.b, stick);
    // el horizonte se inclina con la nave al girar
    this.pose.roll = calm() ? 0 : this.bank * (cabin ? 0.3 : 0.16);
    // rayas de polvo que pasan de largo: sin nada cerca no se notaría la velocidad
    const u = this.streaks.material.uniforms;
    u.uAt.value.copy(ship.position);
    u.uDir.value.copy(dir);
    u.uK.value = this.pose.k * THREE.MathUtils.smoothstep(pace, 0.25, 1.4);
    this.streaks.visible = u.uK.value > 0.01;
    this.el.classList.toggle('on', this.k > 0.6);
  }

  /** marca el astro que hay delante */
  aim(
    cam: THREE.PerspectiveCamera,
    target: Body | null,
    name: string,
    note: string,
    color: string,
    w: number,
    h: number,
  ) {
    this.sight.classList.toggle('on', !!target && this.k > 0.6);
    if (!target) return;
    this.a.set(target.x, target.y ?? 0, target.z);
    const d = this.a.distanceTo(cam.position),
      r = Math.max(26, (((target.size * 1.25) / (d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)))) * h) / 2);
    this.a.project(cam);
    this.sight.style.transform = `translate(${((this.a.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-this.a.y * 0.5 + 0.5) * h).toFixed(1)}px)`;
    this.sight.style.setProperty('--r', `${Math.min(r, h * 0.42).toFixed(0)}px`);
    this.sight.style.setProperty('--c', color);
    const text = name + note;
    if (text !== this.shown) {
      this.shown = text;
      this.sight.querySelector('b')!.textContent = name;
      this.sight.querySelector('small')!.textContent = note;
    }
  }
  dispose() {
    this.el.remove();
  }
}
const UP3 = new THREE.Vector3(0, 0.95, 0);

/** trazos cortos en una caja que acompaña a la nave; la tarjeta gráfica los estira según la velocidad */
function streaks() {
  const n = 130,
    pos = new Float32Array(n * 6),
    end = new Float32Array(n * 2),
    geo = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) {
    const p = [Math.random(), Math.random(), Math.random()];
    pos.set([...p, ...p], i * 6);
    end.set([0, 1], i * 2);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const m = new THREE.LineSegments(
    geo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uAt: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3() }, uK: { value: 0 } },
      vertexShader: `attribute float aEnd; uniform vec3 uAt, uDir; uniform float uK; varying float vA;
      void main() { vec3 b = vec3(170.0, 120.0, 170.0), p = uAt + mod(position * b - uAt, b) - b * 0.5; vec4 c = viewMatrix * vec4(p, 1.0); vA = (1.0 - aEnd) * uK * smoothstep(6.0, 22.0, -c.z) * smoothstep(85.0, 45.0, -c.z); gl_Position = projectionMatrix * viewMatrix * vec4(p - uDir * aEnd * (2.0 + 9.0 * uK), 1.0); }`,
      fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(0.45, 0.6, 1.0) * vA * 0.55, 1.0); }',
    }),
  );
  m.frustumCulled = false;
  m.visible = false;
  return m;
}

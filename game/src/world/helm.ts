// El timón de la nodriza: dónde va la cámara (detrás de la nave, en la cabina o arriba, en el mapa), cómo gira y se
// inclina la nave con el mando, y la mira que dice qué planeta hay delante. El movimiento lo aplica `universe.ts`.
import * as THREE from 'three';
import { tr } from '../i18n';
import { lift, type Body } from './berth';
import './helm.css';

export type Seat = 'chase' | 'cabin' | 'map';
const SEATS: Seat[] = ['chase', 'cabin', 'map'], KEY = 'stellar-conquer.seat';
const NAMES: Record<Seat, string> = { chase: tr('Detrás'), cabin: tr('Cabina'), map: tr('Mapa') };
/** hasta dónde se sube, cuánto se acelera con el turbo y cuánto se aleja la cámara antes de pasar al mapa */
export const CEILING = 110, TURBO = 2.4;
const NEAR = 9, FAR = 40, TURN = 1.45, SIGHT = 900;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** hacia dónde apunta el morro; `yaw` usa el giro de la cámara (mira hacia -sen, -cos) y `pitch` sube si es positivo */
export function nose(yaw: number, pitch: number, out = new THREE.Vector3()): THREE.Vector3 {
  const c = Math.cos(pitch);
  return out.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c);
}

/** el astro más centrado delante de la nave; cuenta más estar en la mira que estar cerca */
export function ahead<T extends Body>(eye: THREE.Vector3, dir: THREE.Vector3, all: readonly T[], reach = SIGHT): { body: T; dist: number } | null {
  let best: T | null = null, score = Infinity, dist = 0;
  for (const b of all) {
    const x = b.x - eye.x, y = -eye.y, z = b.z - eye.z, d = Math.hypot(x, y, z);
    if (d > reach || d < b.size) continue;
    const cos = (x * dir.x + y * dir.y + z * dir.z) / d;
    if (cos < 0.9) continue;
    const off = Math.max(0, Math.acos(Math.min(1, cos)) - b.size / d), s = off + d / reach * 0.05;
    if (off < 0.07 && s < score) { best = b; score = s; dist = d; }
  }
  return best && { body: best, dist };
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Helm {
  seat: Seat = 'chase';
  yaw = 0; pitch = 0.02;
  /** giro del momento, -1..1: inclina la nave */
  bank = 0;
  /** tamaño de la nave: en el mapa se agranda para verla; volando con ella, los planetas tienen que verse enormes */
  get size() { return 0.6 - 0.3 * this.pose.k; }
  /** 1 = la cámara va con la nave; 0 = manda la órbita (mapa, fichas y cinemáticas) */
  k = 0;
  private back = 14; private dragged = 0; private turn = 0;
  private eye = new THREE.Vector3(); private look = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3();
  readonly pose = { eye: this.eye, look: this.look, k: 0 };
  private el = document.createElement('div'); private sight: HTMLElement; private streaks: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private flown = 0; private shown = '';

  constructor(host: HTMLElement, root: THREE.Group, private onSeat: (s: Seat) => void) {
    try { const s = localStorage.getItem(KEY) as Seat | null; if (s && SEATS.includes(s)) this.seat = s; } catch { /* sin almacenamiento */ }
    const key = (k: string) => `<kbd>${k}</kbd>`;
    this.el.className = 'helm';
    this.el.innerHTML = `<svg class="hm-cabin" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H1600V52L1180 84H420L0 52Z"/><path d="M0 52 250 74 96 900H0Z"/><path d="M1600 52 1350 74 1504 900H1600Z"/><path class="l" d="M250 74 96 900M1350 74 1504 900M420 84H1180"/></svg>
      <i class="hm-dot"></i><div class="hm-sight"><i></i><p><b></b><small></small></p></div>
      <div class="hm-keys" aria-hidden="true"><span>${key('W')} ${tr('avanza')}</span><span>${key('A')}${key('D')} ${tr('giran')}</span><span>${tr('Arrastra: mirar, subir y bajar')}</span><span>${key('Shift')} ${tr('turbo')}</span><span>${key('F')} ${tr('ir a lo que miras')}</span><span>${key('V')} ${tr('cambia la vista')}</span></div>`;
    host.append(this.el);
    this.sight = this.el.querySelector('.hm-sight')!;
    root.add(this.streaks = streaks());
    this.apply();
  }

  private apply() { this.el.dataset.seat = this.seat; this.onSeat(this.seat); }
  get name() { return NAMES[this.seat]; }
  sit(s: Seat) {
    if (s === this.seat) return;
    this.seat = s;
    try { localStorage.setItem(KEY, s); } catch { /* sin almacenamiento */ }
    this.apply();
  }
  next() { this.sit(SEATS[(SEATS.indexOf(this.seat) + 1) % SEATS.length]); }

  /** arrastrar: mueve la vista y, con ella, el morro */
  drag(dx: number, dy: number) { this.yaw -= dx * 0.0038; this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.003, -0.55, 0.7); this.dragged = 1.2; }
  /** acercar o alejar; devuelve false si ya no da más y toca pasar al mapa */
  zoom(f: number): boolean {
    if (f > 1 && this.seat === 'cabin') { this.sit('chase'); this.back = NEAR; return true; }
    if (f > 1 && this.back >= FAR) return false;
    if (f < 1 && this.back <= NEAR && this.seat === 'chase') { this.sit('cabin'); return true; }
    this.back = THREE.MathUtils.clamp(this.back * f, NEAR, FAR);
    return true;
  }
  /** coloca el morro en un rumbo (0 = +z, como `rotation.y`) */
  head(rotation: number) { this.yaw = rotation + Math.PI; }

  /** gira con el mando; `auto`: rumbo del piloto automático, que lleva la vista si el jugador no la está moviendo */
  steer(dt: number, side: number, auto: number | null) {
    this.turn += (side - this.turn) * (1 - Math.exp(-dt * 6));
    this.yaw -= this.turn * TURN * dt;
    this.dragged = Math.max(0, this.dragged - dt);
    let swing = this.turn;
    if (auto !== null && !this.dragged) {
      const d = wrap(auto + Math.PI - this.yaw), step = d * (1 - Math.exp(-dt * 2.6));
      this.yaw += step; swing -= THREE.MathUtils.clamp(d, -1, 1);
      this.pitch += (0 - this.pitch) * (1 - Math.exp(-dt * 1.5));
    }
    this.bank += (THREE.MathUtils.clamp(swing, -1, 1) - this.bank) * (1 - Math.exp(-dt * 4));
  }

  /** `on`: la cámara puede ir con la nave. `pace`: velocidad de 0 a 1, y más con turbo */
  update(dt: number, ship: THREE.Object3D, on: boolean, pace: number, stars: readonly Body[]) {
    const fly = on && this.seat !== 'map', was = this.k;
    this.k = calm() ? (fly ? 1 : 0) : THREE.MathUtils.clamp(this.k + (fly ? dt / 0.9 : -dt / 0.6), 0, 1);
    this.pose.k = this.k * this.k * (3 - 2 * this.k);
    const dir = nose(this.yaw, this.pitch, this.a), cabin = this.seat === 'cabin';
    if (cabin) this.b.copy(ship.position).addScaledVector(dir, 0.6).add(UP3);
    else {
      this.b.copy(ship.position).addScaledVector(dir, -this.back * (1 + Math.min(0.25, pace * 0.1))); this.b.y += this.back * 0.27;
      // la cámara tampoco atraviesa planetas
      this.b.y = Math.max(this.b.y, lift(this.b.x, this.b.z, stars, 5));
    }
    const stick = was === 0 || cabin ? 1 : 1 - Math.exp(-dt * 13);
    this.eye.lerp(this.b, stick);
    this.b.copy(ship.position).addScaledVector(dir, 70); this.b.y += cabin ? 0.9 : 3;
    this.look.lerp(this.b, stick);
    // rayas de polvo que pasan de largo: sin nada cerca no se notaría la velocidad
    const u = this.streaks.material.uniforms;
    u.uAt.value.copy(ship.position); u.uDir.value.copy(dir); u.uK.value = this.pose.k * THREE.MathUtils.smoothstep(pace, 0.25, 1.4); this.streaks.visible = u.uK.value > 0.01;
    this.el.classList.toggle('on', this.k > 0.6);
    this.flown += fly && pace > 0.4 ? dt : 0;
    this.el.classList.toggle('known', this.flown > 14);
  }

  /** marca el astro que hay delante */
  aim(cam: THREE.PerspectiveCamera, target: { x: number; z: number; size: number } | null, name: string, note: string, color: string, w: number, h: number) {
    this.sight.classList.toggle('on', !!target && this.k > 0.6);
    if (!target) return;
    this.a.set(target.x, 0, target.z); const d = this.a.distanceTo(cam.position), r = Math.max(26, target.size * 1.25 / (d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) * h / 2);
    this.a.project(cam);
    this.sight.style.transform = `translate(${((this.a.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-this.a.y * 0.5 + 0.5) * h).toFixed(1)}px)`;
    this.sight.style.setProperty('--r', `${Math.min(r, h * 0.42).toFixed(0)}px`); this.sight.style.setProperty('--c', color);
    const text = name + note;
    if (text !== this.shown) { this.shown = text; this.sight.querySelector('b')!.textContent = name; this.sight.querySelector('small')!.textContent = note; }
  }
  dispose() { this.el.remove(); }
}
const UP3 = new THREE.Vector3(0, 0.95, 0);

/** trazos cortos en una caja que acompaña a la nave; la tarjeta gráfica los estira según la velocidad */
function streaks() {
  const n = 130, pos = new Float32Array(n * 6), end = new Float32Array(n * 2), geo = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) { const p = [Math.random(), Math.random(), Math.random()]; pos.set([...p, ...p], i * 6); end.set([0, 1], i * 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const m = new THREE.LineSegments(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAt: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3() }, uK: { value: 0 } },
    vertexShader: `attribute float aEnd; uniform vec3 uAt, uDir; uniform float uK; varying float vA;
      void main() { vec3 b = vec3(170.0, 70.0, 170.0), p = uAt + mod(position * b - uAt, b) - b * 0.5; vec4 c = viewMatrix * vec4(p, 1.0); vA = (1.0 - aEnd) * uK * smoothstep(6.0, 22.0, -c.z) * smoothstep(85.0, 45.0, -c.z); gl_Position = projectionMatrix * viewMatrix * vec4(p - uDir * aEnd * (2.0 + 9.0 * uK), 1.0); }`,
    fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(0.45, 0.6, 1.0) * vA * 0.55, 1.0); }' }));
  m.frustumCulled = false; m.visible = false;
  return m;
}

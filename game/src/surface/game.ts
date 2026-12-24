// Un mundo que se recorre a pie: la nave baja, salen los robots y el piloto explora a su aire. Encender las cuatro torres en
// el orden correcto enseña cómo funciona el proyecto; los datos que flotan por el mapa son los que publica Raven.
import * as THREE from 'three';
import './surface.css';
import { LOCALE, tr } from '../i18n';
import { Effects } from '../conquest/fx';
import { fighter, materialsFor } from '../conquest/models';
import type { SpaceScene } from '../render/scene';
import { soundButton } from '../ui/audio';
import { esc } from '../ui/esc';
import { Stick } from '../ui/stick';
import type { RavenProject } from '../world/atlas';
import type { WorldNode } from '../world/ecosystem';
import { buildStructure } from '../world/stations';
import { ascent, descent, GONE, HOVER, LANDED, marching, RAMP, TOUCH } from './descent';
import { clearance, dice, EDGE, makeGround, PAD, type Ground } from './ground';
import { buildLandscape, type Landscape } from './land';
import { buildLander, buildRobot, buildTower, type Lander, type Robot, type Tower } from './models';
import type { SurfaceWorld } from './worlds';

export interface SurfaceOptions {
  world: SurfaceWorld; node: WorldNode; project: RavenProject | null;
  /** color del bando del jugador */
  color: string;
  /** la pregunta se respondió bien: devuelve lo ganado, o null si ya se había cobrado */
  onSolved(): string | null;
  /** otro mundo que aún no se ha completado */
  next: { node: string; name: string } | null;
  /** el jugador se va: al universo o directo a otro mundo */
  onLeave(to: string | null): void;
}

const RUN = 15, GRAVITY = 30, LIFT = 26, FUEL = 1.5, NEAR = 7.5, CORE_NEAR = 21, CORE_WALL = 11.5;
const smooth = THREE.MathUtils.smoothstep, UP = new THREE.Vector3(0, 1, 0);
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
  ].filter((x): x is string => !!x).slice(0, 5);
}

interface Mate { robot: Robot; at: THREE.Vector3; yaw: number; speed: number; side: number }
interface Mark { el: HTMLDivElement; at: THREE.Vector3; seen: string }
type Phase = 'land' | 'free' | 'leave';

export class SurfaceGame {
  private root = new THREE.Group();
  private ground: Ground; private scenery: Landscape; private fx = new Effects();
  private lander: Lander; private mates: Mate[] = []; private wings: THREE.Group[] = [];
  private towers: { t: Tower; at: THREE.Vector3; lit: boolean; read: boolean; mark: Mark }[] = [];
  private lines: { mesh: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>; k: number }[] = [];
  private orbs: { mesh: THREE.Mesh; at: THREE.Vector3; got: boolean }[] = [];
  private monument: ReturnType<typeof buildStructure>; private core: Mark; private coreAt: THREE.Vector3;
  private el = document.createElement('div');
  private keys = new Set<string>(); private stick = { x: 0, y: 0 }; private jump = false;
  private phase: Phase = 'land'; private t = 0; private clock = 0;
  private vy = 0; private fuel = FUEL; private air = 0; private jet = 0;
  private yaw = 0; private pitch = 0.1; private zoom = 9.5;
  private eye = new THREE.Vector3(); private look = new THREE.Vector3(); private pose: { eye: THREE.Vector3; look: THREE.Vector3; k: number };
  private from: { eye: THREE.Vector3; look: THREE.Vector3; t: number } | null = null;
  private lit = 0; private solved = false; private card = ''; private facts: string[]; private touched = 0;
  private abort = new AbortController(); private goTo: string | null = null; private left = false;
  private hidden: THREE.Object3D[]; private before: { background: THREE.Scene['background']; fog: THREE.Scene['fog']; env: number; bloom: number; shadows: boolean; fov: number };
  private accent: THREE.Color; private smoke = new THREE.Color('#c9b8a4');
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3();

  constructor(private host: HTMLElement, private space: SpaceScene, private o: SurfaceOptions) {
    const { scene, renderer, rig, camera } = space, { land } = o.world, mine = new THREE.Color(o.color), mats = materialsFor(mine);
    this.accent = new THREE.Color(land.accent);
    // el universo cede la escena: su sol y sus luces se apagan y al salir vuelven
    this.hidden = scene.children.filter(x => x.visible); for (const x of this.hidden) x.visible = false;
    this.before = { background: scene.background, fog: scene.fog, env: scene.environmentIntensity, bloom: space.bloom.strength, shadows: renderer.shadowMap.enabled, fov: camera.fov };
    scene.environmentIntensity = 0.4; space.bloom.strength = 0.22; space.setLightBloom(true); space.setWarp(0);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    camera.fov = 52; camera.updateProjectionMatrix();
    rig.lookAt(0, 0); rig.frame(0, 0.4, 14, true);
    this.pose = rig.pose = { eye: this.eye, look: this.look, k: 1 };

    this.ground = makeGround(land, o.world.steps.length);
    this.scenery = buildLandscape(renderer, scene, land, this.ground);
    scene.add(this.root.add(this.scenery.group, this.fx.group));

    this.monument = buildStructure(o.node, land.accent);
    const y = this.ground.height(0, 0);
    this.monument.obj.position.set(0, y + 7.6, 0); this.monument.obj.scale.setScalar(1.7);
    this.monument.obj.traverse(x => { const m = x as THREE.Mesh; if (m.isMesh && !(m.material as THREE.Material).transparent) m.castShadow = true; });
    this.root.add(this.monument.obj, this.plinth(y));
    this.coreAt = new THREE.Vector3(0, y + 20, 0);

    this.lander = buildLander(mats, mine); this.root.add(this.lander.group);
    const wing = fighter();
    for (let i = 0; i < 2; i++) { const g = new THREE.Group(); for (const [slot, geo] of Object.entries(wing) as [keyof typeof mats, THREE.BufferGeometry][]) g.add(new THREE.Mesh(geo, mats[slot])); g.scale.setScalar(1.5); this.wings.push(g); this.root.add(g); }
    for (let i = 0; i < 3; i++) { const robot = buildRobot(mats, mine); robot.group.visible = false; if (i) robot.group.scale.setScalar(0.86); this.root.add(robot.group); this.mates.push({ robot, at: new THREE.Vector3(), yaw: Math.PI, speed: 0, side: i === 1 ? 1 : -1 }); }

    this.facts = factsOf(o.project);
    this.build();
    const marks = this.$('.sf-marks');
    const mark = (at: THREE.Vector3, cls = ''): Mark => { const el = document.createElement('div'); el.className = `sf-mark ${cls}`; el.hidden = true; marks.append(el); return { el, at, seen: '' }; };
    this.ground.towers.forEach((s, i) => {
      const t = buildTower(mats, this.accent), at = new THREE.Vector3(s.x, this.ground.height(s.x, s.z), s.z);
      t.group.position.copy(at); t.group.rotation.y = i * 1.3; this.root.add(t.group);
      this.towers.push({ t, at, lit: false, read: false, mark: mark(at.clone().setY(at.y + 9.4)) });
    });
    this.core = mark(this.coreAt, 'core');
    this.scatterFacts();
    this.bind();
    this.stage(0);
    if (calm()) this.arrive();
  }

  private $<T extends HTMLElement = HTMLElement>(q: string) { return this.el.querySelector<T>(q)!; }

  /** escalones de piedra bajo el monumento */
  private plinth(y: number): THREE.Mesh {
    const pts = [[13, -3], [13, 0.4], [11.6, 0.5], [11.6, 1], [10.2, 1.1], [10.2, 1.6], [0, 1.6]].map(([r, h]) => new THREE.Vector2(r, h));
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 8), new THREE.MeshStandardMaterial({ color: new THREE.Color(this.o.world.land.ground[3]).lerp(new THREE.Color('#aab0c4'), 0.45), roughness: 0.85, flatShading: true }));
    m.position.y = y; m.receiveShadow = m.castShadow = true;
    return m;
  }

  private scatterFacts() {
    const r = dice(this.o.world.land.seed * 13), geo = new THREE.IcosahedronGeometry(0.62, 0), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fdda24').multiplyScalar(1.35) });
    this.facts.forEach((_, i) => {
      let x = 0, z = 0;
      for (let n = 0; n < 40; n++) { const a = (i + r()) / this.facts.length * Math.PI * 2, d = 32 + r() * 82; x = Math.cos(a) * d; z = Math.sin(a) * d; if (!this.ground.busy(x, z)) break; }
      const mesh = new THREE.Mesh(geo, mat), at = new THREE.Vector3(x, Math.max(this.ground.height(x, z), this.o.world.land.sea ?? -Infinity) + 4 + r() * 3.5, z);
      mesh.position.copy(at); this.root.add(mesh); this.orbs.push({ mesh, at, got: false });
    });
  }

  // ---------- pantalla ----------

  private build() {
    const { world, node } = this.o;
    this.el.className = 'sf landing';
    this.el.style.setProperty('--me', this.o.color); this.el.style.setProperty('--ac', world.land.accent);
    this.el.innerHTML = `<div class="sf-marks"></div>
      <header class="sf-top"><div class="sf-goal"><b>${esc(node.name)}</b><p>${esc(world.goal)}</p><div class="sf-pips" role="img"></div></div>
        <div class="sf-tools">${soundButton('sf-btn')}<button class="sf-btn" data-do="leave">${tr('Volver a la nave')}</button></div></header>
      <div class="sf-facts" role="status"></div>
      <section class="sf-card" aria-live="polite"></section>
      <p class="sf-keys">${tr('WASD para caminar · Espacio para volar · Arrastra para mirar')}</p>
      <button class="sf-jump" aria-label="${tr('Volar')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 13 7-8 7 8M5 20l7-8 7 8"/></svg></button>
      <div class="sf-title"><small>${tr('Aterrizando en {0}', esc(node.name))}</small><strong>${esc(world.place)}</strong></div>
      <button class="sf-skip" data-do="skip">${tr('Saltar')}</button><i class="sf-cloud"></i>`;
    this.host.append(this.el);
    this.pips();
    new Stick(this.el, tr('Palanca para caminar'), (x, y) => { this.stick = { x, y }; this.touched = this.clock; });
  }
  private pips() {
    const box = this.$('.sf-pips'), n = this.towers.length || this.o.world.steps.length;
    box.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < this.lit ? 'on' : ''}"></i>`).join('') + `<span>${this.solved ? tr('Mundo completado') : this.lit < n ? tr('Torres encendidas: {0} de {1}', this.lit, n) : tr('Ve al centro y responde')}</span>`;
    box.setAttribute('aria-label', tr('Torres encendidas: {0} de {1}', this.lit, n));
  }
  /** cambia la ficha solo si es otra: si no, se perdería el botón que se está pulsando */
  private show(id: string, html = '') {
    if (this.card === id) return;
    this.card = id;
    const c = this.$('.sf-card'); c.classList.toggle('on', !!id);
    if (id) c.innerHTML = html;
  }

  private bind() {
    const o = { signal: this.abort.signal }, el = this.space.renderer.domElement;
    let drag: { id: number; x: number; y: number } | null = null;
    el.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; }, o);
    addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId || this.phase !== 'free') return;
      this.yaw -= (e.clientX - drag.x) * 0.005; this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - drag.y) * 0.004, -0.25, 1.2);
      drag.x = e.clientX; drag.y = e.clientY; this.touched = this.clock;
    }, o);
    for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, e => { if (drag?.id === e.pointerId) drag = null; }, o);
    el.addEventListener('wheel', e => { e.preventDefault(); this.zoom = THREE.MathUtils.clamp(this.zoom * Math.exp(THREE.MathUtils.clamp(e.deltaY * 0.001, -0.1, 0.1)), 5, 20); }, { ...o, passive: false });
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || document.querySelector('.ask')) return;
      const k = e.key.toLowerCase();
      if (this.phase !== 'free') { if (['escape', 'enter', ' '].includes(k)) { e.preventDefault(); this.skip(); } return; }
      // con un botón enfocado, el espacio lo pulsa; volar manda
      if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
      if (k === 'e' && !e.repeat) this.$('.sf-card.on [data-do="light"]')?.click();
      this.keys.add(k);
    }, o);
    addEventListener('keyup', e => { this.keys.delete(e.key.toLowerCase()); if (e.key === ' ') e.preventDefault(); }, o);
    addEventListener('blur', () => { this.keys.clear(); this.jump = false; }, o);
    const fly = this.$('.sf-jump');
    fly.addEventListener('pointerdown', e => { fly.setPointerCapture(e.pointerId); this.jump = true; }, o);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) fly.addEventListener(t, () => { this.jump = false; }, o);
    this.el.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-do]');
      if (!b) return;
      const act = b.dataset.do;
      if (act !== 'answer') b.blur();
      if (act === 'skip') this.skip();
      if (act === 'leave') this.leave(null);
      if (act === 'next') this.leave(this.o.next!.node);
      if (act === 'stay') { this.show(''); this.card = 'done'; }
      if (act === 'light') this.light(Number(b.dataset.i));
      if (act === 'answer') this.answer(b);
    }, o);
  }

  // ---------- llegada y salida ----------

  private skip() { if (this.phase === 'land') this.arrive(); else if (this.phase === 'leave') this.gone(); }
  /** los robots en su sitio y el mando para el jugador */
  private arrive() {
    if (this.phase !== 'land') return;
    this.stage(LANDED);
    this.phase = 'free';
    this.from = { eye: this.eye.clone(), look: this.look.clone(), t: 0 };
    this.el.classList.remove('landing', 'named');
    for (const g of this.wings) g.visible = false;
  }
  /** vuelve a la nave y despega; `to`: el mundo al que se va después, o null para el universo */
  leave(to: string | null) {
    if (this.phase === 'leave') return;
    this.goTo = to; this.phase = 'leave'; this.t = 0;
    this.show(''); this.el.classList.remove('landing', 'named'); this.el.classList.add('leaving');
    for (const m of this.mates) m.robot.group.visible = false;
    for (const w of this.wings) w.visible = false;
    if (calm()) this.gone();
  }
  private gone() {
    if (this.left) return;
    this.left = true; this.el.classList.add('gone');
    setTimeout(() => this.o.onLeave(this.goTo), calm() ? 0 : 420);  // lo que tardan las nubes en cubrir la pantalla
  }

  /** coloca la película de llegada en el segundo `t` */
  private stage(t: number, dt = 0) {
    const floor = this.ground.height(PAD.x, PAD.z), ship = this.lander.group, now = descent(t, this.a), next = descent(t + 0.05, this.b), sink = smooth(t, HOVER, TOUCH);
    ship.position.copy(now); ship.position.y += floor;
    this.c.copy(next).sub(now);
    const pace = this.c.length() / 0.05, level = 1 - smooth(t, HOVER - 2.2, HOVER);
    if (pace > 0.5 && t < HOVER) ship.rotation.set(Math.atan2(-this.c.y, Math.hypot(this.c.x, this.c.z)) * level - 0.16 * smooth(t, HOVER - 2.4, HOVER - 1.2) * smooth(HOVER - t, 0, 0.9), Math.atan2(this.c.x, this.c.z) * level, Math.sin(t * 1.1) * 0.12 * level, 'YXZ');
    else ship.rotation.set(0, 0, 0);
    this.lander.tick(t < HOVER ? 0.45 + 0.4 * smooth(t, HOVER - 2.5, HOVER) : 0.85 * (1 - smooth(t, TOUCH - 0.2, TOUCH + 0.5)), smooth(t, RAMP, RAMP + 0.8), smooth(t, HOVER - 1.4, HOVER));

    // calor de la entrada y polvo al posarse
    if (dt && t < 3) for (let i = 0; i < 5; i++) {
      this.b.set((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 3 + 2.5, 5 + Math.random() * 4).applyQuaternion(ship.quaternion).add(ship.position);
      this.fx.spark(this.b, this.c.copy(next).sub(now).multiplyScalar(6), i % 2 ? HEAT : EMBER, 2 + Math.random() * 1.6, 0.5 * (1 - t / 3.4));
    }
    if (dt && t > HOVER - 0.9 && t < TOUCH + 0.5) this.dust(floor, 0.4 + sink * 0.6);
    this.wings.forEach((g, i) => {
      const s = i ? 1 : -1, peel = Math.max(0, t - 4.3);
      g.position.set(s * (13 + peel * 12), 3 + peel * peel * 7, -9 + peel * peel * 22).applyQuaternion(this.q.setFromAxisAngle(UP, ship.rotation.y)).add(ship.position);
      g.rotation.set(ship.rotation.x - Math.min(0.6, peel * 0.5), ship.rotation.y, -s * Math.min(1.1, peel), 'YXZ'); g.visible = t < 7;
    });
    // los robots bajan por la rampa
    this.mates.forEach((m, i) => {
      const k = marching(t, i), end = this.b.set(i ? m.side * 5 : 0, 0, PAD.z - (i ? 17.5 : 18.5));
      m.robot.group.visible = k > 0;
      const { hatch, foot } = this.lander, down = k < 0.36, u = down ? k / 0.36 : (k - 0.36) / 0.64;
      if (down) m.at.copy(hatch).lerp(foot, u).add(this.c.set(PAD.x, floor, PAD.z)); else { m.at.set(PAD.x, 0, PAD.z + foot.z).lerp(end, u); m.at.y = this.floor(m.at.x, m.at.z); }
      m.yaw = Math.PI; m.speed = k > 0 && k < 1 ? 0.62 : 0; m.robot.group.position.copy(m.at); m.robot.group.rotation.y = m.yaw;
      m.robot.pose(dt, m.speed, 0, 0);
    });

    // planos: detrás de la nave con el mundo delante, desde el suelo, junto a la pista y frente a la rampa
    const s = ship.position;
    if (t < 3) { this.eye.set(-11 + t * 2.4, 6.5, -25 + t * 1.5).applyQuaternion(this.q.setFromAxisAngle(UP, ship.rotation.y)).add(s); this.look.set(0, -5, 26).applyQuaternion(this.q).add(s); }
    else if (t < HOVER) { this.stand(-24, 58, 3.2); this.look.copy(s).y += 2; }
    else if (t < OUTSHOT) { this.stand(17 - (t - HOVER) * 1.5, PAD.z - 15, 2.2); this.look.set(PAD.x, floor + 3.5 + (s.y - floor) * 0.6, PAD.z); }
    else { const k = smooth(t, OUTSHOT, LANDED); this.stand(6.5 - k * 5, PAD.z - 27 + k * 0.5, 1.7 + k * 0.6); this.look.set(0, floor + 2.6, PAD.z - 11); }
  }
  private q = new THREE.Quaternion();
  private stand(x: number, z: number, up: number) { this.eye.set(x, this.floor(x, z) + up, z); }
  private dust(floor: number, k: number) {
    for (let i = 0; i < 6 * k; i++) { const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 6; this.fx.spark(this.b.set(PAD.x + Math.cos(a) * r, floor + 0.4, PAD.z + Math.sin(a) * r), this.c.set(Math.cos(a) * 17 * k, 1 + Math.random() * 3, Math.sin(a) * 17 * k), this.smoke, 1.6 + Math.random() * 1.8, 0.8); }
  }

  // ---------- juego ----------

  /** donde se pisa: el suelo o, en lo hondo, con el agua por las rodillas */
  private floor(x: number, z: number) { return Math.max(this.ground.height(x, z), (this.o.world.land.sea ?? -Infinity) - 0.75); }

  private walk(dt: number) {
    const me = this.mates[0], k = this.keys, has = (...x: string[]) => x.some(v => k.has(v)) ? 1 : 0;
    let x = has('d', 'arrowright') - has('a', 'arrowleft') + this.stick.x, z = has('w', 'arrowup') - has('s', 'arrowdown') + this.stick.y;
    const len = Math.hypot(x, z), push = Math.min(1, len);
    if (len > 0.05) {
      x /= len; z /= len;
      const dx = Math.cos(this.yaw) * x - Math.sin(this.yaw) * z, dz = -Math.sin(this.yaw) * x - Math.cos(this.yaw) * z, want = Math.atan2(dx, dz);
      me.yaw += Math.atan2(Math.sin(want - me.yaw), Math.cos(want - me.yaw)) * Math.min(1, dt * 11);
      // con la palanca, la cámara sigue el giro: se juega con dos pulgares
      if (this.stick.x && this.stick.y > -0.3) this.yaw -= this.stick.x * dt * 1.2;
      this.touched = this.clock;
    }
    me.speed += (push - me.speed) * Math.min(1, dt * 7);
    const go = me.speed * RUN * (1 + this.air * 0.25);
    me.at.x += Math.sin(me.yaw) * go * dt; me.at.z += Math.cos(me.yaw) * go * dt;
    // límites del mundo y cosas que no se atraviesan
    const r = Math.hypot(me.at.x, me.at.z); if (r > EDGE) { me.at.x *= EDGE / r; me.at.z *= EDGE / r; }
    const wall = (cx: number, cz: number, rad: number, top: number) => { const ox = me.at.x - cx, oz = me.at.z - cz, d = Math.hypot(ox, oz); if (d < rad && me.at.y < top) { me.at.x = cx + ox / (d || 1) * rad; me.at.z = cz + oz / (d || 1) * rad; } };
    wall(0, 0, CORE_WALL, this.coreAt.y); wall(PAD.x, PAD.z, 6.5, this.lander.group.position.y + 7);
    for (const t of this.towers) wall(t.at.x, t.at.z, 3.3, t.at.y + 7);

    const floor = this.floor(me.at.x, me.at.z), fly = (k.has(' ') || this.jump) && this.fuel > 0;
    if (fly) { this.fuel -= dt; this.vy = Math.min(12, this.vy + (LIFT + GRAVITY) * dt); this.touched = this.clock; }
    this.vy -= GRAVITY * dt; me.at.y += this.vy * dt;
    this.jet += ((fly ? 1 : 0) - this.jet) * Math.min(1, dt * 14);
    // cuesta abajo se pega al suelo; solo despega si vuela
    if (me.at.y <= floor || (!fly && this.air < 0.5 && me.at.y - floor < 0.7 && this.vy <= 0)) {
      if (this.vy < -13) { for (let i = 0; i < 14; i++) this.fx.spark(this.a.copy(me.at).setY(floor + 0.2), this.b.randomDirection().setY(0.2).multiplyScalar(7), this.smoke, 0.9, 0.5); }
      me.at.y = floor; this.vy = 0; this.fuel = Math.min(FUEL, this.fuel + dt * 1.8);
    }
    this.air += ((me.at.y - floor > 0.5 ? 1 : 0) - this.air) * Math.min(1, dt * 10);
    if (this.jet > 0.3) for (const s of [-1, 1]) this.fx.spark(this.a.set(s * 0.24, 1.1, -0.6).applyAxisAngle(UP, me.yaw).add(me.at), this.b.set(0, -9, 0), this.jetColor, 0.45, 0.3);
    me.robot.group.position.copy(me.at); me.robot.group.rotation.y = me.yaw; me.robot.pose(dt, me.speed, this.air, this.jet);

    // los compañeros siguen al piloto, cada uno por su lado, y se paran a su alrededor
    for (const m of this.mates.slice(1)) {
      this.a.set(m.side * 5.2, 0, -1.2).applyAxisAngle(UP, me.yaw).add(me.at).sub(m.at).setY(0);
      const d = this.a.length(), sp = THREE.MathUtils.clamp((d - 1.4) / 5, 0, 1.25);
      m.speed += ((d > 1.6 ? sp : 0) - m.speed) * Math.min(1, dt * 5);
      const want = m.speed > 0.08 ? Math.atan2(this.a.x, this.a.z) : me.yaw;
      m.yaw += Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)) * Math.min(1, dt * 6);
      if (d > 0.01) m.at.addScaledVector(this.a.divideScalar(d), Math.min(d, m.speed * RUN * 1.1 * dt));
      const y = this.floor(m.at.x, m.at.z), high = me.at.y - this.floor(me.at.x, me.at.z) > 3 && d < 14 ? 2.6 : 0;
      m.at.y += (Math.max(y, y + high) - m.at.y) * Math.min(1, dt * (high ? 3 : 9)); if (m.at.y < y) m.at.y = y;
      const up = smooth(m.at.y - y, 0.3, 1.4);
      m.robot.group.position.copy(m.at); m.robot.group.rotation.y = m.yaw; m.robot.pose(dt, Math.min(1, m.speed), up, up * 0.8);
    }
  }

  private camera(dt: number) {
    const me = this.mates[0].at, cp = Math.cos(this.pitch); let far = this.zoom * THREE.MathUtils.clamp(1.15 / this.space.camera.aspect, 1, 1.5);
    this.b.set(me.x, me.y + 3.5, me.z);
    // si una torre o el monumento quedan en medio, la cámara se pone por delante de ellos
    const dx = Math.sin(this.yaw), dz = Math.cos(this.yaw);
    const block = (x: number, z: number, r: number) => { far = Math.min(far, Math.max(2.5, (clearance(x - me.x, z - me.z, dx, dz, r) - 0.6) / Math.max(cp, 0.2))); };
    for (const t of this.towers) block(t.at.x, t.at.z, 2.9);
    block(0, 0, 9); block(PAD.x, PAD.z, 6);
    this.a.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(far).add(this.b);
    this.a.y = Math.max(this.a.y, this.ground.height(this.a.x, this.a.z) + 1, (this.o.world.land.sea ?? -Infinity) + 0.6);
    if (this.from) { // del último plano de la película al hombro del robot
      this.from.t += dt / 1.3;
      const k = smooth(this.from.t, 0, 1); this.eye.lerpVectors(this.from.eye, this.a, k); this.look.lerpVectors(this.from.look, this.b, k);
      if (this.from.t >= 1) this.from = null;
      return;
    }
    this.eye.lerp(this.a, 1 - Math.exp(-dt * 14)); this.look.lerp(this.b, 1 - Math.exp(-dt * 18));
  }

  private light(i: number) {
    const t = this.towers[i];
    if (!t || t.lit) return;
    if (i !== this.lit) {
      const p = this.$('.sf-card .sf-wrong'); p.textContent = tr('Todavía no: antes tiene que pasar otra cosa. Busca la torre que lo cuenta.'); p.classList.remove('on'); void p.offsetWidth; p.classList.add('on');
      return;
    }
    t.lit = true; this.lit++; t.t.light(true);
    this.a.copy(t.at).y += 6.2;
    this.fx.explode(this.a, this.accent, 8); this.fx.wave(this.b.copy(t.at).setY(t.at.y + 1), this.accent, 22, 1.2); this.space.rig.shake(0.25);
    this.connect(this.a);
    this.pips(); this.card = '';
    if (this.lit === this.towers.length) this.toast(tr('¡Todas encendidas! El centro ya tiene energía.'));
  }
  /** hilo de energía de la torre al monumento */
  private connect(from: THREE.Vector3) {
    const to = this.coreAt, mid = from.clone().lerp(to, 0.5); mid.y += 16;
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from.clone(), mid, to.clone().setY(to.y - 4)), 48, 0.16, 6), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: this.accent }, uT: { value: 0 }, uK: { value: 0 } },
      vertexShader: 'varying float vX; void main() { vX = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vX; uniform vec3 uC; uniform float uT, uK; void main() { if (vX > uK) discard; float p = smoothstep(0.7, 1.0, fract(vX * 7.0 - uT * 1.4)); gl_FragColor = vec4(uC * (0.6 + p * 2.2 + smoothstep(0.06, 0.0, uK - vX) * 2.0), 1.0); }' }));
    this.root.add(mesh); this.lines.push({ mesh, k: 0 });
  }

  private answer(b: HTMLButtonElement) {
    const q = this.o.node.quiz!;
    if (Number(b.dataset.i) !== q.answer) { b.classList.add('wrong'); b.disabled = true; return; }
    this.solved = true;
    const won = this.o.onSolved(), web = this.o.project?.down ? null : this.o.project?.web ?? this.o.node.url;
    for (const t of this.towers) this.fx.explode(this.a.copy(t.at).setY(t.at.y + 7), this.accent, 9);
    this.fx.explode(this.coreAt, this.accent, 14); this.fx.wave(this.a.copy(this.coreAt).setY(this.coreAt.y - 16), this.accent, 60, 2); this.space.rig.shake(0.35);
    this.pips();
    this.card = '';
    this.show('won', `<h2>${tr('Ya sabes cómo funciona {0}', esc(this.o.node.name))}</h2>${won ? `<p class="sf-won">${esc(won)}</p>` : ''}
      <ol>${this.o.world.steps.map(s => `<li>${esc(s.name)}</li>`).join('')}</ol>
      ${web ? `<a href="${esc(web)}" target="_blank" rel="noopener">${tr('Conocer el proyecto real')}</a>` : ''}
      <div class="sf-row">${this.o.next ? `<button class="sf-main" data-do="next">${tr('Ir a {0}', esc(this.o.next.name))}</button>` : `<button class="sf-main" data-do="leave">${tr('Volver al universo')}</button>`}<button class="sf-btn" data-do="stay">${tr('Seguir explorando')}</button></div>`);
  }

  /** qué ficha toca según lo que hay al lado */
  private around() {
    const me = this.mates[0].at, near = this.towers.findIndex(t => Math.hypot(t.at.x - me.x, t.at.z - me.z) < NEAR && Math.abs(t.at.y - me.y) < 14);
    this.towers.forEach((t, i) => { if (i === near) t.read = true; });
    for (const [i, o] of this.orbs.entries()) if (!o.got && o.at.distanceTo(this.b.copy(me).setY(me.y + 1.5)) < 2.9) {
      o.got = true; o.mesh.visible = false; this.fx.explode(o.at, GOLD, 5);
      this.toast(this.facts[i], tr('Dato {0} de {1}, según Raven', this.orbs.filter(x => x.got).length, this.orbs.length));
    }
    if (near >= 0) {
      const t = this.towers[near], s = this.o.world.steps[near];
      this.show(`t${near}${t.lit}`, `<h2>${esc(s.name)}</h2><p>${esc(s.text)}</p>${t.lit ? `<p class="sf-lit">${tr('Paso {0}: encendido', near + 1)}</p>` : `<p class="sf-wrong" role="alert"></p><div class="sf-row"><button class="sf-main" data-do="light" data-i="${near}">${tr('Encender')} <kbd>E</kbd></button></div>`}`);
      return near;
    }
    if (this.solved) { if (this.card !== 'won' && this.card !== 'done') this.show(''); return near; }
    if (Math.hypot(me.x, me.z) < CORE_NEAR && this.o.node.quiz) {
      const q = this.o.node.quiz;
      if (this.lit < this.towers.length) this.show('wait', `<h2>${tr('El centro está apagado')}</h2><p>${tr('Enciende las cuatro torres, en el orden en que pasan las cosas, y vuelve.')}</p>`);
      else this.show('quiz', `<h2>${esc(q.q)}</h2><div class="sf-opts">${q.options.map((x, i) => `<button data-do="answer" data-i="${i}">${esc(x)}</button>`).join('')}</div>`);
    } else this.show('');
    return near;
  }
  private toastAt = 0;
  private toast(text: string, small = '') {
    const el = this.$('.sf-facts'); el.innerHTML = `${small ? `<small>${esc(small)}</small>` : ''}<p>${esc(text)}</p>`; el.classList.add('on'); this.toastAt = this.clock + 7;
  }

  /** carteles sobre las torres; fuera de cuadro se quedan en el borde para señalar el camino */
  private place(near: number) {
    const cam = this.space.camera, el = this.space.renderer.domElement, w = el.clientWidth, h = el.clientHeight, me = this.mates[0].at, free = this.phase === 'free' && !this.from, taken: [number, number][] = [];
    const put = (m: Mark, name: string, show: boolean) => {
      m.el.hidden = !show;
      if (!show) return;
      this.a.copy(m.at).project(cam);
      const back = this.a.z > 1; let x = this.a.x * (back ? -1 : 1), y = this.a.y * (back ? -1 : 1);
      if (back) { x = Math.sign(x || 1) * 2; }
      const px = THREE.MathUtils.clamp((x * 0.5 + 0.5) * w, 62, w - 62); let py = THREE.MathUtils.clamp((-y * 0.5 + 0.5) * h, w < 760 ? 190 : px < 440 ? 196 : 130, h - 190);
      const side = px === 62 ? 'l' : px === w - 62 ? 'r' : '';
      while (taken.some(([a, b]) => Math.abs(a - px) < 96 && Math.abs(b - py) < 46)) py += 48;  // dos carteles en el mismo sitio: uno debajo del otro
      taken.push([px, py]);
      const text = `${side}|${name}|${Math.round(Math.hypot(m.at.x - me.x, m.at.z - me.z) / 5) * 5}`;
      if (text !== m.seen) { m.seen = text; const [s, n, d] = text.split('|'); m.el.dataset.side = s; m.el.innerHTML = `<b>${esc(n)}</b><small>${tr('{0} m', d)}</small>`; }
      m.el.style.transform = `translate(-50%, -100%) translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
    };
    this.towers.forEach((t, i) => { put(t.mark, t.read ? this.o.world.steps[i].name : tr('Torre sin leer'), free && i !== near && !t.lit); });
    put(this.core, tr('Centro'), free && !this.solved && this.lit === this.towers.length && Math.hypot(me.x, me.z) > CORE_NEAR);
  }

  /** no pasa nada: se puede dibujar a la mitad */
  get resting() { return this.phase === 'free' && !this.from && this.clock - this.touched > 1.5 && this.mates.every(m => m.speed < 0.05); }

  update(dt: number) {
    this.clock += dt;
    let near = -1;
    if (this.phase === 'land') {
      const was = this.t; this.t += dt;
      this.stage(this.t, dt);
      this.el.classList.toggle('named', this.t > 3.2 && this.t < 7.6);
      if (was < TOUCH && this.t >= TOUCH) { this.space.rig.shake(0.6); this.fx.wave(this.a.set(PAD.x, this.ground.height(PAD.x, PAD.z) + 0.5, PAD.z), this.smoke, 34, 1.1); }
      if (this.t >= LANDED) this.arrive();
    } else if (this.phase === 'free') { this.walk(dt); this.camera(dt); near = this.around(); }
    else {
      const t = (this.t += dt), floor = this.ground.height(PAD.x, PAD.z), g = this.lander.group;
      ascent(t, g.position); g.position.y += floor; g.rotation.x = -0.5 * smooth(t, 1.9, 3.2);
      this.lander.tick(smooth(t, 0.4, 1), 1 - smooth(t, 0, 0.7), 1 - smooth(t, 1.4, 2.2));
      if (t > 0.5 && t < 2.2) this.dust(floor, 0.8);
      this.stand(19, PAD.z - 21, 2.4); this.look.copy(g.position).y += 3;
      if (t > GONE - 0.5) this.gone();
    }
    // el centro late más con cada torre
    const time = this.clock, power = this.lit / this.towers.length;
    this.monument.tick(time * (0.25 + power));
    this.towers.forEach((t, i) => t.t.tick(time + i, dt, i === near));
    for (const l of this.lines) { l.k = Math.min(1, l.k + dt * 0.8); l.mesh.material.uniforms.uT.value = time; l.mesh.material.uniforms.uK.value = l.k; }
    this.orbs.forEach((o, i) => { if (!o.got) { o.mesh.position.y = o.at.y + Math.sin(time * 1.4 + i) * 0.35; o.mesh.rotation.set(time * 0.7, time + i, 0); } });
    if (this.toastAt && time > this.toastAt) { this.toastAt = 0; this.$('.sf-facts').classList.remove('on'); }
    this.scenery.tick(time, this.phase === 'free' ? this.mates[0].at : this.lander.group.position.y < 60 ? this.a.set(PAD.x, this.ground.height(PAD.x, PAD.z), PAD.z) : this.look);
    this.fx.update(dt);
    this.place(near);
    this.pose.k = 1;
  }

  private jetColor = new THREE.Color('#ffd9a0');

  dispose() {
    this.abort.abort(); this.el.remove(); this.scenery.dispose();
    this.root.removeFromParent();
    this.root.traverse(o => { const m = o as THREE.Mesh, mat = m.material as THREE.Material | undefined; m.geometry?.dispose(); mat?.dispose(); if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
    const { scene, renderer, camera, rig, bloom } = this.space, b = this.before;
    for (const x of this.hidden) x.visible = true;
    scene.background = b.background; scene.fog = b.fog; scene.environmentIntensity = b.env; bloom.strength = b.bloom; renderer.shadowMap.enabled = b.shadows;
    camera.fov = b.fov; camera.updateProjectionMatrix(); this.space.setLightBloom(false); rig.pose = null;
  }
}
const HEAT = new THREE.Color('#ff7a2e'), EMBER = new THREE.Color('#ffd08a'), GOLD = new THREE.Color('#fdda24'), OUTSHOT = 8.5;

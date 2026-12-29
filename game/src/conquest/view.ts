// Escena de Conquista: planetas, naves en órbita, flotas en vuelo y batallas. Solo lee el estado.
import * as THREE from 'three';
import type { SpaceScene } from '../render/scene';
import type { MistLook } from '../render/mist';
import { buildBackdrop } from './backdrop';
import { Effects } from './fx';
import {
  bomber,
  BUILDING_MODEL,
  citadel,
  fighter,
  flagship,
  materials,
  NEUTRAL_COLOR,
  TEAM,
  type Model,
  type Slot,
} from './models';
import { buildPlanet, type PlanetMesh, type World } from './planet';
import { buildScenery, dressTrait, fortress, gateLink, THEMES } from './scenery';
import {
  MAP,
  NEUTRAL,
  TICK_HZ,
  total,
  type Building,
  type Fleet,
  type Owner,
  type Planet,
  type Ships,
  type Side,
  type State,
} from './sim';

export const radiusOf = (p: Planet) => [0, 4.3, 5.7, 7.2, 8][p.size];
const PITCH = 0.92,
  FOV = 34;
/** en vertical: alto del panel de mejoras con su nombre encima, y de la barra de arriba (px) */
const PANEL = 184,
  TOPBAR = 110;
/** en vertical los planetas y las naves se dibujan más grandes; las reglas y las distancias no cambian */
const TALL_SIZE = 1.28,
  TALL_PITCH = 0.86,
  /** lo más que se separan a lo ancho para llenar la pantalla */ SPREAD = 1.4;
const SHIP_SCALE = { fighters: 0.7, bombers: 0.82, flagships: 0.85 };
const KINDS = ['fighters', 'bombers', 'flagships'] as const;
const LIMIT = { fighters: 700, bombers: 90, flagships: 40 };
export const colorOf = (o: Owner) => (o === NEUTRAL ? NEUTRAL_COLOR : TEAM[o as Side]);

/** parte del camino recorrida por una flota. Entre portales no se vuela: entra por uno y sale por el otro */
export function progress(a: Planet, b: Planet, f: Fleet, now: number): number {
  const k = THREE.MathUtils.clamp((now - f.start) / (f.arrive - f.start), 0, 1);
  return a.trait === 'gate' && b.trait === 'gate' ? (k < 0.5 ? k * 0.12 : 1 - (1 - k) * 0.12) : k;
}

export interface Shot {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  distance: number;
}

/** el mismo modelo dibujado muchas veces: una malla instanciada por material */
class Swarm {
  private meshes: THREE.InstancedMesh[] = [];
  private n = 0;
  constructor(
    parent: THREE.Object3D,
    model: Model,
    mats: Record<Slot, THREE.Material>,
    private max: number,
  ) {
    for (const [slot, geo] of Object.entries(model) as [Slot, THREE.BufferGeometry][]) {
      const m = new THREE.InstancedMesh(geo, mats[slot], max);
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = slot !== 'glow' && slot !== 'engine';
      parent.add(m);
      this.meshes.push(m);
    }
  }
  begin() {
    this.n = 0;
  }
  add(m: THREE.Matrix4) {
    if (this.n < this.max) {
      for (const x of this.meshes) x.setMatrixAt(this.n, m);
      this.n++;
    }
  }
  end() {
    for (const x of this.meshes) {
      x.count = this.n;
      x.instanceMatrix.needsUpdate = true;
    }
  }
}

/** estelas de motor: láminas que se desvanecen hacia atrás */
class Trails {
  private mesh: THREE.InstancedMesh;
  private n = 0;
  constructor(
    parent: THREE.Object3D,
    private max = 900,
  ) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader:
          'varying vec2 vU; varying vec3 vC; void main() { vU = uv; vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying vec2 vU; varying vec3 vC; void main() { float s = vU.y; float x = abs(vU.x - 0.5) * 2.0; float a = pow(clamp(1.0 - s, 0.0, 1.0), 1.7) * pow(max(0.0, 1.0 - x), 1.6); gl_FragColor = vec4(mix(vC, vec3(1.0), pow(clamp(1.0 - s, 0.0, 1.0), 7.0) * 0.7) * a * 1.5, 1.0); }',
      }),
      max,
    );
    this.mesh.setColorAt(0, new THREE.Color());
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  begin() {
    this.n = 0;
  }
  add(m: THREE.Matrix4, c: THREE.Color) {
    if (this.n < this.max) {
      this.mesh.setMatrixAt(this.n, m);
      this.mesh.setColorAt(this.n++, c);
    }
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

interface Site {
  p: Planet;
  mesh: PlanetMesh;
  r: number;
  base: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  mount: THREE.Group;
  building: Building | null;
  owner: Owner;
  ring?: THREE.Group;
  /** el anillo del dueño anterior, que se suelta al caer el Núcleo */
  wreck?: { g: THREE.Group; t: number };
  fallen?: boolean;
  tick?: (t: number) => void;
  grow: number;
}

export class ConquestView {
  readonly fx = new Effects();
  private root = new THREE.Group();
  /** sol bajo y por detrás del mapa: planetas y naves quedan a contraluz */
  private sun = new THREE.Vector3(-0.7, 0.46, -0.3).normalize();
  private sites: Site[] = [];
  private mats = { 0: materials(0), 1: materials(1), [-1]: materials(-1) } as Record<
    Owner,
    Record<Slot, THREE.Material>
  >;
  private swarms: Record<Owner, Record<(typeof KINDS)[number], Swarm>>;
  private trails: Trails;
  /** una flecha por cada planeta que ataca */
  private aims: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private models = new Map<Building, Model>();
  private t = 0;
  private yaw = 0;
  private shotClock = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private d = new THREE.Vector3();
  private s = new THREE.Vector3();
  private backdrop: ReturnType<typeof buildBackdrop>;
  private spin: THREE.Object3D[] = [];
  private link?: ReturnType<typeof gateLink>;
  private up = new THREE.Vector3(0, 1, 0);

  constructor(
    private space: SpaceScene,
    state: State,
    worlds: World[],
  ) {
    const { scene, renderer, rig } = space;
    scene.add(this.root);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    scene.environmentIntensity = 0.55;
    scene.fog = null;
    space.bloom.strength = 0.3;
    space.bloom.radius = 0.45;
    for (const o of scene.children) if (o instanceof THREE.DirectionalLight) o.intensity = 0;
    const map = state.map ?? 0,
      theme = THEMES[map],
      gold = new THREE.Color(theme.sun).lerp(new THREE.Color('#ffae5c'), 0.45);
    space.setSky(theme.sky);
    const key = new THREE.DirectionalLight(gold, theme.power * 1.35);
    key.position.copy(this.sun).multiplyScalar(180);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.05;
    Object.assign(key.shadow.camera, { left: -105, right: 105, top: 80, bottom: -80, near: 20, far: 400 });
    // bancos de niebla del color del cielo entre los planetas; el sol los atraviesa y las sombras de los planetas los cortan
    this.fx.mist = space.mist;
    this.haze = space.mist.set({
      air: new THREE.Color(theme.sky.blue).multiplyScalar(0.5),
      light: new THREE.Color(theme.sky.violet).multiplyScalar(1.5),
      density: 0.016,
      base: -4,
      fall: 6,
      bottom: -18,
      top: 12,
      reach: 1500,
      scale: 70,
      sun: key,
      glow: { color: gold.clone().lerp(new THREE.Color('#ff7a24'), 0.65), far: 1400, rays: 0.34, wash: 1.15 },
    });
    const fill = new THREE.DirectionalLight(theme.fill, 0.9);
    fill.position.set(80, 40, -90);
    this.root.add(key, fill, this.fx.group);

    const make = (o: Owner) => ({
      fighters: new Swarm(this.root, ship.fighters, this.mats[o], LIMIT.fighters),
      bombers: new Swarm(this.root, ship.bombers, this.mats[o], LIMIT.bombers),
      flagships: new Swarm(this.root, ship.flagships, this.mats[o], LIMIT.flagships),
    });
    const ship = { fighters: fighter(), bombers: bomber(), flagships: flagship() };
    this.swarms = { 0: make(0), 1: make(1), [-1]: make(-1) } as typeof this.swarms;
    this.trails = new Trails(this.root);
    const scenery = buildScenery(map);
    this.backdrop = buildBackdrop(renderer, map);
    this.root.add(scenery.group, this.backdrop.group);
    this.spin = scenery.spin;

    for (const p of state.planets) this.sites.push(this.site(p, worlds[p.id], state.seed + p.id * 31, theme.accent));
    const gates = state.planets.filter(p => p.trait === 'gate');
    if (gates.length === 2) {
      this.gates = [gates[0], gates[1]];
      this.accent = theme.accent;
    }
    rig.setFov(FOV);
    rig.minDist = 60;
    rig.maxDist = 900;
    this.frameCamera(true);
    addEventListener('resize', this.onResize);
  }

  private haze: MistLook;
  private onResize = () => this.frameCamera(true);
  dispose() {
    removeEventListener('resize', this.onResize);
    this.backdrop.dispose();
    this.space.mist.drop(this.haze);
    this.root.removeFromParent();
  }

  /** cuánto se agranda lo dibujado y cuánto se abre el mapa a lo ancho: 1 en computadora, más en vertical */
  private big = 1;
  private spread = 1;
  private gates: [Planet, Planet] | null = null;
  private accent = '';
  /** radio con el que se dibuja un planeta */
  radius(p: Planet) {
    return radiusOf(p) * this.big;
  }
  /** dónde se dibuja un planeta: igual que en las reglas, salvo lo que se abre a lo ancho en vertical */
  spot(p: { x: number; z: number }) {
    return { x: p.x, z: p.z * this.spread };
  }
  /** coloca los planetas según el tamaño y la apertura de ahora */
  private lay(big: number, spread: number) {
    this.big = big;
    this.spread = spread;
    for (const s of this.sites) {
      const { x, z } = this.spot(s.p);
      s.mesh.group.position.set(x, 0, z);
      s.mesh.group.scale.setScalar(big);
      s.base.position.set(x, -s.r * big * 0.55, z);
      s.base.scale.setScalar(s.r * big * 2.15);
    }
    if (!this.gates) return;
    if (this.link) {
      this.link.removeFromParent();
      this.link.geometry.dispose();
      this.link.material.dispose();
    }
    const [a, b] = this.gates.map(g => this.spot(g));
    this.link = gateLink(new THREE.Vector3(a.x, 0, a.z), new THREE.Vector3(b.x, 0, b.z), this.accent);
    this.root.add(this.link);
  }

  // ---------- acercarse con los dedos ----------
  /** 1 = se ve el mapa entero; más = de cerca */
  get closeness() {
    return this.fit.distance / this.space.rig.aim.distance;
  }
  private fit: Shot = { x: 0, z: 0, yaw: 0, pitch: PITCH, distance: 1 };
  /** arrastra el mapa de un punto a otro de la pantalla (px) y lo acerca `zoom` veces */
  grab(from: { x: number; y: number }, to: { x: number; y: number }, zoom = 1) {
    const rig = this.space.rig,
      a = this.ground(from.x, from.y),
      b = this.ground(to.x, to.y),
      aim = rig.aim,
      distance = THREE.MathUtils.clamp(aim.distance / zoom, this.fit.distance / 2.6, this.fit.distance),
      // hacia el punto que hay entre los dedos, no hacia el centro
      k = 1 - distance / aim.distance;
    let x = aim.x + (a.x - b.x) + (b.x - aim.x) * k,
      z = aim.z + (a.z - b.z) + (b.z - aim.z) * k;
    // cuanto más lejos, más centrado: con el mapa entero a la vista no hay a dónde moverse
    const free = 1 - distance / this.fit.distance;
    x = THREE.MathUtils.clamp(x, this.fit.x - 95 * free, this.fit.x + 95 * free);
    z = THREE.MathUtils.clamp(z, this.fit.z - 60 * free, this.fit.z + 60 * free);
    rig.lookAt(x, z);
    rig.frame(this.fit.yaw, this.fit.pitch, distance);
  }
  /** vuelve a enseñar el mapa entero */
  showAll() {
    this.space.rig.lookAt(this.fit.x, this.fit.z);
    this.space.rig.frame(this.fit.yaw, this.fit.pitch, this.fit.distance);
  }

  /** encuadre actual de la cámara, para que el final arranque desde él */
  get shot(): Shot {
    const r = this.space.rig;
    return { x: r.target.x, z: r.target.z, yaw: r.yaw, pitch: r.pitch, distance: r.distance };
  }
  /** pone la cámara en un encuadre, sin transición: la lleva quien llama */
  shoot(s: Shot) {
    this.space.rig.lookAt(s.x, s.z);
    this.space.rig.frame(s.yaw, s.pitch, s.distance, true);
  }
  /** encuadre del mapa completo */
  wideShot(): Shot {
    const cam = this.space.camera,
      portrait = cam.aspect < 0.9,
      w = MAP.x + 11,
      h = MAP.z + 18;
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    if (portrait) return this.tallShot(tan);
    return {
      x: 0,
      z: 18,
      yaw: 0,
      pitch: PITCH,
      distance: Math.max(w / (tan * cam.aspect), (h * Math.sin(PITCH)) / tan) + h * Math.cos(PITCH) * 0.62,
    };
  }
  /** en vertical, tu núcleo queda abajo, cerca del pulgar, y el mapa entero cabe entre la barra y el panel de mejoras */
  private tallShot(tan: number): Shot {
    const H = this.space.renderer.domElement.clientHeight || innerHeight,
      S = Math.sin(TALL_PITCH),
      C = Math.cos(TALL_PITCH);
    // el borde de cada lado a la altura `n` de la pantalla (-1 abajo, 1 arriba), en unidades de la distancia
    const edge = (n: number) => (n * tan) / (S - n * tan * C);
    const near = edge(-1 + (2 * PANEL) / H),
      far = edge(1 - (2 * TOPBAR) / H);
    const long = Math.max(...this.sites.map(s => Math.abs(s.p.x) + s.r * this.big * 1.75)),
      wide = Math.max(...this.sites.map(s => Math.abs(s.p.z) * this.spread + s.r * this.big * 1.5));
    const distance = Math.max((2 * long) / (far - near), wide / (tan * this.space.camera.aspect * (1 + near * C)));
    return { x: -long - near * distance, z: 0, yaw: -Math.PI / 2, pitch: TALL_PITCH, distance };
  }
  /** lo que se puede abrir el mapa a lo ancho sin que ningún planeta se salga ni haya que alejar la cámara */
  private room(): number {
    this.lay(TALL_SIZE, 0);
    const cam = this.space.camera,
      tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)),
      shot = this.tallShot(tan);
    let k = SPREAD;
    for (const s of this.sites) {
      if (Math.abs(s.p.z) < 1) continue;
      // más cerca de la cámara cabe menos: cada planeta se mide en su fila
      const deep = shot.distance + (s.p.x - shot.x) * Math.cos(shot.pitch),
        half = deep * tan * cam.aspect * 0.97 - s.r * TALL_SIZE * (s.p.core ? 1.75 : 1.3);
      k = Math.min(k, half / Math.abs(s.p.z));
    }
    return Math.max(1, k);
  }
  /** encuadra el mapa completo; en vertical (celular) lo gira para aprovechar la pantalla */
  frameCamera(instant = false) {
    if (this.space.camera.aspect < 0.9) this.lay(TALL_SIZE, this.room());
    else this.lay(1, 1);
    const shot = (this.fit = this.wideShot());
    this.yaw = shot.yaw;
    this.space.rig.lookAt(shot.x, shot.z);
    this.space.rig.frame(shot.yaw, shot.pitch, shot.distance, instant);
    const n = new THREE.Vector3(Math.sin(this.yaw) * 0.62, 0.78, Math.cos(this.yaw) * 0.62).normalize();
    for (const s of this.sites) {
      s.mount.quaternion.setFromUnitVectors(this.up, n);
      s.mount.position.copy(n).multiplyScalar(s.r * 0.97);
    }
  }

  private site(p: Planet, world: World, seed: number, accent: string): Site {
    const r = radiusOf(p),
      mesh = buildPlanet(world, r, seed, this.sun);
    // plataforma de territorio: dice de quién es el planeta sin leer nada
    const base = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uC: { value: colorOf(p.owner).clone() },
          uT: { value: 0 },
          uSel: { value: 0 },
          uOwned: { value: 0 },
        },
        vertexShader:
          'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vU; uniform vec3 uC; uniform float uT, uSel, uOwned;
        void main() { float r = length(vU), a = atan(vU.y, vU.x);
          float line = smoothstep(0.012, 0.0, abs(r - 0.86));
          float ticks = smoothstep(0.03, 0.02, abs(r - 0.93)) * step(0.62, fract(a * 5.7296 + uT * 0.25)) * (0.35 + uSel);
          float glow = smoothstep(0.86, 0.45, r) * 0.16 * step(r, 0.86) + smoothstep(1.0, 0.86, r) * step(0.86, r) * 0.12;
          float k = mix(0.28, 1.0, uOwned) + uSel * (0.7 + 0.3 * sin(uT * 6.0));
          gl_FragColor = vec4(uC * (line * 1.5 + ticks + glow) * k, 1.0); }`,
      }),
    );
    this.root.add(mesh.group, base);
    const mount = new THREE.Group();
    mesh.group.add(mount);
    const site: Site = { p, mesh, r, base, mount, building: null, owner: 5 as Owner, grow: 1 };
    if (p.core || p.trait === 'fort') {
      site.ring = new THREE.Group();
      site.ring.rotation.x = 0.12;
      mesh.group.add(site.ring);
    }
    const dress = p.trait && dressTrait(p.trait, r, seed, accent);
    if (dress) {
      mesh.group.add(dress.group);
      site.tick = dress.tick;
    }
    return site;
  }

  private place(parent: THREE.Object3D, model: Model, owner: Owner) {
    parent.clear();
    for (const [slot, geo] of Object.entries(model) as [Slot, THREE.BufferGeometry][]) {
      const m = new THREE.Mesh(geo, this.mats[owner][slot]);
      m.castShadow = m.receiveShadow = slot !== 'glow' && slot !== 'engine';
      parent.add(m);
    }
  }

  private aimLine() {
    const g = new THREE.PlaneGeometry(1, 1, 40, 1);
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uC: { value: new THREE.Color() }, uT: { value: 0 } },
        vertexShader:
          'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vU; uniform vec3 uC; uniform float uT; void main() { float x = abs(vU.y - 0.5) * 2.0; float ch = smoothstep(0.42, 0.5, fract(vU.x * 9.0 - uT * 1.8 - x * 0.35)) ; float e = smoothstep(1.0, 0.75, x); gl_FragColor = vec4(uC * e * (0.28 + ch * 1.5), 1.0); }`,
      }),
    );
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    this.root.add(mesh);
    return mesh;
  }

  /** flechas desde cada planeta hasta `to`: otro planeta, o el punto del plano bajo el dedo */
  showAim(planets: Planet[], to?: { x: number; z: number }, color = TEAM[0]) {
    while (this.aims.length < planets.length) this.aims.push(this.aimLine());
    this.aims.forEach((aim, i) => {
      aim.visible = !!planets[i] && !!to;
      if (aim.visible) this.stretch(aim, this.spot(planets[i]), to!, color);
    });
  }
  private stretch(
    aim: ConquestView['aims'][number],
    from: { x: number; z: number },
    to: { x: number; z: number },
    color: THREE.Color,
  ) {
    const pos = aim.geometry.attributes.position,
      dx = to.x - from.x,
      dz = to.z - from.z,
      l = Math.hypot(dx, dz) || 1,
      w = 1.1;
    for (let i = 0; i <= 40; i++) {
      const k = i / 40,
        y = Math.sin(k * Math.PI) * Math.min(16, l * 0.2) + 2;
      for (const [row, sgn] of [
        [0, 1],
        [1, -1],
      ])
        pos.setXYZ(row * 41 + i, from.x + dx * k - (dz / l) * w * sgn, y, from.z + dz * k + (dx / l) * w * sgn);
    }
    pos.needsUpdate = true;
    aim.material.uniforms.uC.value.copy(color);
  }

  /** posición en pantalla (px) de un punto del mundo */
  screen(x: number, y: number, z: number) {
    this.p.set(x, y, z).project(this.space.camera);
    const el = this.space.renderer.domElement;
    return { x: (this.p.x * 0.5 + 0.5) * el.clientWidth, y: (-this.p.y * 0.5 + 0.5) * el.clientHeight };
  }
  /** punto del plano de juego bajo el cursor */
  ground(px: number, py: number) {
    const el = this.space.renderer.domElement,
      ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2((px / el.clientWidth) * 2 - 1, -(py / el.clientHeight) * 2 + 1),
      this.space.camera,
    );
    const k = -ray.ray.origin.y / ray.ray.direction.y;
    return { x: ray.ray.origin.x + ray.ray.direction.x * k, z: ray.ray.origin.z + ray.ray.direction.z * k };
  }
  /** `reach`: cuánto se perdona alrededor del planeta */
  pick(px: number, py: number, s: State, reach = 1.45): Planet | null {
    let best: Planet | null = null,
      bd = Infinity;
    for (const p of s.planets) {
      const { x, z } = this.spot(p),
        c = this.screen(x, 0, z),
        e = this.screen(x + Math.cos(this.yaw) * this.radius(p), 0, z - Math.sin(this.yaw) * this.radius(p));
      const d = Math.hypot(c.x - px, c.y - py),
        r = Math.max(18 * reach, Math.hypot(c.x - e.x, c.y - e.y) * reach);
      if (d < r && d < bd) {
        best = p;
        bd = d;
      }
    }
    return best;
  }
  /** punto bajo el planeta, hacia la cámara, donde va su etiqueta */
  labelAt(p: Planet) {
    const r = this.radius(p) * (this.big > 1 ? 1.3 : 1.55),
      { x, z } = this.spot(p);
    return this.screen(x + Math.sin(this.yaw) * r, 0, z + Math.cos(this.yaw) * r);
  }

  events(s: State) {
    for (const e of s.events) {
      if (e.kind === 'launch') continue;
      const site = this.sites[e.planet],
        p = s.planets[e.planet],
        { x, z } = this.spot(p),
        at = new THREE.Vector3(x, 0, z),
        r = this.radius(p),
        c = TEAM[e.side];
      const above = at.clone();
      above.y = r * 0.9;
      if (e.kind === 'captured') {
        this.fx.wave(at, c, r * 4.2, 1.4);
        this.fx.explode(above, colorOf(e.previous), Math.min(12, 3 + e.losses * 0.2));
        this.space.rig.shake(p.core ? 0.9 : 0.16);
        site.fallen = p.core;
        if (p.core)
          for (let i = 0; i < 9; i++)
            this.fx.explode(above.clone().add(this.d.randomDirection().multiplyScalar(r * 1.3)), c, 12);
      } else if (e.kind === 'repelled') {
        this.fx.wave(at, colorOf(p.owner), r * 2.6);
        this.fx.explode(above, c, Math.min(9, 2 + e.losses * 0.15));
        if (e.shielded) site.mesh.hit();
      } else if (e.kind === 'reinforce') this.fx.wave(at, c, r * 1.9, 0.6);
      else {
        this.fx.wave(at, new THREE.Color('#fdda24'), r * 2.3, 0.8);
        if (e.kind === 'built') site.grow = 0;
      }
    }
  }

  update(s: State, alpha: number, dt: number, selected: number | null) {
    this.t += dt;
    const t = this.t;
    for (const p of s.planets) {
      const site = this.sites[p.id];
      if (site.owner !== p.owner || site.building !== p.building) {
        const first = site.owner === (5 as Owner);
        site.owner = p.owner;
        site.building = p.building;
        site.mesh.setOwner(colorOf(p.owner), p.owner !== NEUTRAL);
        site.mesh.setShield(p.building === 'shield');
        if (p.building) {
          if (!this.models.has(p.building)) this.models.set(p.building, BUILDING_MODEL[p.building]());
          this.place(site.mount, this.models.get(p.building)!, p.owner);
        } else site.mount.clear();
        if (site.ring && site.fallen) {
          site.wreck?.g.removeFromParent();
          const g = new THREE.Group();
          g.rotation.copy(site.ring.rotation);
          g.add(...site.ring.children);
          site.mesh.group.add(g);
          site.wreck = { g, t: 0 };
          site.fallen = false;
        }
        if (site.ring)
          this.place(
            site.ring,
            p.core ? (this.ringModel ??= citadel(site.r * 1.52)) : (this.wall[site.r] ??= fortress(site.r * 1.3)),
            p.owner,
          );
        if (first) site.mesh.update(t, 10);
      }
      site.grow = Math.min(1, site.grow + dt * 1.6);
      const e = 1 - (1 - site.grow) ** 3;
      site.mount.scale.setScalar(Math.max(0.01, e * (0.92 + p.size * 0.14)));
      site.mesh.update(t, dt);
      if (site.ring) site.ring.rotation.y = t * 0.05;
      if (site.wreck) {
        // el anillo roto se abre, se inclina y se hunde mientras se levanta el del vencedor
        const { g } = site.wreck,
          k = (site.wreck.t += dt) / 2.4;
        g.scale.setScalar((1 + k * 1.1) * (1 - THREE.MathUtils.smoothstep(k, 0.55, 1)) + 0.001);
        g.rotation.x += dt * 0.55;
        g.rotation.z += dt * 0.4;
        g.position.y = -k * k * site.r * 2.2;
        site.ring!.scale.setScalar(Math.max(0.01, THREE.MathUtils.smootherstep(k, 0.45, 1)));
        if (k >= 1) {
          g.removeFromParent();
          site.wreck = undefined;
          site.ring!.scale.setScalar(1);
        }
      }
      site.tick?.(t);
      const u = site.base.material.uniforms;
      u.uT.value = t;
      u.uC.value.lerp(colorOf(p.owner), Math.min(1, dt * 5));
      u.uSel.value += ((selected === p.id ? 1 : 0) - u.uSel.value) * Math.min(1, dt * 10);
      u.uOwned.value = p.owner === NEUTRAL ? 0 : 1;
    }

    for (const o of this.spin) o.rotation.y = t * 0.012;
    this.backdrop.tick(t);
    if (this.link) this.link.material.uniforms.uT.value = t;
    this.trails.begin();
    for (const o of [0, 1, -1] as Owner[]) for (const k of KINDS) this.swarms[o][k].begin();
    for (const p of s.planets) this.orbit(p, t);
    const now = s.tick + alpha;
    this.shotClock -= dt;
    const shoot = this.shotClock <= 0;
    if (shoot) this.shotClock = 0.07;
    for (const f of s.fleets) this.fly(s, f, now, shoot);
    for (const o of [0, 1, -1] as Owner[]) for (const k of KINDS) this.swarms[o][k].end();
    this.trails.end();
    for (const a of this.aims) a.material.uniforms.uT.value = t;
    this.fx.update(dt);
  }
  private ringModel?: Model;
  private wall: Record<number, Model> = {};

  /** la guarnición patrulla alrededor de su planeta */
  private orbit(p: Planet, t: number) {
    const at = this.spot(p),
      r = this.radius(p) * (p.core ? 1.95 : p.trait === 'fort' ? 1.72 : 1.5);
    const show = {
      fighters: Math.min(p.fighters, 26),
      bombers: Math.min(p.bombers, 8),
      flagships: Math.min(p.flagships, 4),
    };
    for (const kind of KINDS)
      for (let i = 0; i < show[kind]; i++) {
        const lane = kind === 'fighters' ? i % 2 : kind === 'bombers' ? 2 : 3,
          dir = p.owner === NEUTRAL ? 0.4 : 1;
        const rr = r + lane * 1.15 * this.big + (kind === 'flagships' ? 0.8 : 0),
          n = kind === 'fighters' ? 13 : show[kind];
        const a =
          (Math.floor(kind === 'fighters' ? i / 2 : i) / n) * Math.PI * 2 +
          lane * 0.24 +
          t * dir * (0.34 - lane * 0.06) +
          p.id;
        this.p.set(at.x + Math.cos(a) * rr, Math.sin(a * 2 + p.id) * 0.7 + lane * 0.35, at.z + Math.sin(a) * rr);
        this.d.set(-Math.sin(a), 0, Math.cos(a));
        this.ship(p.owner, kind, 0.8, 0.25, p.owner === NEUTRAL ? 0 : 0.5);
      }
  }

  private ship(o: Owner, kind: (typeof KINDS)[number], scale: number, bank: number, trail: number) {
    this.q.setFromUnitVectors(FORWARD, this.d); // proa hacia el avance
    this.m.lookAt(this.d, ZERO, this.up);
    this.q.setFromRotationMatrix(this.m).multiply(ROLL.setFromAxisAngle(FORWARD, bank));
    const k = SHIP_SCALE[kind] * scale * this.big;
    this.swarms[o][kind].add(this.m.compose(this.p, this.q, this.s.setScalar(k)));
    if (trail > 0) {
      const back = kind === 'fighters' ? 1.6 : kind === 'bombers' ? 2.1 : 5.8,
        w = kind === 'fighters' ? 1.5 : kind === 'bombers' ? 3.6 : 4.4;
      this.p.addScaledVector(this.d, -back * k);
      this.trails.add(
        this.m.compose(this.p, this.q, this.s.set(w * k, 1, (kind === 'flagships' ? 9 : 6) * trail)),
        TEAM[o as Side],
      );
    }
  }

  private fly(s: State, f: Fleet, now: number, shoot: boolean) {
    const a = s.planets[f.from],
      b = s.planets[f.to],
      c = TEAM[f.side];
    const k = progress(a, b, f, now);
    const from = this.spot(a),
      to = this.spot(b),
      dx = to.x - from.x,
      dz = to.z - from.z,
      l = Math.hypot(dx, dz),
      ux = dx / l,
      uz = dz / l;
    const ra = this.radius(a) * 1.3,
      rb = this.radius(b) * 1.15,
      run = l - ra - rb,
      lift = Math.min(13, l * 0.17);
    const open = Math.min(1, k * 5),
      show = {
        flagships: Math.min(f.flagships, 6),
        bombers: Math.min(f.bombers, 14),
        fighters: Math.min(f.fighters, 60),
      };
    let row = 0;
    const put = (kind: (typeof KINDS)[number], side: number, back: number, i: number) => {
      const kk = THREE.MathUtils.clamp(k - (back / l) * (1 - k), 0, 1),
        arc = kk * Math.PI;
      const wob = Math.sin(this.t * 2.1 + i * 1.7) * 0.35,
        sd = (side + wob) * open;
      this.p.set(
        from.x + ux * (ra + run * kk) - uz * sd,
        1.5 + Math.sin(arc) * lift + Math.sin(this.t * 1.7 + i) * 0.3,
        from.z + uz * (ra + run * kk) + ux * sd,
      );
      this.d.set(ux, ((Math.cos(arc) * lift * Math.PI) / l) * 0.8, uz).normalize();
      if (shoot && i % 5 === Math.floor(this.t * 14) % 5 && (f.arrive - now) / TICK_HZ < 1.1 && b.owner !== f.side)
        this.volley(b, c, colorOf(b.owner), kind);
      this.ship(f.side, kind, 1, wob * 0.5, open);
    };
    for (let i = 0; i < show.flagships; i++) {
      put('flagships', (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 5.5, row, i);
      if (i % 3 === 2) row += 8;
    }
    if (show.flagships) row += 5.5;
    for (let i = 0; i < show.bombers; i++) {
      const w = i % 5;
      put(
        'bombers',
        (w % 2 ? 1 : -1) * Math.ceil(w / 2) * 4.6,
        row + Math.ceil(w / 2) * 1.4 + Math.floor(i / 5) * 4.4,
        i + 3,
      );
    }
    if (show.bombers) row += 3.5 + Math.floor((show.bombers - 1) / 5) * 4.4;
    // los cazas vuelan en cuñas de siete
    for (let i = 0; i < show.fighters; i++) {
      const w = i % 7;
      put(
        'fighters',
        (w % 2 ? 1 : -1) * Math.ceil(w / 2) * 2.3,
        row + Math.ceil(w / 2) * 1.6 + Math.floor(i / 7) * 3.3,
        i + 7,
      );
    }
  }

  private volley(b: Planet, mine: THREE.Color, theirs: THREE.Color, kind: string) {
    const from = this.p.clone(),
      to = this.spot(b),
      hit = new THREE.Vector3(to.x, 0, to.z),
      r = this.radius(b) * (b.building === 'shield' ? 1.42 : 1.02);
    const n = from
      .clone()
      .sub(hit)
      .normalize()
      .add(new THREE.Vector3().randomDirection().multiplyScalar(0.5))
      .normalize();
    hit.addScaledVector(n, r);
    this.fx.beam(from, hit, mine, kind === 'flagships' ? 0.26 : 0.09);
    this.fx.spark(hit, n.clone().multiplyScalar(3), mine, kind === 'flagships' ? 4 : 1.8, 0.3);
    if (b.building === 'shield') this.sites[b.id].mesh.hit();
    if (total(b) > 0 && Math.random() < 0.4)
      this.fx.beam(hit.clone().addScaledVector(n, 1), from.add(new THREE.Vector3().randomDirection()), theirs, 0.07);
  }

  /** imágenes de los botones: los mismos modelos del juego, vistos de cerca */
  static thumbnails(): Record<string, string> {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(220, 160);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.15;
    const scene = new THREE.Scene(),
      cam = new THREE.PerspectiveCamera(28, 220 / 160, 0.1, 100),
      mats = materials(0),
      out: Record<string, string> = {};
    const key = new THREE.DirectionalLight(0xfff0dc, 4);
    key.position.set(-3, 5, 4);
    const rim = new THREE.DirectionalLight(0x5a8cff, 3);
    rim.position.set(4, 2, -5);
    scene.add(key, rim, new THREE.HemisphereLight(0xa9c4ff, 0x1a1430, 1.6));
    for (const [name, make] of Object.entries({ ...BUILDING_MODEL, fighter, bomber, flagship })) {
      const g = new THREE.Group();
      for (const [slot, geo] of Object.entries(make()) as [Slot, THREE.BufferGeometry][])
        g.add(new THREE.Mesh(geo, mats[slot]));
      const ball = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere());
      g.position.sub(ball.center);
      scene.add(g);
      cam.position
        .set(0.75, 0.62, 0.95)
        .normalize()
        .multiplyScalar(ball.radius * 3.6);
      cam.lookAt(0, 0, 0);
      r.render(scene, cam);
      out[name] = r.domElement.toDataURL('image/png');
      g.removeFromParent();
    }
    r.dispose();
    r.forceContextLoss();
    return out;
  }
}
const FORWARD = new THREE.Vector3(0, 0, 1),
  ZERO = new THREE.Vector3(),
  ROLL = new THREE.Quaternion();
export type { Ships };

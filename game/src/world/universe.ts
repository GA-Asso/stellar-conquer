// Render y control del Universo Stellar: galaxias espirales de gas (sin campos de estrellas), un planeta por
// proyecto con el color del bando que lo controla, estaciones que se descubren al acercarse y la nave del
// jugador, que vuela con WASD o con clic (piloto automático).
import { tr } from '../i18n';
import * as THREE from 'three';
import { wheelFactor, type SpaceScene } from '../render/scene';
import { itemDef, type WorldState } from './economy';
import {
  CLEARING,
  COLOSSUS,
  colossal,
  CURATED_INNER,
  CURATED_SLUGS,
  GALAXIES,
  NODES,
  galaxyOf,
  nodeSlug,
  nodeWorldPos,
  nodeY,
  type Galaxy,
  type WorldNode,
} from './ecosystem';
import { buildBeacon } from './beacon';
import { Effects } from '../conquest/fx';
import { PLANET_SCALE, STATUS_INFO, layoutAtlas, type RavenSnapshot, type Spiral, type Star } from './atlas';
import {
  catalogEntry,
  factionOf,
  FACTIONS,
  initialOwner,
  ownerOf,
  siegeLevel,
  tally,
  type Control,
  type FactionId,
} from './factions';
import { buildDisc, type Disc } from './galaxyDisc';
import { spot, Orbits, widen } from './orbits';
import { appeal, familiar, REVISIT } from './appeal';
import { Tags } from './tags';
import { buildColossus, clearYaw, CROWN, type Colossus } from './colossus';
import { surfaceOf } from '../surface/worlds';
import { Assault } from './assault';
import { buildHangar, type Hangar } from './hangar';
import { calm, Launch } from './launch';
import { Cockpit } from './cockpit';
import { buildMothership, type Mothership } from './mothership';
import { Scouts } from './scouts';
import { around, berth, bump, entry, Orbit, shove, yieldTo, type Body } from './berth';
import { ahead, byTouchpad, CEILING, FLOOR, Helm, nose, TURBO, type Seat } from './helm';
import { castAll, softSun } from '../render/matter';
import type { MistLook } from '../render/mist';
import { OWN_LOOK, PlanetField } from './planetField';
import { Debris } from './debris';
import { Scenery, Trail, type Gate } from './spacecraft';
import { buildResearchShip, RESEARCH_SLUG, type ResearchShip } from './researchShip';
import { buildStructure, partnerMeshes } from './stations';
import type { SearchTarget } from './search';
import { COMMANDERS } from '../ui/guide';

const SHIP_SPEED = 170;
/** con la palanca a fondo, la nave acelera poco a poco hasta este múltiplo */
const BOOST = 2.6;
/** en teléfonos se ahorra: menos rocas y sin desenfoque */
const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** a qué distancia se considera que la nave llegó: el Observatorio es mucho más grande que el resto */
/** radio de cada clase de estación, con sus anillos (medido en los modelos) */
const SOLID: Partial<Record<WorldNode['kind'], number>> = { atlas: 52, dex: 31, trade: 39, market: 19, frontier: 27 },
  SMALL = 14;
const reach = (n: WorldNode) =>
  colossal(n) ? COLOSSUS * 2 + 10 : n.kind === 'atlas' ? 66 : (SOLID[n.kind] ?? SMALL) + 26;
const WORLD_HALF = 2700;
/** desde aquí se ve el mapa entero */
const WHOLE = 8600,
  MAP_VIEW = 5600;
/** el salto por un portal: lo que tarda en entrar y en salir, en segundos (el destello de `u-jump` dura lo mismo) */
const HOP_IN = 0.7,
  HOP_OUT = 0.9;
const NEAR_LABELS = 6;
/** la mira cambia de planeta cuando otro lleva este rato delante */
const AIM_HOLD = 0.18;
/** dirección del sol, la misma para planetas, naves y estaciones */
const SUN = new THREE.Vector3(-0.58, 0.6, 0.55).normalize();

export interface UniverseEvents {
  onNode(n: WorldNode | null): void;
  /** tocó el cartel del Observatorio Raven */
  onObservatory?(): void;
  onGalaxy(g: Galaxy | null): void;
  /** la nave llegó a un portal */
  onGate?(g: Galaxy): void;
  /** la nave llegó a un astro del atlas (o se alejó: null) */
  onStar(s: Star | null): void;
  /** rumbo activo hacia un destino buscado: nombre, distancia restante y segundos estimados (null = sin rumbo) */
  /** un explorador terminó de escanear un planeta */
  onScout?(s: Star): void;
  /** cambió la vista: detrás de la nave, cabina o mapa */
  onSeat?(seat: Seat): void;
  onRoute?(r: { label: string; dist: number; eta: number; color: string } | null): void;
}

interface NodeView {
  node: WorldNode;
  obj: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  tick(t: number): void;
  label: HTMLDivElement;
  pos: THREE.Vector3;
}

/** las órbitas siguen por donde iban al volver de una batalla */
let orbitClock = 0;

export class Universe {
  private root = new THREE.Group();
  private ship: THREE.Group;
  private pilot: Mothership;
  private tailWorld = new THREE.Vector3();
  private shipVel = new THREE.Vector3();
  private autopilot: THREE.Vector3 | null = null;
  /** lo que hay que tener enfrente al llegar; se suelta en cuanto el jugador mira o vuela a mano */
  private facing: THREE.Vector3 | null = null;
  /** destino buscado: marcador en el objetivo y línea de ruta desde la nave */
  private route: {
    target: SearchTarget;
    marker: THREE.Group;
    line: THREE.Line;
    color: THREE.Color;
    near: boolean;
    /** al llegar se queda dándole vueltas */ loop: boolean;
  } | null = null;
  private nodes: NodeView[] = [];
  private galaxyLabels: { g: Galaxy; el: HTMLDivElement }[] = [];
  private labels: HTMLDivElement;
  private keys = new Set<string>();
  /** palanca táctil: x a la derecha, y hacia delante; a fondo sube `boost` */
  private stick = { x: 0, y: 0, held: false };
  private boost = 1;
  private helm: Helm;
  private alt = 4;
  private aimed: Star | null = null;
  private shade: (x: number, z: number, y?: number) => void;
  private cockpit = new Cockpit();
  lesson() {
    this.helm.restart();
  }
  get seatNow() {
    return this.helm.seat;
  }
  /** elige la vista; repetir la que ya hay la centra. Sin nada, pasa a la siguiente */
  seat(s?: Seat) {
    if (this.cinema) return;
    if (!s) this.helm.next();
    else if (s === this.helm.seat) {
      if (s === 'map' && this.space.rig.aim.distance < 2000) this.wholeMap();
      else this.view(0);
    } else {
      this.helm.sit(s);
      if (s === 'map') this.wholeMap();
    }
  }
  /** el espacio entero a la vista; si se estaba junto a un planeta, se deja de rodearlo */
  private wholeMap() {
    const el = this.space.renderer.domElement,
      tall = el.clientWidth < el.clientHeight;
    this.chosen = null;
    this.toObservatory = false;
    this.freeView = null;
    this.space.rig.frame(this.space.rig.aim.yaw, 0.42, tall ? WHOLE : MAP_VIEW);
  }
  /** los mundos que se recorren a pie */
  private giants: Colossus[] = [];
  /** planetas de cualquier tamaño: no se atraviesan */
  private bodies: { x: number; y: number; z: number; size: number }[] = [];
  /** núcleo de cada estación, a la altura a la que vuela la nave */
  private posts: { x: number; y: number; z: number; size: number }[] = [];
  private toAimed = () => {
    if (this.piloting && this.aimed) {
      this.helm.passed('aim');
      this.flyToStar(this.aimed.kind, this.aimed.index);
    }
  };
  steer(x: number, y: number, held = !!(x || y)) {
    this.stick = { x, y, held };
  }
  /** la ficha está desplegada sobre la parte baja de la pantalla */
  covered = false;
  private current: WorldNode | null = null;
  private currentGalaxy: Galaxy | null = null;
  private discs: { g: Galaxy; disc: Disc; focus: number }[] = [];
  private t = 0;
  private cleanup: (() => void)[] = [];
  private raycaster = new THREE.Raycaster();
  private prevBound: number;
  private stars: Star[] = [];
  /** planetas de los proyectos; `projects[i]` es el astro del planeta i del campo y `start[i]` su dueño inicial */
  private field: PlanetField | null = null;
  /** Lumen Loop: se conquista como un planeta, pero es una nave de investigación */
  private research: { i: number; ship: ResearchShip } | null = null;
  projects: Star[] = [];
  private orbits: Orbits | null = null;
  private audited: { mesh: THREE.InstancedMesh; list: Star[] } | null = null;
  private partners: { mesh: THREE.InstancedMesh; list: Star[] }[] = [];
  /** segundos que las órbitas siguen quietas: durante una explosión el planeta no se va de debajo */
  private hush = 0;
  private start: (FactionId | null)[] = [];
  private shown: (FactionId | null)[] = [];
  private rank = new Map<Star, number>();
  private fx = new Effects();
  private haze: MistLook;
  private lights: THREE.Light[] = [];
  private before: {
    env: number;
    minDist: number;
    maxDist: number;
    minPitch: number;
    far: number;
    bloom: number;
    fog: THREE.Scene['fog'];
  };
  /** encuadre del jugador antes de acercarse a un astro */
  private freeView: { pitch: number; distance: number } | null = null;
  private nearLabels: HTMLDivElement[] = [];
  private hoverLabel: HTMLDivElement;
  /** dónde está la nave, cuando el mapa se aleja tanto que no se distingue */
  private here = document.createElement('div');
  private currentStar: Star | null = null;
  /** astro al que el jugador decidió ir: manda sobre otro que quede más cerca */
  private chosen: Star | null = null;
  /** eligió ir al Observatorio: al llegar, la cámara lo encuadra entero */
  private toObservatory = false;
  /** todo lo que el piloto automático rodea */
  private solid: Body[] = [];
  private scenery: Scenery;
  private beacon: ReturnType<typeof buildBeacon> | null = null;
  private trail = new Trail();
  private debris = new Debris(TOUCH);
  private warp = 0;
  frozen = false;
  private scouts: Scouts | null = null;
  private strike: Assault | null = null;
  private takeoff: Launch | null = null;
  private bay: Hangar;
  /** compuertas del hangar: 1 abiertas, y se cierran solas tras el despegue */
  private gate = 0;
  private get cinema() {
    return this.strike || this.takeoff || this.hop;
  }
  /** portal junto al que está la nave: su menú solo se abre al llegar */
  private atGate: Gate | null = null;
  private hop: {
    t: number;
    from: THREE.Vector3;
    gate: THREE.Vector3;
    to: Galaxy;
    out?: [THREE.Vector3, THREE.Vector3];
    alert: number;
    update(dt: number): void;
  } | null = null;
  private gateLabels: { gate: Gate; el: HTMLDivElement }[] = [];

  constructor(
    private space: SpaceScene,
    private world: WorldState,
    private host: HTMLElement,
    private ev: UniverseEvents,
    private atlas: RavenSnapshot | null = null,
  ) {
    space.scene.add(this.root);
    this.prevBound = space.rig.bound;
    space.rig.bound = WORLD_HALF + 50;
    this.before = {
      env: space.scene.environmentIntensity,
      minDist: space.rig.minDist,
      maxDist: space.rig.maxDist,
      minPitch: space.rig.minPitch,
      far: space.camera.far,
      bloom: space.bloom.strength,
      fog: space.scene.fog,
    };
    space.camera.far = 13000;
    space.camera.updateProjectionMatrix();
    space.scene.environmentIntensity = 0.5;
    space.scene.fog = null;
    space.bloom.strength = 0.3;
    space.setLightBloom(true);
    space.rig.minDist = 60;
    space.rig.maxDist = WHOLE;
    space.rig.minPitch = -1.35;
    space.rig.glide = 3.2;
    const key = new THREE.DirectionalLight(0xfff0da, 1.1),
      rim = new THREE.DirectionalLight(0x6f8dff, 0.8);
    key.position.copy(SUN).multiplyScalar(100);
    rim.position.set(60, 30, -90);
    this.lights.push(key, rim);
    this.root.add(key, key.target, rim);
    space.renderer.shadowMap.enabled = true;
    space.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.shade = softSun(key, SUN, 85);
    // polvo entre las galaxias: se nota sobre todo volando dentro
    this.fx.mist = space.mist;
    this.haze = space.mist.set({
      air: new THREE.Color(0.05, 0.05, 0.2),
      light: new THREE.Color(0.42, 0.24, 0.72),
      density: 0.0011,
      base: 0,
      fall: 420,
      bottom: -600,
      top: 600,
      reach: 900,
      scale: 190,
      sun: key,
    });
    let spiral: Record<string, Spiral> = {};
    if (atlas) {
      const centers = Object.fromEntries(GALAXIES.map(g => [g.id, g.center])) as Record<string, [number, number]>;
      const layout = layoutAtlas(atlas, centers, CURATED_INNER, CURATED_SLUGS);
      this.stars = layout.stars;
      spiral = Object.fromEntries(Object.entries(layout.spiral).map(([g, s]) => [g, widen(s, CLEARING[g])]));
      for (const g of GALAXIES) if (spiral[g.id]) g.radius = Math.max(g.radius, spiral[g.id].R + 26);
    }
    for (const g of GALAXIES) {
      const disc = buildDisc(g.color, g.center, g.y, spiral[g.id] ?? { r0: g.radius * 0.35, R: g.radius, arms: 2 });
      this.discs.push({ g, disc, focus: 0 });
      this.root.add(disc.mesh);
    }
    this.labels = document.createElement('div');
    this.labels.className = 'u-labels';
    host.appendChild(this.labels);
    for (const g of GALAXIES) {
      const el = document.createElement('div');
      el.className = 'u-galaxy-label';
      el.style.color = g.color;
      el.textContent = g.name;
      el.addEventListener('click', () => {
        const t = this.targets().find(x => x.kind === 'galaxy' && x.ref === g.id);
        if (t) this.navigate(t);
      });
      this.labels.appendChild(el);
      this.galaxyLabels.push({ g, el });
    }
    for (const n of NODES) {
      const land = surfaceOf(n.id),
        giant = land ? buildColossus(n, land, SUN) : null,
        v = giant ?? buildStructure(n, galaxyOf(n.galaxy).color);
      if (giant) this.giants.push(giant);
      else castAll(v.obj);
      this.root.add(v.obj);
      const label = document.createElement('div');
      label.className = 'u-label k-' + (giant ? 'world' : n.kind);
      if (land) {
        label.style.setProperty('--c', land.land.accent);
        label.addEventListener('click', () => this.flyTo(n));
      }
      if (n.kind === 'atlas') label.addEventListener('click', () => this.ev.onObservatory?.());
      this.labels.appendChild(label);
      this.nodes.push({ node: n, ...v, label, pos: v.obj.position.clone() });
      if (giant)
        this.bodies.push({ x: v.obj.position.x, y: v.obj.position.y, z: v.obj.position.z, size: COLOSSUS + 4 });
      else
        this.posts.push({
          x: v.obj.position.x,
          y: v.obj.position.y,
          z: v.obj.position.z,
          size: SOLID[n.kind] ?? SMALL,
        });
    }

    this.scenery = new Scenery(GALAXIES, NODES);
    this.root.add(this.scenery.group);
    for (const gate of this.scenery.gates) {
      const el = document.createElement('div');
      el.className = 'u-label k-gate';
      el.textContent = tr('Portal');
      el.addEventListener('click', () => this.toGate(gate));
      this.labels.appendChild(el);
      this.gateLabels.push({ gate, el });
    }
    if (atlas) {
      this.beacon = buildBeacon(GALAXIES, nodeWorldPos(NODES.find(n => n.kind === 'atlas')!));
      this.root.add(this.beacon.group);
    }
    this.here.className = 'u-label k-ship';
    this.here.textContent = tr('Tu nave');
    this.labels.appendChild(this.here);
    this.buildStars(spiral);
    this.bodies.push(...this.stars);
    this.solid = [...this.bodies, ...this.posts];
    this.hoverLabel = document.createElement('div');
    this.hoverLabel.className = 'u-hover';
    this.labels.appendChild(this.hoverLabel);
    for (let i = 0; i < NEAR_LABELS * 2; i++) {
      const el = document.createElement('div');
      el.className = 'u-label k-star';
      this.labels.appendChild(el);
      this.nearLabels.push(el);
    }

    this.pilot = buildMothership(this.world.ship);
    this.ship = this.pilot.group;
    this.ship.scale.setScalar(0.6);
    // se empieza frente al Observatorio, con él al centro de la pantalla
    const yaw = space.rig.yaw;
    this.ship.position.set(Math.sin(yaw) * 80, 4, Math.cos(yaw) * 80);
    this.ship.rotation.y = yaw + Math.PI;
    this.bay = buildHangar(this.sideColor());
    this.bay.group.rotation.y = yaw;
    this.root.add(this.ship, this.fx.group, this.bay.group);
    this.trail.reset(this.ship.position);
    this.root.add(this.trail.points, this.debris.group);
    space.scene.add(space.camera);
    space.camera.add(this.cockpit.group);
    this.helm = new Helm(
      host,
      this.root,
      s => this.ev.onSeat?.(s),
      () => this.toAimed(),
    );
    this.helm.head(this.ship.rotation.y);
    this.refresh();

    space.rig.lookAt(this.ship.position.x, this.ship.position.z);
    space.rig.frame(space.rig.yaw, 0.5, this.helm.seat === 'map' ? MAP_VIEW : 235);
    this.bindInput();
  }

  private buildStars(spiral: Record<string, Spiral>) {
    if (!this.atlas || !this.stars.length) return;
    const atlas = this.atlas;
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      sc = new THREE.Vector3(),
      pos = new THREE.Vector3();
    this.projects = this.stars.filter(s => s.kind === 'project');
    this.projects.forEach((s, i) => this.rank.set(s, i));
    // de quién era cada planeta al empezar sale de su lugar en el mapa, no de por dónde vaya en su órbita
    const first = this.projects.map(s => {
      const known = catalogEntry(atlas.projects[s.index].s);
      if (known) return known.initial;
      const c = galaxyOf(s.galaxy).center;
      return initialOwner(atlas.projects[s.index].s, s.galaxy, s.x - c[0], s.z - c[1]);
    });
    this.orbits = new Orbits(
      this.stars,
      Object.fromEntries(GALAXIES.map(g => [g.id, [g.center[0], g.y, g.center[1]] as const])),
      spiral,
      orbitClock,
    );
    if (this.projects.length) {
      this.field = new PlanetField(
        this.projects.map(s => ({
          look: OWN_LOOK.has(atlas.projects[s.index].s) ? atlas.projects[s.index].s : s.galaxy,
          cx: galaxyOf(s.galaxy).center[0],
          cy: galaxyOf(s.galaxy).y,
          cz: galaxyOf(s.galaxy).center[1],
          x: s.x,
          y: s.y,
          z: s.z,
          size: s.size,
          vessel: atlas.projects[s.index].s === RESEARCH_SLUG,
          seed: s.index,
          dim: !!atlas.projects[s.index].down,
        })),
        SUN,
      );
      this.root.add(this.field.group);
      const at = this.projects.findIndex(s => atlas.projects[s.index].s === RESEARCH_SLUG),
        loop = this.projects[at];
      if (loop) {
        this.research = { i: at, ship: buildResearchShip() };
        const g = this.research.ship.group;
        g.position.set(loop.x, loop.y, loop.z);
        g.scale.setScalar(loop.size * 0.11);
        castAll(g);
        this.root.add(g);
      }
      this.start = first;
      this.projects.forEach((_, i) => {
        this.shown[i] = this.start[i];
        this.tintPlanet(i, factionOf(this.start[i])?.color ?? null, true);
      });
    }
    // el proyecto Raven es el Observatorio: se conquista como los demás, pero su planeta es la estación del centro
    const raven = atlas.projects.findIndex(p => p.s === 'raven'),
      at = NODES.find(n => n.kind === 'atlas')!,
      known = catalogEntry('raven');
    if (raven >= 0 && known) {
      const [x, z] = nodeWorldPos(at);
      this.home = { kind: 'project', index: raven, galaxy: at.galaxy, x, y: 0, z, size: 26 };
      this.rank.set(this.home, this.projects.length);
      this.shown.push(known.initial);
      this.start.push(known.initial);
      this.projects.push(this.home);
    }

    // socios: estaciones metálicas en forma de diamante
    const partners = this.stars.filter(s => s.kind === 'partner');
    if (partners.length) {
      for (const mesh of partnerMeshes(partners.length)) {
        partners.forEach((st, i) =>
          mesh.setMatrixAt(
            i,
            m.compose(
              pos.set(st.x, st.y, st.z),
              q.setFromEuler(new THREE.Euler(0, st.index * 1.7, 0)),
              sc.setScalar(st.size),
            ),
          ),
        );
        mesh.frustumCulled = false;
        this.partners.push({ mesh, list: partners });
        this.root.add(mesh);
      }
    }

    // la órbita de cada grupo de planetas, en el color de su galaxia
    const seg: number[] = [],
      segCol: number[] = [],
      STEPS = 144;
    for (const o of this.orbits.orbits) {
      const c = new THREE.Color(galaxyOf(o.galaxy).color);
      for (let k = 0; k < STEPS; k++)
        for (const e of [k, k + 1]) {
          seg.push(...spot(o, (e / STEPS) * Math.PI * 2));
          segCol.push(c.r, c.g, c.b);
        }
    }
    const paths = new THREE.BufferGeometry();
    paths.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    paths.setAttribute('color', new THREE.Float32BufferAttribute(segCol, 3));
    this.root.add(
      new THREE.LineSegments(
        paths,
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.2,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    );

    // anillo como el de Saturno para los proyectos con auditoría registrada
    const audited = this.projects.filter(s => atlas.projects[s.index].au);
    if (audited.length) {
      const flat = new THREE.RingGeometry(1.45, 2.05, 72, 1);
      const rings = new THREE.InstancedMesh(
        flat,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          vertexShader:
            'varying float vR; void main() { vR = length(position.xy); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
          fragmentShader:
            'varying float vR; void main() { float k = (vR - 1.45) / 0.6; float a = (0.35 + 0.4 * sin(k * 34.0) * sin(k * 13.0 + 1.0)) * smoothstep(0.0, 0.08, k) * smoothstep(1.0, 0.86, k); gl_FragColor = vec4(vec3(0.95, 0.92, 0.84), a + 0.12 * step(0.0, a)); }',
        }),
        audited.length,
      );
      const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2.35, 0.25, 0));
      audited.forEach((st, i) =>
        rings.setMatrixAt(i, m.compose(pos.set(st.x, st.y, st.z), tilt, sc.setScalar(st.size))),
      );
      rings.renderOrder = 1;
      rings.frustumCulled = false;
      this.audited = { mesh: rings, list: audited };
      this.root.add(rings);
    }
  }

  /** hace girar los planetas y lleva con ellos lo que los acompaña: anillos, haces, ruta y la nave que está de visita */
  private revolve(dt: number) {
    this.hush = Math.max(0, this.hush - dt);
    // en las cinemáticas, al bajar a un mundo y al celebrar, todo ocurre alrededor de un punto fijo
    if (!this.orbits || this.cinema || this.falling || this.party || this.hush || calm()) return;
    const by = this.currentStar,
      to = this.chosen,
      was = by && { x: by.x, y: by.y, z: by.z },
      goal = to && { x: to.x, y: to.y, z: to.z };
    this.orbits.advance(Math.min(dt, 0.1));
    orbitClock = this.orbits.at;
    this.field?.move(this.projects);
    for (const { mesh, list } of [...this.partners, ...(this.audited ? [this.audited] : [])]) {
      const m = mesh.instanceMatrix.array;
      list.forEach((s, i) => {
        m[i * 16 + 12] = s.x;
        m[i * 16 + 13] = s.y;
        m[i * 16 + 14] = s.z;
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.research) {
      const s = this.projects[this.research.i],
        g = this.research.ship.group;
      g.position.set(s.x, s.y, s.z);
    }
    for (const d of this.discs) d.disc.mesh.rotation.z = -this.orbits.drift(d.g.id) * this.orbits.at;
    for (const { star, top, b, r } of this.marks?.list ?? []) {
      b.position.set(star.x, star.y + top, star.z);
      r.position.set(star.x, star.y, star.z);
    }
    // junto a un planeta, la nave viaja con él
    if (by && was) {
      const p = this.ship.position;
      p.x += by.x - was.x;
      p.z += by.z - was.z;
      this.alt += by.y - was.y;
    }
    if (to && goal) {
      const go = new THREE.Vector3(to.x - goal.x, to.y - goal.y, to.z - goal.z);
      this.autopilot?.add(go);
      this.facing?.add(go);
      if (this.route) {
        this.route.marker.position.add(go);
        const end = this.route.line.geometry.attributes.position as THREE.BufferAttribute;
        end.setXYZ(1, to.x, to.y + 4, to.z);
        end.needsUpdate = true;
        // ya cerca, busca de nuevo dónde parar: los vecinos se han movido durante el viaje
        if (this.autopilot && !this.route.near && this.autopilot.distanceTo(this.ship.position) < 90) {
          this.route.near = true;
          if (calm()) {
            const at = berth(to, this.ship.position, this.route.target.standoff, this.bodies);
            this.autopilot.set(at.x, to.y + 4, at.z);
          } else
            this.autopilot.copy(
              entry(to, this.ship.position, this.shipVel, this.route.target.standoff, this.bodies) as THREE.Vector3,
            );
        }
      }
    }
  }

  // ---------- dueños ----------

  private tintPlanet(i: number, color: string | null, instant = false) {
    this.field!.setOwner(i, color, instant);
    if (this.research?.i === i) this.research.ship.paint(color);
  }

  /** el Observatorio visto como planeta conquistable (el proyecto Raven) */
  home: Star | null = null;

  /** ficha de asedio de un proyecto: quién lo tiene ahora, quién lo tenía al empezar y cuánto se defiende */
  siege(s: Star) {
    const i = this.rank.get(s);
    if (i === undefined) return null;
    const slug = this.atlas!.projects[s.index].s;
    return {
      slug,
      initial: this.start[i],
      owner: ownerOf(this.world, slug, this.start[i]),
      level: catalogEntry(slug)?.level ?? siegeLevel(s.size / PLANET_SCALE),
    };
  }

  /** planetas de cada bando, en una galaxia o en todo el mapa */
  control(galaxy?: string): Control {
    return tally(this.projects.filter(s => !galaxy || s.galaxy === galaxy).map(s => this.siege(s)!.owner));
  }

  /**
   * Objetivo sugerido. Dentro de una galaxia (misiones), el planeta ajeno más cercano y fácil; en todo el mapa, uno que
   * valga la pena: proyecto conocido, con web viva, y mejor si aún no se ha visitado.
   */
  nextTarget(galaxy?: string): Star | null {
    if (galaxy) return this.prey(1, galaxy)[0] ?? null;
    const from = this.ship.position,
      seen = new Set(this.world.visited ?? []),
      trips = new Map<string, number>();
    for (const s of this.projects)
      if (seen.has(this.atlas!.projects[s.index].s)) trips.set(s.galaxy, (trips.get(s.galaxy) ?? 0) + 1);
    let best: Star | null = null,
      top = -Infinity;
    for (const s of this.projects) {
      const k = this.siege(s)!;
      if (s === this.home || s === this.currentStar || k.owner === this.world.faction) continue;
      const p = this.atlas!.projects[s.index],
        far = Math.hypot(s.x - from.x, s.y - from.y, s.z - from.z),
        v = appeal(p, k.level, far) - familiar(s.galaxy, trips.get(s.galaxy) ?? 0) - (seen.has(p.s) ? REVISIT : 0);
      if (v > top) {
        top = v;
        best = s;
      }
    }
    return best;
  }
  private prey(count: number, galaxy?: string): Star[] {
    const extra = { facil: 0, normal: 90, dificil: 220 },
      from = this.ship.position,
      ranked: { s: Star; d: number }[] = [];
    for (const s of this.projects) {
      const k = this.siege(s)!;
      if (galaxy && s.galaxy !== galaxy) continue;
      if (s !== this.home && (galaxy || s !== this.currentStar) && k.owner !== this.world.faction)
        ranked.push({ s, d: Math.hypot(s.x - from.x, s.y - from.y, s.z - from.z) + extra[k.level] });
    }
    return ranked
      .sort((a, b) => a.d - b.d)
      .slice(0, count)
      .map(x => x.s);
  }

  private marks: {
    group: THREE.Group;
    list: {
      star: { x: number; y: number; z: number; size: number };
      node: WorldNode | null;
      top: number;
      el: HTMLDivElement;
      mat: THREE.MeshBasicMaterial;
      b: THREE.Mesh;
      r: THREE.Mesh;
    }[];
  } | null = null;
  /** señala las paradas pendientes de una misión con un haz de luz y su nombre; una lista vacía las quita */
  mark(stops: number[], color: string) {
    if (this.marks) {
      this.root.remove(this.marks.group);
      this.marks.group.traverse(o => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      this.marks.list.forEach(x => x.el.remove());
      this.marks = null;
    }
    // un proyecto puede ser un planeta o uno de los nodos del mapa, como los mundos gigantes
    const spots = stops.flatMap(
      (
        i,
      ): {
        i: number;
        star: { x: number; y: number; z: number; size: number };
        node: WorldNode | null;
        top: number;
        name: string;
      }[] => {
        const star = this.stars.find(s => s.kind === 'project' && s.index === i),
          slug = this.atlas!.projects[i]?.s,
          node = star ? null : (NODES.find(n => nodeSlug(n.id) === slug) ?? null);
        if (star) return [{ i, star, node, top: star.size, name: this.starName(star) }];
        if (!node) return [];
        const [x, z] = nodeWorldPos(node),
          size = colossal(node) ? COLOSSUS : SMALL;
        return [{ i, star: { x, y: nodeY(node), z, size }, node, top: colossal(node) ? CROWN : size, name: node.name }];
      },
    );
    if (!spots.length) return;
    const group = new THREE.Group();
    const beam = new THREE.CylinderGeometry(0.4, 1.1, 70, 12, 1, true).translate(0, 35, 0),
      ring = new THREE.RingGeometry(1.6, 1.72, 56).rotateX(-Math.PI / 2);
    // el haz nace en el planeta y se apaga hacia arriba
    const up = beam.attributes.position,
      fade = new Float32Array(up.count * 3).map((_, i) => 1 - up.getY(Math.floor(i / 3)) / 70);
    beam.setAttribute('color', new THREE.BufferAttribute(fade, 3));
    ring.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(ring.attributes.position.count * 3).fill(1), 3),
    );
    const list = spots.map(({ i: index, star, node, top, name }, i) => {
      const mat = new THREE.MeshBasicMaterial({
        color,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const b = new THREE.Mesh(beam, mat),
        r = new THREE.Mesh(ring, mat),
        el = document.createElement('div');
      b.position.set(star.x, star.y + top, star.z);
      r.position.set(star.x, star.y, star.z);
      r.scale.setScalar(star.size);
      r.visible = !node || !colossal(node); // los gigantes ya llevan su anillo
      group.add(b, r);
      el.className = 'u-label k-stop';
      el.textContent = name;
      el.style.setProperty('--c', color);
      el.classList.toggle('next', i === 0);
      el.addEventListener('click', () => this.flyToStar('project', index));
      this.labels.appendChild(el);
      return { star, node, top, el, mat, b, r };
    });
    this.root.add(group);
    this.marks = { group, list };
  }

  /** suelta exploradores hacia los planetas ajenos más cercanos; devuelve cuántos salieron (0 = siguen fuera) */
  deployScouts(): number {
    if (this.scouts || this.cinema) return 0;
    const list = this.prey(4);
    this.scouts = new Scouts(this.root, this.pilot, this.fx, this.sideColor(), list, s => this.ev.onScout?.(s));
    return list.length;
  }
  private sideColor() {
    return new THREE.Color(factionOf(this.world.faction)?.color ?? '#9fe0ff');
  }

  /** la nodriza sale del hangar del Observatorio; al terminar, el jugador toma el mando */
  launch(): Promise<void> {
    const me = factionOf(this.world.faction);
    if (!me || this.cinema || calm()) return Promise.resolve();
    this.takeoff = new Launch({
      host: this.host,
      scene: this.space.scene,
      root: this.root,
      rig: this.space.rig,
      fx: this.fx,
      ship: this.pilot,
      bay: this.bay,
      cockpit: this.cockpit,
      worlds: this.giants.map(g => g.obj.position),
      flight: { eye: this.helm.pose.eye, look: this.helm.pose.look, seat: this.helm.seat },
      color: me.color,
      commander: COMMANDERS[me.id],
      projects: this.projects.length,
    });
    this.trail.reset(this.ship.position);
    return this.takeoff.done;
  }

  /** la nodriza ataca el planeta; termina cuando hay que pasar a la batalla */
  assault(s: Star): Promise<void> {
    const me = factionOf(this.world.faction),
      owner = factionOf(this.siege(s)?.owner);
    if (!me || this.cinema) return Promise.resolve();
    this.clearRoute();
    this.autopilot = null;
    this.facing = null;
    this.shipVel.set(0, 0, 0);
    this.keys.clear();
    this.level();
    this.frozen = true;
    this.hold = s.y + 4;
    this.hoverLabel.style.display = 'none';
    const foe =
      owner && owner !== me ? owner : { name: tr('sus guardianes'), color: FACTIONS.find(f => f !== me)!.color };
    this.strike = new Assault({
      host: this.host,
      root: this.root,
      rig: this.space.rig,
      fx: this.fx,
      ship: this.pilot,
      planet: new THREE.Vector3(s.x, s.y, s.z),
      size: s.size,
      me: { name: me.name, color: me.color, commander: COMMANDERS[me.id].name },
      foe,
      target: this.starName(s),
    });
    return this.strike.done;
  }

  /** pone rumbo al sector de la Frontera más cercano que siga en manos del rival */
  flyToWar() {
    const list = NODES.filter(n => n.kind === 'frontier'),
      rival = list.filter(n => this.world.sectors.find(s => s.id === n.sector)?.owner !== 'player');
    const d = (n: WorldNode) => {
      const [x, z] = nodeWorldPos(n);
      return Math.hypot(x - this.ship.position.x, nodeY(n) - this.ship.position.y, z - this.ship.position.z);
    };
    const to = (rival.length ? rival : list).sort((a, b) => d(a) - d(b))[0];
    if (to) this.flyTo(to);
  }

  /** aparece junto a un proyecto al volver de la batalla; si lo ganó, el planeta cambia de color a la vista */
  arrive(slug: string, won: boolean) {
    const i = this.projects.findIndex(s => this.atlas!.projects[s.index].s === slug),
      s = this.projects[i];
    if (!s) return;
    // a la izquierda del planeta según la cámara, para no taparlo, y con la proa hacia él
    const yaw = this.space.rig.aim.yaw,
      d = s.size * 1.35 + 13;
    const at = berth(s, { x: s.x - Math.cos(yaw) * d, z: s.z + Math.sin(yaw) * d }, d, this.stars);
    this.ship.position.set(at.x, this.settle(s.y + 4), at.z);
    this.ship.rotation.y = Math.atan2(s.x - this.ship.position.x, s.z - this.ship.position.z);
    this.trail.reset(this.ship.position);
    this.helm.head(this.ship.rotation.y);
    this.chosen = s;
    this.space.rig.lookAt(s.x, s.z, s.y);
    this.space.rig.frame(this.space.rig.yaw, 0.58, 170, true);
    if (!won) return;
    const color = factionOf(this.world.faction)?.color ?? null;
    this.tintPlanet(i, factionOf(this.start[i])?.color ?? null, true);
    this.shown[i] = this.start[i];
    this.party = { i, color, wait: 0.9 };
  }
  private party: { i: number; color: string | null; wait: number } | null = null;

  private celebrate(dt: number) {
    const p = this.party;
    if (!p || (p.wait -= dt) > 0) return;
    this.party = null;
    this.hush = 2;
    const s = this.projects[p.i],
      at = new THREE.Vector3(s.x, s.y, s.z),
      c = new THREE.Color(p.color ?? '#ffffff');
    this.shown[p.i] = this.world.faction ?? null;
    this.tintPlanet(p.i, p.color);
    this.fx.wave(at, c, s.size * 5, 1.6);
    this.fx.wave(at, c, s.size * 3.2, 1.1);
    this.fx.explode(at.setY(s.y + s.size), c, 9);
  }

  /** todo lo que se puede buscar, con su posición en el mapa */
  targets(): SearchTarget[] {
    const out: SearchTarget[] = [];
    for (const g of GALAXIES)
      out.push({
        kind: 'galaxy',
        ref: g.id,
        label: g.name,
        sub: tr('Galaxia'),
        tags: g.blurb,
        x: g.center[0],
        y: g.y,
        z: g.center[1],
        standoff: Math.min(90, g.radius * 0.5),
        color: g.color,
      });
    for (const n of NODES) {
      const [x, z] = nodeWorldPos(n);
      const g = galaxyOf(n.galaxy);
      out.push({
        kind: 'node',
        ref: n.id,
        label: n.name,
        sub: g.name,
        tags: n.kind,
        x,
        y: nodeY(n),
        z,
        standoff: reach(n) - 6,
        color: g.color,
      });
    }
    const a = this.atlas;
    if (a)
      for (const st of this.stars) {
        const g = galaxyOf(st.galaxy);
        if (st.kind === 'project') {
          const p = a.projects[st.index];
          out.push({
            kind: 'project',
            ref: st.index,
            label: p.n,
            sub: `${g.name} · ${p.down ? tr('web caída') : STATUS_INFO[p.st].label}`,
            tags: `${p.t.join(' ')} ${p.c} ${p.by ?? ''}`,
            x: st.x,
            y: st.y,
            z: st.z,
            standoff: st.size * 1.5 + 15,
            color: g.color,
          });
        } else {
          const p = a.partners[st.index];
          out.push({
            kind: 'partner',
            ref: st.index,
            label: p.n,
            sub: `${tr('{0} · socio', g.name)}`,
            tags: `${p.type} ${p.regions.join(' ')}`,
            x: st.x,
            y: st.y,
            z: st.z,
            standoff: st.size * 1.5 + 15,
            color: g.color,
          });
        }
      }
    return out;
  }

  /** pone rumbo a un destino: la nave vuela sola hasta él, con un marcador y la ruta dibujada */
  navigate(t: SearchTarget) {
    this.clearRoute();
    this.chosen = this.stars.find(s => s.kind === t.kind && s.index === t.ref) ?? null;
    // el buscador guarda dónde estaba el planeta; se va a donde está ahora
    if (this.chosen) t = { ...t, x: this.chosen.x, y: this.chosen.y, z: this.chosen.z };
    this.toObservatory = t.kind === 'node' && NODES.some(n => n.id === t.ref && (n.kind === 'atlas' || colossal(n)));
    const from = this.ship.position,
      y = t.y ?? 0;
    const d = Math.hypot(t.x - from.x, y - from.y, t.z - from.z) || 1;
    // se detiene a `standoff` del objetivo, del lado por el que llega
    const stop = Math.min(t.standoff, d);
    const at = stop < d ? berth(t, from, t.standoff, this.bodies) : from;
    this.autopilot = new THREE.Vector3(at.x, y + 4, at.z);
    // a un planeta se llega de costado, para quedarse dándole vueltas; a una estación, de frente
    const loop = !calm() && (!!this.chosen || NODES.some(n => n.id === t.ref && t.kind === 'node' && colossal(n)));
    if (loop)
      this.autopilot.copy(entry({ x: t.x, y, z: t.z }, from, this.shipVel, t.standoff, this.bodies) as THREE.Vector3);
    this.orbit = null;
    this.facing = loop ? null : new THREE.Vector3(t.x, this.chosen ? y : y + 14, t.z); // las estaciones se ven mejor apuntando a su mitad
    const color = new THREE.Color(t.color ?? '#fdda24');
    const marker = new THREE.Group();
    const mat = (o: number) =>
      new THREE.MeshBasicMaterial({
        color: color.clone().multiplyScalar(1.2),
        transparent: true,
        opacity: o,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.2, 90, 16, 1, true), mat(0.22));
    beam.position.y = 45;
    marker.add(beam);
    const r = Math.max(8, t.standoff * 0.9);
    for (const [k, o] of [
      [1, 0.7],
      [1.35, 0.35],
    ] as const) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * k - 0.5, r * k, 64), mat(o));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 1;
      marker.add(ring);
    }
    marker.position.set(t.x, y, t.z);
    this.root.add(marker);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([from.clone(), new THREE.Vector3(t.x, y + 4, t.z)]),
      new THREE.LineDashedMaterial({
        color: color.clone().multiplyScalar(1.1),
        dashSize: 6,
        gapSize: 5,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    line.computeLineDistances();
    line.frustumCulled = false;
    this.root.add(line);
    this.route = { target: t, marker, line, color, near: false, loop };
  }

  private clearRoute() {
    if (!this.route) return;
    for (const o of [this.route.marker, this.route.line]) {
      this.root.remove(o);
      o.traverse(x => {
        const m = x as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
    }
    this.route = null;
    this.ev.onRoute?.(null);
  }

  starName(s: Star): string {
    return s.kind === 'project' ? this.atlas!.projects[s.index].n : this.atlas!.partners[s.index].n;
  }

  /** vuela hacia un astro del atlas (desde el Observatorio o desde una ficha) */
  flyToStar(kind: Star['kind'], index: number) {
    const s = this.stars.find(x => x.kind === kind && x.index === index);
    if (s) {
      const t = this.targets().find(x => x.kind === kind && x.ref === index);
      if (t) this.navigate(t);
      return;
    }
    // el proyecto es un nodo curado del mapa
    const slug = kind === 'project' ? this.atlas?.projects[index]?.s : undefined;
    const n = slug ? NODES.find(x => nodeSlug(x.id) === slug) : undefined;
    if (n) this.flyTo(n);
  }

  private toGate(gate: Gate) {
    const { at, galaxy } = gate;
    this.navigate({
      kind: 'gate',
      ref: galaxy.id,
      label: tr('Portal'),
      sub: galaxy.name,
      tags: '',
      x: at.x,
      y: at.y,
      z: at.z,
      standoff: 30,
      color: galaxy.color,
    });
  }
  /** portal bajo el puntero, si no hay un planeta delante */
  private pickGate(star: Star | null): Gate | null {
    const ray = this.raycaster.ray,
      cam = this.space.camera.position,
      p = new THREE.Vector3();
    let best: Gate | null = null,
      bd = star ? Math.hypot(star.x - cam.x, star.y - cam.y, star.z - cam.z) : Infinity;
    for (const g of this.scenery.gates) {
      p.copy(g.at);
      p.y += 15;
      const d = p.distanceTo(cam);
      if (d < bd && d < 900 && ray.distanceToPoint(p) < 16) {
        best = g;
        bd = d;
      }
    }
    return best;
  }

  /** cruza el portal y sale por el de otra galaxia; al Núcleo, que no tiene, se llega frente al Observatorio */
  jump(id: string) {
    const to = GALAXIES.find(g => g.id === id),
      near = this.atGate;
    if (!to || !near || this.cinema) return;
    this.clearRoute();
    this.autopilot = null;
    this.facing = null;
    this.chosen = null;
    this.toObservatory = false;
    this.freeView = null;
    const exit = this.scenery.gates.find(g => g.galaxy === to),
      yaw = this.space.rig.yaw;
    const out: [THREE.Vector3, THREE.Vector3] = exit
      ? [
          exit.at.clone().add(new THREE.Vector3(0, 15, 0)),
          exit.at
            .clone()
            .addScaledVector(exit.into, 66)
            .add(new THREE.Vector3(0, 4, 0)),
        ]
      : [
          new THREE.Vector3(to.center[0] + Math.sin(yaw) * 150, to.y + 30, to.center[1] + Math.cos(yaw) * 150),
          new THREE.Vector3(to.center[0] + Math.sin(yaw) * 80, to.y + 4, to.center[1] + Math.cos(yaw) * 80),
        ];
    const land = () => {
      const [a, b] = out;
      this.hold = this.settle(b.y);
      this.ship.position.copy(a);
      this.ship.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      this.trail.reset(a);
      this.helm.head(this.ship.rotation.y);
      this.space.rig.lookAt(b.x, b.z, b.y - 4);
      // la cámara queda detrás de la nave, mirando hacia dentro de la galaxia
      this.space.rig.frame(this.ship.rotation.y + Math.PI, 0.64, 170, true);
    };
    if (calm()) {
      land();
      this.ship.position.copy(out[1]);
      this.trail.reset(out[1]);
      return;
    }
    const flash = document.createElement('i');
    flash.className = 'u-jump';
    flash.style.setProperty('--jump', to.color);
    this.host.append(flash);
    const drop = () => flash.remove();
    this.cleanup.push(drop);
    const from = this.ship.position.clone(),
      gate = near.at.clone().add(new THREE.Vector3(0, 15, 0));
    const face = Math.atan2(gate.x - from.x, gate.z - from.z);
    let there = false;
    this.hop = {
      t: 0,
      from,
      gate,
      to,
      alert: 0,
      update: dt => {
        const h = this.hop!;
        h.t += dt;
        if (h.t < HOP_IN) {
          const k = h.t / HOP_IN;
          this.ship.rotation.y +=
            Math.atan2(Math.sin(face - this.ship.rotation.y), Math.cos(face - this.ship.rotation.y)) *
            Math.min(1, dt * 9);
          this.ship.position.lerpVectors(from, gate, k * k * k);
          return;
        }
        if (!there) {
          there = true;
          land();
        }
        const k = Math.min(1, (h.t - HOP_IN) / HOP_OUT);
        this.ship.position.lerpVectors(out[0], out[1], 1 - (1 - k) ** 3);
        if (k >= 1) {
          this.hop = null;
          drop();
        }
      },
    };
    this.shipVel.set(0, 0, 0);
  }

  /** actualiza el aspecto de los nodos según lo descubierto, quién controla cada sector y el casco */
  refresh() {
    for (const v of this.nodes) {
      const n = v.node;
      const mat = v.core.material as THREE.MeshStandardMaterial;
      const found = this.world.discovered.includes(n.id);
      let tag = '';
      if (n.kind === 'frontier') {
        const s = this.world.sectors.find(x => x.id === n.sector)!;
        const c = new THREE.Color(s.owner === 'player' ? '#2ee6ff' : '#ff3d8b');
        mat.color.copy(c);
        mat.emissive.copy(c);
        tag = s.owner === 'player' ? ' ' + tr('· tuyo') : ' ' + tr('· rival');
      } else if (colossal(n)) tag = found ? ' ✓' : '';
      else if (n.quiz) {
        mat.emissiveIntensity = found ? 0.75 : 0.2;
        (v.ring.material as THREE.MeshBasicMaterial).opacity = found ? 0.9 : 0.25;
        tag = found ? ' ✓' : ' ?';
      }
      if (n.kind === 'atlas' && this.atlas) {
        const t = this.atlas.totals;
        v.label.innerHTML = `<b>${n.name}</b><span>${tr('{0} proyectos · {1} auditorías · {2} hackathons', t.projects, t.audits, t.hackathons)}</span>`;
      } else v.label.textContent = n.name + tag;
      v.label.classList.toggle('found', found);
    }
    const skin = this.world.skin ? itemDef(this.world.skin).color : null;
    this.pilot.wear(this.world.ship);
    this.cockpit.tint(factionOf(this.world.faction)?.color ?? '#5cc8ff');
    this.pilot.paint(factionOf(this.world.faction)?.color ?? null, skin ?? null);
    this.projects.forEach((st, i) => {
      if (this.party?.i === i) return;
      const owner = this.siege(st)!.owner;
      if (owner === this.shown[i]) return;
      this.shown[i] = owner;
      this.tintPlanet(i, factionOf(owner)?.color ?? null, true);
    });
  }

  /** salta directamente a un nodo (pruebas y atajos) */
  warpTo(id: string) {
    const n = NODES.find(x => x.id === id);
    if (!n) return;
    const [x, z] = nodeWorldPos(n);
    // junto a un mundo gigante, delante de él y mirándolo
    const big = colossal(n),
      yaw = this.space.rig.yaw,
      off = big ? reach(n) - 8 : 6;
    this.ship.position.set(
      x + (big ? Math.sin(yaw) * off : 0),
      this.settle(nodeY(n) + 4),
      z + (big ? Math.cos(yaw) * off : off),
    );
    if (big) {
      this.toObservatory = true;
      this.ship.rotation.y = yaw + Math.PI;
      this.helm.head(this.ship.rotation.y);
    }
    this.trail.reset(this.ship.position);
    this.autopilot = null;
    this.shipVel.set(0, 0, 0);
  }

  /** la cámara cae en picada sobre un nodo; termina cuando las nubes tapan la pantalla */
  dive(id: string): Promise<void> {
    const n = NODES.find(x => x.id === id);
    if (!n || calm()) return Promise.resolve();
    const [x, z] = nodeWorldPos(n),
      clouds = document.createElement('i');
    this.clearRoute();
    this.autopilot = null;
    this.facing = null;
    this.frozen = true;
    this.freeView = null;
    this.falling = [x, z, nodeY(n)];
    if (colossal(n)) this.space.rig.frame(this.space.rig.aim.yaw + 0.35, 0.12, COLOSSUS + 9);
    else this.space.rig.frame(this.space.rig.aim.yaw + 0.5, 1.1, 14);
    clouds.className = 'sf-dive';
    this.host.append(clouds);
    this.cleanup.push(() => clouds.remove());
    return new Promise(ok => setTimeout(ok, 760));
  }
  private falling: [number, number, number] | null = null;

  flyTo(n: WorldNode) {
    const t = this.targets().find(x => x.kind === 'node' && x.ref === n.id);
    if (t) this.navigate(t);
  }

  /** botones de la cámara: acercar, alejar o (0) volver a la vista con la que se empieza */
  view(f: number) {
    if (this.cinema) return;
    const rig = this.space.rig;
    if (this.piloting) {
      if (!f) this.helm.head(this.ship.rotation.y);
      else if (!this.helm.zoom(f)) this.helm.sit('map');
      return;
    }
    if (f && f < 1 && this.helm.seat === 'map' && !this.freeView && rig.aim.distance <= rig.minDist + 1) {
      this.helm.sit('chase');
      return;
    }
    if (f) rig.zoom(f);
    else rig.frame(rig.aim.yaw, 0.58, 170);
    if (this.freeView && !f) this.freeView = { pitch: 0.58, distance: 170 };
  }

  private bindInput() {
    const el = this.space.renderer.domElement;
    let down: { id: number; x: number; y: number; moved: boolean; button: number } | null = null;
    // dedos sobre el mapa: con dos se acerca o se aleja
    const fingers = new Map<number, { x: number; y: number }>();
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y) || 1;
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size > 1) {
        if (down) down.moved = true;
        return;
      }
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, button: e.button };
    };
    const onMove = (e: PointerEvent) => {
      if (!down) {
        if (e.target === el && !this.frozen && e.pointerType !== 'touch') this.hover(e);
        else this.hoverLabel.style.display = 'none';
        return;
      }
      const finger = fingers.get(e.pointerId);
      if (finger && fingers.size === 2) {
        const before = spread();
        finger.x = e.clientX;
        finger.y = e.clientY;
        if (!this.cinema) this.view(before / spread());
        return;
      }
      if (e.pointerId !== down.id) return;
      const dx = e.clientX - down.x,
        dy = e.clientY - down.y;
      // un dedo nunca se queda tan quieto como un ratón
      if (Math.abs(dx) + Math.abs(dy) > (e.pointerType === 'touch' ? 12 : 4)) down.moved = true;
      if (down.moved && !this.cinema) {
        if (this.piloting) this.helm.drag(dx, dy);
        else this.space.rig.rotate(-dx * 0.005, dy * 0.004);
        down.x = e.clientX;
        down.y = e.clientY;
      }
    };
    const onUp = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (e.pointerId !== down?.id) return;
      if (e.type === 'pointerup' && !down.moved && down.button === 0 && !this.frozen && !this.cinema) this.click(e);
      down = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (this.cinema) return;
      const f = wheelFactor(e);
      // con dos dedos en el trackpad se mira alrededor; el pellizco y la rueda de un ratón acercan
      if (this.piloting && !e.ctrlKey && byTouchpad(e)) {
        this.helm.drag(-e.deltaX * 0.7, -e.deltaY * 0.7);
        return;
      }
      if (this.piloting || (f < 1 && this.space.rig.aim.distance <= this.space.rig.minDist + 1)) this.view(f);
      else this.space.rig.wheel(e);
    };
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      // copiar con ⌘C no es bajar (y al soltarla no avisa); sobre un botón, el espacio es del botón
      if (e.type === 'keydown') {
        if (!e.metaKey && !e.ctrlKey && !(k === ' ' && tag === 'BUTTON')) this.keys.add(k);
      } else this.keys.delete(k);
      if (e.type !== 'keydown' || e.repeat || e.metaKey || e.ctrlKey || this.frozen) return;
      if (k === 'v') this.seat();
      if (k === 'f') this.toAimed();
    };
    // al cambiar de ventana no llega el aviso de soltar la tecla, y la nave seguiría sola
    const onBlur = () => this.keys.clear();
    window.addEventListener('blur', onBlur);
    this.cleanup.push(() => window.removeEventListener('blur', onBlur));
    const onCtx = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('contextmenu', onCtx);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    this.cleanup.push(() => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('contextmenu', onCtx);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    });
  }

  private setRay(e: PointerEvent) {
    const rect = this.space.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.space.camera);
  }

  /** astro bajo el puntero; el margen hace que los pequeños también se puedan pulsar */
  private pickStar(touch = false): Star | null {
    const ray = this.raycaster.ray,
      p = new THREE.Vector3(),
      cam = this.space.camera.position;
    let best: Star | null = null,
      bd = Infinity;
    for (const st of this.stars) {
      p.set(st.x, st.y, st.z);
      const d = p.distanceTo(cam);
      // con el dedo vale el más cercano al toque: donde hay muchos juntos, el de delante taparía a los demás
      if (touch) {
        const off = ray.distanceToPoint(p) / d;
        if (off < Math.max((st.size * 1.15) / d, 0.035) && off < bd) {
          best = st;
          bd = off;
        }
        continue;
      }
      if (d < bd && ray.distanceToPoint(p) < Math.max(st.size * 1.15, d * 0.011)) {
        best = st;
        bd = d;
      }
    }
    return best;
  }

  private hover(e: PointerEvent) {
    this.setRay(e);
    const star = this.pickStar(),
      gate = this.pickGate(star);
    if (gate) {
      const box = this.space.renderer.domElement.getBoundingClientRect();
      this.hoverLabel.textContent = tr('Portal: salta a otra galaxia');
      this.hoverLabel.style.borderColor = gate.galaxy.color;
      this.hoverLabel.style.display = '';
      this.hoverLabel.style.transform = `translate(${e.clientX - box.left + 14}px, ${e.clientY - box.top - 10}px)`;
      return;
    }
    if (!star) {
      this.hoverLabel.style.display = 'none';
      return;
    }
    const rect = this.space.renderer.domElement.getBoundingClientRect();
    const own = factionOf(this.siege(star)?.owner);
    this.hoverLabel.textContent =
      this.starName(star) + (star.kind === 'partner' ? ' ' + tr('· socio') : ` · ${own?.name ?? tr('libre')}`);
    this.hoverLabel.style.borderColor = own?.color ?? '';
    this.hoverLabel.style.display = '';
    this.hoverLabel.style.transform = `translate(${e.clientX - rect.left + 14}px, ${e.clientY - rect.top - 10}px)`;
  }

  private click(e: PointerEvent) {
    this.setRay(e);
    // de cada construcción vale cualquier parte; si hay un planeta delante de ella, gana el planeta
    const star = this.pickStar(e.pointerType === 'touch'),
      eye = this.space.camera.position,
      hits = this.nodes
        .map(x => ({ x, d: this.raycaster.intersectObject(x.obj)[0]?.distance ?? Infinity }))
        .filter(h => h.d < Infinity)
        .sort((a, b) => a.d - b.d);
    const v =
      hits[0] && !(star && Math.hypot(star.x - eye.x, star.y - eye.y, star.z - eye.z) < hits[0].d) ? hits[0].x : null;
    if (v) {
      this.flyTo(v.node);
      return;
    }
    const gate = this.pickGate(star);
    if (gate) {
      this.toGate(gate);
      return;
    }
    if (star) {
      this.helm.passed('aim');
      this.flyToStar(star.kind, star.index);
      return;
    }
    const p = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.alt), p)) {
      this.clearRoute();
      this.chosen = null;
      this.toObservatory = false;
      this.facing = null;
      this.autopilot = p;
    }
  }

  /** altura que piden una cinemática o la vista de mapa, donde no se maneja la subida */
  private hold = 4;
  private settle(y: number) {
    this.alt = y;
    return y;
  }
  /** la cámara va con la nave y el jugador la conduce */
  private get piloting() {
    return this.helm.seat !== 'map' && !this.cinema && !this.freeView && !this.falling;
  }
  /** quita la inclinación del vuelo: las cinemáticas cuentan con la nave derecha */
  private level() {
    this.ship.rotation.x = this.ship.rotation.z = 0;
    this.helm.bank = 0;
  }
  /** la nave está quieta y no hay ninguna animación importante en marcha */
  get resting() {
    return !this.autopilot && !this.party && !this.scouts && !this.cinema && this.shipVel.lengthSq() < 4;
  }

  update(dt: number) {
    this.t += dt;
    this.revolve(dt);
    const rig = this.space.rig;
    // empuje manual relativo a la cámara
    const f =
      (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) -
      (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
    const r =
      (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) -
      (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
    const want = new THREE.Vector3();
    const st = this.stick,
      held = this.frozen || !!this.takeoff || !!this.hop,
      thumb = !held && this.piloting && st.held,
      pushed = !held && (thumb || st.x || st.y),
      push = Math.hypot(st.x, st.y);
    // pilotando, el pulgar en la palanca es el acelerador; en línea recta va ganando velocidad
    this.boost = thumb
      ? Math.abs(st.x) < 0.5
        ? Math.min(BOOST, this.boost + dt * 0.3)
        : Math.max(1, this.boost - dt * 1.2)
      : pushed && push > 0.97
        ? Math.min(BOOST, this.boost + dt * 0.8)
        : 1;
    const cruise = SHIP_SPEED * this.pilot.speed;
    const helm = this.helm,
      fly = this.piloting && !held,
      gas = fly ? f + (thumb ? 1 : 0) : 0;
    if (thumb) helm.tilt(dt, st.y);
    if (this.cinema && !this.takeoff && (this.ship.rotation.x || this.ship.rotation.z)) this.level();
    const goal = this.facing?.clone().sub(this.ship.position),
      far = this.autopilot ? this.autopilot.distanceTo(this.ship.position) : 0;
    if (goal && far < 70) {
      // llegando: de frente al destino, aunque la nave se acomode de lado
      if (!this.autopilot && (r || pushed || helm.looking)) this.facing = null;
      if (fly)
        helm.steer(
          dt,
          THREE.MathUtils.clamp(r + (pushed ? st.x * 0.9 : 0), -1, 1),
          this.facing ? Math.atan2(goal.x, goal.z) : null,
          Math.atan2(goal.y, Math.hypot(goal.x, goal.z) || 1),
        );
    } else if (fly)
      helm.steer(
        dt,
        THREE.MathUtils.clamp(r + (pushed ? st.x * 0.9 : 0), -1, 1),
        this.autopilot && this.shipVel.lengthSq() > 9 ? Math.atan2(this.shipVel.x, this.shipVel.z) : null,
        this.autopilot
          ? Math.asin(THREE.MathUtils.clamp(this.shipVel.y / (this.shipVel.length() || 1), -0.9, 0.9)) *
              THREE.MathUtils.clamp(this.autopilot.distanceTo(this.ship.position) / 90 - 0.3, 0, 1)
          : 0,
      );
    // mientras la cámara pasa de ir con la nave a mirar el planeta, sigue detrás de ella
    else if ((this.orbit || this.closing) && helm.pose.k > 0) helm.steer(dt, 0, this.ship.rotation.y, 0);
    else if (this.takeoff) {
      helm.head(this.ship.rotation.y);
      helm.pitch = 0.02;
    } else helm.head(rig.yaw - Math.PI);
    const rise = !held ? (this.keys.has(' ') ? 1 : 0) - (this.keys.has('c') ? 1 : 0) : 0;
    if (fly && (f || r || pushed || rise)) {
      this.autopilot = null;
      this.facing = null;
      this.chosen = null;
      this.toObservatory = false;
      if (this.route) this.clearRoute();
      const turbo = this.keys.has('shift') ? TURBO : this.boost;
      nose(helm.yaw, helm.pitch, want).multiplyScalar(cruise * (gas > 0 ? gas * turbo : gas * 0.45));
      want.y += rise * cruise * 0.6;
    } else if (!held && (f || r || pushed || rise)) {
      this.autopilot = null;
      this.chosen = null;
      this.toObservatory = false;
      if (this.route) this.clearRoute();
      want
        .set(Math.cos(rig.yaw) * r - Math.sin(rig.yaw) * f, 0, -Math.sin(rig.yaw) * r - Math.cos(rig.yaw) * f)
        .normalize()
        .multiplyScalar(cruise);
      want.y = rise * cruise * 0.6;
      if (pushed) {
        want
          .set(
            Math.cos(rig.yaw) * st.x - Math.sin(rig.yaw) * st.y,
            0,
            -Math.sin(rig.yaw) * st.x - Math.cos(rig.yaw) * st.y,
          )
          .multiplyScalar(cruise * this.boost);
        // la cámara gira con la nave: se conduce con un solo dedo
        if (st.y > -0.35) rig.rotate(-st.x * dt * 1.1, 0);
      }
    } else if (this.autopilot) {
      const d = this.autopilot
        .clone()
        .sub(this.ship.position)
        .setY(this.autopilot.y - this.alt);
      const len = d.length();
      // llega cuando está ahí y casi parada: si no, se pasaría de largo
      const loop = this.route?.loop ? this.route.target : null;
      if (loop && len < Math.max(3, this.shipVel.length() * dt * 1.5)) {
        // entra en órbita con la velocidad que trae
        const p = this.ship.position;
        this.orbit = new Orbit({ x: p.x - loop.x, y: this.alt - (loop.y ?? 0), z: p.z - loop.z }, this.shipVel);
        this.shipVel.set(0, 0, 0);
        this.autopilot = null;
        this.clearRoute();
      } else if (len < 2 && this.shipVel.length() < 14) {
        this.autopilot = null;
        if (this.route) this.clearRoute();
      }
      // crucero: en viajes largos acelera hasta 8× y frena al acercarse. El rumbo rodea lo que haya en medio
      else {
        const go = Math.min(
          cruise * THREE.MathUtils.clamp(len / 240, 1, 8),
          Math.max(len * 2.2, loop ? loop.standoff * 0.5 : 0),
        );
        want
          .copy(
            around(
              this.ship.position,
              d.normalize(),
              Math.min(len, 90 + go * 1.4),
              this.solid,
              this.autopilot,
            ) as THREE.Vector3,
          )
          .multiplyScalar(go);
      }
    }
    const hand = fly && !this.autopilot;
    // junto a un mundo gigante, al soltar los mandos la nave no se clava: sigue con lo que trae y entra en órbita
    const drift = this.drifting(dt, hand && !f && !r && !pushed && !rise && !helm.looking);
    if (!this.cinema && !this.autopilot && want.lengthSq() < 1 && !this.orbit && !drift)
      want.add(yieldTo(this.ship.position, this.bodies) as THREE.Vector3);
    this.shipVel.lerp(want, 1 - Math.exp(-dt * (drift ? 0.9 : 4)));
    this.ship.position.addScaledVector(this.shipVel, dt);
    // contra una estación resbala por el borde: ni la atraviesa ni se queda clavada
    const at = this.ship.position,
      wall = hand ? shove(at.x, at.z, this.posts, 5, at.y) : null;
    if (wall) {
      at.x = wall.x;
      at.z = wall.z;
      const into = Math.min(0, this.shipVel.x * wall.nx + this.shipVel.z * wall.nz);
      this.shipVel.x -= wall.nx * into;
      this.shipVel.z -= wall.nz * into;
    }
    at.x = THREE.MathUtils.clamp(at.x, -WORLD_HALF, WORLD_HALF);
    at.z = THREE.MathUtils.clamp(at.z, -WORLD_HALF, WORLD_HALF);
    // se sube y se baja libremente; solo las cinemáticas ponen la altura
    const round = this.roundTrip(dt);
    if (this.cinema) this.alt += (this.hold - this.alt) * (1 - Math.exp(-dt * 2.2));
    else {
      at.y = this.alt = THREE.MathUtils.clamp(this.alt + this.shipVel.y * dt, FLOOR, CEILING);
      const n = bump(at, this.bodies, hand ? 5 : 4);
      if (n) {
        this.alt = at.y;
        const into = Math.min(0, this.shipVel.x * n.x + this.shipVel.y * n.y + this.shipVel.z * n.z);
        this.shipVel.x -= n.x * into;
        this.shipVel.y -= n.y * into;
        this.shipVel.z -= n.z * into;
      }
    }
    // parada, flota un poco; en marcha va firme
    if (!this.hop) at.y = this.alt + Math.sin(this.t * 1.8) * 0.6 * Math.max(0, 1 - this.shipVel.length() / 40);
    if (fly) {
      const at = this.ship.rotation,
        d = helm.yaw - Math.PI - at.y;
      // primero el rumbo, luego la subida y al final el alabeo (el despegue usa otro orden)
      at.set(
        at.x + (-THREE.MathUtils.clamp(helm.pitch + rise * 0.35, -1.45, 1.45) - at.x) * Math.min(1, dt * 6),
        at.y + Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 7),
        helm.bank * 0.55,
        'YXZ',
      );
    } else if (!this.cinema && !round && !this.closing && (this.ship.rotation.x || this.ship.rotation.z)) {
      const s = Math.exp(-dt * 5);
      this.ship.rotation.x *= s;
      this.ship.rotation.z *= s;
    }
    if (!fly && this.shipVel.lengthSq() > 4) {
      const yaw = Math.atan2(this.shipVel.x, this.shipVel.z);
      this.ship.rotation.y +=
        Math.atan2(Math.sin(yaw - this.ship.rotation.y), Math.cos(yaw - this.ship.rotation.y)) * Math.min(1, dt * 6);
    }
    // en órbita, el morro sigue la vuelta y la nave se ladea hacia el planeta
    if (round) {
      const at = this.ship.rotation,
        d = Math.atan2(round.x, round.z) - at.y,
        k = 1 - Math.exp(-dt * 5),
        lean = -this.orbit!.side * Math.min(0.5, 0.2 + this.orbit!.v / 90);
      at.set(
        at.x + (-Math.asin(round.y) - at.x) * k,
        at.y + Math.atan2(Math.sin(d), Math.cos(d)) * k,
        at.z + (lean - at.z) * (1 - Math.exp(-dt * 2)),
        'YXZ',
      );
    } else if (!fly && this.closing && this.shipVel.lengthSq() > 4) {
      const at = this.ship.rotation;
      at.x += (-Math.asin(this.shipVel.y / this.shipVel.length()) - at.x) * (1 - Math.exp(-dt * 5));
    }
    const film = this.cinema;
    if (fly) rig.frame(helm.yaw, rig.aim.pitch, rig.aim.distance);
    if (film) film.update(dt);
    const free = this.takeoff?.over;
    if (free) helm.board();
    else this.frameVisit();
    this.visitGate();
    this.shade(this.ship.position.x, this.ship.position.z, this.ship.position.y);
    helm.leave = this.orbit || this.closing ? 1.4 : 0.6;
    helm.update(
      dt,
      this.ship,
      this.piloting || !!this.takeoff?.riding,
      this.shipVel.length() / SHIP_SPEED,
      this.bodies,
      this.posts,
      !!this.current && this.covered && this.space.renderer.domElement.clientWidth > 760,
    );
    if (fly && !this.autopilot)
      helm.learn(
        dt,
        gas > 0.3,
        Math.abs(r) + (pushed ? Math.abs(st.x) : 0) > 0.4,
        this.keys.has('shift') || this.boost > 1.2,
        Math.abs(this.shipVel.y) > 45,
      );
    this.ship.scale.setScalar(
      helm.size *
        (1 +
          (this.chosen ? -0.3 : 0.2) *
            (this.settled += ((this.orbit ? 1 : 0) - this.settled) * (1 - Math.exp(-dt * 1.5)))),
    );
    // las cinemáticas ponen su propio plano; el del timón solo ocupa el sitio si está libre
    if ((!film || free) && (rig.pose === null || rig.pose === helm.pose)) rig.pose = helm.pose.k > 0 ? helm.pose : null;
    if (this.scouts) {
      this.scouts.update(dt);
      if (this.scouts.done) {
        this.scouts.dispose();
        this.scouts = null;
      }
    }
    if (this.route) {
      const { target, marker, line } = this.route;
      marker.rotation.y = this.t * 0.6;
      marker.children.forEach((c, i) => {
        if (i > 0) c.scale.setScalar(1 + Math.sin(this.t * 3 + i) * 0.04);
      });
      const pos = line.geometry.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(0, this.ship.position.x, this.ship.position.y, this.ship.position.z);
      pos.needsUpdate = true;
      line.computeLineDistances();
      const left = this.autopilot?.distanceTo(this.ship.position) ?? 0;
      const sp = Math.max(SHIP_SPEED, this.shipVel.length());
      this.ev.onRoute?.({ label: target.label, dist: left, eta: left / sp, color: target.color ?? '#fdda24' });
    }

    for (const d of this.discs) {
      d.focus += ((d.g === this.currentGalaxy ? 1 : 0) - d.focus) * Math.min(1, dt * 2);
      d.disc.setFocus(d.focus);
      d.disc.update(this.t);
    }
    for (const v of this.nodes) v.tick(this.t);
    for (const g of this.giants) g.look(this.space.camera.position, dt, this.helm.seat === 'map' && !this.freeView);
    this.scenery.update(dt, this.t);
    this.beacon?.update(this.t);
    this.field?.update(this.t, dt);
    if (this.research) {
      const g = this.research.ship.group;
      // de lejos es un punto: no hace falta animarla
      if (g.position.distanceTo(this.space.camera.position) < 700) {
        this.research.ship.tick(this.t);
        g.rotation.set(Math.sin(this.t * 0.31) * 0.05, 0.7 + this.t * 0.02, Math.sin(this.t * 0.23) * 0.06);
        g.position.y = this.projects[this.research.i].y + Math.sin(this.t * 0.5) * 0.8;
      }
    }
    this.celebrate(dt);
    this.fx.update(dt);
    const pace = this.takeoff
      ? this.takeoff.speed * SHIP_SPEED
      : this.hop
        ? SHIP_SPEED
        : this.orbit
          ? this.orbit.v
          : this.shipVel.length();
    this.pilot.tick(
      this.t,
      Math.max(this.orbit ? 0.3 : 0, Math.min(2, pace / SHIP_SPEED)),
      Math.max(film?.alert ?? 0, this.scouts?.alert ?? 0),
    );
    this.trail.update(dt, this.ship.localToWorld(this.tailWorld.copy(this.pilot.tail)), pace);
    // sensación de velocidad: el campo de visión se abre y los bordes se oscurecen al acelerar
    const k = THREE.MathUtils.smoothstep(pace / SHIP_SPEED, 0.45, 1);
    this.warp += (k - this.warp) * Math.min(1, dt * 3);
    const cam = this.space.camera;
    const rush = Math.min(1, Math.max(0, pace / SHIP_SPEED - 1) / 1.4),
      fov = (this.takeoff?.fov ?? 50) + helm.pose.k * 12 + this.warp * 8 + rush * helm.pose.k * 10;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    this.space.setWarp(this.warp);
    this.space.setBlur(calm() || TOUCH ? 0 : this.warp * helm.pose.k);
    // la bruma rodea a la cámara a cualquier altura: en capas dibujaría un horizonte. En el mapa alejado se retira, para verlo nítido
    if (this.space.mist.current === this.haze)
      this.space.mist.lift(cam.position.y + THREE.MathUtils.smoothstep(rig.distance, 900, 2400) * 2000);
    this.debris.update(
      this.t,
      this.ship.position,
      this.hop || (this.takeoff && !this.takeoff.riding) ? 0 : helm.pose.k,
    );
    if (this.takeoff) {
      if (!this.takeoff.over) {
        this.showCabin(dt);
        return;
      }
      this.takeoff = null;
      this.gate = 1;
    }
    this.gate = Math.max(0, this.gate - dt / 4);
    this.bay.update(this.t, 1, this.gate, 1);

    // nodo y galaxia donde está la nave
    let near: NodeView | null = null,
      best = Infinity;
    // en piloto automático hacia una estación o un mundo, las que quedan de paso no cuentan
    const bound = this.autopilot && this.route?.target.kind === 'node' ? this.route.target.ref : null;
    for (const v of this.nodes) {
      if (bound && v.node.id !== bound) continue;
      // las estaciones son altas: cuenta estar a su lado, no volando muy por encima
      const d = Math.hypot(
        v.pos.x - this.ship.position.x,
        Math.max(0, Math.abs(this.ship.position.y - v.pos.y - 4) - (colossal(v.node) ? COLOSSUS : 26)),
        v.pos.z - this.ship.position.z,
      );
      const edge = d - (colossal(v.node) ? COLOSSUS * 1.4 : 0); // de un mundo gigante cuenta su orilla, no su centro
      if (edge < best && d < reach(v.node)) {
        best = edge;
        near = v;
      }
    }
    const node = near?.node ?? null;
    if (node !== this.current) {
      this.current = node;
      this.ev.onNode(node);
    }
    // astro del atlas bajo la nave (los nodos curados tienen prioridad)
    let star: Star | null = null;
    // de paso no cuenta como visita: hay que frenar junto al planeta
    if (!node && (this.currentStar || this.shipVel.length() < 70)) {
      let bd = Infinity;
      for (const st of this.stars) {
        const d = Math.hypot(st.x - this.ship.position.x, st.y - this.ship.position.y, st.z - this.ship.position.z);
        // aparcada junto al que eligió, puede apartarse de un vecino que pasa sin dar la visita por terminada
        if (
          d < st.size * 1.5 + (st === this.chosen && st === this.currentStar && !this.autopilot ? 70 : 19) &&
          (d < bd || st === this.chosen)
        ) {
          bd = st === this.chosen ? 0 : d;
          star = st;
        }
      }
    }
    if (star !== this.currentStar) {
      this.currentStar = star;
      this.ev.onStar(star);
    }
    const gal =
      GALAXIES.find(
        g =>
          Math.hypot(
            g.center[0] - this.ship.position.x,
            g.y - this.ship.position.y,
            g.center[1] - this.ship.position.z,
          ) <
          g.radius * 1.15,
      ) ?? null;
    if (gal !== this.currentGalaxy) {
      this.currentGalaxy = gal;
      this.ev.onGalaxy(gal);
    }

    this.takeAim(dt);
    this.placeLabels(dt);
    this.showCabin(dt);
  }

  /** segundos sin tocar los mandos junto a un mundo gigante */
  private idle = 0;
  /** quien llega a un mundo gigante volando a mano también se queda dándole vueltas, en cuanto suelta los mandos */
  private drifting(dt: number, hands: boolean): boolean {
    const n = this.current;
    if (!hands || !n || !colossal(n) || this.toObservatory || this.frozen || this.party || this.scouts || calm()) {
      this.idle = 0;
      return false;
    }
    if ((this.idle += dt) > 0.7) {
      const [x, z] = nodeWorldPos(n),
        p = this.ship.position;
      this.toObservatory = true;
      this.orbit = new Orbit({ x: p.x - x, y: this.alt - nodeY(n), z: p.z - z }, this.shipVel);
      this.shipVel.set(0, 0, 0);
    }
    return true;
  }

  /** la vuelta que da la nave al planeta elegido */
  private orbit: Orbit | null = null;
  /** está por entrar en órbita: la cámara ya empieza a girar hacia el planeta */
  private get closing() {
    return !!this.route?.loop && !!this.autopilot && this.autopilot.distanceTo(this.ship.position) < 90;
  }
  /** 0..1: cuánto lleva asentada en ella; la nave se ve más pequeña junto a un planeta y algo mayor junto a un mundo gigante */
  private settled = 0;
  /** alrededor de qué se da la vuelta: el planeta elegido o el mundo gigante al que se llegó */
  private hub(): { x: number; y: number; z: number; r: number } | null {
    const s = this.chosen,
      n = this.current;
    if (s) return s === this.currentStar ? { x: s.x, y: s.y, z: s.z, r: s.size * 1.5 + 15 } : null;
    if (!this.toObservatory || !n || !colossal(n)) return null;
    const [x, z] = nodeWorldPos(n);
    return { x, y: nodeY(n), z, r: reach(n) - 6 };
  }
  /** junto a su destino, la nave le da vueltas sin haberse detenido; devuelve hacia dónde apunta, o null si no está en órbita */
  private roundTrip(dt: number): THREE.Vector3 | null {
    if (this.autopilot || !(this.chosen || this.toObservatory) || calm()) {
      this.orbit = null;
      return null;
    }
    const c = this.hub();
    if (!c || !(this.orbit || this.freeView) || this.cinema || this.frozen || this.falling || this.party || this.hop)
      return null;
    const p = this.ship.position,
      rel = { x: p.x - c.x, y: this.alt - c.y, z: p.z - c.z },
      was = Math.atan2(rel.x, rel.z);
    const nose = (this.orbit ??= new Orbit(rel, { x: 0, y: 0, z: 0 })).step(rel, c.r, Math.min(dt, 0.1));
    p.x = c.x + rel.x;
    p.z = c.z + rel.z;
    this.alt = c.y + rel.y;
    // la cámara acompaña la vuelta: la nave siempre queda a la vista, por delante del planeta
    if (this.freeView) {
      const step = Math.atan2(rel.x, rel.z) - was;
      this.space.rig.rotate(Math.atan2(Math.sin(step), Math.cos(step)), 0);
    }
    return new THREE.Vector3(nose.x, nose.y, nose.z);
  }

  /** dentro de la cabina se ve la cabina, no el casco de la nave por dentro */
  private showCabin(dt: number) {
    const inside = this.takeoff ? this.takeoff.inside : this.helm.inside && !this.cinema && !this.hop && !this.party,
      at = this.ship.position;
    this.ship.visible = !inside;
    // los letreros no se escriben encima del tablero
    this.labels.style.clipPath = inside ? 'inset(0 0 29% 0)' : '';
    this.cockpit.update(dt, this.space.camera, inside, this.space.scene.environment, () => {
      const t = this.aimed ?? this.currentStar,
        goal = this.route?.target;
      return {
        speed: this.shipVel.length(),
        alt: at.y,
        yaw: this.helm.yaw,
        at,
        near: this.solid,
        goal: goal ?? t,
        name: goal?.label ?? (t ? this.starName(t) : ''),
        dist: goal || t ? Math.hypot((goal ?? t!).x - at.x, (goal ?? t!).z - at.z) : 0,
      };
    });
  }

  /** la mira: qué planeta hay delante, a qué distancia y de quién es */
  private aiming = 0;
  private takeAim(dt: number) {
    const cam = this.space.camera,
      el = this.space.renderer.domElement;
    const hit = this.piloting
        ? ahead(cam.position, nose(this.helm.yaw, this.helm.pitch), this.stars, undefined, this.aimed)
        : null,
      s = hit && hit.body !== this.currentStar ? hit.body : null;
    // los planetas se mueven: sin una pausa, la mira saltaría de uno a otro
    this.aiming = s === this.aimed ? 0 : this.aiming + dt;
    if (!this.piloting || this.aimed === this.currentStar || this.aiming >= AIM_HOLD) {
      this.aimed = s;
      this.aiming = 0;
    }
    if (!this.aimed) {
      this.helm.aim(cam, null, '', '', '', 0, 0);
      return;
    }
    const own = factionOf(this.siege(this.aimed)?.owner);
    this.helm.aim(
      cam,
      this.aimed,
      this.starName(this.aimed),
      `${Math.round(cam.position.distanceTo(new THREE.Vector3(this.aimed.x, this.aimed.y, this.aimed.z)) / 5) * 5} · ${this.aimed.kind === 'partner' ? tr('socio') : (own?.name ?? tr('libre'))}`,
      own?.color ?? '#cfe0ff',
      el.clientWidth,
      el.clientHeight,
    );
  }

  /** avisa al llegar a un portal: por rumbo propio o al meterse en él; de paso hacia otro sitio, no */
  private visitGate() {
    if (this.hop) return;
    const { x, y, z } = this.ship.position,
      far = (g: Gate) => Math.hypot(g.at.x - x, Math.max(0, Math.abs(y - g.at.y - 12) - 14), g.at.z - z);
    if (this.atGate) {
      if (far(this.atGate) > 48) this.atGate = null;
      return;
    }
    if (this.autopilot || this.takeoff) return;
    const g = this.scenery.gates.find(q => far(q) < (this.shipVel.length() < 40 ? 34 : 12));
    if (g) {
      this.atGate = g;
      this.ev.onGate?.(g.galaxy);
    }
  }

  /** solo con el astro que elegiste (clic, buscador u objetivo), nunca al pasar cerca: al parar, la cámara baja y se acerca; al salir vuelve al encuadre que tenías */
  private frameVisit() {
    if (this.falling) {
      this.space.rig.lookAt(...this.falling);
      return;
    }
    const rig = this.space.rig,
      seen =
        this.toObservatory && this.current && (this.current.kind === 'atlas' || colossal(this.current))
          ? this.current
          : null,
      dish = seen?.kind === 'atlas';
    // de un mundo gigante caben el planeta y la estructura que lleva encima
    const [sx, sz] = seen ? nodeWorldPos(seen) : [0, 0],
      st = seen
        ? { x: sx, y: dish ? 0 : nodeY(seen) + 11, z: sz, size: dish ? 56 : 45 }
        : this.closing || this.currentStar === this.chosen
          ? this.chosen
          : null,
      still = this.closing || (this.shipVel.length() < 40 && !this.autopilot),
      el = this.space.renderer.domElement;
    if (st && still) {
      const tall = el.clientWidth < el.clientHeight,
        giant = !!seen && !dish,
        // a un mundo gigante la cámara se arrima más: así ningún otro se cruza mientras le da la vuelta
        distance = giant ? (tall ? 222 : 212) : st.size * (tall ? 6.4 : 5.8) + (tall ? 44 : 38);
      if (!this.freeView) {
        this.freeView = { pitch: rig.aim.pitch, distance: Math.min(900, rig.aim.distance) };
        // desde detrás de la nave y un poco de lado: caben ella y el planeta
        const by = this.autopilot ?? this.ship.position,
          bx = by.x - st.x,
          bz = by.z - st.z,
          turns = this.orbit?.side ?? (this.shipVel.x * bz - this.shipVel.z * bx < 0 ? -1 : 1);
        const side = Math.atan2(bx, bz) - (tall ? (giant ? 0.2 : 0.4) : 0.75) * turns,
          at = new THREE.Vector3(st.x, st.y, st.z);
        const behind = dish
            ? side
            : clearYaw(
                side,
                0.4,
                distance,
                at,
                this.giants.map(g => g.obj.position).filter(o => o.distanceTo(at) > COLOSSUS),
              ),
          turn = behind - rig.aim.yaw;
        rig.frame(rig.aim.yaw + (dish ? 0 : Math.atan2(Math.sin(turn), Math.cos(turn))), giant ? 0.26 : 0.4, distance);
      }
      // la ficha sube desde abajo: el planeta se centra en lo que queda libre por encima
      const wide = el.clientWidth > 760,
        back = wide ? 0 : rig.aim.distance * (this.covered ? 0.3 : 0.04),
        low = wide ? rig.aim.distance * (this.covered ? 0.18 : 0.05) : 0;
      rig.lookAt(st.x + Math.sin(rig.yaw) * back, st.z + Math.cos(rig.yaw) * back, st.y - low);
      return;
    }
    if (this.freeView && !(st && this.shipVel.length() < 60)) {
      rig.frame(rig.aim.yaw, this.freeView.pitch, this.freeView.distance);
      this.freeView = null;
    }
    // de cerca se sigue a la nave; al alejarse, el centro pasa a ser el de todo el espacio
    const near = 1 - THREE.MathUtils.smoothstep(rig.aim.distance, 1200, 3600);
    rig.lookAt(this.ship.position.x * near, this.ship.position.z * near, (this.alt - 4) * near);
  }

  private tags = new Tags();
  /** qué letrero lleva cada astro cercano: es suyo hasta que termina de irse */
  private named = new Map<Star, HTMLDivElement>();
  private placeLabels(dt: number) {
    const cam = this.space.camera,
      tags = this.tags,
      w = this.space.renderer.domElement.clientWidth,
      h = this.space.renderer.domElement.clientHeight,
      p = new THREE.Vector3();
    // el puesto en la fila no depende de la distancia: si dependiera, dos letreros se turnarían al cruzarse
    const put = (
      el: HTMLDivElement,
      pos: THREE.Vector3,
      yOff: number,
      maxDist: number,
      rank: number,
      rise = true,
      top = 0,
    ) => {
      p.copy(pos);
      p.y += yOff;
      const dist = p.distanceTo(cam.position),
        more = tags.shown(el) ? 1.06 : 1;
      p.project(cam);
      if (p.z >= 1 || dist > maxDist * more || Math.abs(p.x) > 1.08 * more || Math.abs(p.y) > (top ? 2.2 : 1.08) * more)
        return;
      const x = (p.x * 0.5 + 0.5) * w,
        y = (-p.y * 0.5 + 0.5) * h;
      // ninguno se escribe encima de la barra de arriba ni, en el teléfono, de la misión que va debajo
      if (!top && y < (w > 760 ? 62 : 144) + (tags.shown(el) ? 26 : 34)) return;
      tags.want(el, top ? THREE.MathUtils.clamp(x, 135, w - 135) : x, Math.max(top, y), rank, rise);
    };
    const map = this.helm.seat === 'map';
    if (!this.freeView)
      this.nodes.forEach((v, i) => {
        const service = v.node.kind !== 'info',
          row = i / 1000;
        v.label.classList.toggle('here', v.node === this.current);
        if (colossal(v.node)) {
          const far = map && cam.position.distanceTo(v.pos) > (tags.shown(v.label) ? 1760 : 1700);
          if (!far && !this.marks?.list.some(m => m.node === v.node)) put(v.label, v.pos, CROWN + 22, 2200, 2 + row);
        } else if (v.node.kind === 'atlas') put(v.label, v.pos, 74, 2600, 0, true, w > 760 ? 192 : 250);
        else put(v.label, v.pos, service ? 20 : 12, service ? 700 : 260, 5 + row, false);
      });
    if (cam.position.distanceTo(this.ship.position) > (tags.shown(this.here) ? 680 : 700))
      put(this.here, this.ship.position, 0, 12000, -1);
    if (!this.freeView) {
      this.galaxyLabels.forEach(({ g, el }, i) => {
        el.classList.toggle('go', map);
        // en el mapa se pulsan y tienen que estar todos; volando son un adorno y ceden el sitio
        if (g !== this.currentGalaxy)
          put(el, new THREE.Vector3(g.center[0], g.y + 40, g.center[1]), 0, 12000, 6 + i / 100, map);
      });
      this.gateLabels.forEach(({ gate, el }, i) => put(el, gate.at, 36, 520, 4 + i / 100));
    }
    (this.marks?.list ?? []).forEach(({ star, top, el, mat }, i) => {
      const at = new THREE.Vector3(star.x, star.y, star.z),
        next = el.classList.contains('next');
      mat.opacity = 0.4 * THREE.MathUtils.clamp((cam.position.distanceTo(at) - 50) / 150, 0, 1); // de cerca estorbaría
      if (!this.freeView) put(el, at, top + (top === CROWN ? 22 : 5), next ? 12000 : 1400, next ? 1 : 3 + i / 100);
    });
    this.nameStars(put);
    tags.settle(dt);
    for (const [st, el] of this.named) if (tags.gone(el)) this.named.delete(st);
  }

  /** nombres de los astros más cercanos a la nave; los que ya se ven tienen ventaja sobre los que llegan */
  private nameStars(
    put: (el: HTMLDivElement, pos: THREE.Vector3, yOff: number, max: number, rank: number, rise: boolean) => void,
  ) {
    const { x: sx, y: sy, z: sz } = this.ship.position,
      wide = this.space.camera.position.distanceTo(this.ship.position) > 1500,
      reach = this.freeView ? 80 : wide ? 0 : 260,
      on = (st: Star) => {
        const el = this.named.get(st);
        return !!el && this.tags.shown(el);
      };
    const near = this.stars
      .map(st => ({ st, d: Math.hypot(st.x - sx, st.y - sy, st.z - sz) - (on(st) ? 25 : 0) }))
      .filter(
        ({ st, d }) =>
          d < reach &&
          st !== this.aimed && // ya lo dice la mira
          (this.freeView || !this.marks?.list.some(m => m.star === st)), // ya lleva el letrero de su misión
      )
      .sort((a, b) => a.d - b.d)
      .slice(0, NEAR_LABELS);
    const at = new THREE.Vector3();
    for (const { st, d } of near) {
      let el = this.named.get(st);
      if (!el) {
        const used = new Set(this.named.values());
        el = this.nearLabels.find(e => !used.has(e));
        if (!el) continue; // todos ocupados: en cuanto uno termine de irse
        this.named.set(st, el);
        el.textContent = this.starName(st);
      }
      el.style.borderColor = factionOf(this.siege(st)?.owner)?.color ?? '';
      el.classList.toggle('here', st === this.currentStar);
      put(el, at.set(st.x, st.y, st.z), st.size + 5, Infinity, 10 + d / 1000, false);
    }
  }

  dispose() {
    this.strike?.dispose();
    this.takeoff?.dispose();
    this.scouts?.dispose();
    this.clearRoute();
    this.helm.dispose();
    this.space.rig.pose = null;
    this.space.mist.drop(this.haze);
    this.cleanup.forEach(f => f());
    this.space.scene.remove(this.root);
    this.root.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach(x => x.dispose());
      else mat?.dispose();
    });
    this.labels.remove();
    this.space.rig.bound = this.prevBound;
    this.space.camera.fov = 50;
    this.space.camera.updateProjectionMatrix();
    this.space.camera.remove(this.cockpit.group);
    this.space.scene.remove(this.space.camera);
    this.space.setWarp(0);
    this.space.setBlur(0);
    const b = this.before,
      rig = this.space.rig;
    rig.lookAt(rig.aim.x, rig.aim.z); // las demás pantallas miran al plano
    this.space.scene.environmentIntensity = b.env;
    this.space.scene.fog = b.fog;
    this.space.bloom.strength = b.bloom;
    this.space.setLightBloom(false);
    rig.minDist = b.minDist;
    rig.maxDist = b.maxDist;
    rig.minPitch = b.minPitch;
    rig.glide = 10;
    this.space.camera.far = b.far;
    this.space.camera.updateProjectionMatrix();
    if (rig.aim.pitch < b.minPitch) rig.frame(rig.aim.yaw, b.minPitch, rig.aim.distance);
  }
}

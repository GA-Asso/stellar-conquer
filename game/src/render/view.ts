// Vista del juego: mantiene un objeto 3D por entidad de la simulación y lo interpola entre ticks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BEACON_LEDGERS_TO_WIN, LEDGER_TICKS, MODULES, PLANET, UNITS } from '../sim/defs';
import { hexToWorld } from '../sim/hex';
import { coreOf, dist, hiddenFrom, marketAccess } from '../sim/sim';
import type {
  Asteroid,
  AsteroidKind,
  Entity,
  Era,
  Hex,
  Module,
  ModuleType,
  Side,
  SimState,
  Unit,
  Vec,
} from '../sim/types';
import { Fx } from './fx';
import { iconSprite, MODULE_ROLE, ROLE_INFO } from './icons';
import { pose } from './army';
import { buildAsteroid } from './rocks';
import { SUN, WarPlanet } from './worlds';
import { castAll, softSun } from './matter';
import type { MistLook } from './mist';
import { buildConnector, buildModule, buildUnit, mats, SIDE_COLORS, unitShadow, type Spin } from './models';
import type { SpaceScene } from './scene';
import { Scenery } from './scenery';
import { BlackHoles } from './blackhole';
import { Wormholes } from './wormhole';
import { Nebulae } from './nebula';
import { CometView } from './comet';
import { MarketView } from './market';
import { raise, WONDER_TOP } from './wonders';

const CARGO_COLORS: Record<AsteroidKind, THREE.Color> = {
  lumen: new THREE.Color(2.2, 1.8, 0.3),
  metal: new THREE.Color(1.1, 0.6, 0.35),
  energy: new THREE.Color(1.4, 1.1, 3),
};

interface View {
  root: THREE.Group;
  model: THREE.Group;
  spins: Spin[];
  tick?: (t: number) => void;
  engines?: THREE.Object3D[];
  cage?: THREE.Mesh;
  /** era con la que está vestido el edificio */
  era?: Era;
  /** la Maravilla ya se enseña entera */
  raised?: boolean;
  planet?: WarPlanet;
  startAmount?: number;
  phase: number;
  smooth?: { x: number; z: number };
  /** altura extra para pasar por encima de un asteroide (solo visual) */
  lift?: number;
  /** 0 quieto, 1 en marcha: mueve brazos y piernas de los robots */
  moving?: number;
}

export function altitude(e: Entity, t = 0, phase = 0): number {
  if (e.kind === 'unit') {
    const cls = UNITS[e.type].cls;
    const bob = Math.sin(t * 1.6 + phase) * (cls === 'robot' ? 0.45 : 0.6);
    if (cls === 'worker') return 5 + bob;
    if (cls === 'robot') return 7 + bob;
    return (e.type === 'dreadnought' ? 13 : e.type === 'frigate' ? 10 : 8) + bob;
  }
  if (e.kind === 'asteroid') return 2;
  if (e.kind === 'planet') return 0;
  return 0;
}

/** campo de visión de la partida (el Universo usa 50°) */
const GAME_FOV = 32;

export class GameView {
  readonly fx: Fx;
  private scenery: Scenery;
  private holes: BlackHoles | null = null;
  private worms: Wormholes | null = null;
  private nebulae: Nebulae | null = null;
  private comet: CometView | null = null;
  private market: MarketView | null = null;
  private views = new Map<number, View>();
  private connectors = new Map<number, THREE.Group>();
  /** reforma en marcha: hasta dónde llegó la onda que sale del Núcleo de cada lado */
  private reform: [number, number] = [Infinity, Infinity];
  private prev = new Map<number, Vec>();
  private rings = new Map<number, THREE.Mesh>();
  private ringGeo = new THREE.RingGeometry(1, 1.12, 48);
  /** los edificios son grandes: el mismo aro se vería como un disco */
  private wideRingGeo = new THREE.RingGeometry(1, 1.025, 96);
  private haze: MistLook;
  private env: number;
  private sunWas: { power: number; color: THREE.Color; at: THREE.Vector3 };
  /** lleva la sombra a donde mira la cámara */
  private shade: (x: number, z: number) => void;
  private ghost: { type: ModuleType; obj: THREE.Group } | null = null;
  private ghostOk = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.4, 2, 0.8),
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  private ghostBad = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2, 0.3, 0.4),
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  private ports: THREE.InstancedMesh;
  private time = 0;
  /** era del jugador: con ella se dibuja el plano de lo que va a construir */
  private era: Era = 1;

  constructor(
    private space: SpaceScene,
    private local: Side,
  ) {
    // campo de visión cerrado (casi ortográfico, como un RTS clásico): las unidades no cambian tanto de tamaño
    // entre el centro y el borde de la pantalla ni al inclinar la cámara
    space.rig.setFov(GAME_FOV);
    // más reflejos: los cascos de metal se ven apagados con la luz del menú
    this.env = space.scene.environmentIntensity;
    space.scene.environmentIntensity = 0.42;
    space.renderer.shadowMap.enabled = true;
    space.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sunWas = { power: space.sun.intensity, color: space.sun.color.clone(), at: space.sun.position.clone() };
    space.sun.intensity = 3.9;
    space.sun.color.set('#ffcf96');
    this.shade = softSun(space.sun, SUN, 130);
    space.scene.add(space.sun.target);
    this.fx = new Fx(space.scene, space.mist);
    // una capa fina sobre el plano de juego: da profundidad sin tapar unidades
    this.haze = space.mist.set({
      air: new THREE.Color(0.05, 0.07, 0.2),
      light: new THREE.Color(0.5, 0.42, 0.85),
      density: 0.008,
      base: -3,
      fall: 7,
      bottom: -16,
      top: 14,
      reach: 1500,
      scale: 95,
      sun: space.sun,
      glow: { color: new THREE.Color('#ff8c3c'), far: 1600, rays: 0.24, wash: 0.8 },
    });
    this.scenery = new Scenery(space.scene, space.renderer);
    const hexRing = new THREE.RingGeometry(10.2, 11.6, 6).rotateX(-Math.PI / 2).rotateY(Math.PI / 6);
    this.ports = new THREE.InstancedMesh(
      hexRing,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.5, 2.2, 1.2),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      128,
    );
    this.ports.count = 0;
    space.scene.add(this.ports);
  }

  /** si la partida se ganó con la Maravilla, la cámara va a ella y estalla su luz; false si se ganó de otro modo */
  crown(s: SimState): boolean {
    const w = [...s.entities.values()].find(
      (e): e is Module => e.kind === 'module' && e.type === 'beacon' && e.side === s.winner,
    );
    if (!w || s.players[w.side].beaconLedgers < BEACON_LEDGERS_TO_WIN) return false;
    const rig = this.space.rig;
    rig.glide = 2.2;
    rig.lookAt(w.pos.x, w.pos.z);
    rig.frame(rig.yaw + 0.7, 0.42, rig.minDist * 3.6);
    for (let i = 0; i < 5; i++)
      setTimeout(
        () => {
          this.fx.pulse(w.pos, w.side, 120 + i * 60);
          rig.shake(0.16);
        },
        700 + i * 480,
      );
    return true;
  }

  // guarda las posiciones antes de avanzar la simulación, para interpolar
  snapshot(s: SimState) {
    this.prev.clear();
    for (const e of s.entities.values()) if (e.kind === 'unit') this.prev.set(e.id, { ...e.pos });
  }

  renderPos(e: Entity, alpha: number): Vec {
    const p = this.prev.get(e.id);
    if (!p || e.kind !== 'unit') return e.pos;
    return { x: p.x + (e.pos.x - p.x) * alpha, z: p.z + (e.pos.z - p.z) * alpha };
  }

  worldPoint(e: Entity, alpha = 1): THREE.Vector3 {
    const p = this.renderPos(e, alpha);
    const v = this.views.get(e.id);
    return new THREE.Vector3(p.x, altitude(e, this.time, v?.phase ?? 0), p.z);
  }

  handleEvents(s: SimState) {
    for (const ev of s.events) {
      switch (ev.kind) {
        case 'shot':
          if (ev.weapon === 'plasma') this.fx.plasma(ev.from, ev.to, ev.side, 9, 4);
          else if (ev.weapon === 'laser') this.fx.laser(ev.from, ev.to, ev.side, 7, 4);
          else this.fx.laser(ev.from, ev.to, ev.side, 3, 3);
          break;
        case 'death':
          this.fx.explosion(ev.pos, ev.size, ev.side, ev.size > 5 ? 5 : 6);
          break;
        case 'built': {
          const m = s.entities.get(ev.id);
          if (m) this.fx.pulse(m.pos, ev.side, 22);
          break;
        }
        case 'ledger': {
          this.scenery.onLedger();
          for (const side of [0, 1] as Side[]) {
            const core = coreOf(s, side);
            if (!core) continue;
            this.fx.pulse(core.pos, side, 70);
            for (const e of s.entities.values())
              if (e.kind === 'module' && e.type === 'beacon' && e.side === side && e.built >= 1)
                this.fx.pulse(e.pos, side, 45 + s.players[side].beaconLedgers * 2);
            for (const e of s.entities.values()) {
              if (e.kind === 'planet' && e.owner === side) this.fx.payment(e.pos, core.pos, side);
            }
          }
          break;
        }
        case 'anomaly':
          this.fx.pulse(ev.pos, -1, 60);
          this.fx.pulse(ev.pos, -1, 30);
          break;
        case 'warp': {
          // destello en la boca de entrada y en la de salida
          this.fx.pulse(ev.from, ev.side, 16);
          this.fx.pulse(ev.to, ev.side, 16);
          break;
        }
        case 'planetDestroyed': {
          this.fx.planetBurst(ev.pos, ev.radius, PLANET.blast.reach + ev.radius);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            this.fx.explosion(
              { x: ev.pos.x + Math.cos(a) * ev.radius * 0.6, z: ev.pos.z + Math.sin(a) * ev.radius * 0.6 },
              9,
              -1,
              6,
            );
          }
          // tiembla más cuanto más cerca está la cámara
          const d = Math.hypot(this.space.rig.target.x - ev.pos.x, this.space.rig.target.z - ev.pos.z);
          this.space.rig.shake(Math.max(0.35, 1.1 - d / 400));
          break;
        }
        case 'captured': {
          const p = s.entities.get(ev.planet);
          if (p) this.fx.pulse(p.pos, ev.side, 50);
          break;
        }
        case 'era': {
          const core = coreOf(s, ev.side);
          this.reform[ev.side] = 0;
          if (core) {
            this.fx.pulse(core.pos, ev.side, 200);
            this.fx.pulse(core.pos, ev.side, 130);
          }
          break;
        }
        default:
          break;
      }
    }
  }

  /** cambia un edificio por su versión de la era, con un destello */
  private rebuild(v: View, e: Module, era: Era) {
    const b = buildModule(e.type, e.side, era);
    v.root.remove(v.model);
    v.root.add(b.group);
    castAll(b.group);
    v.model = b.group;
    v.spins = b.spins;
    v.tick = b.tick;
    v.era = era;
    this.fx.pulse(e.pos, e.side, MODULES[e.type].radius * 2.6);
    const c = this.connectors.get(e.id);
    if (c) {
      this.space.scene.remove(c);
      this.connectors.delete(e.id);
    }
  }

  private create(e: Entity, era: Era): View {
    let v: View;
    if (e.kind === 'unit') {
      const b = buildUnit(e.type, e.side);
      const root = new THREE.Group();
      root.add(b.group);
      // todas vuelan: una sombra de color marca su sitio en el plano
      root.add(unitShadow(e.side, UNITS[e.type].radius));
      v = { root, model: b.group, spins: b.spins, engines: b.engines, phase: (e.id * 1.7) % 6.28 };
    } else if (e.kind === 'module') {
      const b = buildModule(e.type, e.side, era);
      const root = new THREE.Group();
      root.add(b.group);
      const r = MODULES[e.type].radius;
      const cage = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, 14, e.type === 'core' ? 24 : 6, 4, true)
          .rotateY(Math.PI / 6)
          .translate(0, 7, 0)
          .scale(1, e.type === 'beacon' ? 3.4 : 1, 1),
        new THREE.MeshBasicMaterial({
          color: SIDE_COLORS[e.side].clone().multiplyScalar(1.8),
          wireframe: true,
          transparent: true,
          opacity: 0.6,
        }),
      );
      root.add(cage);
      // ícono flotante para reconocer cada módulo de un vistazo
      const roleColor = ROLE_INFO[MODULE_ROLE[e.type]].color;
      if (e.type !== 'core') root.add(rolePad(r, roleColor));
      const icon = iconSprite(e.type, '#' + SIDE_COLORS[e.side].getHexString(), roleColor);
      icon.position.y = e.type === 'beacon' ? WONDER_TOP + 6 : e.type === 'core' ? 50 : 20;
      // tamaño fijo en pantalla, compensado por el campo de visión cerrado de la partida
      icon.scale.setScalar((e.type === 'core' ? 0.06 : 0.034) * (GAME_FOV / 50));
      root.add(icon);
      v = { root, model: b.group, spins: b.spins, tick: b.tick, cage, era, phase: 0 };
    } else if (e.kind === 'asteroid') {
      const g = buildAsteroid(e.res, e.radius, e.id);
      const root = new THREE.Group();
      root.add(g);
      v = { root, model: g, spins: [], startAmount: e.amount, phase: (e.id * 0.37) % 6.28 };
    } else {
      // cada planeta tiene su mundo según su puesto en el mapa, no según su nombre (que cambia con el idioma)
      const planet = new WarPlanet(e.slot, e.radius);
      const root = new THREE.Group();
      root.add(planet.group);
      v = { root, model: planet.group, spins: [], planet, phase: 0 };
    }
    v.root.userData.entityId = e.id;
    castAll(v.root);
    this.space.scene.add(v.root);
    this.views.set(e.id, v);
    return v;
  }

  sync(s: SimState, alpha: number, dt: number, selected: Set<number>) {
    this.shade(this.space.rig.target.x, this.space.rig.target.z);
    this.time += dt;
    const t = this.time;
    this.era = s.players[this.local].era;
    this.scenery.update(t, dt);
    this.holes ??= new BlackHoles(this.space.scene, s.holes);
    this.holes.update(t, this.space.camera);
    this.worms ??= new Wormholes(this.space.scene, s.wormholes);
    this.worms.update(t, dt);
    this.nebulae ??= new Nebulae(this.space.scene, s.nebulae);
    this.nebulae.update(t);
    this.comet ??= new CometView(this.space.scene);
    this.comet.update(s, alpha, dt);
    this.market ??= new MarketView(this.space.scene);
    this.market.update(t, dt, this.space.camera, marketAccess(s, this.local));
    const rocks: Asteroid[] = [];
    for (const e of s.entities.values()) if (e.kind === 'asteroid') rocks.push(e);
    const alive = new Set<number>();
    const hearts = ([0, 1] as Side[]).map(side => coreOf(s, side)?.pos);
    for (const side of [0, 1] as Side[]) this.reform[side] += dt * 60;
    // al alejar la cámara las unidades crecen un poco para seguir leyéndose (hasta +80 %)
    const boost = 1 + THREE.MathUtils.clamp((this.space.rig.framing - 200) / 450, 0, 0.8);
    for (const e of s.entities.values()) {
      alive.add(e.id);
      const v = this.views.get(e.id) ?? this.create(e, e.kind === 'module' ? s.players[e.side].era : 2);
      // rivales escondidos en una nebulosa: no se dibujan hasta que alguien tuyo se acerque
      if (e.kind === 'unit') {
        v.root.visible = !hiddenFrom(s, e, this.local);
        // los drones recolectores son pequeños: un poco más grandes para que se distingan
        v.root.scale.setScalar(boost * (e.type === 'drone' ? 1.5 : 1));
      }
      let p = this.renderPos(e, alpha);
      if (e.kind === 'unit') {
        // filtro suave: oculta los empujones de un tick entre unidades apretadas
        if (!v.smooth || Math.hypot(v.smooth.x - p.x, v.smooth.z - p.z) > 12) v.smooth = { ...p };
        const k = Math.min(1, dt * 14);
        const gone = Math.hypot(p.x - v.smooth.x, p.z - v.smooth.z) * k;
        if (dt > 0) v.moving = (v.moving ?? 0) + (Math.min(1, gone / dt / 5) - (v.moving ?? 0)) * Math.min(1, dt * 6);
        v.smooth.x += (p.x - v.smooth.x) * k;
        v.smooth.z += (p.z - v.smooth.z) * k;
        p = v.smooth;
      }
      let y = altitude(e, t, v.phase);
      if (e.kind === 'unit') {
        // las naves sobrevuelan las rocas: suben suave al pasar encima y vuelven a bajar
        let want = 0;
        const ur = UNITS[e.type].radius;
        for (const a of rocks) {
          const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z),
            reach = a.radius + ur;
          if (d < reach) want = Math.max(want, (a.radius * 2.2 + 2 - (y - 2)) * Math.min(1, (reach - d) / (ur + 1)));
        }
        v.lift = (v.lift ?? 0) + (Math.max(0, want) - (v.lift ?? 0)) * Math.min(1, dt * 5);
        y += v.lift;
      }
      v.root.position.set(p.x, y, p.z);
      for (const sp of v.spins) sp.obj.rotation[sp.axis] += sp.speed * dt;
      if (v.tick && (e.kind !== 'module' || e.built >= 1)) v.tick(t);

      if (e.kind === 'unit') this.syncUnit(e, v, dt, t);
      else if (e.kind === 'module') {
        const k = e.built,
          now = s.players[e.side].era,
          heart = hearts[e.side];
        if (v.era !== now && (!heart || dist(heart, e.pos) <= this.reform[e.side])) this.rebuild(v, e, now);
        if (e.type === 'beacon') {
          v.model.scale.setScalar(1.18);
          v.model.userData.charge = Math.min(
            1,
            (s.players[e.side].beaconLedgers + (s.tick % LEDGER_TICKS) / LEDGER_TICKS) / BEACON_LEDGERS_TO_WIN,
          );
          if (k < 1 || !v.raised) {
            raise(v.model, k);
            v.raised = k >= 1;
          }
        } else v.model.scale.set(1, 0.15 + 0.85 * k, 1);
        v.model.visible = k > 0.02;
        if (v.cage) {
          v.cage.visible = k < 1;
          (v.cage.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.3 * Math.sin(t * 6);
        }
        if (k >= 1 && e.parent !== null && !this.connectors.has(e.id)) this.addConnector(s, e.id, e.parent);
      } else if (e.kind === 'asteroid') {
        v.model.rotation.y += dt * 0.08;
        // el cristal de energía flota y gira por su cuenta
        const gem = e.res === 'energy' ? v.model.getObjectByName('gem') : undefined;
        if (gem) {
          gem.rotation.y += dt * 0.9;
          gem.position.y = e.radius * 1.25 + Math.sin(t * 1.8 + v.phase) * 0.5;
        }
        const k = Math.max(0.35, Math.sqrt(e.amount / (v.startAmount ?? e.amount)));
        v.model.scale.setScalar(k);
      } else if (e.kind === 'planet' && v.planet) {
        v.planet.update(t, dt, e);
      }

      // anillo de selección
      const ring = this.rings.get(e.id);
      if (selected.has(e.id)) {
        const r =
          e.kind === 'unit'
            ? UNITS[e.type].radius * 1.6
            : e.kind === 'module'
              ? MODULES[e.type].radius * 1.15
              : e.radius * 1.2;
        const mesh =
          ring ?? this.addRing(e.id, e.kind === 'unit' || e.kind === 'module' ? e.side : -1, e.kind !== 'unit');
        mesh.position.set(p.x, e.kind === 'unit' ? Math.max(0.6, altitude(e, t, v.phase) - 2.5) : 0.4, p.z);
        mesh.scale.setScalar(r);
      } else if (ring) {
        this.space.scene.remove(ring);
        this.rings.delete(e.id);
      }
    }
    for (const [id, v] of this.views) {
      if (alive.has(id)) continue;
      this.space.scene.remove(v.root);
      this.views.delete(id);
      const c = this.connectors.get(id);
      if (c) {
        this.space.scene.remove(c);
        this.connectors.delete(id);
      }
    }
    // pasillos cuyo módulo padre cayó
    for (const [id, c] of this.connectors) {
      const m = s.entities.get(id);
      if (!m || m.kind !== 'module' || m.parent === null || !s.entities.has(m.parent)) {
        this.space.scene.remove(c);
        this.connectors.delete(id);
      }
    }
    for (const [id, r] of this.rings)
      if (!alive.has(id)) {
        this.space.scene.remove(r);
        this.rings.delete(id);
      }
    this.fx.update(dt);
  }

  private syncUnit(u: Unit, v: View, dt: number, t: number) {
    // giro suave hacia la dirección de vuelo
    let d = u.facing - v.model.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    v.model.rotation.y += d * Math.min(1, dt * 8);
    const cls = UNITS[u.type].cls;
    if (cls === 'ship') v.model.rotation.z = -d * 0.6;
    if (cls === 'robot') v.model.rotation.z = -d * 0.45;
    if (cls === 'robot') pose(v.model, t + v.phase, v.moving ?? 0, u.type === 'titan');
    const shadow = v.root.getObjectByName('shadow');
    if (shadow) shadow.position.y = 0.3 - v.root.position.y;
    // la llama crece con la velocidad
    if (v.engines)
      for (const e of v.engines)
        e.scale.setScalar((cls === 'robot' ? 0.6 + (v.moving ?? 0) * 0.8 : 0.8) + Math.sin(t * 30 + v.phase) * 0.18);
    // los drones cargados llevan un cristal brillante
    if (u.type === 'drone') {
      let cargo = v.model.getObjectByName('cargo') as THREE.Mesh | undefined;
      if (u.carry && u.carry.amount > 1) {
        if (!cargo) {
          cargo = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), new THREE.MeshBasicMaterial());
          cargo.name = 'cargo';
          cargo.position.set(0, -1.2, 0);
          v.model.add(cargo);
        }
        (cargo.material as THREE.MeshBasicMaterial).color.copy(CARGO_COLORS[u.carry.res]);
        cargo.visible = true;
        cargo.rotation.y += dt * 4;
      } else if (cargo) cargo.visible = false;
      // haz de minería
      const mining = u.order.kind === 'gather' && u.order.phase === 'mine';
      let beam = v.model.getObjectByName('beam') as THREE.Mesh | undefined;
      if (mining && !beam) {
        beam = new THREE.Mesh(
          new THREE.ConeGeometry(1.4, 4, 10, 1, true).rotateX(-Math.PI / 2).translate(0, -1.5, 3),
          new THREE.MeshBasicMaterial({
            color: SIDE_COLORS[u.side].clone().multiplyScalar(1.4),
            transparent: true,
            opacity: 0.35,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        beam.name = 'beam';
        v.model.add(beam);
      }
      if (beam) {
        beam.visible = mining || u.order.kind === 'build';
        (beam.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.2 * Math.sin(t * 12 + v.phase);
      }
    }
  }

  private addConnector(s: SimState, id: number, parentId: number) {
    const a = s.entities.get(id),
      b = s.entities.get(parentId);
    if (!a || !b || a.kind !== 'module' || b.kind !== 'module') return;
    // hacia la ciudadela el pasillo termina en su muralla, no en el centro de la torre
    const full = dist(a.pos, b.pos);
    const cut = b.type === 'core' ? Math.min(full - 4, MODULES.core.radius - 1) : 0;
    const k = cut / Math.max(1e-6, full);
    const end = { x: b.pos.x + (a.pos.x - b.pos.x) * k, z: b.pos.z + (a.pos.z - b.pos.z) * k };
    const len = full - cut;
    const c = buildConnector(a.side, len, s.players[a.side].era);
    c.position.set((a.pos.x + end.x) / 2, 0, (a.pos.z + end.z) / 2);
    c.rotation.y = -Math.atan2(b.pos.z - a.pos.z, b.pos.x - a.pos.x);
    castAll(c);
    this.space.scene.add(c);
    this.connectors.set(id, c);
  }

  private addRing(id: number, side: Side | -1, wide: boolean): THREE.Mesh {
    const mesh = new THREE.Mesh(
      wide ? this.wideRingGeo : this.ringGeo,
      new THREE.MeshBasicMaterial({
        color: SIDE_COLORS[side].clone().multiplyScalar(0.9),
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    this.space.scene.add(mesh);
    this.rings.set(id, mesh);
    return mesh;
  }

  // fantasma del módulo a colocar y puertos libres resaltados
  setGhost(type: ModuleType | null, hex: Hex | null, ok: boolean, ports: Hex[]) {
    if (!type || !hex) {
      if (this.ghost) {
        this.space.scene.remove(this.ghost.obj);
        this.ghost = null;
      }
      this.ports.count = 0;
      return;
    }
    if (!this.ghost || this.ghost.type !== type) {
      if (this.ghost) this.space.scene.remove(this.ghost.obj);
      const obj = buildModule(type, this.local, this.era).group;
      this.ghost = { type, obj };
      this.space.scene.add(obj);
    }
    const mat = ok ? this.ghostOk : this.ghostBad;
    this.ghost.obj.traverse(o => {
      if (o instanceof THREE.Mesh) o.material = mat;
    });
    const w = hexToWorld(hex);
    this.ghost.obj.position.set(w.x, 0.2, w.z);
    const m = new THREE.Matrix4();
    this.ports.count = Math.min(128, ports.length);
    for (let i = 0; i < this.ports.count; i++) {
      const p = hexToWorld(ports[i]);
      m.makeTranslation(p.x, 0.3, p.z);
      this.ports.setMatrixAt(i, m);
    }
    this.ports.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const v of this.views.values()) this.space.scene.remove(v.root);
    for (const c of this.connectors.values()) this.space.scene.remove(c);
    for (const r of this.rings.values()) this.space.scene.remove(r);
    this.views.clear();
    this.connectors.clear();
    this.rings.clear();
    this.setGhost(null, null, false, []);
    this.space.scene.remove(this.ports);
    this.scenery.dispose();
    this.holes?.dispose();
    this.worms?.dispose();
    this.nebulae?.dispose();
    this.comet?.dispose();
    this.market?.dispose();
    this.space.rig.setFov(50);
    this.space.mist.drop(this.haze);
    this.space.scene.environmentIntensity = this.env;
    this.space.sun.castShadow = false;
    const was = this.sunWas,
      sun = this.space.sun;
    sun.intensity = was.power;
    sun.color.copy(was.color);
    sun.position.copy(was.at);
    sun.target.position.set(0, 0, 0);
    sun.target.updateMatrixWorld();
  }

  // materiales compartidos: se exponen para que el HUD pinte iconos con el color del lado
  sideColor(side: Side): string {
    return '#' + mats(side).trim.color.getHexString();
  }
}

const postCache = new Map<number, THREE.BufferGeometry>();
const padCache = new Map<
  string,
  { edge: THREE.MeshBasicMaterial; fill: THREE.MeshBasicMaterial; post: THREE.MeshBasicMaterial }
>();
/**
 * Plataforma con el color de la función del módulo: contorno hexagonal luminoso, suelo tenue y balizas en
 * las esquinas. El bando lo sigue diciendo el casco; la plataforma dice para qué sirve.
 */
function rolePad(r: number, color: string): THREE.Group {
  let m = padCache.get(color);
  if (!m) {
    const c = new THREE.Color(color);
    m = {
      edge: new THREE.MeshBasicMaterial({
        color: c.clone().multiplyScalar(1.6),
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      fill: new THREE.MeshBasicMaterial({
        color: c,
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      post: new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(2) }),
    };
    padCache.set(color, m);
  }
  const g = new THREE.Group();
  const R = r + 2.2;
  const edge = new THREE.Mesh(new THREE.RingGeometry(R - 0.7, R, 6).rotateX(-Math.PI / 2).rotateY(Math.PI / 6), m.edge);
  edge.position.y = 0.15;
  const fill = new THREE.Mesh(new THREE.CircleGeometry(R - 0.7, 6).rotateX(-Math.PI / 2).rotateY(Math.PI / 6), m.fill);
  fill.position.y = 0.1;
  g.add(edge, fill);
  // las seis balizas van en una sola pieza: con una base grande eran cientos de llamadas de dibujo
  let posts = postCache.get(R);
  if (!posts)
    postCache.set(
      R,
      (posts = mergeGeometries(
        Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          return new THREE.BoxGeometry(0.5, 2.4, 0.5).translate(Math.sin(a) * R, 1.2, Math.cos(a) * R);
        }),
      )),
    );
  g.add(new THREE.Mesh(posts, m.post));
  return g;
}

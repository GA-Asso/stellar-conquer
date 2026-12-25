// Lo que se mueve entre las estaciones del Universo: rutas comerciales con cargueros, puertas de salto, cinturones de
// asteroides y la estela de la nave. Las estaciones están en `stations.ts`.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bomber, panels, relief } from '../conquest/models';
import { nodeWorldPos, type Galaxy, type WorldNode } from './ecosystem';
import { jumpGate } from './stations';

// ---------- escenario: puertas de salto, rutas, tráfico, planetas y asteroides ----------

const hash = (s: string, i = 0) => {
  let h = 2166136261 ^ i;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
};

interface Traveler { a: THREE.Vector3; b: THREE.Vector3; u: number; speed: number; arc: number; scale: number; pool?: THREE.Vector3[] }

/** piedra irregular: cada esquina se hunde o sobresale un poco, siempre igual */
function rockGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.82 + 0.2 * Math.sin(v.x * 5.1 + v.y * 3.3) + 0.12 * Math.sin(v.z * 7.7 - v.y * 4.1); p.setXYZ(i, v.x * k, v.y * k * 0.85, v.z * k); }
  g.computeVertexNormals();
  return g;
}

/** portal a la entrada de una galaxia; `into` apunta hacia dentro de ella */
export interface Gate { galaxy: Galaxy; at: THREE.Vector3; into: THREE.Vector3 }

export class Scenery {
  readonly group = new THREE.Group();
  readonly gates: Gate[] = [];
  private ticks: ((t: number) => void)[] = [];
  private ships: Traveler[] = [];
  private hull!: THREE.InstancedMesh;
  private engines!: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private tan = new THREE.Vector3();
  private sc = new THREE.Vector3();
  private fwd = new THREE.Vector3(0, 0, 1);

  constructor(galaxies: Galaxy[], nodes: WorldNode[]) {
    const hub = galaxies.find(g => g.id === 'nucleo')!;
    const hubC = new THREE.Vector3(hub.center[0], 0, hub.center[1]);

    // rutas comerciales: del núcleo a cada galaxia, con una puerta de salto a la entrada
    const laneMat = new THREE.LineDashedMaterial({ color: new THREE.Color('#fdda24'), dashSize: 9, gapSize: 12, transparent: true, opacity: 0.32, depthWrite: false });
    for (const g of galaxies) {
      if (g === hub) continue;
      const c = new THREE.Vector3(g.center[0], 0, g.center[1]);
      const dir = c.clone().sub(hubC).normalize();
      const a = hubC.clone().addScaledVector(dir, hub.radius * 0.95);
      const b = c.clone().addScaledVector(dir, -g.radius * 1.08);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a.clone().setY(0.5), b.clone().setY(0.5)]), laneMat);
      line.computeLineDistances();
      this.group.add(line);
      const gate = jumpGate(new THREE.Color(g.color));
      gate.obj.position.copy(b);
      gate.obj.lookAt(hubC.x, 0, hubC.z);
      this.group.add(gate.obj);
      this.ticks.push(gate.tick);
      this.gates.push({ galaxy: g, at: b.clone(), into: dir.clone() });
      // tráfico de ida y vuelta por la ruta, cada sentido por su carril
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      for (let i = 0; i < 3; i++) {
        const fwdLane = i % 2 === 0;
        const off = side.clone().multiplyScalar(fwdLane ? 5 : -5);
        const p = a.clone().add(off).setY(7), q = b.clone().add(off).setY(7);
        this.ships.push({ a: fwdLane ? p : q, b: fwdLane ? q : p, u: hash(g.id, i), speed: 45 + hash(g.id, i + 7) * 30, arc: 0, scale: 1.7 + hash(g.id, i + 3) * 0.8 });
      }
    }

    // lanzaderas entre los nodos de cada galaxia (o puntos de su disco si no tiene nodos)
    for (const g of galaxies) {
      const pts = nodes.filter(n => n.galaxy === g.id).map(n => { const [x, z] = nodeWorldPos(n); return new THREE.Vector3(x, 6, z); });
      if (pts.length < 2) {
        for (let i = 0; i < 5; i++) {
          const a = hash(g.id, 40 + i) * Math.PI * 2, r = g.radius * (0.3 + hash(g.id, 50 + i) * 0.5);
          pts.push(new THREE.Vector3(g.center[0] + Math.cos(a) * r, 6, g.center[1] + Math.sin(a) * r));
        }
      }
      for (let i = 0; i < 3; i++) {
        const a = pts[i % pts.length], b = pts[(i * 2 + 1) % pts.length];
        this.ships.push({ a, b, u: hash(g.id, 60 + i), speed: 22 + hash(g.id, 70 + i) * 16, arc: 10 + hash(g.id, 80 + i) * 10, scale: 1.1 + hash(g.id, 90 + i) * 0.5, pool: pts });
      }
    }

    // cargueros: el casco pesado de Conquista sin colores de bando, en dos mallas (casco y toberas)
    const model = bomber(), n = this.ships.length;
    const merge = (list: (THREE.BufferGeometry | undefined)[]) => mergeGeometries(list.filter((g): g is THREE.BufferGeometry => !!g))!;
    this.hull = new THREE.InstancedMesh(merge([model.hull, model.dark, model.team, model.gold, model.glass]), new THREE.MeshStandardMaterial({ ...panels(), color: 0x959ba8, metalness: 0.4, roughness: 0.8, normalScale: relief(1.2) }), n);
    this.engines = new THREE.InstancedMesh(merge([model.engine, model.glow]), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    const tints = ['#d8dde8', '#c9b48a', '#a9c6e8', '#e8c9c9', '#bfe8d0'];
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      this.hull.setColorAt(i, col.set(tints[i % tints.length]));
      this.engines.setColorAt(i, i % 3 ? col.setRGB(0.6, 1.8, 2.6) : col.setRGB(2.6, 1.2, 0.4));
    }
    this.hull.frustumCulled = this.engines.frustumCulled = false;
    this.group.add(this.hull, this.engines);

    // cinturones de asteroides en el borde de algunas galaxias
    this.buildBelts(galaxies.filter(g => ['defi', 'soroban', 'frontera', 'juegos', 'rwa'].includes(g.id)));
  }

  private buildBelts(gs: Galaxy[]) {
    const per = 260;
    const rocks = new THREE.InstancedMesh(rockGeometry(),
      new THREE.MeshStandardMaterial({ color: 0x8d8780, roughness: 0.9, metalness: 0.1, flatShading: true }), per * gs.length);
    const col = new THREE.Color();
    let k = 0;
    for (const g of gs) {
      for (let i = 0; i < per; i++) {
        const a = (i / per) * Math.PI * 2 + hash(g.id, i) * 0.05;
        const r = g.radius * 1.02 + (hash(g.id, i + 1000) - 0.5) * 22;
        this.v.set(g.center[0] + Math.cos(a) * r, (hash(g.id, i + 2000) - 0.5) * 6 - 4, g.center[1] + Math.sin(a) * r);
        this.q.setFromEuler(new THREE.Euler(hash(g.id, i + 3000) * 6, hash(g.id, i + 4000) * 6, 0));
        const s = 0.5 + Math.pow(hash(g.id, i + 5000), 3) * 3;
        this.sc.set(s, s * (0.6 + hash(g.id, i + 6000) * 0.5), s);
        this.m.compose(this.v, this.q, this.sc);
        rocks.setMatrixAt(k, this.m);
        const shade = 0.35 + hash(g.id, i + 7000) * 0.35;
        rocks.setColorAt(k, hash(g.id, i + 8000) > 0.85 ? col.setRGB(shade * 1.6, shade * 1.25, shade * 0.6) : col.setRGB(shade, shade * 0.95, shade * 1.05));
        k++;
      }
    }
    rocks.instanceMatrix.needsUpdate = true;
    this.group.add(rocks);
  }

  update(dt: number, t: number) {
    for (const f of this.ticks) f(t);
    const up = 1;
    this.ships.forEach((s, i) => {
      const len = Math.max(1, s.a.distanceTo(s.b));
      s.u += (s.speed * dt) / len;
      if (s.u >= 1) {
        s.u = 0;
        const from = s.b;
        if (s.pool) {
          // siguiente destino: otro nodo de la galaxia
          let next = s.pool[Math.floor(Math.random() * s.pool.length)];
          if (next === from) next = s.pool[(s.pool.indexOf(from) + 1) % s.pool.length];
          s.a = from; s.b = next;
        } else {
          s.b = s.a; s.a = from;
        }
      }
      const u = s.u;
      this.v.lerpVectors(s.a, s.b, u);
      this.v.y += Math.sin(Math.PI * u) * s.arc * up;
      this.tan.subVectors(s.b, s.a);
      this.tan.y += Math.cos(Math.PI * u) * Math.PI * s.arc;
      this.q.setFromUnitVectors(this.fwd, this.tan.normalize());
      this.sc.setScalar(s.scale);
      this.m.compose(this.v, this.q, this.sc);
      this.hull.setMatrixAt(i, this.m);
      // las toberas laten un poco
      this.sc.setScalar(s.scale * (0.9 + Math.sin(t * 14 + i) * 0.1));
      this.m.compose(this.v, this.q, this.sc);
      this.engines.setMatrixAt(i, this.m);
    });
    this.hull.instanceMatrix.needsUpdate = true;
    this.engines.instanceMatrix.needsUpdate = true;
  }
}

/** estela de la nave del jugador: puntos que se desvanecen */
export class Trail {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private n = 40;
  private acc = 0;
  constructor() {
    this.pos = new Float32Array(this.n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const fade = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) fade[i] = 1 - i / this.n;
    geo.setAttribute('aFade', new THREE.BufferAttribute(fade, 1));
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aFade; varying float vF;
        void main(){ vF = aFade; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = (1.5 + 5.5 * aFade) * 260.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vF;
        void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r) * vF * vF; gl_FragColor = vec4(vec3(0.3, 0.9, 1.4) * a, a); }`,
    }));
    this.points.frustumCulled = false;
  }
  reset(p: THREE.Vector3) { for (let i = 0; i < this.n; i++) this.pos.set([p.x, p.y, p.z], i * 3); }
  update(dt: number, p: THREE.Vector3, speed: number) {
    this.acc += dt;
    if (this.acc < 1 / 45) return;
    this.acc = 0;
    this.pos.copyWithin(3, 0, (this.n - 1) * 3);
    this.pos.set([p.x, p.y, p.z], 0);
    (this.points.material as THREE.ShaderMaterial).visible = speed > 6;
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

// Lo que se mueve entre las estaciones del Universo: rutas comerciales con cargueros, puertas de salto, cinturones de
// asteroides y la estela de la nave. Las estaciones están en `stations.ts`.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bomber, panels, relief } from '../conquest/models';
import { nodeWorldPos, nodeY, type Galaxy, type WorldNode } from './ecosystem';
import { jumpGate } from './stations';

// ---------- escenario: puertas de salto, rutas, tráfico, planetas y asteroides ----------

const hash = (s: string, i = 0) => {
  let h = 2166136261 ^ i;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
};

interface Traveler {
  a: THREE.Vector3;
  b: THREE.Vector3;
  u: number;
  speed: number;
  arc: number;
  scale: number;
  pool?: THREE.Vector3[];
}

/** piedra irregular: cada esquina se hunde o sobresale un poco, siempre igual */
function rockGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 1),
    p = g.attributes.position,
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 0.82 + 0.2 * Math.sin(v.x * 5.1 + v.y * 3.3) + 0.12 * Math.sin(v.z * 7.7 - v.y * 4.1);
    p.setXYZ(i, v.x * k, v.y * k * 0.85, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** portal a la entrada de una galaxia; `into` apunta hacia dentro de ella */
export interface Gate {
  galaxy: Galaxy;
  at: THREE.Vector3;
  into: THREE.Vector3;
}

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
    const hubC = new THREE.Vector3(hub.center[0], hub.y, hub.center[1]);

    // rutas comerciales: del núcleo a cada galaxia, con una puerta de salto a la entrada
    const laneMat = new THREE.LineDashedMaterial({
      color: new THREE.Color('#fdda24'),
      dashSize: 9,
      gapSize: 12,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    for (const g of galaxies) {
      if (g === hub) continue;
      const c = new THREE.Vector3(g.center[0], g.y, g.center[1]);
      // la ruta sube o baja hasta la galaxia; el portal queda derecho, a la altura de sus estaciones
      const rise = c.clone().sub(hubC).normalize(),
        dir = rise.clone().setY(0).normalize();
      const a = hubC.clone().addScaledVector(rise, hub.radius * 0.95);
      const b = c.clone().addScaledVector(dir, -g.radius * 1.08);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), laneMat);
      line.computeLineDistances();
      this.group.add(line);
      const gate = jumpGate(new THREE.Color(g.color));
      gate.obj.position.copy(b);
      gate.obj.lookAt(hubC.x, b.y, hubC.z);
      this.group.add(gate.obj);
      this.ticks.push(gate.tick);
      this.gates.push({ galaxy: g, at: b.clone(), into: dir.clone() });
      // tráfico de ida y vuelta por la ruta, cada sentido por su carril
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      for (let i = 0; i < 3; i++) {
        const fwdLane = i % 2 === 0;
        const off = side.clone().multiplyScalar(fwdLane ? 5 : -5);
        const p = a.clone().add(off.setY(7)),
          q = b.clone().add(off);
        this.ships.push({
          a: fwdLane ? p : q,
          b: fwdLane ? q : p,
          u: hash(g.id, i),
          speed: 45 + hash(g.id, i + 7) * 30,
          arc: 0,
          scale: 1.7 + hash(g.id, i + 3) * 0.8,
        });
      }
    }

    // lanzaderas entre los nodos de cada galaxia (o puntos de su disco si no tiene nodos)
    for (const g of galaxies) {
      const pts = nodes
        .filter(n => n.galaxy === g.id)
        .map(n => {
          const [x, z] = nodeWorldPos(n);
          return new THREE.Vector3(x, nodeY(n) + 6, z);
        });
      if (pts.length < 2) {
        for (let i = 0; i < 5; i++) {
          const a = hash(g.id, 40 + i) * Math.PI * 2,
            r = g.radius * (0.3 + hash(g.id, 50 + i) * 0.5);
          pts.push(new THREE.Vector3(g.center[0] + Math.cos(a) * r, g.y + 6, g.center[1] + Math.sin(a) * r));
        }
      }
      for (let i = 0; i < 3; i++) {
        const a = pts[i % pts.length],
          b = pts[(i * 2 + 1) % pts.length];
        this.ships.push({
          a,
          b,
          u: hash(g.id, 60 + i),
          speed: 22 + hash(g.id, 70 + i) * 16,
          arc: 10 + hash(g.id, 80 + i) * 10,
          scale: 1.1 + hash(g.id, 90 + i) * 0.5,
          pool: pts,
        });
      }
    }

    // cargueros: el casco pesado de Conquista sin colores de bando, en dos mallas (casco y toberas)
    const model = bomber(),
      n = this.ships.length;
    const merge = (list: (THREE.BufferGeometry | undefined)[]) =>
      mergeGeometries(list.filter((g): g is THREE.BufferGeometry => !!g))!;
    this.hull = new THREE.InstancedMesh(
      merge([model.hull, model.dark, model.team, model.gold, model.glass]),
      new THREE.MeshStandardMaterial({
        ...panels(),
        color: 0x959ba8,
        metalness: 0.4,
        roughness: 0.8,
        normalScale: relief(1.2),
      }),
      n,
    );
    this.engines = new THREE.InstancedMesh(
      merge([model.engine, model.glow]),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      n,
    );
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
    const rocks = new THREE.InstancedMesh(
      rockGeometry(),
      new THREE.MeshStandardMaterial({ color: 0x8d8780, roughness: 0.9, metalness: 0.1, flatShading: true }),
      per * gs.length,
    );
    const col = new THREE.Color();
    let k = 0;
    for (const g of gs) {
      for (let i = 0; i < per; i++) {
        const a = (i / per) * Math.PI * 2 + hash(g.id, i) * 0.05;
        const r = g.radius * 1.02 + (hash(g.id, i + 1000) - 0.5) * 22;
        this.v.set(
          g.center[0] + Math.cos(a) * r,
          g.y + (hash(g.id, i + 2000) - 0.5) * 6 - 4,
          g.center[1] + Math.sin(a) * r,
        );
        this.q.setFromEuler(new THREE.Euler(hash(g.id, i + 3000) * 6, hash(g.id, i + 4000) * 6, 0));
        const s = 0.5 + Math.pow(hash(g.id, i + 5000), 3) * 3;
        this.sc.set(s, s * (0.6 + hash(g.id, i + 6000) * 0.5), s);
        this.m.compose(this.v, this.q, this.sc);
        rocks.setMatrixAt(k, this.m);
        const shade = 0.35 + hash(g.id, i + 7000) * 0.35;
        rocks.setColorAt(
          k,
          hash(g.id, i + 8000) > 0.85
            ? col.setRGB(shade * 1.6, shade * 1.25, shade * 0.6)
            : col.setRGB(shade, shade * 0.95, shade * 1.05),
        );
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
          s.a = from;
          s.b = next;
        } else {
          s.b = s.a;
          s.a = from;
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

/** estela: una cinta continua que mira siempre a la cámara, con el centro vivo y los bordes que se apagan */
export class Trail {
  readonly points: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private n = 44;
  private at = new Float32Array(this.n * 3);
  private acc = 0;
  private a: THREE.BufferAttribute;
  private b: THREE.BufferAttribute;
  constructor() {
    const n = this.n,
      geo = new THREE.BufferGeometry(),
      side = new Float32Array(n * 4),
      idx: number[] = [];
    for (let i = 0; i < n; i++) {
      side.set([-1, i / (n - 1), 1, i / (n - 1)], i * 4);
      if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    this.a = new THREE.BufferAttribute(new Float32Array(n * 6), 3);
    this.b = new THREE.BufferAttribute(new Float32Array(n * 6), 3);
    geo.setAttribute('position', this.a);
    geo.setAttribute('aNext', this.b);
    geo.setAttribute('aSide', new THREE.BufferAttribute(side, 2));
    geo.setIndex(idx);
    this.points = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `attribute vec3 aNext; attribute vec2 aSide; varying vec2 vS; varying float vNear;
        void main() { vec4 p = modelViewMatrix * vec4(position, 1.0), q = modelViewMatrix * vec4(aNext, 1.0);
          vec3 d = p.xyz - q.xyz, s = cross(d, normalize(p.xyz)); float l = length(s); s = l > 1e-5 ? s / l : vec3(0.0);
          vS = aSide; vNear = smoothstep(24.0, 70.0, -p.z);  // junto a la cámara desaparece: nunca tapa la nave
          p.xyz += s * aSide.x * (0.34 + 0.5 * aSide.y); gl_Position = projectionMatrix * p; }`,
        fragmentShader: `varying vec2 vS; varying float vNear;
        void main() { float x = 1.0 - abs(vS.x), f = pow(clamp(1.0 - vS.y, 0.0, 1.0), 1.8), core = pow(clamp(x, 0.0, 1.0), 6.0);
          gl_FragColor = vec4((vec3(0.12, 0.5, 1.1) * x * x + vec3(0.9, 1.3, 1.6) * core) * f * vNear * 0.42, 1.0); }`,
      }),
    );
    this.points.frustumCulled = false;
  }
  reset(p: THREE.Vector3) {
    for (let i = 0; i < this.n; i++) this.at.set([p.x, p.y, p.z], i * 3);
    this.write();
  }
  update(dt: number, p: THREE.Vector3, speed: number) {
    if ((this.acc += dt) >= 1 / 45) {
      this.acc = 0;
      this.at.copyWithin(3, 0, (this.n - 1) * 3);
    }
    this.at.set([p.x, p.y, p.z], 0);
    this.points.visible = speed > 6;
    if (this.points.visible) this.write();
  }
  private write() {
    const { at, n } = this,
      a = this.a.array as Float32Array,
      b = this.b.array as Float32Array;
    for (let i = 0; i < n; i++)
      for (let c = 0; c < 3; c++) {
        // el último punto sigue la dirección del anterior
        const here = at[i * 3 + c],
          next = i < n - 1 ? at[i * 3 + 3 + c] : here * 2 - at[i * 3 - 3 + c];
        a[i * 6 + c] = a[i * 6 + 3 + c] = here;
        b[i * 6 + c] = b[i * 6 + 3 + c] = next;
      }
    this.a.needsUpdate = this.b.needsUpdate = true;
  }
}

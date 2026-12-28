// Los ~870 planetas del Universo, dibujados por instancias con el mismo sombreado de Conquista (superficie,
// nubes, luces de ciudad y atmósfera). Una malla por galaxia, así la tarjeta descarta las que no se ven.
// La atmósfera lleva el color del bando que controla el planeta; los libres la tienen azul natural.
import * as THREE from 'three';
import { AIR, SURFACE, VERT } from '../conquest/planet';

interface Look {
  deep: string;
  low: string;
  high: string;
  peak: string;
  glow: string;
  sea: number;
  clouds: number;
  bands?: number;
  lava?: number;
}
/** cada galaxia tiene un tipo de mundo propio, así se reconoce por sus planetas */
const LOOKS: Record<string, Look> = {
  nucleo: {
    deep: '#5a3410',
    low: '#b07a2a',
    high: '#dcb45a',
    peak: '#fbe9bd',
    glow: '#ffd98a',
    sea: 0,
    clouds: 0,
    bands: 1,
  },
  wallets: {
    deep: '#14608c',
    low: '#4f9fc4',
    high: '#a9d4e8',
    peak: '#eaf6fb',
    glow: '#9fe8ff',
    sea: 0.46,
    clouds: 0.4,
  },
  defi: {
    deep: '#2c1768',
    low: '#6b46c9',
    high: '#b592f2',
    peak: '#f2e4ff',
    glow: '#e0b8ff',
    sea: 0,
    clouds: 0,
    bands: 1,
  },
  pagos: { deep: '#07264f', low: '#2f7a3d', high: '#8a7a45', peak: '#f3f6f7', glow: '#ffc873', sea: 0.5, clouds: 0.8 },
  soroban: {
    deep: '#ff5a12',
    low: '#241a1d',
    high: '#4a3431',
    peak: '#8d6c5e',
    glow: '#ff7a2a',
    sea: 0.42,
    clouds: 0.15,
    lava: 1,
  },
  rwa: { deep: '#6d2c18', low: '#b8603a', high: '#dd9a5d', peak: '#f6d9ae', glow: '#ffcf8a', sea: 0.32, clouds: 0.22 },
  ia: { deep: '#2f0c4a', low: '#842c98', high: '#d078da', peak: '#ffe0ff', glow: '#ffa8f4', sea: 0.47, clouds: 0.5 },
  juegos: {
    deep: '#0b4a48',
    low: '#3f8f22',
    high: '#a5c844',
    peak: '#f5ffd0',
    glow: '#e4ff8a',
    sea: 0.45,
    clouds: 0.55,
  },
  // mundos con aspecto propio, elegidos por su slug (ver OWN_LOOK)
  baf: { deep: '#06337a', low: '#1f9e8f', high: '#e0b04a', peak: '#fff6dc', glow: '#ffd070', sea: 0.5, clouds: 0.62 },
  comunidad: {
    deep: '#3b4a6b',
    low: '#7f8ca8',
    high: '#c0c9da',
    peak: '#ffffff',
    glow: '#cfe0ff',
    sea: 0.42,
    clouds: 0.6,
  },
};

/** proyectos cuyo planeta no usa el aspecto de su galaxia */
export const OWN_LOOK: ReadonlySet<string> = new Set(['baf']);

export interface FieldPlanet {
  /** no es un planeta sino una nave: aquí solo se dibuja su resplandor */ vessel?: boolean;
  /** clave de LOOKS: la galaxia o, si tiene aspecto propio, su slug */ look: string;
  /** centro de su órbita */ cx: number;
  cy: number;
  cz: number;
  x: number;
  y: number;
  z: number;
  size: number;
  seed: number;
  dim: boolean;
}
/** color del bando, o null si el planeta está libre */
export type OwnerColor = string | null;

const FREE = new THREE.Color('#4d7fe0');

export class PlanetField {
  readonly group = new THREE.Group();
  private time = { value: 0 };
  /** dónde vive el planeta i: su atributo de dueño y su puesto en él */
  private slots: { own: THREE.InstancedBufferAttribute; at: THREE.InstancedBufferAttribute; k: number }[] = [];
  private glowAt: THREE.BufferAttribute;
  private glowColor: THREE.BufferAttribute;
  private moving = new Map<number, { from: THREE.Vector4; to: THREE.Vector4; t: number }>();
  private c = new THREE.Color();

  constructor(
    private planets: FieldPlanet[],
    sun: THREE.Vector3,
  ) {
    const body = new THREE.SphereGeometry(1, 36, 22),
      sky = new THREE.SphereGeometry(1, 26, 16),
      fine = new THREE.SphereGeometry(1, 96, 60);
    const air = new THREE.ShaderMaterial({
      defines: { FIELD: '' },
      vertexShader: VERT,
      fragmentShader: AIR,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uSun: { value: sun }, uScale: { value: 1.17 } },
    });
    const m = new THREE.Matrix4();
    const byLook = new Map<string, number[]>();
    planets.forEach((p, i) => (byLook.get(p.look) ?? byLook.set(p.look, []).get(p.look)!).push(i));
    for (const [look, ids] of byLook) {
      const l = LOOKS[look] ?? LOOKS.comunidad,
        c = (hex: string) => ({ value: new THREE.Color(hex) });
      const surface = new THREE.ShaderMaterial({
        defines: { FIELD: '' },
        vertexShader: VERT,
        fragmentShader: SURFACE,
        uniforms: {
          uSun: { value: sun },
          uScale: { value: 1 },
          uTime: this.time,
          uDeep: c(l.deep),
          uLow: c(l.low),
          uHigh: c(l.high),
          uPeak: c(l.peak),
          uGlow: c(l.glow),
          uSea: { value: l.sea },
          uClouds: { value: l.clouds },
          uBands: { value: l.bands ?? 0 },
          uLava: { value: l.lava ?? 0 },
        },
      });
      const own = new THREE.InstancedBufferAttribute(new Float32Array(ids.length * 4), 4);
      const info = new THREE.InstancedBufferAttribute(new Float32Array(ids.length * 2), 2);
      let at: THREE.InstancedBufferAttribute | null = null;
      const make = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
        const g = geo.clone();
        g.setAttribute('aOwn', own);
        g.setAttribute('aInfo', info);
        const mesh = new THREE.InstancedMesh(g, mat, ids.length);
        // la atmósfera comparte los sitios de la superficie: se suben una sola vez a la tarjeta
        if (at) mesh.instanceMatrix = at;
        else {
          at = mesh.instanceMatrix;
          at.setUsage(THREE.DynamicDrawUsage);
        }
        this.group.add(mesh);
        return mesh;
      };
      // los de aspecto propio son pocos y se miran de cerca: contorno más fino
      const hero = OWN_LOOK.has(look),
        meshes = [make(hero ? fine : body, surface), make(hero ? fine : sky, air)];
      ids.forEach((i, k) => {
        const p = planets[i];
        const r = p.vessel ? 0 : p.size;
        m.makeScale(r, r, r).setPosition(p.x, p.y, p.z);
        meshes[0].setMatrixAt(k, m);
        info.setXY(k, (p.seed % 97) * 1.37, p.dim ? 1 : 0);
        this.slots[i] = { own, at: meshes[0].instanceMatrix, k };
      });
      // giran sin salir de su galaxia: con abarcar la órbita entera basta para saber si se ven
      const far =
          Math.max(
            ...ids.map(i =>
              Math.hypot(planets[i].x - planets[i].cx, planets[i].y - planets[i].cy, planets[i].z - planets[i].cz),
            ),
          ) + 50,
        { cx, cy, cz } = planets[ids[0]];
      for (const mesh of meshes) {
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), far);
        mesh.frustumCulled = ids.every(i => planets[i].cx === cx && planets[i].cz === cz);
      }
    }
    body.dispose();
    sky.dispose();
    fine.dispose();
    this.buildRings(sun);

    // resplandor: de lejos, cuando el planeta es un punto, sigue diciendo de quién es
    const geo = new THREE.BufferGeometry(),
      n = planets.length;
    const pos = new Float32Array(n * 3),
      size = new Float32Array(n);
    planets.forEach((p, i) => {
      pos.set([p.x, p.y, p.z], i * 3);
      size[i] = p.size * 4.6;
    });
    this.glowColor = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.glowAt = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.glowAt);
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aColor', this.glowColor);
    const glow = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec3 aColor; attribute float aSize; varying vec3 vC;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(9.0, aSize * 900.0 / -mv.z); vC = aColor; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying vec3 vC; void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); a = a * a * 0.42; gl_FragColor = vec4(vC * a, a); }`,
      }),
    );
    glow.frustumCulled = false;
    this.group.add(glow);
    planets.forEach((_, i) => this.setOwner(i, null, true));
  }

  /** los mayores de cada galaxia llevan anillos de hielo y polvo, con la sombra del planeta encima */
  private ringed: number[] = [];
  private rings!: THREE.InstancedMesh;
  private buildRings(sun: THREE.Vector3) {
    const byPlace = new Map<string, number[]>();
    this.planets.forEach((p, i) => {
      if (!p.vessel && !p.dim) {
        const k = `${p.cx},${p.cz}`;
        (byPlace.get(k) ?? byPlace.set(k, []).get(k)!).push(i);
      }
    });
    for (const ids of byPlace.values())
      this.ringed.push(
        ...ids
          .sort((a, b) => this.planets[b].size - this.planets[a].size)
          .slice(1, 6)
          .filter((_, k) => k % 2 === 0),
      );
    const geo = new THREE.RingGeometry(1.4, 2.35, 96, 1).rotateX(-Math.PI / 2),
      n = this.ringed.length;
    this.rings = new THREE.InstancedMesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uSun: { value: sun } },
        vertexShader: `varying vec3 vP, vC; varying float vR; void main() { vR = length(position); vP = mat3(instanceMatrix) * position / length(instanceMatrix[0].xyz); vC = instanceColor; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uSun; varying vec3 vP, vC; varying float vR;
        float h(float x) { return fract(sin(x * 91.7) * 4375.5); } float n(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
        void main() { float r = (vR - 1.4) / 0.95, px = fwidth(r) * 60.0, band = 0.55 * n(r * 9.0 + vC.r * 7.0) + mix(0.45 * n(r * 60.0), 0.22, clamp(px, 0.0, 1.0));
          float a = smoothstep(0.0, 0.06, r) * smoothstep(1.0, 0.86, r) * (0.18 + 0.95 * band) * (1.0 - 0.85 * smoothstep(0.03, 0.0, abs(r - 0.63)));
          vec3 s = normalize(uSun); float t = dot(vP, s), dark = t < 0.0 ? smoothstep(0.86, 1.04, length(vP - s * t)) : 1.0;
          gl_FragColor = vec4(mix(vC, vec3(0.8, 0.74, 0.68), 0.3) * (0.14 + 0.62 * band) * (0.06 + 0.94 * dark), a * 0.8); }`,
      }),
      n,
    );
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler(),
      c = new THREE.Color();
    this.ringed.forEach((i, k) => {
      const p = this.planets[i];
      m.compose(
        new THREE.Vector3(p.x, p.y, p.z),
        q.setFromEuler(e.set(0.25 + (p.seed % 7) * 0.05, p.seed % 6, 0.12 + (p.seed % 5) * 0.06)),
        new THREE.Vector3().setScalar(p.size),
      );
      this.rings.setMatrixAt(k, m);
      this.rings.setColorAt(k, c.set((LOOKS[p.look] ?? LOOKS.comunidad).peak));
    });
    this.rings.frustumCulled = false;
    this.group.add(this.rings);
  }

  /** lleva los planetas a donde están ahora; los que sobran en la lista no tienen malla */
  move(all: readonly { x: number; y: number; z: number }[]) {
    const glow = this.glowAt.array;
    this.slots.forEach(({ at, k }, i) => {
      const p = all[i],
        m = at.array,
        j = k * 16 + 12;
      m[j] = glow[i * 3] = p.x;
      m[j + 1] = glow[i * 3 + 1] = p.y;
      m[j + 2] = glow[i * 3 + 2] = p.z;
      at.needsUpdate = true;
    });
    this.glowAt.needsUpdate = true;
    const ring = this.rings.instanceMatrix.array;
    this.ringed.forEach((i, k) => {
      ring[k * 16 + 12] = all[i].x;
      ring[k * 16 + 13] = all[i].y;
      ring[k * 16 + 14] = all[i].z;
    });
    this.rings.instanceMatrix.needsUpdate = true;
  }

  /** cambia de bando un planeta; sin `instant` el color se extiende poco a poco */
  setOwner(i: number, color: OwnerColor, instant = false) {
    if (!this.slots[i]) return; // el Observatorio es planeta sin serlo: no tiene malla aquí
    const c = color ? this.c.set(color) : this.c.copy(FREE),
      { own, k } = this.slots[i];
    const to = new THREE.Vector4(c.r, c.g, c.b, color ? 0.85 : 0);
    if (instant) {
      this.moving.delete(i);
      this.write(i, to);
      return;
    }
    this.moving.set(i, { from: new THREE.Vector4().fromBufferAttribute(own, k), to, t: 0 });
  }

  private write(i: number, v: THREE.Vector4) {
    const { own, k } = this.slots[i],
      dim = this.planets[i].dim ? 0.3 : v.w > 0 ? 1 : 0.5;
    own.setXYZW(k, v.x, v.y, v.z, v.w);
    own.needsUpdate = true;
    this.glowColor.setXYZ(i, v.x * dim, v.y * dim, v.z * dim);
    this.glowColor.needsUpdate = true;
  }

  update(t: number, dt: number) {
    this.time.value = t;
    for (const [i, a] of this.moving) {
      a.t = Math.min(1, a.t + dt / 1.6);
      this.write(i, a.from.clone().lerp(a.to, a.t * a.t * (3 - 2 * a.t)));
      if (a.t >= 1) this.moving.delete(i);
    }
  }
}

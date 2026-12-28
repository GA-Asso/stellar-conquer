// Efectos de batalla: partículas, ondas de choque y disparos. Todo en reservas fijas, sin crear objetos
// durante la partida.
import * as THREE from 'three';
import { hotMaterial } from '../render/glow';
import type { Mist } from '../render/mist';

const MAX = 2600,
  WAVES = 24,
  BEAMS = 70;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Effects {
  readonly group = new THREE.Group();
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 3);
  private info = new Float32Array(MAX * 2); // tamaño, vida 0..1
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX).fill(1);
  private size = new Float32Array(MAX);
  private next = 0;
  private points: THREE.Points;
  private waves: {
    mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    t: number;
    span: number;
    size: number;
  }[] = [];
  private beams: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number }[] = [];
  private nextWave = 0;
  private nextBeam = 0;

  /** si está, los disparos y las explosiones encienden la niebla */
  mist?: Mist;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('info', new THREE.BufferAttribute(this.info, 2));
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uScale: { value: 800 } },
        vertexShader: `attribute vec2 info; attribute vec3 color; varying vec3 vC; varying float vL; uniform float uScale;
        void main() { vC = color; vL = info.y; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = info.y <= 0.0 ? 0.0 : info.x * uScale / -m.z; }`,
        fragmentShader: `varying vec3 vC; varying float vL;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0 || vL <= 0.0) discard; float a = pow(max(0.0, 1.0 - d), 1.8); gl_FragColor = vec4(mix(vC, vec3(1.0, 0.95, 0.85), a * vL * 0.6) * a * vL * 2.2, 1.0); }`,
      }),
    );
    this.points.frustumCulled = false;
    this.group.add(this.points);
    for (let i = 0; i < WAVES; i++) {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uC: { value: new THREE.Color() }, uT: { value: 0 } },
          vertexShader:
            'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `varying vec2 vU; uniform vec3 uC; uniform float uT;
          void main() { float r = length(vU), e = 1.0 - (1.0 - uT) * (1.0 - uT); float w = smoothstep(0.16, 0.0, abs(r - e * 0.92)); float in_ = smoothstep(e, 0.0, r) * 0.16; gl_FragColor = vec4(uC * (w + in_) * (1.0 - uT) * 2.4, 1.0); }`,
        }),
      );
      mesh.visible = false;
      this.group.add(mesh);
      this.waves.push({ mesh, t: 1, span: 1, size: 1 });
    }
    const beam = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).rotateX(Math.PI / 2);
    for (let i = 0; i < BEAMS; i++) {
      const mesh = new THREE.Mesh(beam, hotMaterial(new THREE.Color(), 1.1));
      mesh.visible = false;
      this.group.add(mesh);
      this.beams.push({ mesh, t: 0 });
    }
  }

  spark(p: THREE.Vector3, v: THREE.Vector3, color: THREE.Color, size: number, life: number) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    p.toArray(this.pos, i * 3);
    v.toArray(this.vel, i * 3);
    color.toArray(this.col, i * 3);
    this.size[i] = size;
    this.life[i] = this.span[i] = life;
  }

  explode(p: THREE.Vector3, color: THREE.Color, power: number) {
    const v = new THREE.Vector3(),
      fire = new THREE.Color('#ff9a3c');
    const n = Math.min(110, 14 + power * 7);
    for (let i = 0; i < n; i++) {
      v.randomDirection().multiplyScalar(rand(2, 9 + power * 0.9));
      this.spark(p, v, i % 3 ? fire : color, rand(0.5, 1.5 + power * 0.07), rand(0.35, 1.1));
    }
    this.mist?.flash(p.clone(), fire, 2 + power * 0.35, 0.6);
    this.spark(p, v.set(0, 0, 0), fire, 5 + power * 0.5, 0.35);
  }

  wave(p: THREE.Vector3, color: THREE.Color, size: number, span = 0.9) {
    const w = this.waves[this.nextWave];
    this.nextWave = (this.nextWave + 1) % WAVES;
    w.mesh.position.copy(p);
    w.mesh.material.uniforms.uC.value.copy(color);
    w.t = 0;
    w.span = span;
    w.size = size;
    w.mesh.visible = true;
  }

  beam(a: THREE.Vector3, b: THREE.Vector3, color: THREE.Color, width = 0.09) {
    const w = this.beams[this.nextBeam];
    this.nextBeam = (this.nextBeam + 1) % BEAMS;
    w.mesh.position.copy(a).add(b).multiplyScalar(0.5);
    w.mesh.lookAt(b);
    w.mesh.scale.set(width * 2, width * 2, a.distanceTo(b));
    w.mesh.material.color.copy(color).multiplyScalar(4.5);
    w.t = 0.16;
    w.mesh.visible = true;
    this.mist?.flash(b.clone(), color, width * 9, 0.24);
  }

  update(dt: number) {
    const drag = Math.exp(-dt * 1.7);
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) {
        this.info[i * 2 + 1] = 0;
        continue;
      }
      this.life[i] -= dt;
      for (let k = 0; k < 3; k++) {
        this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
        this.vel[i * 3 + k] *= drag;
      }
      this.info[i * 2] = this.size[i];
      this.info[i * 2 + 1] = Math.max(0, this.life[i] / this.span[i]);
    }
    for (const k of ['position', 'color', 'info']) this.points.geometry.attributes[k].needsUpdate = true;
    for (const w of this.waves) {
      if (!w.mesh.visible) continue;
      w.t += dt / w.span;
      w.mesh.material.uniforms.uT.value = Math.min(1, w.t);
      w.mesh.scale.setScalar(w.size);
      if (w.t >= 1) w.mesh.visible = false;
    }
    for (const b of this.beams)
      if (b.mesh.visible) {
        b.t -= dt;
        b.mesh.material.opacity = Math.max(0, b.t / 0.16);
        if (b.t <= 0) b.mesh.visible = false;
      }
  }
}

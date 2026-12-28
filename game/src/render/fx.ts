// Efectos visuales: disparos, explosiones, pulsos de ledger y flujos de pago estilo Stellar.
import * as THREE from 'three';
import type { Owner, Vec } from '../sim/types';
import { SIDE_COLORS } from './models';
import { hotMaterial } from './glow';
import type { Mist } from './mist';

interface Beam {
  mesh: THREE.Mesh;
  life: number;
  max: number;
}
interface Bolt {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  dur: number;
  side: Owner;
}
interface Burst {
  points: THREE.Points;
  vel: Float32Array;
  life: number;
  max: number;
  flash: THREE.Mesh;
}
interface Pulse {
  mesh: THREE.Mesh;
  life: number;
  max: number;
  maxR: number;
}
interface Payment {
  mesh: THREE.Mesh;
  curve: THREE.QuadraticBezierCurve3;
  t: number;
  dur: number;
  trail: THREE.Mesh[];
}

const glowColor = (side: Owner, k = 3) => SIDE_COLORS[side].clone().multiplyScalar(k);

export class Fx {
  private beams: Beam[] = [];
  private bolts: Bolt[] = [];
  private bursts: Burst[] = [];
  private pulses: Pulse[] = [];
  private payments: Payment[] = [];
  /** efectos largos y compuestos (planetas rotos): cada uno se anima solo y devuelve false al terminar */
  private anims: ((dt: number) => boolean)[] = [];
  private beamGeo = new THREE.CylinderGeometry(0.16, 0.16, 1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  private boltGeo = new THREE.SphereGeometry(0.9, 16, 12);
  private ringGeo = new THREE.RingGeometry(0.96, 1, 128);
  private hitGeo = new THREE.RingGeometry(0.9, 1, 6);
  private shardGeo = new THREE.TetrahedronGeometry(1, 0);
  private dotGeo = new THREE.SphereGeometry(0.7, 8, 6);

  /** luces de verdad que los disparos encienden sobre los cascos: siempre las mismas, porque añadir luces obliga a rehacer los materiales */
  private lamps = Array.from({ length: 3 }, () => ({
    light: new THREE.PointLight(0xffffff, 0, 46, 1.6),
    at: new THREE.Vector3(),
    power: 0,
    k: 0,
    span: 1,
  }));
  private nextLamp = 0;

  constructor(
    private scene: THREE.Scene,
    private mist?: Mist,
  ) {
    for (const l of this.lamps) scene.add(l.light);
  }

  /** destello: enciende la niebla y, si es fuerte, también los cascos cercanos */
  private flare(at: THREE.Vector3, side: Owner, power: number, span: number, lamp = 0) {
    this.mist?.flash(at, SIDE_COLORS[side], power, span);
    if (!lamp) return;
    const l = this.lamps[this.nextLamp++ % this.lamps.length];
    l.at = at;
    l.power = lamp;
    l.k = 1;
    l.span = span;
    l.light.color.copy(SIDE_COLORS[side]);
  }

  laser(from: Vec, to: Vec, side: Owner, fromY = 6, toY = 4) {
    const mesh = new THREE.Mesh(this.beamGeo, hotMaterial(glowColor(side, 4), 0.9));
    const a = new THREE.Vector3(from.x, fromY, from.z),
      b = new THREE.Vector3(to.x, toY, to.z);
    mesh.position.copy(a);
    mesh.lookAt(b);
    mesh.scale.set(1.6, 1.6, a.distanceTo(b));
    this.scene.add(mesh);
    this.beams.push({ mesh, life: 0.14, max: 0.14 });
    // funda de color alrededor del rayo y chispazo donde pega
    const halo = new THREE.Mesh(this.beamGeo, hotMaterial(glowColor(side, 0.8), 0));
    halo.position.copy(a);
    halo.quaternion.copy(mesh.quaternion);
    halo.scale.set(7, 7, mesh.scale.z);
    this.scene.add(halo);
    this.beams.push({ mesh: halo, life: 0.2, max: 0.2 });
    this.impact(b, side, 0.9);
    this.flare(a, side, 1, 0.16);
    this.flare(b, side, 2, 0.26, 60);
  }

  /** golpe de energía: destello y anillo que se abre mirando hacia arriba */
  private impact(at: THREE.Vector3, side: Owner, size: number) {
    if (this.anims.length > 80) return; // en batallas enormes sobran chispas
    const mat = (k: number) =>
      new THREE.MeshBasicMaterial({
        color: glowColor(side, k).lerp(new THREE.Color(k, k, k), 0.35),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    const flash = new THREE.Mesh(this.boltGeo, mat(1.8)),
      ring = new THREE.Mesh(this.hitGeo, mat(1.6));
    flash.position.copy(at);
    ring.position.copy(at);
    ring.rotation.x = -Math.PI / 2;
    this.scene.add(flash, ring);
    let t = 0;
    this.anims.push(dt => {
      t += dt / 0.28;
      const k = Math.max(0, 1 - t);
      flash.scale.setScalar(size * (0.4 + t * 0.9));
      ring.scale.setScalar(size * (0.6 + t * 2.6));
      (flash.material as THREE.MeshBasicMaterial).opacity = k * k;
      (ring.material as THREE.MeshBasicMaterial).opacity = k;
      if (t < 1) return true;
      this.dispose(flash);
      this.dispose(ring);
      return false;
    });
  }

  plasma(from: Vec, to: Vec, side: Owner, fromY = 6, toY = 4) {
    const mesh = new THREE.Mesh(this.boltGeo, hotMaterial(glowColor(side, 4), 1.3));
    const a = new THREE.Vector3(from.x, fromY, from.z),
      b = new THREE.Vector3(to.x, toY, to.z);
    mesh.position.copy(a);
    this.scene.add(mesh);
    this.bolts.push({ mesh, from: a, to: b, t: 0, dur: Math.max(0.12, a.distanceTo(b) / 120), side });
    mesh.scale.setScalar(1.35);
    this.flare(mesh.position, side, 3.5, Math.max(0.12, a.distanceTo(b) / 120) * 1.6, 110);
    // cola de plasma: se estira hacia atrás
    const tail = new THREE.Mesh(this.beamGeo, hotMaterial(glowColor(side, 2.2), 0.8));
    tail.scale.set(3.6, 3.6, 9);
    mesh.lookAt(a);
    mesh.add(tail);
  }

  explosion(pos: Vec, size: number, side: Owner, y = 4) {
    const n = Math.round(24 + size * 10);
    const p = new Float32Array(n * 3),
      vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1,
        a = Math.random() * Math.PI * 2,
        s = Math.sqrt(1 - u * u);
      const sp = (4 + Math.random() * 10) * (0.6 + size * 0.15);
      vel.set([Math.cos(a) * s * sp, u * sp, Math.sin(a) * s * sp], i * 3);
      p.set([pos.x, y, pos.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const points = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        color: new THREE.Color(3, 1.6, 0.6),
        size: 1.4 + size * 0.15,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const flash = new THREE.Mesh(
      this.boltGeo,
      new THREE.MeshBasicMaterial({
        color: glowColor(side, 2).add(new THREE.Color(2, 1.5, 1)),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    flash.position.set(pos.x, y, pos.z);
    this.scene.add(points, flash);
    const max = 0.9 + size * 0.05;
    this.bursts.push({ points, vel, life: max, max, flash });
    this.flare(flash.position, side, 5 + size * 1.6, 0.7, 120 + size * 45);
    this.wreck(pos, size, side, y);
  }

  /** restos: esquirlas del casco que salen girando al rojo y dos ondas de choque, una tumbada y otra inclinada */
  private wreck(pos: Vec, size: number, side: Owner, y: number) {
    const n = Math.round(Math.min(16, 5 + size)),
      hot = new THREE.Color(1, 0.4, 0.1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x39404f,
      metalness: 0.6,
      roughness: 0.5,
      emissive: hot,
      emissiveIntensity: 3,
    });
    const mesh = new THREE.InstancedMesh(this.shardGeo, mat, n);
    mesh.frustumCulled = false;
    const bits = Array.from({ length: n }, () => {
      const a = Math.random() * Math.PI * 2,
        v = 6 + Math.random() * 13;
      return {
        p: new THREE.Vector3(pos.x, y, pos.z),
        v: new THREE.Vector3(Math.cos(a) * v, Math.random() * 12 - 2, Math.sin(a) * v),
        e: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0),
        w: 3 + Math.random() * 7,
        s: (0.25 + Math.random() * 0.5) * (0.6 + size * 0.12),
      };
    });
    const waves = [0, 0.7].map(tilt => {
      const w = new THREE.Mesh(
        this.ringGeo,
        new THREE.MeshBasicMaterial({
          color: glowColor(side, tilt ? 1.2 : 2),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      w.position.set(pos.x, y, pos.z);
      w.rotation.set(-Math.PI / 2 + tilt, tilt, 0);
      this.scene.add(w);
      return w;
    });
    this.scene.add(mesh);
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      sc = new THREE.Vector3(),
      life = 1.1 + size * 0.05;
    let t = 0;
    this.anims.push(dt => {
      t += dt;
      const k = Math.min(1, t / life),
        out = 1 - (1 - k) ** 3;
      mat.emissiveIntensity = 3 * (1 - k);
      bits.forEach((b, i) => {
        b.p.addScaledVector(b.v, dt);
        b.v.multiplyScalar(Math.exp(-dt * 1.4));
        b.e.x += b.w * dt;
        b.e.y += b.w * 0.7 * dt;
        mesh.setMatrixAt(i, m.compose(b.p, q.setFromEuler(b.e), sc.setScalar(b.s * (1 - k * k))));
      });
      mesh.instanceMatrix.needsUpdate = true;
      waves.forEach((w, i) => {
        w.scale.setScalar(1 + out * (5 + size * (i ? 1.9 : 2.8)));
        (w.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
      });
      if (k < 1) return true;
      this.scene.remove(mesh);
      mesh.dispose();
      mat.dispose();
      waves.forEach(w => this.dispose(w));
      return false;
    });
  }

  // onda que sale del núcleo cada vez que se cierra un ledger
  pulse(pos: Vec, side: Owner, maxR = 90) {
    const mesh = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({
        color: glowColor(side, 2.2),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 1.2, pos.z);
    this.scene.add(mesh);
    this.pulses.push({ mesh, life: 1.6, max: 1.6, maxR });
  }

  // un pago viaja en arco desde un planeta hasta el núcleo, dejando estela
  payment(from: Vec, to: Vec, side: Owner) {
    const a = new THREE.Vector3(from.x, 8, from.z),
      b = new THREE.Vector3(to.x, 12, to.z);
    const mid = a.clone().lerp(b, 0.5);
    mid.y += a.distanceTo(b) * 0.35;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const mat = new THREE.MeshBasicMaterial({ color: glowColor(side, 5) });
    const mesh = new THREE.Mesh(this.dotGeo, mat);
    mesh.scale.setScalar(1.4);
    const trail: THREE.Mesh[] = [];
    for (let i = 0; i < 10; i++) {
      const t = new THREE.Mesh(
        this.dotGeo,
        new THREE.MeshBasicMaterial({
          color: glowColor(side, 3),
          transparent: true,
          opacity: 1 - i / 10,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      t.scale.setScalar(1 - i * 0.08);
      trail.push(t);
      this.scene.add(t);
    }
    this.scene.add(mesh);
    this.payments.push({ mesh, curve, t: 0, dur: 1.8, trail });
  }

  update(dt: number) {
    for (const l of this.lamps) {
      l.k = Math.max(0, l.k - dt / l.span);
      l.light.position.copy(l.at).y += 2;
      l.light.intensity = l.power * l.k * l.k;
    }
    this.anims = this.anims.filter(a => a(dt));
    this.beams = this.beams.filter(b => {
      b.life -= dt;
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.life / b.max);
      if (b.life > 0) return true;
      this.dispose(b.mesh);
      return false;
    });
    this.bolts = this.bolts.filter(b => {
      b.t += dt / b.dur;
      b.mesh.position.lerpVectors(b.from, b.to, Math.min(1, b.t));
      if (b.t < 1) return true;
      this.impact(b.to, b.side, 1.7);
      this.dispose(b.mesh);
      return false;
    });
    this.bursts = this.bursts.filter(b => {
      b.life -= dt;
      const pos = b.points.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        pos.setXYZ(
          i,
          pos.getX(i) + b.vel[i * 3] * dt,
          pos.getY(i) + b.vel[i * 3 + 1] * dt,
          pos.getZ(i) + b.vel[i * 3 + 2] * dt,
        );
        b.vel[i * 3] *= 0.96;
        b.vel[i * 3 + 1] *= 0.96;
        b.vel[i * 3 + 2] *= 0.96;
      }
      pos.needsUpdate = true;
      const k = Math.max(0, b.life / b.max);
      (b.points.material as THREE.PointsMaterial).opacity = k;
      (b.flash.material as THREE.MeshBasicMaterial).opacity = k * k;
      b.flash.scale.setScalar(1 + (1 - k) * 6);
      if (b.life > 0) return true;
      this.dispose(b.points);
      this.dispose(b.flash);
      return false;
    });
    this.pulses = this.pulses.filter(p => {
      p.life -= dt;
      const k = 1 - p.life / p.max;
      p.mesh.scale.setScalar(4 + k * p.maxR);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
      if (p.life > 0) return true;
      this.dispose(p.mesh);
      return false;
    });
    this.payments = this.payments.filter(p => {
      p.t += dt / p.dur;
      const t = Math.min(1, p.t);
      p.mesh.position.copy(p.curve.getPoint(t));
      p.trail.forEach((m, i) => m.position.copy(p.curve.getPoint(Math.max(0, t - (i + 1) * 0.018))));
      if (p.t < 1) return true;
      this.dispose(p.mesh);
      p.trail.forEach(m => this.dispose(m));
      return false;
    });
  }

  /**
   * Un planeta se rompe: destello blanco, dos ondas de choque (una plana y otra inclinada), trozos de corteza
   * incandescente que salen girando y se enfrían, chispas y una nube de polvo que queda flotando unos segundos.
   */
  planetBurst(pos: Vec, r: number, reach: number) {
    const root = new THREE.Group();
    root.position.set(pos.x, 0, pos.z);
    this.scene.add(root);
    const add = <T extends THREE.Mesh | THREE.Points>(o: T) => {
      root.add(o);
      return o;
    };
    const additive = (c: THREE.Color, o = 1) =>
      new THREE.MeshBasicMaterial({
        color: c,
        transparent: true,
        opacity: o,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

    const flash = add(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), additive(new THREE.Color(4, 3.4, 2.6))));
    const core = add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.7, 32, 20), additive(new THREE.Color(3, 1.2, 0.3))));
    const wave = add(new THREE.Mesh(this.ringGeo, additive(new THREE.Color(2.6, 1.6, 0.8))));
    wave.rotation.x = -Math.PI / 2;
    const wave2 = add(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 128), additive(new THREE.Color(1.2, 1.4, 3))));
    wave2.rotation.set(-Math.PI / 2 + 0.5, 0.3, 0);

    // trozos de corteza
    const n = Math.round(30 + r * 2);
    const rock = new THREE.DodecahedronGeometry(1, 0);
    const chunks: { m: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3 }[] = [];
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x3a2a24,
        roughness: 0.9,
        emissive: new THREE.Color(1, 0.35, 0.08),
        emissiveIntensity: 2.5,
      });
      const m = add(new THREE.Mesh(rock, mat));
      const u = Math.random() * 1.4 - 0.4,
        a = Math.random() * Math.PI * 2,
        c = Math.sqrt(1 - Math.min(1, u * u));
      const dir = new THREE.Vector3(Math.cos(a) * c, u, Math.sin(a) * c);
      m.position
        .copy(dir)
        .multiplyScalar(r * 0.6)
        .setY(6 + dir.y * r * 0.5);
      m.scale.set(0.8 + Math.random() * r * 0.18, 0.6 + Math.random() * r * 0.14, 0.8 + Math.random() * r * 0.16);
      chunks.push({
        m,
        v: dir.multiplyScalar(18 + Math.random() * 40),
        spin: new THREE.Vector3(Math.random() * 4, Math.random() * 4, Math.random() * 4),
      });
    }

    // chispas
    const sparksN = 260;
    const sp = new Float32Array(sparksN * 3),
      sv = new Float32Array(sparksN * 3);
    for (let i = 0; i < sparksN; i++) {
      const u = Math.random() * 2 - 1,
        a = Math.random() * Math.PI * 2,
        c = Math.sqrt(1 - u * u);
      const k = 25 + Math.random() * 70;
      sv.set([Math.cos(a) * c * k, Math.abs(u) * k * 0.6, Math.sin(a) * c * k], i * 3);
      sp.set([0, 6, 0], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const sparks = add(
      new THREE.Points(
        sg,
        new THREE.PointsMaterial({
          color: new THREE.Color(3, 1.8, 0.7),
          size: 1.6,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );

    // nube de polvo que queda: discos suaves que crecen y se apagan despacio
    const dustTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d')!,
        grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, 'rgba(255,255,255,0.9)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    const dust: THREE.Sprite[] = [];
    for (let i = 0; i < 14; i++) {
      const sm = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: dustTex,
          color: new THREE.Color().setHSL(0.06 + Math.random() * 0.08, 0.8, 0.45),
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const a = Math.random() * Math.PI * 2,
        d = Math.random() * r * 1.2;
      sm.position.set(Math.cos(a) * d, 4 + Math.random() * 6, Math.sin(a) * d);
      sm.scale.setScalar(r * 1.5);
      root.add(sm);
      dust.push(sm);
    }

    const light = new THREE.PointLight(0xffb070, 40000, reach * 4, 2);
    light.position.y = 12;
    root.add(light);

    let t = 0;
    const DUR = 9;
    this.anims.push(dt => {
      t += dt;
      const f = Math.min(1, t / 0.5);
      flash.scale.setScalar(1 + f * 3);
      (flash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t / 0.5);
      core.scale.setScalar(1 + t * 0.5);
      (core.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t / 1.4);
      const w = Math.min(1, t / 1.6);
      wave.scale.setScalar(r + (reach + 40) * (1 - (1 - w) * (1 - w)));
      (wave.material as THREE.MeshBasicMaterial).opacity = (1 - w) * 0.95;
      const w2 = Math.min(1, t / 2.4);
      wave2.scale.setScalar(r + (reach + 70) * w2);
      (wave2.material as THREE.MeshBasicMaterial).opacity = (1 - w2) * 0.6;
      light.intensity = 40000 * Math.max(0, 1 - t / 1.2);
      for (const c of chunks) {
        c.m.position.addScaledVector(c.v, dt);
        c.v.multiplyScalar(Math.exp(-dt * 0.9));
        c.m.rotation.x += c.spin.x * dt;
        c.m.rotation.y += c.spin.y * dt;
        c.m.rotation.z += c.spin.z * dt;
        const mat = c.m.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 2.5 * Math.max(0, 1 - t / 3.5);
        if (t > DUR - 2) {
          mat.transparent = true;
          mat.opacity = Math.max(0, (DUR - t) / 2);
        }
      }
      const p = sg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sparksN; i++) {
        p.setXYZ(
          i,
          p.getX(i) + sv[i * 3] * dt,
          Math.max(0, p.getY(i) + sv[i * 3 + 1] * dt),
          p.getZ(i) + sv[i * 3 + 2] * dt,
        );
        sv[i * 3] *= 0.97;
        sv[i * 3 + 1] = sv[i * 3 + 1] * 0.97 - 9 * dt;
        sv[i * 3 + 2] *= 0.97;
      }
      p.needsUpdate = true;
      (sparks.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - t / 2.5);
      for (const d of dust) {
        const m = d.material as THREE.SpriteMaterial;
        m.opacity = Math.min(0.35, t * 0.6) * Math.max(0, 1 - t / DUR);
        d.scale.setScalar(r * (1.5 + t * 0.35));
      }
      if (t < DUR) return true;
      this.scene.remove(root);
      root.traverse(o => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite) {
          (o.material as THREE.Material).dispose();
          if (o.geometry !== this.ringGeo && o.geometry !== rock) o.geometry.dispose();
        }
      });
      rock.dispose();
      dustTex.dispose();
      return false;
    });
  }

  private dispose(o: THREE.Mesh | THREE.Points) {
    this.scene.remove(o);
    (o.material as THREE.Material).dispose();
    if (o instanceof THREE.Points) o.geometry.dispose();
  }
}

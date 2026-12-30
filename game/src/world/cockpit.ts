// La cabina por dentro: tablero acolchado, parantes y techo de metal, y dos pantallas que enseñan datos de verdad (velocidad,
// altura y radar). Va pegada a la cámara; el casco de la propia nave se oculta para que no se vea atravesado.
import * as THREE from 'three';
import { box, Kit, panels, relief, type V3 } from '../conquest/models';
import { tr } from '../i18n';

export interface Reading {
  speed: number;
  alt: number;
  yaw: number;
  at: THREE.Vector3;
  near: readonly { x: number; y?: number; z: number; size: number }[];
  goal: { x: number; z: number } | null;
  name: string;
  dist: number;
}
type Slot = 'frame' | 'pad' | 'trim' | 'light' | 'lamp';
const W = 512,
  H = 300,
  RANGE = 900;

/** franja que recorre una línea de puntos; `profile` da la sección [hacia fuera, arriba] */
function sweep(path: V3[], profile: [number, number][]): THREE.BufferGeometry {
  const pos: number[] = [],
    idx: number[] = [],
    n = profile.length;
  for (const [x, y, z] of path) {
    const l = Math.hypot(x, z) || 1;
    for (const [r, h] of profile) pos.push(x + (x / l) * r, y + h, z + (z / l) * r);
  }
  for (let i = 0; i < path.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j,
        b = a + 1,
        c = a + n,
        d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** viga de sección rectangular entre dos puntos, con una cara hacia el piloto */
function beam(k: Kit<Slot>, slot: Slot, a: V3, b: V3, w: number, d: number) {
  const p = new THREE.Vector3(...a),
    q = new THREE.Vector3(...b),
    mid = p.clone().add(q).multiplyScalar(0.5),
    up = q.clone().sub(p),
    len = up.length(),
    y = up.normalize(),
    z = mid.clone().negate().addScaledVector(y, mid.dot(y)).normalize(),
    x = y.clone().cross(z);
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  k.add(slot, box(w, len, d), [mid.x, mid.y, mid.z], [e.x, e.y, e.z]);
}

function shell() {
  const k = new Kit<Slot>(0.5),
    path: V3[] = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 14 - 1;
    path.push([t * 2.9, -0.84 + t * t * 0.1, -2.75 + t * t * 0.85]);
  }
  // visera acolchada, su filo de luz y el frente del tablero
  k.add(
    'pad',
    sweep(path, [
      [0.9, -0.12],
      [0.35, 0.02],
      [0.06, 0.05],
      [-0.04, 0.02],
      [-0.06, -0.05],
      [0, -0.09],
    ]),
  );
  k.add(
    'light',
    sweep(path, [
      [-0.005, -0.09],
      [-0.012, -0.108],
    ]),
  );
  k.add(
    'frame',
    sweep(path, [
      [0, -0.1],
      [-0.1, -0.3],
      [-0.42, -0.5],
      [-0.62, -1.1],
    ]),
  );
  for (let i = 1; i < 28; i += 1) {
    const [x, y, z] = path[i],
      l = Math.hypot(x, z),
      q = (r: number, h: number): V3 => [x + (x / l) * r, y + h, z + (z / l) * r];
    if (Math.abs(x) > 0.5 && Math.abs(x) < 2.4)
      k.add(i % 5 ? 'pad' : 'lamp', box(0.09, 0.03, 0.05), q(-0.06, -0.19), [0.5, Math.atan2(-x, -z), 0]);
  }
  for (const s of [-1, 1]) {
    // parantes: metal por fuera, junta oscura y un hilo de luz hacia el cristal
    const foot: V3 = [s * 2.42, -0.86, -1.95],
      knee: V3 = [s * 2.12, 0.35, -2.2],
      top: V3 = [s * 1.24, 1.32, -2.3];
    for (const [a, b] of [
      [foot, knee],
      [knee, top],
    ] as [V3, V3][]) {
      const off = (v: V3, dx: number): V3 => [v[0] + s * dx, v[1], v[2]];
      beam(k, 'frame', off(a, 0.09), off(b, 0.09), 0.2, 0.13);
      beam(k, 'pad', off(a, -0.03), off(b, -0.03), 0.07, 0.18);
      beam(k, 'light', off(a, -0.072), off(b, -0.072), 0.012, 0.03);
    }
    k.add('trim', new THREE.CylinderGeometry(0.075, 0.075, 0.1, 20).rotateX(Math.PI / 2), [
      knee[0] + s * 0.09,
      knee[1],
      knee[2] + 0.09,
    ]);
    // parante trasero, casi fuera de la vista: da profundidad al girar
    beam(k, 'frame', [s * 2.3, -0.7, -1.1], [s * 1.3, 1.35, -1.25], 0.2, 0.16);
    // soporte de la pantalla
    beam(k, 'frame', [s * 1.66, -1, -2.62], [s * 1.66, -0.62, -2.56], 0.26, 0.09);
  }
  beam(k, 'frame', [-1.34, 1.36, -2.3], [1.34, 1.36, -2.3], 0.24, 0.16);
  beam(k, 'pad', [-1.24, 1.22, -2.28], [1.24, 1.22, -2.28], 0.06, 0.18);
  beam(k, 'light', [-1.2, 1.185, -2.27], [1.2, 1.185, -2.27], 0.012, 0.03);
  for (let i = -3; i <= 3; i++) k.add(i % 3 ? 'trim' : 'lamp', box(0.09, 0.05, 0.04), [i * 0.2, 1.31, -2.19]);
  return k.build();
}

export class Cockpit {
  readonly group = new THREE.Group();
  private mats: Record<Slot, THREE.MeshStandardMaterial | THREE.MeshBasicMaterial>;
  private screens: {
    rig: THREE.Group;
    side: number;
    draw: CanvasRenderingContext2D;
    map: THREE.CanvasTexture;
    face: THREE.MeshBasicMaterial;
  }[];
  private wait = 0;
  private color = '#5cc8ff';

  constructor() {
    const metal = (color: number, metalness: number, roughness: number, k: number) =>
      new THREE.MeshStandardMaterial({
        ...panels(),
        color,
        metalness,
        roughness,
        normalScale: relief(k),
        envMapIntensity: 0.75,
        side: THREE.DoubleSide,
      });
    this.mats = {
      frame: metal(0x8fa0c4, 0.75, 0.62, 0.5),
      pad: new THREE.MeshStandardMaterial({
        color: 0x1b2744,
        metalness: 0.15,
        roughness: 0.72,
        envMapIntensity: 0.6,
        side: THREE.DoubleSide,
      }),
      trim: new THREE.MeshStandardMaterial({ color: 0xe2b23a, metalness: 0.95, roughness: 0.3, envMapIntensity: 0.8 }),
      light: new THREE.MeshBasicMaterial(),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.2, 0.5) }),
    };
    for (const [slot, geo] of Object.entries(shell()) as [Slot, THREE.BufferGeometry][])
      this.group.add(new THREE.Mesh(geo, this.mats[slot]));
    this.screens = [-1, 1].map(side => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const g = new THREE.Group(),
        look = new THREE.MeshBasicMaterial({ map, fog: false }),
        face = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.55), look);
      const rimGeo = new Kit<'a'>(1.2).add('a', box(1.02, 0.63, 0.06), [0, 0, -0.035]).build().a!;
      g.add(new THREE.Mesh(rimGeo, this.mats.frame), face);
      g.position.set(side * 1.62, -0.42, -2.42);
      g.lookAt(0, 0.1, 0);
      this.group.add(g);
      return { rig: g, side, draw: c.getContext('2d')!, map, face: look };
    });
    this.group.traverse(o => {
      o.frustumCulled = false;
    });
    this.group.visible = false;
    this.tint(this.color);
  }
  tint(color: string) {
    this.color = color;
    (this.mats.light as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(1.7);
  }

  /** enciende el tablero: 0 a oscuras, 1 como siempre */
  power(k: number) {
    (this.mats.light as THREE.MeshBasicMaterial).color.set(this.color).multiplyScalar(1.7 * k);
    (this.mats.lamp as THREE.MeshBasicMaterial).color.setRGB(1.5, 1.2, 0.5).multiplyScalar(k);
    for (const { face } of this.screens) face.color.setScalar(k);
  }

  /** va colgada de la cámara; el tamaño compensa el campo de visión para que el marco no se mueva al acelerar */
  update(dt: number, cam: THREE.PerspectiveCamera, on: boolean, env: THREE.Texture | null, read: () => Reading) {
    this.group.visible = on;
    if (!on) {
      this.wait = 0;
      return;
    }
    for (const m of [this.mats.frame, this.mats.pad, this.mats.trim] as THREE.MeshStandardMaterial[])
      if (m.envMap !== env) {
        m.envMap = env;
        m.needsUpdate = true;
      }
    const s = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / 0.6;
    this.group.scale.set(s * THREE.MathUtils.clamp(cam.aspect / 1.756, 0.5, 1.35), s, 1);
    // en vertical las pantallas se acercan y se encogen, sin deformarse, para que entren enteras
    const thin = cam.aspect < 1;
    for (const q of this.screens) {
      q.rig.position.set(q.side * (thin ? 0.72 : 1.62), thin ? -0.5 : -0.42, -2.42);
      q.rig.scale.y = thin ? 0.5 : 1;
    }
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.12;
    this.paint(read());
  }

  private paint(r: Reading) {
    const [a, b] = this.screens,
      base = (g: CanvasRenderingContext2D) => {
        const f = g.createLinearGradient(0, 0, 0, H);
        f.addColorStop(0, '#0d2c66');
        f.addColorStop(1, '#061433');
        g.fillStyle = f;
        g.fillRect(0, 0, W, H);
        g.strokeStyle = 'rgba(120,180,255,0.13)';
        g.lineWidth = 1;
        for (let x = 32; x < W; x += 32) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, H);
          g.stroke();
        }
      };
    const big = "800 92px 'Saira Extra Condensed', sans-serif",
      small = "600 24px 'Inter Tight', sans-serif";
    {
      // velocidad y altura
      const g = a.draw;
      base(g);
      const k = Math.min(1, r.speed / 420);
      g.lineCap = 'round';
      g.lineWidth = 20;
      g.strokeStyle = 'rgba(130,180,255,0.2)';
      g.beginPath();
      g.arc(150, 168, 104, Math.PI * 0.8, Math.PI * 2.2);
      g.stroke();
      if (k > 0.01) {
        g.strokeStyle = k > 0.8 ? '#fdda24' : this.color;
        g.beginPath();
        g.arc(150, 168, 104, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * k));
        g.stroke();
      }
      g.textAlign = 'center';
      g.fillStyle = '#fff';
      g.font = big;
      g.fillText(String(Math.round(r.speed)), 150, 198);
      g.font = small;
      g.fillStyle = '#a9c8ff';
      g.fillText(tr('velocidad'), 150, 270);
      g.textAlign = 'left';
      g.fillText(tr('altura'), 312, 66);
      g.fillText(tr('rumbo'), 312, 188);
      g.fillStyle = '#fff';
      g.font = "800 64px 'Saira Extra Condensed', sans-serif";
      g.fillText(String(Math.round(r.alt)), 312, 124);
      g.fillText(`${Math.round(((((-r.yaw * 180) / Math.PI) % 360) + 360) % 360)}°`, 312, 246);
      a.map.needsUpdate = true;
    }
    {
      // radar: el morro mira hacia arriba
      const g = b.draw,
        X = 150,
        Y = 150,
        R = 128;
      base(g);
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(130,180,255,0.4)';
      for (const q of [1, 0.66, 0.33]) {
        g.beginPath();
        g.arc(X, Y, R * q, 0, 7);
        g.stroke();
      }
      const c = Math.cos(r.yaw),
        s = Math.sin(r.yaw),
        at = (p: { x: number; z: number }) => {
          const x = p.x - r.at.x,
            z = p.z - r.at.z;
          return [((x * c - z * s) / RANGE) * R, ((x * s + z * c) / RANGE) * R] as const;
        };
      g.fillStyle = 'rgba(130,180,255,0.12)';
      g.beginPath();
      g.moveTo(X, Y);
      g.arc(X, Y, R, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
      g.fill();
      for (const p of r.near) {
        if (Math.abs((p.y ?? 0) - r.at.y) > RANGE) continue;
        const [x, y] = at(p);
        if (Math.hypot(x, y) > R - 4) continue;
        g.fillStyle = '#9fd0ff';
        g.beginPath();
        g.arc(X + x, Y + y, Math.max(2.5, Math.min(7, p.size * 0.22)), 0, 7);
        g.fill();
      }
      if (r.goal) {
        let [x, y] = at(r.goal);
        const l = Math.hypot(x, y);
        if (l > R - 8) {
          x *= (R - 8) / l;
          y *= (R - 8) / l;
        }
        g.strokeStyle = '#fdda24';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(X + x, Y + y, 11, 0, 7);
        g.stroke();
      }
      g.fillStyle = this.color;
      g.beginPath();
      g.moveTo(X, Y - 13);
      g.lineTo(X + 9, Y + 10);
      g.lineTo(X - 9, Y + 10);
      g.fill();
      g.font = small;
      g.fillStyle = '#a9c8ff';
      g.fillText(r.name ? tr('Enfrente') : tr('Radar'), 306, 66);
      g.fillStyle = '#fff';
      g.font = "800 44px 'Saira Extra Condensed', sans-serif";
      if (r.name) {
        g.fillText(r.name.toUpperCase(), 306, 116, 192);
        g.fillStyle = '#fdda24';
        g.font = "800 64px 'Saira Extra Condensed', sans-serif";
        g.fillText(String(Math.round(r.dist)), 306, 190);
        g.font = small;
        g.fillStyle = '#a9c8ff';
        g.fillText(tr('distancia'), 306, 226);
      } else g.fillText(tr('Sin objetivo').toUpperCase(), 306, 116, 192);
      b.map.needsUpdate = true;
    }
  }
}

// Mercado Central: estación comercial neutral en el centro del mapa. Plataforma dorada, torre con anillo
// giratorio de muelles, tres "monedas" de los recursos orbitando y la zona de acceso marcada en el suelo, que
// se ilumina cuando tienes flota dentro y puedes comerciar.
import * as THREE from 'three';
import { box, cyl, Kit, ring } from '../conquest/models';
import { tr } from '../i18n';
import { MARKET } from '../sim/defs';
import { assemble, type Paint } from './forge';

const GOLD = new THREE.Color('#fdda24');
const RES_COLORS = ['#fdda24', '#d0946a', '#5cc8ff'];

export class MarketView {
  private group = new THREE.Group();
  private ring: THREE.Group;
  private coins: THREE.Group;
  private zone: THREE.Mesh;
  private zoneMat: THREE.MeshBasicMaterial;
  private sign: THREE.Mesh;

  constructor(private scene: THREE.Scene) {
    const { x, z } = MARKET.pos;
    const R = MARKET.radius;
    this.group.position.set(x, 0, z);
    const hull = new THREE.MeshStandardMaterial({ color: 0x8d94a6, metalness: 0.6, roughness: 0.42 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1f2e, metalness: 0.7, roughness: 0.4 });
    const gold = new THREE.MeshStandardMaterial({
      color: GOLD,
      metalness: 0.8,
      roughness: 0.25,
      emissive: GOLD,
      emissiveIntensity: 0.25,
    });
    const glow = new THREE.MeshBasicMaterial({ color: GOLD.clone().multiplyScalar(2) });

    // plataforma en terrazas, lonja con ventanas y cúpula: mismas placas y desgaste que las estaciones
    const k = new Kit<Paint>(0.12);
    k.add('dark', cyl(R, R * 1.06, 1.8, 48), [0, 0.6, 0])
      .add('dark', cyl(R * 0.7, R * 0.35, 5, 32), [0, -2.7, 0])
      .add('hull', cyl(R * 0.95, R * 0.98, 0.5, 48), [0, 1.7, 0]);
    k.add('dark', cyl(R * 0.6, R * 0.64, 1.1, 40), [0, 2.3, 0])
      .add('gold', ring(R * 1.0, 0.16), [0, 1.62, 0])
      .add('gold', ring(R * 0.62, 0.12), [0, 2.9, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2,
        x = Math.cos(a),
        z = Math.sin(a);
      // pistas de aterrizaje con su cruz de luz y pasarelas hacia la torre
      k.add('dark', cyl(2.7, 2.9, 0.5, 24), [x * R * 0.79, 2.1, z * R * 0.79]).add('gold', ring(2.5, 0.07), [
        x * R * 0.79,
        2.4,
        z * R * 0.79,
      ]);
      k.add('warm', box(2.2, 0.05, 0.2), [x * R * 0.79, 2.4, z * R * 0.79], [0, -a, 0]).add(
        'warm',
        box(0.2, 0.05, 2.2),
        [x * R * 0.79, 2.4, z * R * 0.79],
        [0, -a, 0],
      );
      const b = a + Math.PI / 8;
      k.add('hull', box(R * 0.36, 0.9, 1.1), [Math.cos(b) * R * 0.78, 2.3, Math.sin(b) * R * 0.78], [0, -b, 0]).add(
        'dark',
        box(1.6, 3.6, 1.6),
        [Math.cos(b) * R * 0.95, 2.2, Math.sin(b) * R * 0.95],
        [0, -b, 0],
      );
      k.add('glow', box(0.3, 0.3, 0.3), [Math.cos(b) * R * 0.95, 4.2, Math.sin(b) * R * 0.95]);
    }
    k.add('hull', cyl(6, 7.6, 5.4, 24), [0, 5.2, 0])
      .add('dark', cyl(6.4, 6.4, 0.5, 24), [0, 8, 0])
      .add('hull', cyl(4.6, 5.9, 5, 24), [0, 10.6, 0])
      .add('dark', cyl(5, 5, 0.6, 24), [0, 13.2, 0]);
    for (const [r, y, n] of [
      [7.1, 4.6, 30],
      [6.6, 6.1, 30],
      [5.55, 9.6, 24],
      [5.15, 11.2, 24],
    ] as const)
      for (let i = 0; i < n; i++) {
        if ((i * 7 + n) % 5 === 0) continue; // alguna ventana apagada
        const a = (i / n) * Math.PI * 2;
        k.add('warm', box(0.12, 0.5, 0.42), [Math.cos(a) * r, y, Math.sin(a) * r], [0, -a, 0]);
      }
    k.add('gold', new THREE.SphereGeometry(4.3, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), [0, 13.4, 0]);
    for (let i = 0; i < 6; i++)
      k.add('dark', new THREE.TorusGeometry(4.34, 0.09, 6, 24, Math.PI), [0, 13.4, 0], [0, (i * Math.PI) / 6, 0]);
    k.add('dark', cyl(0.14, 0.34, 8, 8), [0, 21, 0]).add('dark', cyl(0.8, 0.8, 0.2, 12), [0, 20, 0]);
    assemble([{ model: k.build() }], -1, [], this.group);
    this.group.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), glow), 0, 25.2, 0));

    // anillo de muelles que gira: brazos con naves de carga atracadas
    this.ring = new THREE.Group();
    this.ring.position.y = 9;
    const torus = new THREE.Mesh(new THREE.TorusGeometry(R * 0.78, 0.6, 8, 64), hull);
    torus.rotation.x = Math.PI / 2;
    this.ring.add(torus);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(R * 0.78 - 6, 0.5, 0.8), dark);
      arm.position.set(Math.cos(a) * (R * 0.39 + 3), 0, Math.sin(a) * (R * 0.39 + 3));
      arm.rotation.y = -a;
      this.ring.add(arm);
      const pod = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 1.6), i % 2 ? gold : hull);
      pod.position.set(Math.cos(a) * R * 0.78, 1.2, Math.sin(a) * R * 0.78);
      pod.rotation.y = -a;
      this.ring.add(pod);
      this.ring.add(
        at(
          new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), glow),
          Math.cos(a) * R * 0.78,
          2.3,
          Math.sin(a) * R * 0.78,
        ),
      );
    }
    this.group.add(this.ring);

    // las tres monedas de los recursos
    this.coins = new THREE.Group();
    this.coins.position.y = 17;
    RES_COLORS.forEach((c, i) => {
      const col = new THREE.Color(c);
      const coin = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.5, 0),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.9,
          metalness: 0.5,
          roughness: 0.3,
        }),
      );
      const a = (i / 3) * Math.PI * 2;
      coin.position.set(Math.cos(a) * 8, 0, Math.sin(a) * 8);
      this.coins.add(coin);
    });
    this.group.add(this.coins);

    // zona de acceso: hasta dónde tiene que llegar tu flota para comerciar
    this.zoneMat = new THREE.MeshBasicMaterial({
      color: GOLD.clone().multiplyScalar(1.4),
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.zone = new THREE.Mesh(new THREE.RingGeometry(MARKET.reach - 0.8, MARKET.reach, 128), this.zoneMat);
    this.zone.rotation.x = -Math.PI / 2;
    this.zone.position.y = 0.4;
    this.group.add(this.zone);
    // rótulo holográfico que mira a la cámara
    this.sign = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 6.5),
      new THREE.MeshBasicMaterial({ map: signTexture(), transparent: true, depthWrite: false }),
    );
    this.sign.position.y = 31;
    this.group.add(this.sign);
    scene.add(this.group);
  }

  update(t: number, dt: number, camera: THREE.Camera, access: boolean) {
    this.ring.rotation.y += dt * 0.22;
    this.coins.rotation.y -= dt * 0.6;
    this.coins.children.forEach((c, i) => {
      c.rotation.y += dt * 2;
      c.position.y = Math.sin(t * 1.5 + i * 2) * 1.2;
    });
    const target = access ? 0.75 + Math.sin(t * 4) * 0.15 : 0.22;
    this.zoneMat.opacity += (target - this.zoneMat.opacity) * Math.min(1, dt * 5);
    this.sign.quaternion.copy(camera.quaternion);
  }

  dispose() {
    this.scene.remove(this.group);
  }
}

function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

function signTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(8,10,20,0.75)';
  g.beginPath();
  g.roundRect(4, 4, 504, 120, 60);
  g.fill();
  g.strokeStyle = '#fdda24';
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = '#fdda24';
  g.font = '700 44px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(tr('Mercado Central').toUpperCase(), 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

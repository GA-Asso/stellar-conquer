// Gotas y monedas que vuelan en arco de un sitio a otro. Cada tipo se dibuja de una sola vez y, si no vuela nada, no cuesta nada.
import * as THREE from 'three';

export interface Flight {
  /** cuántas y cada cuánto sale una */ n: number;
  gap?: number;
  /** segundos antes de la primera */ wait?: number;
  /** altura del arco y segundos de vuelo */ lift: number;
  span: number;
  size?: number;
  /** color al llegar, si se transforma por el camino */ to?: string;
  /** al llegar cada una */ land?: () => void;
}
interface Bit {
  a: THREE.Vector3;
  b: THREE.Vector3;
  t: number;
  o: Flight;
  from: THREE.Color;
  to: THREE.Color;
  spin: number;
}
const UP = new THREE.Vector3(0, 1, 0);

/** `spin`: giran como monedas; si no, se estiran como gotas */
export function buildStream(
  geo: THREE.BufferGeometry,
  max: number,
  spin: boolean,
  mat: THREE.Material | THREE.Material[] = new THREE.MeshBasicMaterial(),
) {
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.count = 0;
  mesh.setColorAt(0, new THREE.Color('#ffffff'));
  let bits: Bit[] = [];
  const at = new THREE.Vector3(),
    dir = new THREE.Vector3(),
    size = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    m = new THREE.Matrix4(),
    c = new THREE.Color(),
    e = new THREE.Euler();
  return {
    mesh,
    send(a: THREE.Vector3, b: THREE.Vector3, color: string, o: Flight) {
      const from = new THREE.Color(color),
        to = new THREE.Color(o.to ?? color);
      for (let i = 0; i < o.n && bits.length < max; i++)
        bits.push({
          a: a.clone(),
          b: b.clone(),
          t: -(o.wait ?? 0) - i * (o.gap ?? 0),
          o,
          from,
          to,
          spin: Math.random() * 6,
        });
    },
    tick(dt: number) {
      if (!bits.length) {
        mesh.visible = false;
        return;
      }
      let i = 0;
      for (const f of bits) {
        f.t += dt;
        const k = f.t / f.o.span;
        if (k < 0 || k >= 1) continue;
        at.lerpVectors(f.a, f.b, k);
        at.y += f.o.lift * 4 * k * (1 - k);
        dir.subVectors(f.b, f.a);
        dir.y += f.o.lift * 4 * (1 - 2 * k);
        dir.normalize();
        // nacen y se hunden sin aparecer de golpe
        const s = (f.o.size ?? 1) * Math.min(1, k * 7, (1 - k) * 7 + 0.25);
        if (spin) turn.setFromEuler(e.set(f.t * 7 + f.spin, f.spin, f.t * 4));
        else turn.setFromUnitVectors(UP, dir);
        mesh.setMatrixAt(i, m.compose(at, turn, size.set(s, spin ? s : s * 1.6, s)));
        mesh.setColorAt(
          i,
          c
            .copy(f.from)
            .lerp(f.to, THREE.MathUtils.smoothstep(k, 0.35, 0.65))
            .multiplyScalar(spin ? 1 : 1.7),
        );
        i++;
      }
      mesh.count = i;
      mesh.visible = i > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      const done = bits.filter(f => f.t >= f.o.span);
      if (done.length) {
        bits = bits.filter(f => f.t < f.o.span);
        for (const f of done) f.o.land?.();
      }
    },
  };
}

/** un letrero que flota sobre algo (escribe su profundidad para que la bruma no lo borre): una cantidad y, debajo, qué es. Aparece con un pequeño salto y se va solo */
export function buildTag(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 208;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, alphaTest: 0.06, fog: false }));
  sprite.material.color.setScalar(1.15);
  sprite.visible = false;
  sprite.renderOrder = 4;
  let left = 0,
    k = 0,
    said = '';
  return {
    sprite,
    /** `seconds`: cuánto se queda; 0 lo retira */
    show(text: string, sub: string, color: string, seconds: number) {
      left = seconds;
      if (!seconds || said === text + sub) return;
      said = text + sub;
      const x = canvas.getContext('2d')!;
      x.clearRect(0, 0, 512, 208);
      x.textAlign = 'center';
      x.lineJoin = 'round';
      x.strokeStyle = 'rgba(6, 10, 26, 0.88)';
      const line = (t: string, y: number, font: string, width: number, fill: string) => {
        x.font = font;
        x.lineWidth = width;
        x.strokeText(t, 256, y, 490);
        x.fillStyle = fill;
        x.fillText(t, 256, y, 490);
      };
      line(text, 104, "700 104px 'Saira Extra Condensed', sans-serif", 18, color);
      if (sub) line(sub, 172, "600 44px 'Inter', system-ui, sans-serif", 12, '#ffffff');
      map.needsUpdate = true;
    },
    tick(dt: number) {
      left = Math.max(0, left - dt);
      k += ((left > 0 ? 1 : 0) - k) * Math.min(1, dt * 7);
      sprite.visible = k > 0.02;
      const s = size * (k + Math.sin(k * Math.PI) * 0.16);
      sprite.scale.set(s, (s * 208) / 512, 1);
      sprite.material.opacity = Math.min(1, k * 1.4);
    },
  };
}

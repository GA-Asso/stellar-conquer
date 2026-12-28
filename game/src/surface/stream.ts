// Gotas y monedas que vuelan en arco de un sitio a otro. Cada tipo se dibuja de una sola vez y, si no vuela nada, no cuesta nada.
import * as THREE from 'three';

export interface Flight {
  /** cuántas y cada cuánto sale una */ n: number; gap?: number; /** segundos antes de la primera */ wait?: number;
  /** altura del arco y segundos de vuelo */ lift: number; span: number; size?: number;
  /** color al llegar, si se transforma por el camino */ to?: string; /** al llegar cada una */ land?: () => void;
}
interface Bit { a: THREE.Vector3; b: THREE.Vector3; t: number; o: Flight; from: THREE.Color; to: THREE.Color; spin: number }
const UP = new THREE.Vector3(0, 1, 0);

/** `spin`: giran como monedas; si no, se estiran como gotas */
export function buildStream(geo: THREE.BufferGeometry, max: number, spin: boolean) {
  const mesh = new THREE.InstancedMesh(geo, spin ? new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.65 }) : new THREE.MeshBasicMaterial(), max);
  mesh.frustumCulled = false; mesh.visible = false; mesh.count = 0; mesh.setColorAt(0, new THREE.Color('#ffffff'));
  let bits: Bit[] = [];
  const at = new THREE.Vector3(), dir = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), m = new THREE.Matrix4(), c = new THREE.Color(), e = new THREE.Euler();
  return {
    mesh,
    send(a: THREE.Vector3, b: THREE.Vector3, color: string, o: Flight) {
      const from = new THREE.Color(color), to = new THREE.Color(o.to ?? color);
      for (let i = 0; i < o.n && bits.length < max; i++) bits.push({ a: a.clone(), b: b.clone(), t: -(o.wait ?? 0) - i * (o.gap ?? 0), o, from, to, spin: Math.random() * 6 });
    },
    tick(dt: number) {
      if (!bits.length) { mesh.visible = false; return; }
      let i = 0;
      for (const f of bits) {
        f.t += dt;
        const k = f.t / f.o.span;
        if (k < 0 || k >= 1) continue;
        at.lerpVectors(f.a, f.b, k); at.y += f.o.lift * 4 * k * (1 - k);
        dir.subVectors(f.b, f.a); dir.y += f.o.lift * 4 * (1 - 2 * k); dir.normalize();
        // nacen y se hunden sin aparecer de golpe
        const s = (f.o.size ?? 1) * Math.min(1, k * 7, (1 - k) * 7 + 0.25);
        if (spin) turn.setFromEuler(e.set(f.t * 7 + f.spin, f.spin, f.t * 4)); else turn.setFromUnitVectors(UP, dir);
        mesh.setMatrixAt(i, m.compose(at, turn, size.set(s, spin ? s : s * 2, s)));
        mesh.setColorAt(i, c.copy(f.from).lerp(f.to, THREE.MathUtils.smoothstep(k, 0.35, 0.65)).multiplyScalar(spin ? 1 : 1.7)); i++;
      }
      mesh.count = i; mesh.visible = i > 0; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true;
      const done = bits.filter(f => f.t >= f.o.span); if (done.length) { bits = bits.filter(f => f.t < f.o.span); for (const f of done) f.o.land?.(); }
    },
  };
}

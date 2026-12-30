// Los brazos del robot en la cabina: la mano derecha empuja la palanca de empuje y la izquierda sujeta el mando. Solo salen en la
// cinemática de salida. Van dentro de la cabina, con sus mismas medidas: el piloto mira hacia -z.
import * as THREE from 'three';
import { Kit, loft, materialsFor, type Slot, type V3 } from '../conquest/models';

const limb = (a: V3, b: V3, r0: number, r1: number) => {
  const p = new THREE.Vector3(...a),
    q = new THREE.Vector3(...b),
    up = q.clone().sub(p),
    g = new THREE.CylinderGeometry(r1, r0, up.length(), 14);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up.normalize()));
  return { g, at: p.add(q).multiplyScalar(0.5).toArray() as V3 };
};

/** mano derecha cerrada sobre una empuñadura vertical que pasa por el origen; el antebrazo viene de atrás y de abajo */
function grip(): Kit {
  const k = new Kit(1.4),
    put = (slot: Slot, a: V3, b: V3, r0: number, r1 = r0) => {
      const { g, at } = limb(a, b, r0, r1);
      k.add(slot, g, at);
    };
  // dorso de la mano, nudillos y cuatro dedos que rodean la empuñadura
  k.add(
    'hull',
    loft(
      [
        [-0.085, 0.05, 0.075],
        [0, 0.058, 0.088],
        [0.08, 0.042, 0.07],
      ],
      12,
    ),
    [0.055, 0, 0.055],
    [0, 0.5, 0],
  );
  k.add('team', new THREE.BoxGeometry(0.02, 0.1, 0.09), [0.112, 0.01, 0.075], [0, 0.5, 0]);
  for (let i = 0; i < 4; i++) {
    const y = 0.062 - i * 0.041,
      r = 0.0195 - i * 0.0012;
    put('hull', [0.075, y, -0.015], [0.03, y, -0.062], r);
    k.add('dark', new THREE.SphereGeometry(r * 1.12, 10, 8), [0.077, y, -0.013]);
    put('hull', [0.03, y, -0.062], [-0.04, y, -0.05], r * 0.95);
    k.add('dark', new THREE.SphereGeometry(r * 1.1, 10, 8), [0.03, y, -0.063]);
    put('dark', [-0.04, y, -0.05], [-0.056, y, 0.004], r * 0.86, r * 0.7);
  }
  // pulgar por encima
  put('hull', [0.03, 0.06, 0.07], [-0.03, 0.09, 0.035], 0.024, 0.021);
  k.add('dark', new THREE.SphereGeometry(0.024, 10, 8), [-0.03, 0.09, 0.035]);
  put('dark', [-0.03, 0.09, 0.035], [-0.05, 0.075, -0.02], 0.02, 0.016);
  // muñeca y antebrazo, con sus anillos
  const wrist: V3 = [0.07, -0.02, 0.13],
    elbow: V3 = [0.24, -0.34, 0.78],
    on = (t: number): V3 => wrist.map((v, i) => v + (elbow[i] - v) * t) as V3;
  put('dark', [0.06, -0.005, 0.09], on(0.12), 0.042, 0.05);
  put('hull', on(0.1), on(0.62), 0.062, 0.088);
  put('team', on(0.2), on(0.26), 0.072, 0.075);
  put('gold', on(0.6), on(0.635), 0.093, 0.093);
  put('dark', on(0.62), on(1), 0.07, 0.066);
  for (const s of [-1, 1])
    put(
      'dark',
      [on(0.14)[0] + s * 0.045, on(0.14)[1] + 0.045, on(0.14)[2]],
      [on(0.6)[0] + s * 0.06, on(0.6)[1] + 0.075, on(0.6)[2]],
      0.01,
    );
  return k;
}

/** `push` 0..1 lleva la palanca de empuje hasta el fondo; `away` 0..1 baja los brazos fuera de la vista al tomar el mando */
export function buildCrew(color: THREE.Color) {
  const group = new THREE.Group(),
    mats = materialsFor(color),
    parts = grip().build(),
    set = (to: THREE.Object3D, model: Partial<Record<Slot, THREE.BufferGeometry>>) => {
      for (const [slot, g] of Object.entries(model) as [Slot, THREE.BufferGeometry][]) {
        const m = new THREE.Mesh(g, mats[slot]);
        m.frustumCulled = false;
        to.add(m);
      }
    };
  // la palanca gira sobre su eje, metido en el tablero; el mando de la izquierda está fijo
  const stick = (high: number) => {
      const k = new Kit(1.4);
      k.add('dark', new THREE.CylinderGeometry(0.03, 0.036, 0.24, 16), [0, high, 0])
        .add('gold', new THREE.CylinderGeometry(0.037, 0.037, 0.018, 16), [0, high + 0.125, 0])
        .add('glow', new THREE.CylinderGeometry(0.02, 0.024, 0.018, 16), [0, high + 0.142, 0])
        .add('hull', new THREE.CylinderGeometry(0.018, 0.026, high, 12), [0, high / 2, 0]);
      return k.build();
    },
    HIGH = 0.52;
  const [right, left] = [1, -1].map(s => {
    const lever = new THREE.Group(),
      hand = new THREE.Group();
    set(lever, stick(HIGH));
    set(hand, parts);
    hand.scale.x = s;
    hand.position.y = HIGH;
    lever.add(hand);
    lever.position.set(s * 0.56, -1.1, -1.62);
    group.add(lever);
    return { lever, hand };
  });
  // la base de cada mando
  const base = new Kit(1.4);
  base
    .pair('dark', new THREE.BoxGeometry(0.34, 0.2, 0.62), [0.56, -1.15, -1.66])
    .pair('gold', new THREE.BoxGeometry(0.03, 0.03, 0.56), [0.42, -1.04, -1.66])
    .pair('glow', new THREE.BoxGeometry(0.014, 0.012, 0.46), [0.69, -1.045, -1.66]);
  set(group, base.build());
  return {
    group,
    update(t: number, push: number, away = 0) {
      group.position.y = -away * 1.1;
      right.lever.rotation.x = 0.34 - push * 0.72;
      left.lever.rotation.x = 0.06 + Math.sin(t * 1.1) * 0.02 - push * 0.08;
      // las manos acompañan sin que el antebrazo gire entero
      right.hand.rotation.x = -(0.34 - push * 0.72) * 0.75;
      left.hand.rotation.x = -0.05;
    },
    dispose() {
      group.removeFromParent();
      group.traverse(o => (o as THREE.Mesh).geometry?.dispose());
      for (const m of Object.values(mats)) m.dispose();
    },
  };
}

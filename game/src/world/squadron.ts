// Cazas que salen de la nave nodriza. Un solo dibujo por material para toda la escuadra, y vuelos calculados a partir
// del tiempo: cada nave sigue una curva desde el hangar hasta una órbita alrededor de su planeta.
import * as THREE from 'three';
import { fighter, materialsFor } from '../conquest/models';

export class Squadron {
  readonly group = new THREE.Group();
  private meshes: THREE.InstancedMesh[];
  private dummy = new THREE.Object3D();
  constructor(
    readonly count: number,
    color: THREE.Color,
  ) {
    const mats = materialsFor(color);
    this.meshes = Object.entries(fighter()).map(
      ([slot, geo]) => new THREE.InstancedMesh(geo, mats[slot as keyof typeof mats], count),
    );
    for (const m of this.meshes) {
      m.frustumCulled = false;
      this.group.add(m);
    }
    for (let i = 0; i < count; i++) this.hide(i);
  }
  set(i: number, at: THREE.Vector3, ahead: THREE.Vector3, scale: number, roll = 0) {
    this.dummy.position.copy(at);
    this.dummy.lookAt(ahead);
    this.dummy.rotateZ(roll);
    this.dummy.scale.setScalar(scale);
    this.dummy.updateMatrix();
    for (const m of this.meshes) {
      m.setMatrixAt(i, this.dummy.matrix);
      m.instanceMatrix.needsUpdate = true;
    }
  }
  hide(i: number) {
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (const m of this.meshes) {
      m.setMatrixAt(i, this.dummy.matrix);
      m.instanceMatrix.needsUpdate = true;
    }
  }
  dispose() {
    this.group.removeFromParent();
    for (const m of this.meshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }
}

/** órbita inclinada alrededor de un planeta */
export class Orbit {
  private u = new THREE.Vector3();
  private v = new THREE.Vector3();
  constructor(
    readonly center: THREE.Vector3,
    readonly radius: number,
    readonly speed: number,
    private phase: number,
    tilt: number,
    turn: number,
  ) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ'));
    this.u.set(1, 0, 0).applyQuaternion(q);
    this.v.set(0, 0, 1).applyQuaternion(q);
  }
  at(t: number, out: THREE.Vector3) {
    const a = this.phase + t * this.speed;
    return out
      .copy(this.center)
      .addScaledVector(this.u, Math.cos(a) * this.radius)
      .addScaledVector(this.v, Math.sin(a) * this.radius);
  }
}

const p1 = new THREE.Vector3(),
  p2 = new THREE.Vector3(),
  p3 = new THREE.Vector3();
/** curva del hangar a la órbita: sale por la boca y entra ya en la dirección de giro. `k` va de 0 a 1 */
export function approach(from: THREE.Vector3, out: THREE.Vector3, orbit: Orbit, k: number, res: THREE.Vector3) {
  const reach = from.distanceTo(orbit.center) * 0.4;
  orbit.at(0, p3);
  orbit.at(0.01, p2).sub(p3).normalize().multiplyScalar(-reach).add(p3);
  p1.copy(from).addScaledVector(out, reach);
  const m = 1 - k;
  return res
    .set(0, 0, 0)
    .addScaledVector(from, m * m * m)
    .addScaledVector(p1, 3 * m * m * k)
    .addScaledVector(p2, 3 * m * k * k)
    .addScaledVector(p3, k * k * k);
}

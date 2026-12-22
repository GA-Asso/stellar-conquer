// Nave del piloto en el Universo: la nave insignia de Conquista, pintada del color de su bando.
import * as THREE from 'three';
import { flagship, materials, type Slot } from '../conquest/models';

export interface PilotShip {
  group: THREE.Group;
  /** posición local de las toberas, para que la estela nazca detrás */
  tail: THREE.Vector3;
  /** color del bando y, si la hay, de la skin equipada (tiñe los detalles dorados) */
  paint(team: string | null, skin: string | null): void;
  tick(t: number, speed01: number): void;
}

export function buildPilotShip(): PilotShip {
  const group = new THREE.Group(), mats = materials(-1) as Record<Slot, THREE.MeshStandardMaterial>;
  const model = flagship();
  for (const [slot, geo] of Object.entries(model) as [Slot, THREE.BufferGeometry][]) group.add(new THREE.Mesh(geo, mats[slot]));
  const box = new THREE.Box3().setFromObject(group);
  // llamas de los motores, que se alargan con la velocidad
  const flame = new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
  const cone = new THREE.ConeGeometry(0.62, 1, 18, 1, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2);
  const flames = [-1, 1].map(s => { const f = new THREE.Mesh(cone, flame); f.position.set(s * 0.8, 0, box.min.z + 0.3); group.add(f); return f; });
  const gold = mats.gold.color.clone();
  return {
    group, tail: new THREE.Vector3(0, 0, box.min.z - 0.4),
    paint(team, skin) {
      const c = new THREE.Color(team ?? '#aab2c8');
      mats.hull.color.set(0xe6e9f2).lerp(c, 0.12);
      mats.team.color.copy(c); mats.team.emissive.copy(c); mats.glass.emissive.copy(c);
      mats.glow.color.copy(c).multiplyScalar(2.2);
      mats.engine.color.copy(c).lerp(new THREE.Color('#ffffff'), 0.5).multiplyScalar(2.4);
      flame.color.copy(c).lerp(new THREE.Color('#9fe0ff'), 0.4).multiplyScalar(1.3);
      if (skin) mats.gold.color.set(skin); else mats.gold.color.copy(gold);
    },
    tick(t, k) {
      for (const f of flames) f.scale.set(1, 1, 0.5 + k * 5 + Math.sin(t * 38) * 0.12);
      flame.opacity = 0.16 + k * 0.3;
    },
  };
}

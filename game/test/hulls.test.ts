import { expect, test } from 'vitest';
import * as THREE from 'three';
import { hull } from '../src/world/mothership';
import { SHIPS } from '../src/world/shipyard';

/** caras de materiales distintos que miran al mismo lado, se tapan y están casi a la misma altura: parpadean al girar la nave */
function fights(parts: Partial<Record<string, THREE.BufferGeometry>>, gap = 0.02) {
  const faces = Object.entries(parts).flatMap(([slot, g]) => {
    const p = g!.attributes.position,
      out: { slot: string; t: THREE.Triangle; n: THREE.Vector3; box: THREE.Box3; area: number }[] = [];
    for (let i = 0; i < p.count; i += 3) {
      const t = new THREE.Triangle(
          ...([0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(p, i + k)) as [
            THREE.Vector3,
            THREE.Vector3,
            THREE.Vector3,
          ]),
        ),
        area = t.getArea();
      if (area > 0.02)
        out.push({
          slot,
          t,
          area,
          n: t.getNormal(new THREE.Vector3()),
          box: new THREE.Box3().setFromPoints([t.a, t.b, t.c]).expandByScalar(gap),
        });
    }
    return out;
  });
  const bad = new Set<string>(),
    at = new THREE.Vector3(),
    foot = new THREE.Vector3();
  for (const f of faces)
    for (const g of faces) {
      if (f.slot >= g.slot || f.n.dot(g.n) < 0.999 || !f.box.intersectsBox(g.box)) continue;
      // el triángulo pequeño se prueba en varios puntos contra el otro
      const [small, big] = f.area < g.area ? [f, g] : [g, f];
      for (const [u, v] of [
        [1 / 3, 1 / 3],
        [0.7, 0.15],
        [0.15, 0.7],
        [0.15, 0.15],
      ]) {
        at.copy(small.t.a)
          .multiplyScalar(u)
          .addScaledVector(small.t.b, v)
          .addScaledVector(small.t.c, 1 - u - v);
        const d = at.clone().sub(big.t.a).dot(big.n);
        if (Math.abs(d) < gap && big.t.containsPoint(foot.copy(at).addScaledVector(big.n, -d))) {
          bad.add(`${f.slot}/${g.slot} en ${at.toArray().map(x => x.toFixed(1))} (${Math.abs(d).toFixed(3)})`);
          break;
        }
      }
    }
  return [...bad];
}

test('ninguna nave tiene dos piezas a la misma altura, que parpadearían al girar', () => {
  for (const s of SHIPS) expect(fights(hull(s.id).parts), s.name).toEqual([]);
});

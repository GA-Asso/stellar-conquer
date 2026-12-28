// Un puesto que da la cara: cuando alguien se acerca por un lado o por detrás, gira hasta quedar de frente. Así las pantallas, los
// letreros y los botones se leen vengas de donde vengas. Los claros donde se levantan son llanos y redondos: girar no los entierra.
import * as THREE from 'three';
import type { Spot } from './ground';

/** segundos que tarda en girar, desde dónde se entera de que vienes y desde dónde ya estás delante */
export const TURN = 1.1,
  FAR = 32,
  BESIDE = 15;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  ease = (k: number) => k * k * (3 - 2 * k);
/** cuánto puede desviarse antes de volver a girar: de lejos se afina; de cerca solo si de verdad lo estás viendo de lado */
export const slack = (d: number) => (d < BESIDE ? 0.95 : 0.45);

export type Stand = ReturnType<typeof buildStand>;
/** `side`: hacia dónde mira al principio, como ángulo (0 = +x, π/2 = +z) */
export function buildStand(at: Spot, y: number, side: number) {
  const g = new THREE.Group(),
    live: { p: THREE.Vector3; local: THREE.Vector3 }[] = [],
    first = side;
  let from = side,
    to = side,
    k = 1;
  const place = () => {
    const e = ease(k),
      a = from + wrap(to - from) * e;
    g.position.set(at.x, y + Math.sin(e * Math.PI) * 0.5, at.z);
    g.rotation.y = Math.PI / 2 - a;
    g.updateMatrixWorld(true);
    for (const l of live) g.localToWorld(l.p.copy(l.local));
    return a;
  };
  place();
  return {
    g,
    y,
    x: at.x,
    z: at.z,
    /** hacia dónde mira, o mirará en cuanto termine de girar */ get side() {
      return to;
    },
    /** cuánto ha girado desde el principio, y si se está moviendo */ get turned() {
      return wrap(from + wrap(to - from) * ease(k) - first);
    },
    get moving() {
      return k < 1;
    },
    world: (x: number, h: number, z = 0) => g.localToWorld(new THREE.Vector3(x, h, z)),
    /** como `world`, pero el punto sigue al puesto cuando gira */
    fix(x: number, h: number, z = 0) {
      const l = { p: new THREE.Vector3(), local: new THREE.Vector3(x, h, z) };
      live.push(l);
      return g.localToWorld(l.p.copy(l.local));
    },
    /** `held`: hay un plano o una carrera en marcha y nada nuevo debe moverse. Dice si cambió de sitio */
    face(me: { x: number; z: number }, dt: number, held: boolean, calm: boolean): boolean {
      const dx = me.x - at.x,
        dz = me.z - at.z,
        d = Math.hypot(dx, dz),
        want = Math.atan2(dz, dx);
      if (k >= 1 && !held && d < FAR && d > 5 && Math.abs(wrap(want - to)) > slack(d)) {
        from = to;
        to = want;
        k = 0;
      }
      if (k >= 1) return false;
      k = calm ? 1 : Math.min(1, k + dt / TURN);
      place();
      return true;
    },
  };
}

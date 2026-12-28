// Naves de reconocimiento: salen de la nodriza hacia los planetas ajenos más cercanos, los escanean y vuelven. Cada una
// informa al terminar su escaneo.
import * as THREE from 'three';
import type { Effects } from '../conquest/fx';
import type { Mothership } from './mothership';
import type { Star } from './atlas';
import { approach, Orbit, Squadron } from './squadron';

const SCAN = 2.6;
interface Trip {
  star: Star;
  orbit: Orbit;
  hangar: number;
  start: number;
  fly: number;
  told: boolean;
  home: boolean;
}

export class Scouts {
  private t = 0;
  private ships: Squadron;
  private trips: Trip[];
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private still = new THREE.Vector3();
  constructor(
    root: THREE.Group,
    private ship: Mothership,
    private fx: Effects,
    private color: THREE.Color,
    stars: Star[],
    private report: (s: Star) => void,
  ) {
    this.ships = new Squadron(stars.length, color);
    root.add(this.ships.group);
    this.trips = stars.map((star, i) => {
      const center = new THREE.Vector3(star.x, star.y, star.z),
        d = center.distanceTo(ship.group.position);
      return {
        star,
        hangar: i % 3,
        start: i * 0.28,
        fly: THREE.MathUtils.clamp(d / 70, 1.4, 4),
        told: false,
        home: false,
        orbit: new Orbit(center, star.size * 1.35 + 2, 1.7, i, 0.35, i * 1.7),
      };
    });
  }
  get done() {
    return this.trips.every(t => t.home);
  }
  /** luz de los hangares durante el despegue */
  get alert() {
    return Math.max(0, 1 - Math.abs(this.t - 0.7) / 0.9);
  }

  update(dt: number) {
    this.t += dt;
    this.ship.group.updateMatrixWorld();
    this.trips.forEach((trip, i) => {
      const u = this.t - trip.start;
      if (u < 0 || trip.home) return;
      trip.orbit.center.set(trip.star.x, trip.star.y, trip.star.z); // el planeta sigue su órbita
      if (u > trip.fly * 2 + SCAN) {
        trip.home = true;
        this.ships.hide(i);
        return;
      }
      this.where(trip, u, this.a);
      this.where(trip, u + 0.04, this.b);
      this.ships.set(i, this.a, this.b, 0.75 * Math.min(1, u / 0.4, (trip.fly * 2 + SCAN - u) / 0.4 + 0.05));
      this.fx.spark(this.a, this.still, this.color, 1.3, 0.55);
      const scan = u - trip.fly;
      if (scan > 0 && scan < SCAN && Math.random() < dt * 14) {
        this.b.copy(this.a).sub(trip.orbit.center).normalize().multiplyScalar(trip.star.size).add(trip.orbit.center);
        this.fx.beam(this.a, this.b, this.color, 0.06);
      }
      if (scan > SCAN * 0.7 && !trip.told) {
        trip.told = true;
        this.fx.wave(trip.orbit.center, this.color, trip.star.size * 2.6, 1);
        this.report(trip.star);
      }
    });
  }
  private where(t: Trip, u: number, res: THREE.Vector3) {
    if (u > t.fly && u < t.fly + SCAN) return t.orbit.at(u - t.fly, res);
    // la nodriza puede haberse movido: ida y vuelta se calculan con su posición actual
    const h = this.ship.hangars[t.hangar],
      m = this.ship.group.matrixWorld;
    const at = h.at.clone().applyMatrix4(m),
      out = h.out.clone().transformDirection(m);
    if (u <= t.fly) return approach(at, out, t.orbit, u / t.fly, res);
    const k = Math.min(1, (u - t.fly - SCAN) / t.fly),
      from = t.orbit.at(SCAN, new THREE.Vector3()),
      e = k * k * (3 - 2 * k);
    return res.lerpVectors(from, at, e).setY(THREE.MathUtils.lerp(from.y, at.y, e) + Math.sin(e * Math.PI) * 9);
  }
  dispose() {
    this.ships.dispose();
  }
}

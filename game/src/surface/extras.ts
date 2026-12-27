// Lo que un mundo tiene de propio, además de paisaje y torres: su monumento y sus experimentos.
import type * as THREE from 'three';
import type { Effects } from '../conquest/fx';
import { buildBlend } from './blend';

/** un sitio donde se aprende tocando algo. `id` cambia cuando cambia lo que dice */
export interface Poi {
  name: string; at: THREE.Vector3; near: number;
  /** lo que no se atraviesa: un radio alrededor o varios círculos [x, z, radio] */
  wall?: number; walls?: [number, number, number][];
  id(): string; card(): { text: string; extra?: string; action?: string };
  act?(fx: Effects): void;
  /** en vez de `act`, abre el depósito real; `paid` lo celebra cuando la red lo confirma */
  lends?: boolean; paid?(kind: 'in' | 'out', fx: Effects): void;
}
export interface Extra {
  group: THREE.Group; pois: Poi[];
  /** radio del monumento, que sustituye al de serie */
  wall: number;
  /** torres encendidas, de 0 a 1 */
  power(k: number): void;
  solved(): void;
  tick(t: number, dt: number, me: THREE.Vector3, fx: Effects): void;
}
export interface ExtraContext { floor(x: number, z: number): number; accent: THREE.Color }
export const EXTRAS: Record<string, (c: ExtraContext) => Extra> = { blend: buildBlend };

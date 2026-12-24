// Las dos películas de un mundo: la nave atraviesa la atmósfera, se posa y bajan los robots; y al irse, despega.
// Aquí solo está el movimiento; las posiciones son funciones del tiempo, así que se pueden probar y saltar.
import * as THREE from 'three';
import { PAD } from './ground';

export const HOVER = 6.4, TOUCH = 8.1, RAMP = 8.3, OUT = 9.1, LANDED = 11.6, GONE = 4.4;
const smooth = THREE.MathUtils.smoothstep;
/** curva de entrada: sale de entre las nubes, cruza el mundo entero y frena sobre la pista */
const ROUTE = [[-150, 235, -330], [-40, 120, -190], [6, 24, 30], [PAD.x, 17, PAD.z]];
const HANG = 17;

/** posición de la nave respecto al suelo de la pista, a los `t` segundos */
export function descent(t: number, out: THREE.Vector3): THREE.Vector3 {
  const k = 1 - (1 - Math.min(1, Math.max(0, t / HOVER))) ** 2.1, j = 1 - k, w = [j * j * j, 3 * j * j * k, 3 * j * k * k, k * k * k];
  out.set(0, 0, 0);
  ROUTE.forEach((p, i) => { out.x += p[0] * w[i]; out.y += p[1] * w[i]; out.z += p[2] * w[i]; });
  out.y -= HANG * smooth(t, HOVER, TOUCH);
  return out;
}
/** despegue: sube recta y después sale disparada hacia delante */
export function ascent(t: number, out: THREE.Vector3): THREE.Vector3 {
  const u = Math.max(0, t - 0.9), v = Math.max(0, t - 2);
  return out.set(PAD.x, 7 * u * u + 9 * v ** 3, PAD.z + 24 * v ** 3);
}
/** salida del robot `i` por la rampa: avance 0..1 */
export const marching = (t: number, i: number) => Math.min(1, Math.max(0, (t - OUT - i * 0.38) / 1.5));

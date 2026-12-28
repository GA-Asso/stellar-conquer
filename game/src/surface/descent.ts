// Las dos películas de un mundo: la nave atraviesa la atmósfera, se posa y bajan los robots; y al irse, suben y despega.
// Aquí solo está el movimiento; las posiciones son funciones del tiempo, así que se pueden probar y saltar.
import * as THREE from 'three';
import { PAD } from './ground';

export const HOVER = 6.4,
  TOUCH = 8.1,
  RAMP = 8.3,
  OUT = 9.1,
  LANDED = 12.6;
/** al irse: cuándo están todos dentro con la rampa cerrada, y cuándo acaba la película */
export const BOARDED = 3.3,
  GONE = BOARDED + 4;
const smooth = THREE.MathUtils.smoothstep,
  clamp = THREE.MathUtils.clamp,
  lerp = THREE.MathUtils.lerp;
/** curva de entrada: sale de entre las nubes, cruza el mundo entero y frena sobre la pista */
const ROUTE = [
  [-150, 235, -330],
  [-40, 120, -190],
  [6, 24, 30],
  [PAD.x, 17, PAD.z],
];
const HANG = 17;

/** posición de la nave respecto al suelo de la pista, a los `t` segundos */
export function descent(t: number, out: THREE.Vector3): THREE.Vector3 {
  const k = 1 - (1 - Math.min(1, Math.max(0, t / HOVER))) ** 2.1,
    j = 1 - k,
    w = [j * j * j, 3 * j * j * k, 3 * j * k * k, k * k * k];
  out.set(0, 0, 0);
  ROUTE.forEach((p, i) => {
    out.x += p[0] * w[i];
    out.y += p[1] * w[i];
    out.z += p[2] * w[i];
  });
  out.y -= HANG * smooth(t, HOVER, TOUCH);
  return out;
}
/** despegue: sube recta y después sale disparada hacia delante */
export function ascent(t: number, out: THREE.Vector3): THREE.Vector3 {
  const u = Math.max(0, t - BOARDED - 0.3),
    v = Math.max(0, t - BOARDED - 1.5);
  return out.set(PAD.x, 7 * u * u + 9 * v ** 3, PAD.z + 24 * v ** 3);
}

// ---------- robots ----------

/** puerta y pie de la rampa, en coordenadas de la nave posada */
export const DOOR = { y: 2.5, z: -7.1 },
  FOOT_Z = -9.65,
  INSIDE_Z = -6.4;
/** altura del piso que pisa quien entra o sale: cubierta, rampa y suelo */
export const deck = (z: number) => DOOR.y * clamp((z - FOOT_Z) / (DOOR.z - FOOT_Z), 0, 1);
/** medio ancho de la rampa */
export const RAMP_WIDE = 1.35;
/** altura de la rampa abierta en un punto, visto desde la nave; 0 fuera de ella */
export const rampAt = (x: number, z: number) =>
  Math.abs(x) < RAMP_WIDE && z > FOOT_Z - 0.01 && z < INSIDE_Z ? deck(z) : 0;
export interface Act {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  air: number;
  jet: number;
  squat: number;
  seen: boolean;
}
/** dónde queda cada robot al terminar de bajar */
export const POST = [
  { x: 0, z: -18.5 },
  { x: 5, z: -17.5 },
  { x: -5, z: -17.5 },
];
const hop = (u: number, high: number) => 4 * high * u * (1 - u);

/** bajada: el piloto camina por la rampa y los escoltas saltan desde la puerta con los propulsores */
export function disembark(t: number, i: number): Act {
  if (!i) {
    const k = clamp((t - OUT) / 2.7, 0, 1),
      z = lerp(INSIDE_Z, POST[0].z, k);
    return {
      x: 0,
      y: deck(z),
      z,
      yaw: Math.PI,
      speed: k > 0 && k < 1 ? 0.5 : 0,
      air: 0,
      jet: 0,
      squat: 0,
      seen: t > RAMP,
    };
  }
  const at = OUT + 0.95 + (i - 1) * 0.45,
    run = clamp((t - at) / 0.3, 0, 1),
    u = clamp((t - at - 0.3) / 1.25, 0, 1),
    after = t - at - 1.55,
    end = POST[i];
  const z0 = lerp(INSIDE_Z, DOOR.z - 0.4, run);
  return {
    x: end.x * u,
    y: u ? lerp(deck(z0), 0, u) + hop(u, 4) : deck(z0),
    z: lerp(z0, end.z, u),
    yaw: Math.PI,
    speed: run > 0 && u === 0 ? 0.8 : 0,
    air: u > 0 && u < 1 ? 1 : 0,
    // empuja al salir y frena justo antes de tocar
    jet: u > 0 && u < 1 ? Math.max(1 - smooth(u, 0.3, 0.55), smooth(u, 0.66, 0.8) * 0.8) : 0,
    squat: u < 1 ? 0 : clamp(1 - after / 0.55, 0, 1),
    seen: t > at,
  };
}
/** subida: los escoltas entran volando, el piloto corre por la rampa y se gira en la puerta para despedirse */
/** el momento de `embark` en que el piloto pasa por esa altura de la rampa */
export const boardingAt = (z: number) => clamp((z + 23) / (INSIDE_Z - 0.3 + 23), 0, 0.95) * 2.15;
export function embark(t: number, i: number): Act {
  if (!i) {
    const k = clamp(t / 2.15, 0, 1),
      z = lerp(-23, INSIDE_Z - 0.3, k);
    return {
      x: 0,
      y: deck(z),
      z,
      yaw: Math.PI * smooth(t, 2.15, 2.6),
      speed: k < 1 ? 0.9 : 0,
      air: 0,
      jet: 0,
      squat: 0,
      seen: true,
    };
  }
  const u = clamp((t - 0.15 - (i - 1) * 0.35) / 1.15, 0, 1),
    from = POST[i];
  return {
    x: from.x * (1 - u),
    y: lerp(0, DOOR.y, u) + hop(u, 3),
    z: lerp(from.z, INSIDE_Z, u),
    yaw: Math.atan2(-from.x, INSIDE_Z - from.z) * (1 - u),
    speed: 0,
    air: u > 0 && u < 1 ? 1 : 0,
    jet: u > 0 && u < 1 ? 1 - smooth(u, 0.6, 1) * 0.6 : 0,
    squat: u ? 0 : 0.8,
    seen: u < 1,
  };
}

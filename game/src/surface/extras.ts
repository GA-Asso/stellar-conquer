// Lo que un mundo tiene de propio, además de paisaje y torres: su monumento y sus experimentos.
import type * as THREE from 'three';
import type { Effects } from '../conquest/fx';
import type { BlendState, Moved } from '../chain/blend';
import type { MoveKind } from '../world/moves';
import { buildAquarius } from './aquarius';
import { buildBlend } from './blend';
import { buildDefindex } from './defindex';
import { buildEtherfuse } from './etherfuse';
import { buildMoneygram } from './moneygram';
import { buildReflector } from './reflector';
import { buildSoroswap } from './soroswap';
import type { Stand } from './stand';
import { buildVarial } from './varial';
import type { Ask } from './worlds';

/** un sitio donde se aprende tocando algo. `id` cambia cuando cambia lo que dice */
export interface Poi {
  name: string;
  at: THREE.Vector3;
  near: number;
  /** lo que no se atraviesa: un radio alrededor o varios círculos [x, z, radio] */
  wall?: number;
  walls?: [number, number, number][];
  id(): string;
  card(): {
    text: string;
    extra?: string;
    action?: string;
    /** respuestas para elegir sobre la marcha; las recibe `choose` */ choices?: string[];
    /** comprobante de algo real: sigue a la vista mientras se responde la pregunta */ proof?: string;
  };
  choose?(i: number, fx: Effects): void;
  act?(fx: Effects): void;
  /** `act` no detiene el juego para enseñar un plano */ quick?: boolean;
  /** segundos que dura el plano de `act`, si no son los de siempre */ hold?: number;
  /** un control deslizante de la tarjeta (`data-dial`) cambió: devuelve los textos nuevos, por su `data-out` */
  dial?(name: string, value: number): Record<string, string>;
  /** abre la hoja del proyecto: depósito, cambio o préstamo en Blend, el pool de Aquarius o la bóveda de DeFindex; `offer` es el texto de su botón */
  lends?: 'lend' | 'swap' | 'loan' | 'aqua' | 'vault';
  offer?(): string;
  /** lo que enfoca la cámara cuando aquí cambia algo: dónde, cuánto mide y desde qué lado se ve */
  shot?(): Shot;
  /** algo se está llenando ahora mismo y merece verse */
  busy?(): boolean;
  /** pregunta que cierra el experimento, cuando `ready` dice que ya se vio todo */
  ask?: Ask;
  ready?(): boolean;
  /** prepara la escena antes de que llegue la cámara, para que se vea pasar desde el principio */
  stage?(kind: MoveKind): void;
  /** celebra lo que se acaba de ver; con un movimiento real, enseña qué activo se movió y hacia dónde */
  cheer?(fx: Effects, move?: { kind: MoveKind; r: Moved }): void;
}
export interface Shot {
  at: THREE.Vector3;
  size: number;
  face?: number;
}
export interface Extra {
  group: THREE.Group;
  pois: Poi[];
  /** adornos que se pliegan si quedan entre la cámara y la actividad que se usa */ props?: THREE.Object3D[];
  /** los puestos que giran para dar la cara a quien llega */ stands?: Stand[];
  /** radio del monumento, que sustituye al de serie */
  wall: number;
  /** torres encendidas, de 0 a 1 */
  power(k: number): void;
  solved(): void;
  /** hay una prueba contra el reloj en marcha: se retiran los carteles de lo demás */
  racing?(): boolean;
  /** lo que el jugador tiene de verdad en Blend, cuadro a cuadro; null si no tiene nada o no se sabe */
  live?(s: BlendState | null, now: number): void;
  tick(t: number, dt: number, me: THREE.Vector3, fx: Effects): void;
}
export interface ExtraContext {
  floor(x: number, z: number): number;
  /** lo que se ve desde arriba: el suelo o el agua */ surface(x: number, z: number): number;
  accent: THREE.Color;
}
export const EXTRAS: Record<string, (c: ExtraContext) => Extra> = {
  blend: buildBlend,
  soroswap: buildSoroswap,
  aquarius: buildAquarius,
  defindex: buildDefindex,
  reflector: buildReflector,
  freighter: buildVarial,
  moneygram: buildMoneygram,
  etherfuse: buildEtherfuse,
};

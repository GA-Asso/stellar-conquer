// Convierte los diseños del modo clásico en objetos de Three.js. La geometría de cada diseño se crea una vez y la
// comparten todas las copias; los materiales se comparten por bando.
import * as THREE from 'three';
import { materialsFor, type Slot } from '../conquest/models';
import type { Era, Owner } from '../sim/types';
import { ERA_METAL } from './eras';

export const SIDE_COLORS: Record<Owner, THREE.Color> = {
  0: new THREE.Color('#2ee6ff'),
  1: new THREE.Color('#ff3d8b'),
  [-1]: new THREE.Color('#9aa3c7'),
} as Record<Owner, THREE.Color>;

/** qué Maravilla levanta cada lado: 0 Nova, 1 Pulsar, 2 Quásar */
export const SIDE_STYLE: Record<Owner, number> = { 0: 0, 1: 1, [-1]: 0 } as Record<Owner, number>;

/** viste a los dos lados con los colores de sus bandos; hay que llamarla antes de crear modelos o la interfaz */
export function setSideColors(me: string, foe: string, styles: [number, number] = [0, 1]) {
  SIDE_STYLE[0] = styles[0];
  SIDE_STYLE[1] = styles[1];
  SIDE_COLORS[0].set(me);
  SIDE_COLORS[1].set(foe);
  document.documentElement.style.setProperty('--ally', me);
  document.documentElement.style.setProperty('--enemy', foe);
}

/** además de los materiales de Conquista: ventanas, datos, celdas solares, horno y campo de energía */
export type Paint = Slot | 'warm' | 'data' | 'cells' | 'fire' | 'field' | 'era';
export type Shape = Partial<Record<Paint, THREE.BufferGeometry>>;
export interface Part {
  model: Shape;
  at?: [number, number, number];
  rot?: [number, number, number];
  /** eje y velocidad de giro continuo */
  spin?: ['x' | 'y' | 'z', number];
  name?: string;
  /** no sale en las miniaturas */
  noThumb?: boolean;
  /** cuándo aparece durante la obra, de 0 a 1 (solo la Maravilla) */
  stage?: number;
  children?: Part[];
}
export interface Spin {
  obj: THREE.Object3D;
  axis: 'x' | 'y' | 'z';
  speed: number;
}

/** clave de un lado con su color actual: si el jugador cambia de bando no se reutilizan materiales viejos */
export const sideKey = (side: Owner) => `${side}:${SIDE_COLORS[side].getHexString()}`;

const cache = new Map<string, Record<Paint, THREE.Material>>();
/** materiales de un lado; los edificios piden los de su era, lo demás usa los de siempre */
export function paints(side: Owner, era: Era = 2): Record<Paint, THREE.Material> {
  const key = `${sideKey(side)}:${era}`;
  let m = cache.get(key);
  if (m) return m;
  const c = SIDE_COLORS[side],
    base = materialsFor(c, side === -1),
    look = ERA_METAL[era];
  if (era !== 2) {
    const hull = base.hull as THREE.MeshStandardMaterial,
      dark = base.dark as THREE.MeshStandardMaterial,
      gold = base.gold as THREE.MeshStandardMaterial;
    hull.color.set(look.hull).lerp(c, look.veil);
    hull.roughness = look.rough;
    dark.color.set(look.dark);
    gold.color.set(look.metal[0]);
    gold.emissive.set(look.metal[1]);
    gold.emissiveIntensity = look.metal[2];
    (base.glow as THREE.MeshBasicMaterial).color.copy(c).multiplyScalar(look.glow);
  }
  m = {
    ...base,
    warm: new THREE.MeshBasicMaterial({ color: new THREE.Color(...look.warm) }),
    era: new THREE.MeshBasicMaterial({ color: new THREE.Color(...look.light) }),
    data: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.62, 2.4) }),
    fire: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.95, 0.25) }),
    cells: new THREE.MeshStandardMaterial({
      color: 0x16245c,
      metalness: 0.75,
      roughness: 0.22,
      emissive: 0x1436b8,
      emissiveIntensity: 0.55,
    }),
    field: new THREE.MeshBasicMaterial({
      color: c.clone().multiplyScalar(1.1),
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  };
  cache.set(key, m);
  return m;
}

export function assemble(
  parts: Part[],
  side: Owner,
  spins: Spin[],
  into = new THREE.Group(),
  era: Era = 2,
): THREE.Group {
  const m = paints(side, era);
  for (const p of parts) {
    const g = new THREE.Group();
    if (p.at) g.position.set(...p.at);
    if (p.rot) g.rotation.set(...p.rot);
    if (p.name) g.name = p.name;
    if (p.noThumb) g.userData.noThumb = true;
    if (p.stage !== undefined) g.userData.stage = p.stage;
    for (const [slot, geo] of Object.entries(p.model)) g.add(new THREE.Mesh(geo, m[slot as Paint]));
    if (p.children) assemble(p.children, side, spins, g, era);
    if (p.spin) spins.push({ obj: g, axis: p.spin[0], speed: p.spin[1] });
    into.add(g);
  }
  return into;
}

/** cuerpo de revolución alrededor del eje vertical: lista de [radio, altura] de abajo arriba */
export const lathe = (points: [number, number][], seg = 32) =>
  new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  );

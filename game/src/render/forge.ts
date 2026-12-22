// Convierte los diseños del modo clásico en objetos de Three.js. La geometría de cada diseño se crea una vez y la
// comparten todas las copias; los materiales se comparten por bando.
import * as THREE from 'three';
import { materialsFor, type Slot } from '../conquest/models';
import type { Owner } from '../sim/types';

export const SIDE_COLORS: Record<Owner, THREE.Color> = {
  0: new THREE.Color('#2ee6ff'),
  1: new THREE.Color('#ff3d8b'),
  [-1]: new THREE.Color('#9aa3c7'),
} as Record<Owner, THREE.Color>;

/** viste a los dos lados con los colores de sus bandos; hay que llamarla antes de crear modelos o la interfaz */
export function setSideColors(me: string, foe: string) {
  SIDE_COLORS[0].set(me); SIDE_COLORS[1].set(foe);
  document.documentElement.style.setProperty('--ally', me);
  document.documentElement.style.setProperty('--enemy', foe);
}

/** además de los materiales de Conquista: ventanas, datos, celdas solares, horno y campo de energía */
export type Paint = Slot | 'warm' | 'data' | 'cells' | 'fire' | 'field';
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
  children?: Part[];
}
export interface Spin { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }

/** clave de un lado con su color actual: si el jugador cambia de bando no se reutilizan materiales viejos */
export const sideKey = (side: Owner) => `${side}:${SIDE_COLORS[side].getHexString()}`;

const cache = new Map<string, Record<Paint, THREE.Material>>();
export function paints(side: Owner): Record<Paint, THREE.Material> {
  let m = cache.get(sideKey(side));
  if (m) return m;
  const c = SIDE_COLORS[side], base = materialsFor(c, side === -1);
  m = {
    ...base,
    warm: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.15, 0.6) }),
    data: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.62, 2.4) }),
    fire: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.95, 0.25) }),
    cells: new THREE.MeshStandardMaterial({ color: 0x16245c, metalness: 0.75, roughness: 0.22, emissive: 0x1436b8, emissiveIntensity: 0.55 }),
    field: new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.1), transparent: true, opacity: 0.2, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
  cache.set(sideKey(side), m);
  return m;
}

export function assemble(parts: Part[], side: Owner, spins: Spin[], into = new THREE.Group()): THREE.Group {
  const m = paints(side);
  for (const p of parts) {
    const g = new THREE.Group();
    if (p.at) g.position.set(...p.at);
    if (p.rot) g.rotation.set(...p.rot);
    if (p.name) g.name = p.name;
    if (p.noThumb) g.userData.noThumb = true;
    for (const [slot, geo] of Object.entries(p.model)) g.add(new THREE.Mesh(geo, m[slot as Paint]));
    if (p.children) assemble(p.children, side, spins, g);
    if (p.spin) spins.push({ obj: g, axis: p.spin[0], speed: p.spin[1] });
    into.add(g);
  }
  return into;
}

/** cuerpo de revolución alrededor del eje vertical: lista de [radio, altura] de abajo arriba */
export const lathe = (points: [number, number][], seg = 32) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg);

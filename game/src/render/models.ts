// Modelos procedurales: todo se arma con primitivas de Three.js, sin archivos externos.
import * as THREE from 'three';
import type { Era, ModuleType, Owner, UnitType } from '../sim/types';
import { unitDesign } from './army';
import { connectorDesign, moduleDesign } from './base';
import { assemble, SIDE_COLORS, SIDE_STYLE, sideKey, type Spin } from './forge';

export { SIDE_COLORS, type Spin };

interface Mats {
  hull: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  glow: THREE.MeshBasicMaterial;
  glass: THREE.MeshStandardMaterial;
  panel: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  windows: THREE.MeshBasicMaterial;
  furnace: THREE.MeshBasicMaterial;
  portal: THREE.MeshBasicMaterial;
  gunmetal: THREE.MeshStandardMaterial;
  // placas oscuras de las unidades: no llegan al negro, para que no se lean como huecos desde arriba
  plating: THREE.MeshStandardMaterial;
  exhaust: THREE.MeshBasicMaterial;
  joint: THREE.MeshStandardMaterial;
}

const matCache = new Map<string, Mats>();
export function mats(side: Owner): Mats {
  let m = matCache.get(sideKey(side));
  if (m) return m;
  const c = SIDE_COLORS[side];
  m = {
    hull: new THREE.MeshStandardMaterial({ color: 0xdfe3ec, metalness: 0.3, roughness: 0.55 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1b1f2e, metalness: 0.7, roughness: 0.4 }),
    trim: new THREE.MeshStandardMaterial({
      color: c,
      metalness: 0.4,
      roughness: 0.3,
      emissive: c,
      emissiveIntensity: 0.15,
    }),
    // color > 1 para que el bloom lo haga brillar
    glow: new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.15) }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x7fd8ff,
      metalness: 0.1,
      roughness: 0.05,
      emissive: 0x2a6aff,
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.85,
    }),
    panel: new THREE.MeshStandardMaterial({
      color: 0x14204a,
      metalness: 0.6,
      roughness: 0.35,
      emissive: 0x0b1f6b,
      emissiveIntensity: 0.5,
    }),
    deck: new THREE.MeshStandardMaterial({ color: 0x2a3042, metalness: 0.4, roughness: 0.7 }),
    windows: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.85, 0.6) }),
    furnace: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.9, 0.25) }),
    gunmetal: new THREE.MeshStandardMaterial({ color: 0x4a5163, metalness: 0.45, roughness: 0.55 }),
    plating: new THREE.MeshStandardMaterial({
      color: 0x3b4256,
      metalness: 0.55,
      roughness: 0.45,
      emissive: c,
      emissiveIntensity: 0.04,
    }),
    exhaust: new THREE.MeshBasicMaterial({
      color: c.clone().lerp(new THREE.Color('#ffffff'), 0.25).multiplyScalar(1.7),
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    joint: new THREE.MeshStandardMaterial({
      color: 0x262b3a,
      metalness: 0.7,
      roughness: 0.35,
      emissive: c,
      emissiveIntensity: 0.12,
    }),
    portal: new THREE.MeshBasicMaterial({
      color: c.clone().multiplyScalar(1.3),
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  };
  matCache.set(sideKey(side), m);
  return m;
}

const sphere = (r: number, m: THREE.Material, w = 24, h = 16) => new THREE.Mesh(new THREE.SphereGeometry(r, w, h), m);

function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

export interface ModuleModel {
  group: THREE.Group;
  spins: Spin[];
  tick?: (t: number) => void;
}

export function buildModule(type: ModuleType, side: Owner, era: Era): ModuleModel {
  const d = moduleDesign(type, era, SIDE_STYLE[side]),
    spins: Spin[] = [],
    group = assemble(d.parts, side, spins, undefined, type === 'beacon' ? 4 : era);
  return { group, spins, tick: d.tick && (t => d.tick!(group, t)) };
}

let trailGeo: THREE.BufferGeometry | null = null;
// cono unitario abierto que apunta hacia -z desde el origen
function trailGeometry(): THREE.BufferGeometry {
  if (trailGeo) return trailGeo;
  trailGeo = new THREE.ConeGeometry(0.5, 1, 12, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
  // se apaga hacia la punta: con mezcla aditiva, negro es transparente
  const z = trailGeo.attributes.position,
    fade = new Float32Array(z.count * 3);
  for (let i = 0; i < z.count; i++) fade.fill(Math.max(0, 1 + z.getZ(i)) ** 2.2, i * 3, i * 3 + 3);
  trailGeo.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  return trailGeo;
}

// sombra de color del equipo bajo cada unidad: la ubica sobre el plano y la distingue del fondo
let shadowTex: THREE.Texture | null = null;
export function unitShadow(side: Owner, radius: number): THREE.Mesh {
  if (!shadowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.7)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      color: SIDE_COLORS[side].clone().multiplyScalar(0.55),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  mesh.scale.setScalar(radius * 3.2);
  mesh.name = 'shadow';
  return mesh;
}

export function buildUnit(
  type: UnitType,
  side: Owner,
): { group: THREE.Group; spins: Spin[]; engines: THREE.Object3D[] } {
  const m = mats(side),
    d = unitDesign(type),
    spins: Spin[] = [],
    engines: THREE.Object3D[] = [];
  const g = assemble(d.parts, side, spins);
  for (const [x, y, z, r] of d.engines) {
    const e = at(sphere(r * 0.9, m.glow, 10, 8), x, y, z);
    e.scale.z = 1.6;
    // estela: cono aditivo que nace en la tobera y se desvanece hacia atrás
    const trail = new THREE.Mesh(trailGeometry(), m.exhaust);
    trail.scale.set(r * 1.8, r * 1.8, r * 7);
    trail.userData.noThumb = true;
    e.add(trail);
    g.add(e);
    engines.push(e);
  }
  // primero gira hacia su rumbo y después se inclina o alabea sobre su propio eje
  g.rotation.order = 'YXZ';
  g.scale.setScalar(d.scale ?? 1);
  return { group: g, spins, engines };
}

// pasillo que une un módulo con el módulo al que se acopló
export function buildConnector(side: Owner, length: number, era: Era): THREE.Group {
  return assemble(connectorDesign(length), side, [], undefined, era);
}

// Miniaturas de los módulos para las tarjetas del HUD: se renderiza el mismo modelo 3D del juego en un lienzo
// aparte, en vista de tres cuartos, y se guarda como imagen. Se hace una vez por módulo y bando.
import * as THREE from 'three';
import type { AsteroidKind, Era, ModuleType, Side, UnitType } from '../sim/types';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SIDE_STYLE, sideKey } from './forge';
import { buildModule, buildUnit } from './models';
import { buildAsteroid } from './rocks';
import { portrait } from './worlds';

const SIZE = 256;
const cache = new Map<string, string>();
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;

function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x1a1030, 1.1));
  const key = new THREE.DirectionalLight(0xfff1d0, 2.4);
  key.position.set(-30, 50, 40);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x6fd8ff, 1.2);
  rim.position.set(40, 20, -40);
  scene.add(rim);
  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 1000);
}

/** imagen (data URL) del módulo tal como se ve en la partida */
export function moduleThumb(type: ModuleType, side: Side, era: Era): string {
  const look = type === 'beacon' ? `s${SIDE_STYLE[side]}` : era;
  return thumb(`m:${type}:${look}:${sideKey(side)}`, () => buildModule(type, side, era).group);
}

/** imagen (data URL) de la unidad tal como se ve en la partida */
export function unitThumb(type: UnitType, side: Side): string {
  return thumb(`u:${type}:${sideKey(side)}`, () => buildUnit(type, side).group);
}

export const rockThumb = (kind: AsteroidKind) => thumb(`r:${kind}`, () => buildAsteroid(kind, 6, 5));
export const planetThumb = (slot: number) => thumb(`p:${slot}`, () => portrait(slot));

function thumb(id: string, make: () => THREE.Group): string {
  const hit = cache.get(id);
  if (hit) return hit;
  if (!renderer) setup();
  const model = make();
  // fuera de la foto lo que estira el encuadre sin decir nada del edificio (p. ej. el rayo del núcleo)
  model.traverse(o => {
    if (o.userData.noThumb) o.visible = false;
  });
  scene!.add(model);
  model.updateMatrixWorld(true);
  // encuadre: la caja de lo visible centrada, vista desde arriba en diagonal
  const box = new THREE.Box3();
  model.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    let v = true;
    for (let p: THREE.Object3D | null = o; p; p = p.parent)
      if (!p.visible) {
        v = false;
        break;
      }
    if (v) box.expandByObject(o);
  });
  const size = box.getSize(new THREE.Vector3()),
    center = box.getCenter(new THREE.Vector3());
  const r = Math.hypot(size.x, size.y, size.z) * 0.4;
  const dist = (r / Math.tan(THREE.MathUtils.degToRad(camera!.fov / 2))) * 1.05;
  camera!.position.set(center.x + dist * 0.62, center.y + dist * 0.55, center.z + dist * 0.56);
  camera!.lookAt(center);
  renderer!.render(scene!, camera!);
  const url = renderer!.domElement.toDataURL('image/png');
  scene!.remove(model);
  cache.set(id, url);
  return url;
}

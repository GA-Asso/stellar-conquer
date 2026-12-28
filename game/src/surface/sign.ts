// El letrero de la entrada de cada mundo, con el logo oficial del proyecto tal como lo publica: sin recolorear, girar ni deformar, y con
// aire alrededor. Son marcas de sus dueños; solo dicen de quién trata el mundo. Los demás dibujos del juego son nuestros.
import * as THREE from 'three';
import { PAD } from './ground';

const FILES = import.meta.glob<string>('./logos/*.webp', { query: '?url', import: 'default', eager: true });
/** imagen de 640 × 320 con el logo sobre su fondo; null si el proyecto no tiene */
export const logoOf = (node: string): string | null => FILES[`./logos/${node}.webp`] ?? null;
const SPOTS = [
  [-12.5, 60],
  [12.5, 60],
  [-11, 68],
  [11, 68],
  [-14, 52],
  [14, 52],
] as const;
/** el sitio más parejo con la pista: ni tras una loma ni encima de ella. `turn` lo pone de frente a quien baja de la nave */
export function signSpot(height: (x: number, z: number) => number) {
  const pad = height(PAD.x, PAD.z),
    off = ([x, z]: readonly [number, number]) => Math.abs(height(x, z) - pad),
    [x, z] = SPOTS.reduce((a, b) => (off(b) < off(a) - 1.5 ? b : a)),
    y = Math.max(height(x, z), pad - 2),
    turn = x < 0 ? 0.35 : -0.35;
  return {
    x,
    y,
    z,
    turn,
    walls: [-1, 1].map(
      s => [x + s * 3 * Math.cos(turn), z - s * 3 * Math.sin(turn), 1.1, y + 8] as [number, number, number, number],
    ),
  };
}

export function buildSign(url: string, accent: THREE.Color): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(1.2);
  const W = 7.2,
    H = W / 2,
    Y = 4.7,
    dark = new THREE.MeshStandardMaterial({ color: '#1b2036', roughness: 0.45, metalness: 0.6 }),
    edge = new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(1.2) });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const map = new THREE.TextureLoader().load(url);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  // con luz propia y sin tono: el blanco no se quema de día ni se apaga de noche, y los colores son los suyos
  const face = new THREE.MeshBasicMaterial({
    map,
    color: new THREE.Color(0.86, 0.86, 0.86),
    fog: false,
    toneMapped: false,
  });
  add(new THREE.BoxGeometry(W + 0.5, H + 0.5, 0.36), dark, 0, Y);
  for (const s of [-1, 1]) {
    /* los postes siguen bajo tierra: el suelo puede estar inclinado o más abajo */ add(
      new THREE.CylinderGeometry(0.2, 0.2, Y - H / 2 + 12, 8),
      dark,
      s * 2.5,
      (Y - H / 2 - 12) / 2,
    );
    const f = add(new THREE.PlaneGeometry(W, H), face, 0, Y, s * 0.19);
    f.castShadow = false;
    if (s < 0) f.rotation.y = Math.PI;
  }
  for (const s of [-1, 1])
    add(new THREE.BoxGeometry(W + 0.5, 0.1, 0.42), edge, 0, Y + s * (H / 2 + 0.25)).castShadow = false;
  return g;
}

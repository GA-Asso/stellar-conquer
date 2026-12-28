// Monedas de verdad para los mundos a pie: llevan su dibujo, luz propia (de noche se tienen que ver) y vuelan en arco.
import * as THREE from 'three';
import { coin } from '../world/coinsPanel';
import { BLEND_COINS, LIQUID, token, type BlendCoin } from '../world/blendCoins';
import { AQUA_TINT, drop } from '../world/tides';
import { buildStream } from './stream';

export type CoinName = BlendCoin | 'STAR' | 'AQUA';
export const TINT: Record<CoinName, string> = { ...LIQUID, STAR: '#ff9f43', AQUA: AQUA_TINT };
export const face = (c: CoinName, size = 24) =>
  c === 'STAR' ? coin(c, size) : c === 'AQUA' ? drop(size) : token(c, size);

/** `metal`: canto y dos caras, para monedas quietas; `cash`: las que vuelan */
export function buildCoins<T extends CoinName = BlendCoin>(group: THREE.Group, names = BLEND_COINS as T[]) {
  const images = new THREE.TextureLoader(),
    geo = new THREE.CylinderGeometry(0.74, 0.74, 0.16, 28);
  const metal = Object.fromEntries(
    names.map(c => {
      const map = images.load(
        `data:image/svg+xml,${encodeURIComponent(face(c, 160).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))}`,
      );
      map.colorSpace = THREE.SRGBColorSpace;
      map.center.set(0.5, 0.5);
      map.rotation = Math.PI / 2;
      const side = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.35,
        metalness: 0.2,
        emissive: '#ffffff',
        emissiveMap: map,
        emissiveIntensity: 0.55,
      });
      return [
        c,
        [
          new THREE.MeshStandardMaterial({
            color: TINT[c],
            roughness: 0.3,
            metalness: 0.5,
            emissive: TINT[c],
            emissiveIntensity: 0.4,
          }),
          side,
          side,
        ],
      ];
    }),
  ) as Record<T, THREE.MeshStandardMaterial[]>;
  const cash = Object.fromEntries(
    names.map(c => {
      const s = buildStream(geo, 24, true, metal[c]);
      group.add(s.mesh);
      return [c, s];
    }),
  ) as Record<T, ReturnType<typeof buildStream>>;
  return {
    metal,
    cash,
    tick(dt: number) {
      for (const c of names) cash[c].tick(dt);
    },
  };
}

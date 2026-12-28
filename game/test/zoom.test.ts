import * as THREE from 'three';
import { expect, test } from 'vitest';
import { OrbitRig, wheelFactor } from '../src/render/scene';

const rig = (distance: number) => {
  const r = new OrbitRig(new THREE.PerspectiveCamera());
  r.minDist = 60;
  r.maxDist = 1100;
  r.glide = 3.2;
  r.frame(0, 0.58, distance, true);
  return r;
};
const wheel = (deltaY: number, ctrlKey = false, deltaMode = 0) => ({ deltaY, ctrlKey, deltaMode });

test('un clic de ratón mueve poco y lo mismo hacia cada lado', () => {
  expect(wheelFactor(wheel(120))).toBeCloseTo(1.116, 2);
  expect(wheelFactor(wheel(120)) * wheelFactor(wheel(-120))).toBeCloseTo(1, 6);
  expect(wheelFactor(wheel(3, false, 1))).toBeLessThan(1.06);
});

test('un gesto corto de trackpad no cruza el universo', () => {
  const r = rig(170);
  // 25 eventos en 0,4 s: lo que manda un deslizamiento corto en un Mac, con su inercia
  for (let i = 0; i < 25; i++) {
    r.wheel(wheel(14));
    r.update(1 / 60);
  }
  for (let i = 0; i < 120; i++) r.update(1 / 60);
  expect(r.distance).toBeGreaterThan(200);
  expect(r.distance).toBeLessThan(260);
});

test('un gesto brusco queda cerca de lo que se ve y respeta los límites', () => {
  const r = rig(170);
  for (let i = 0; i < 40; i++) r.wheel(wheel(400));
  expect(r.aim.distance).toBeLessThanOrEqual(170 * 1.45 + 1e-6);
  for (let i = 0; i < 2000; i++) {
    r.wheel(wheel(-400));
    r.update(1 / 60);
  }
  expect(r.distance).toBeCloseTo(60, 0);
});

test('acercarse a un planeta por debajo del mínimo no da un salto atrás al tocar la rueda', () => {
  const r = rig(45);
  r.wheel(wheel(-20));
  expect(r.aim.distance).toBe(45);
  r.wheel(wheel(20));
  expect(r.aim.distance).toBeLessThan(47);
});

import { expect, it } from 'vitest';
import { stickVector } from '../src/ui/stick';

it('la palanca ignora el temblor, respeta la dirección y no pasa de 1', () => {
  expect(stickVector(2, -3, 40)).toEqual({ x: 0, y: 0 });
  const up = stickVector(0, -400, 40);
  expect(up.y).toBeCloseTo(1);
  expect(up.x).toBeCloseTo(0);
  const half = stickVector(14, -14, 40);
  expect(half.x).toBeCloseTo(half.y);
  expect(Math.hypot(half.x, half.y)).toBeLessThan(0.5);
});

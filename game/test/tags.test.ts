import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ahead } from '../src/world/helm';
import { lift } from '../src/world/tags';

const box = (x: number, y: number) => ({ x, y, w: 100, h: 20 });

describe('letreros del universo', () => {
  it('con sitio libre se quedan donde están', () => {
    expect(lift(box(0, 0), [], 4)).toBe(0);
    expect(lift(box(0, 0), [box(150, 0), box(0, 60)], 4)).toBe(0);
  });
  it('se apartan hacia arriba hasta no tocar a ninguno', () => {
    const placed = [box(10, 5), box(-20, -20), box(300, 0)],
      up = lift(box(0, 0), placed, 4);
    expect(up).toBeGreaterThan(40);
    expect(lift(box(0, -up), placed, 4)).toBe(0);
  });
  it('la mira no salta entre dos planetas casi igual de centrados', () => {
    const a = { x: -4, y: 0, z: -200, size: 1 },
      b = { x: 3.9, y: 0, z: -200, size: 1 },
      look = (keep: typeof a | null) =>
        ahead(new THREE.Vector3(), new THREE.Vector3(0, 0, -1), [a, b], undefined, keep)?.body;
    expect(look(null)).toBe(b);
    expect(look(a)).toBe(a);
  });
});

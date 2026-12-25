import { describe, expect, it } from 'vitest';
import { berth, HULL, lift, type Body } from '../src/world/berth';

const planets: Body[] = [{ x: 0, z: 0, size: 10 }, { x: 0, z: 36, size: 9 }, { x: 40, z: 10, size: 12 }];
const clear = (p: { x: number; z: number }) => planets.every(b => Math.hypot(b.x - p.x, b.z - p.z) >= b.size + HULL - 1e-9);

describe('la nave no atraviesa planetas', () => {
  it('se detiene del lado por el que llega si está libre', () => {
    const p = berth(planets[0], { x: -300, z: 0 }, 30, planets);
    expect(p.x).toBeCloseTo(-30); expect(p.z).toBeCloseTo(0);
  });
  it('si ahí hay otro planeta busca el hueco libre más cercano', () => {
    const p = berth(planets[0], { x: 0, z: 300 }, 30, planets);
    expect(clear(p)).toBe(true);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(30);
  });
  it('se eleva justo lo necesario al pasar por encima', () => {
    expect(lift(0, 0, planets)).toBeCloseTo(10 + HULL);
    expect(lift(-200, 0, planets)).toBe(0);
  });
});

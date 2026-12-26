import { describe, expect, it } from 'vitest';
import { berth, bump, dodge, HULL, type Body } from '../src/world/berth';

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
  it('rodea por arriba o por abajo, según por dónde venga, y no se aparta si no estorba', () => {
    const high: Body[] = [{ x: 0, z: 0, y: 60, size: 10 }];
    expect(dodge(0, 65, 0, high)).toBeCloseTo(10 + HULL - 5);
    expect(dodge(0, 55, 0, high)).toBeCloseTo(-(10 + HULL - 5));
    expect(dodge(0, 0, 0, high)).toBe(0);
    expect(dodge(-200, 60, 0, high)).toBe(0);
  });
  it('no cambia de lado a mitad del rodeo', () => {
    expect(dodge(0, 58, 0, [{ x: 0, z: 0, y: 60, size: 10 }], HULL, 1)).toBeGreaterThan(0);
  });
  it('pilotando, un choque deja la nave en la superficie, y de frente resbala por arriba', () => {
    const p = { x: 0, y: 60, z: -12 }, b = { x: 0, z: 0, y: 60, size: 10 }, n = bump(p, [b], 5)!;
    expect(Math.hypot(p.x, p.y - 60, p.z)).toBeCloseTo(15);
    expect(n.z).toBeLessThan(-0.9); expect(n.y).toBeGreaterThan(0);
    expect(bump({ x: 0, y: 0, z: 0 }, [b], 5)).toBeNull();
  });
});

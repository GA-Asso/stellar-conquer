import { describe, expect, it } from 'vitest';
import { run } from '../src/world/launch';

describe('salida del hangar', () => {
  it('la nave espera, sale sin tirones y se detiene en su sitio', () => {
    expect(run(-1)).toEqual({ z: -13, speed: 0 });
    let prev = run(0),
      step = 0;
    for (let u = 0.02; u < 6; u += 0.02) {
      const now = run(u),
        d = now.z - prev.z;
      expect(d).toBeGreaterThanOrEqual(0);
      expect(Math.abs(d - step)).toBeLessThan(0.05); // sin saltos de velocidad al cruzar la boca
      prev = now;
      step = d;
    }
    expect(prev.z).toBeCloseTo(150);
    expect(prev.speed).toBeCloseTo(0);
  });
});

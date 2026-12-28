import { describe, expect, it } from 'vitest';
import { around, berth, bump, entry, HULL, Orbit, yieldTo, type Body } from '../src/world/berth';

const planets: Body[] = [
  { x: 0, z: 0, size: 10 },
  { x: 0, z: 36, size: 9 },
  { x: 40, z: 10, size: 12 },
];
const clear = (p: { x: number; z: number }) =>
  planets.every(b => Math.hypot(b.x - p.x, b.z - p.z) >= b.size + HULL - 1e-9);

describe('la nave no atraviesa planetas', () => {
  it('se detiene del lado por el que llega si está libre', () => {
    const p = berth(planets[0], { x: -300, z: 0 }, 30, planets);
    expect(p.x).toBeCloseTo(-30);
    expect(p.z).toBeCloseTo(0);
  });
  it('si ahí hay otro planeta busca el hueco libre más cercano', () => {
    const p = berth(planets[0], { x: 0, z: 300 }, 30, planets);
    expect(clear(p)).toBe(true);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(30);
  });
  it('el rumbo rodea lo que hay delante en cualquier dirección, y no se aparta si no estorba', () => {
    const b: Body = { x: 0, z: 0, y: 60, size: 10 },
      go = (from: [number, number, number], to: [number, number, number], all = [b]) => {
        const [x, y, z] = from,
          goal = { x: to[0], y: to[1], z: to[2] },
          p = { x, y, z };
        let near = Infinity,
          high = 0,
          side = 0,
          bend = 0,
          last: { x: number; y: number; z: number } | null = null;
        for (let i = 0; i < 4000; i++) {
          const d = Math.hypot(goal.x - p.x, goal.y - p.y, goal.z - p.z);
          if (d < 1) return { near, high, side, bend, there: true };
          const dir = around(p, { x: (goal.x - p.x) / d, y: (goal.y - p.y) / d, z: (goal.z - p.z) / d }, d, all, goal);
          if (last) bend = Math.max(bend, Math.acos(Math.min(1, dir.x * last.x + dir.y * last.y + dir.z * last.z)));
          last = { ...dir };
          p.x += dir.x;
          p.y += dir.y;
          p.z += dir.z;
          for (const q of all) near = Math.min(near, Math.hypot(p.x - q.x, p.y - (q.y ?? 0), p.z - q.z) - q.size);
          high = Math.max(high, Math.abs(p.y - 60));
          side = Math.max(side, Math.abs(p.z));
        }
        return { near, high, side, bend, there: false };
      };
    const over = go([-200, 65, 0], [200, 65, 0]),
      beside = go([-200, 60, 6], [200, 60, 6]),
      straight = go([-200, 60, 0], [200, 60, 0]);
    expect(over.there && beside.there && straight.there).toBe(true);
    for (const t of [over, beside, straight]) {
      expect(t.near).toBeGreaterThan(HULL - 1.5);
      expect(t.bend).toBeLessThan(0.35);
    }
    // el que pasa por encima sube; el que pasa de costado no necesita subir
    expect(over.high).toBeGreaterThan(18);
    expect(over.side).toBeLessThan(1);
    expect(beside.high).toBeLessThan(2);
    expect(beside.side).toBeGreaterThan(18);
    expect(go([-200, 0, 0], [200, 0, 0]).side).toBe(0);
    // el destino, pegado a un planeta, no se rodea
    expect(go([-200, 60, 0], [-15, 60, 0]).there).toBe(true);
  });
  it('quieta, se aparta de lo que se le echa encima y no de lo que está lejos', () => {
    const b: Body = { x: 0, z: 0, y: 60, size: 10 };
    expect(yieldTo({ x: 15, y: 60, z: 0 }, [b]).x).toBeGreaterThan(0);
    expect(yieldTo({ x: 40, y: 60, z: 0 }, [b])).toEqual({ x: 0, y: 0, z: 0 });
  });
  it('pilotando, un choque deja la nave en la superficie, y de frente resbala por arriba', () => {
    const p = { x: 0, y: 60, z: -12 },
      b = { x: 0, z: 0, y: 60, size: 10 },
      n = bump(p, [b], 5)!;
    expect(Math.hypot(p.x, p.y - 60, p.z)).toBeCloseTo(15);
    expect(n.z).toBeLessThan(-0.9);
    expect(n.y).toBeGreaterThan(0);
    expect(bump({ x: 0, y: 0, z: 0 }, [b], 5)).toBeNull();
  });
});

describe('la nave entra en órbita sin detenerse', () => {
  const r = 30,
    len = (p: { x: number; y: number; z: number }) => Math.hypot(p.x, p.y, p.z);
  it('el rumbo roza el círculo, del lado hacia el que ya va, y evita al vecino', () => {
    const c = { x: 0, y: 0, z: 0 },
      from = { x: 0, y: 40, z: 300 },
      body = [{ x: 0, y: 0, z: 0, size: 10 }];
    for (const v of [1, -1]) {
      const p = entry(c, from, { x: v * 20, y: 0, z: -40 }, r, body),
        way = { x: p.x - from.x, y: p.y - from.y, z: p.z - from.z };
      expect(len(p)).toBeCloseTo(r);
      expect(Math.sign(p.x)).toBe(v);
      expect((way.x * p.x + way.y * p.y + way.z * p.z) / len(way) / r).toBeCloseTo(0); // tangente
    }
    expect(entry(c, from, { x: 20, y: 0, z: -40 }, r, [...body, { x: 34, y: 0, z: 4, size: 9 }]).x).toBeLessThan(0);
  });
  it('sigue con la velocidad que traía, nunca gira de golpe y acaba en una vuelta tranquila', () => {
    for (const [x, y, z, vx, vy, vz] of [
      [30, 0, 0, 0, 0, -34],
      [30, 0, 0, 0, 0, 34],
      [18, 24, 0, 8, -6, 25],
      [26, -15, 4, -4, 3, 30],
    ]) {
      const rel = { x, y, z },
        v0 = Math.hypot(vx, vy, vz),
        o = new Orbit(rel, { x: vx, y: vy, z: vz }),
        dt = 1 / 60;
      let p = { ...rel },
        nose = { x: vx / v0, y: vy / v0, z: vz / v0 },
        bend = 0,
        jump = 0,
        v = v0;
      for (let i = 0; i < 60 * 14; i++) {
        const n = o.step(rel, r, dt),
          go = len({ x: rel.x - p.x, y: rel.y - p.y, z: rel.z - p.z }) / dt;
        bend = Math.max(bend, Math.acos(Math.min(1, n.x * nose.x + n.y * nose.y + n.z * nose.z)));
        jump = Math.max(jump, Math.abs(go - v));
        v = go;
        nose = n;
        p = { ...rel };
      }
      expect(jump).toBeLessThan(4);
      expect(bend).toBeLessThan(0.12);
      expect(len(rel)).toBeCloseTo(r, 0);
      expect(v).toBeCloseTo(7.5, 0);
      expect(Math.abs(rel.y)).toBeLessThan(5);
    }
  });
});

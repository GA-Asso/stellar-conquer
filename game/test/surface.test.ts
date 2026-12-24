import { expect, test } from 'vitest';
import * as THREE from 'three';
import { BACKDROPS } from '../src/conquest/backdrop';
import { MAPS } from '../src/conquest/maps';
import { ascent, descent, LANDED, marching, TOUCH } from '../src/surface/descent';
import { CENTER, clearance, EDGE, makeGround, PAD } from '../src/surface/ground';
import { surfaceOf, WORLDS } from '../src/surface/worlds';
import { NODES } from '../src/world/ecosystem';

test('cada mundo es de un nodo del mapa con pregunta y premio, y enseña cuatro pasos', () => {
  expect(new Set(WORLDS.map(w => w.node)).size).toBe(WORLDS.length);
  for (const w of WORLDS) {
    const n = NODES.find(x => x.id === w.node);
    expect(n?.quiz, w.node).toBeTruthy(); expect(n?.reward, w.node).toBeTruthy();
    expect(w.steps).toHaveLength(4);
    expect(new Set(w.steps.map(s => s.name)).size).toBe(4);
  }
  expect(surfaceOf('no-existe')).toBeNull();
});

test('las torres se alcanzan, no se tocan y quedan en seco', () => {
  for (const { node, land } of WORLDS) {
    const g = makeGround(land, 4), sea = land.sea ?? -Infinity;
    for (const [i, t] of g.towers.entries()) {
      expect(Math.hypot(t.x, t.z), node).toBeLessThan(EDGE - 5);
      expect(g.height(t.x, t.z), node).toBeGreaterThan(sea);
      for (const o of [CENTER, PAD, ...g.towers.slice(i + 1)]) expect(Math.hypot(t.x - o.x, t.z - o.z), node).toBeGreaterThan(25);
    }
    for (const p of [CENTER, PAD]) expect(g.height(p.x, p.z), node).toBeGreaterThan(sea);
    // la pista es llana: la nave y los robots no quedan hundidos
    for (const [dx, dz] of [[5, 0], [-5, 0], [0, 5], [0, -9]]) expect(Math.abs(g.height(PAD.x + dx, PAD.z + dz) - g.height(PAD.x, PAD.z)), node).toBeLessThan(0.6);
  }
});

test('los suelos no tienen valores inválidos', () => {
  for (const { land } of WORLDS) { const g = makeGround(land, 4); for (let x = -200; x <= 200; x += 25) for (let z = -200; z <= 200; z += 25) expect(Number.isFinite(g.height(x, z))).toBe(true); }
});

test('la nave baja sin saltos, se posa en la pista y nunca atraviesa el suelo', () => {
  const a = descent(0, new THREE.Vector3()), b = new THREE.Vector3();
  for (let t = 0.05; t <= LANDED; t += 0.05) { descent(t, b); expect(a.distanceTo(b)).toBeLessThan(12); expect(b.y).toBeGreaterThan(-1e-6); a.copy(b); }
  descent(TOUCH, b); expect(b.distanceTo(new THREE.Vector3(PAD.x, 0, PAD.z))).toBeLessThan(1e-6);
  expect(ascent(0, b).y).toBe(0); expect(ascent(4, b).y).toBeGreaterThan(80);
});

test('los tres robots terminan de bajar antes de dar el mando', () => {
  for (const i of [0, 1, 2]) { expect(marching(TOUCH, i)).toBe(0); expect(marching(LANDED, i)).toBe(1); }
});

test('hay un fondo por cada mapa de batalla', () => { expect(BACKDROPS).toHaveLength(MAPS); });

test('la cámara sabe cuándo tiene una torre detrás', () => {
  expect(clearance(0, 10, 0, 1, 3)).toBeCloseTo(7);
  expect(clearance(0, -10, 0, 1, 3)).toBe(Infinity);
  expect(clearance(5, 10, 0, 1, 3)).toBe(Infinity);
});

import { expect, test } from 'vitest';
import * as THREE from 'three';
import { BACKDROPS } from '../src/conquest/backdrop';
import { MAPS } from '../src/conquest/maps';
import {
  ascent,
  BOARDED,
  boardingAt,
  deck,
  descent,
  disembark,
  DOOR,
  embark,
  FOOT_Z,
  GONE,
  LANDED,
  POST,
  rampAt,
  TOUCH,
} from '../src/surface/descent';
import { CENTER, clearance, EDGE, makeGround, PAD, stairs } from '../src/surface/ground';
import { priceAt, VAULT } from '../src/surface/etherfuse';
import { AMOUNTS, bestBooth, received } from '../src/surface/moneygram';
import { BOARDS, follow } from '../src/surface/mirror-games';
import { sharesFor, TALE, worth } from '../src/surface/vault-games';
import { buildStand, FAR, slack } from '../src/surface/stand';
import { surfaceOf, WORLDS } from '../src/surface/worlds';
import { NODES } from '../src/world/ecosystem';

test('cada mundo es de un nodo del mapa con pregunta y premio, y enseña cuatro pasos', () => {
  expect(new Set(WORLDS.map(w => w.node)).size).toBe(WORLDS.length);
  for (const w of WORLDS) {
    const n = NODES.find(x => x.id === w.node);
    expect(n?.quiz, w.node).toBeTruthy();
    expect(n?.reward, w.node).toBeTruthy();
    expect(w.steps).toHaveLength(4);
    expect(new Set(w.steps.map(s => s.name)).size).toBe(4);
  }
  expect(surfaceOf('no-existe')).toBeNull();
});

test('las torres se alcanzan, no se tocan y quedan en seco', () => {
  for (const { node, land } of WORLDS) {
    const g = makeGround(land, 4),
      sea = land.sea ?? -Infinity;
    for (const [i, t] of g.towers.entries()) {
      expect(Math.hypot(t.x, t.z), node).toBeLessThan(EDGE - 5);
      expect(g.height(t.x, t.z), node).toBeGreaterThan(sea);
      for (const o of [CENTER, PAD, ...g.towers.slice(i + 1)])
        expect(Math.hypot(t.x - o.x, t.z - o.z), node).toBeGreaterThan(25);
    }
    for (const p of [CENTER, PAD]) expect(g.height(p.x, p.z), node).toBeGreaterThan(sea);
    // la pista es llana: la nave y los robots no quedan hundidos
    for (const [dx, dz] of [
      [5, 0],
      [-5, 0],
      [0, 5],
      [0, -9],
    ])
      expect(Math.abs(g.height(PAD.x + dx, PAD.z + dz) - g.height(PAD.x, PAD.z)), node).toBeLessThan(0.6);
  }
});

test('lo propio de cada mundo no estorba a las torres, la pista ni el centro', () => {
  for (const { node, land } of WORLDS) {
    const g = makeGround(land, 4);
    for (const s of land.sites ?? []) {
      for (const o of [CENTER, PAD, ...g.towers])
        expect(Math.hypot(s.x - o.x, s.z - o.z), node).toBeGreaterThan(s.r + 20);
      expect(Math.hypot(s.x, s.z), node).toBeLessThan(EDGE - 5);
      expect(g.height(s.x, s.z), node).toBeGreaterThan(land.sea ?? -Infinity);
    }
  }
});

test('los suelos no tienen valores inválidos', () => {
  for (const { land } of WORLDS) {
    const g = makeGround(land, 4);
    for (let x = -200; x <= 200; x += 25)
      for (let z = -200; z <= 200; z += 25) expect(Number.isFinite(g.height(x, z))).toBe(true);
  }
});

test('la nave baja sin saltos, se posa en la pista y nunca atraviesa el suelo', () => {
  const a = descent(0, new THREE.Vector3()),
    b = new THREE.Vector3();
  for (let t = 0.05; t <= LANDED; t += 0.05) {
    descent(t, b);
    expect(a.distanceTo(b)).toBeLessThan(12);
    expect(b.y).toBeGreaterThan(-1e-6);
    a.copy(b);
  }
  descent(TOUCH, b);
  expect(b.distanceTo(new THREE.Vector3(PAD.x, 0, PAD.z))).toBeLessThan(1e-6);
  expect(ascent(BOARDED, b).y).toBe(0);
  expect(ascent(GONE, b).y).toBeGreaterThan(80);
});

test('los robots bajan y suben sin saltos ni atravesar el piso', () => {
  for (const [film, end] of [
    [disembark, LANDED],
    [embark, BOARDED],
  ] as const)
    for (const i of [0, 1, 2]) {
      let a = film(0, i);
      for (let t = 0.02; t <= end; t += 0.02) {
        const b = film(t, i);
        expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).toBeLessThan(0.45);
        expect(b.y).toBeGreaterThanOrEqual(-1e-6);
        a = b;
      }
    }
  // al dar el mando están en el suelo, de pie y en su puesto; al despegar, dentro
  for (const i of [0, 1, 2]) {
    const a = disembark(LANDED, i);
    expect([a.x, a.z, a.air, a.squat, a.speed]).toEqual([POST[i].x, POST[i].z, 0, 0, 0]);
    expect(embark(BOARDED, i).z).toBeGreaterThan(DOOR.z);
  }
  expect(deck(DOOR.z)).toBe(DOOR.y);
  expect(deck(-20)).toBe(0);
});

test('los escalones y la rampa se suben andando', () => {
  // de fuera hacia el centro, en cualquier dirección: siempre sube, sin saltos mayores que un paso
  for (let a = 0; a < 6.28; a += 0.2) {
    let last = 0;
    for (let r = 16; r > 8; r -= 0.1) {
      const h = stairs(Math.sin(a) * r, Math.cos(a) * r);
      expect(h).toBeGreaterThanOrEqual(last - 1e-9);
      expect(h - last).toBeLessThan(0.2);
      last = h;
    }
    expect(last).toBeCloseTo(1.6);
  }
  expect(stairs(0, 15)).toBe(0);
  expect(rampAt(0, FOOT_Z - 1)).toBe(0);
  expect(rampAt(3, -8)).toBe(0);
  expect(rampAt(0, DOOR.z)).toBeCloseTo(DOOR.y);
  // quien ya está en la rampa sigue desde donde está
  for (const z of [-12, -9, -8]) expect(embark(boardingAt(z), 0).z).toBeCloseTo(z);
});

test('en Soroswap nada tapa el centro al bajar de la nave', () => {
  const g = makeGround(surfaceOf('soroswap')!.land, 4),
    eye = g.height(0, PAD.z - 22) + 5,
    top = g.height(0, 0) + 6;
  for (let k = 0.05; k < 1; k += 0.05) expect(g.height(0, (PAD.z - 22) * (1 - k))).toBeLessThan(eye + (top - eye) * k);
});

test('hay un fondo por cada mapa de batalla', () => {
  expect(BACKDROPS).toHaveLength(MAPS);
});

test('la cámara sabe cuándo tiene una torre detrás', () => {
  expect(clearance(0, 10, 0, 1, 3)).toBeCloseTo(7);
  expect(clearance(0, -10, 0, 1, 3)).toBe(Infinity);
  expect(clearance(5, 10, 0, 1, 3)).toBe(Infinity);
});

test('las casetas de envío: cada cantidad la gana una distinta', () => {
  expect(AMOUNTS.map(bestBooth)).toEqual([1, 2, 0]);
  expect(received(1, 100)).toBeCloseTo(1680);
  expect(received(2, 5)).toBe(0);
});

test('el bono madura en su precio y la balanza cuadra con las noticias', () => {
  expect(priceAt(0)).toBe(10);
  expect(priceAt(12)).toBeCloseTo(10.9);
  expect(priceAt(24)).toBeGreaterThan(priceAt(12));
  expect(VAULT).toEqual([4, 4 + 5 - 2, 7 - 3, 4]);
});

test('las participaciones: quien llega tarde no se lleva lo que ya ganaron otros', () => {
  const leo = sharesFor(TALE.leo, TALE.grown, TALE.ana),
    all = TALE.ana + leo,
    total = TALE.grown + TALE.leo;
  expect(sharesFor(100, 0, 0)).toBe(100);
  expect(leo).toBe(80);
  expect(worth(TALE.ana, total, all)).toBeCloseTo(125);
  expect(worth(leo, total, all)).toBeCloseTo(100);
});

test('cada tablero de espejos empieza sin resolver y tiene una sola solución', () => {
  for (const b of BOARDS) {
    const bits = (s: string) => [...s].map(c => c === '1'),
      n = b.start.length,
      wins: string[] = [];
    for (let m = 0; m < 1 << n; m++) {
      const s = Array.from({ length: n }, (_, i) => (m >> i) & 1).join('');
      if (follow(b, bits(s)).home) wins.push(s);
    }
    expect(wins).toEqual([b.solve]);
    expect(follow(b, bits(b.start)).home).toBe(false);
  }
});

test('cada puesto da la cara a quien llega, y no se mueve en medio de un plano', () => {
  const run = (s: ReturnType<typeof buildStand>, me: { x: number; z: number }, held = false) => {
      for (let i = 0; i < 40; i++) s.face(me, 0.05, held, false);
    },
    off = (s: ReturnType<typeof buildStand>, a: number) =>
      Math.abs(Math.atan2(Math.sin(s.side - a), Math.cos(s.side - a)));
  for (let a = 0; a < 6.28; a += 0.3) {
    const s = buildStand({ x: 10, z: -4 }, 2, Math.PI / 2),
      corner = s.fix(6, 1, 0);
    run(s, { x: 10 + Math.cos(a) * 20, z: -4 + Math.sin(a) * 20 });
    expect(off(s, a)).toBeLessThan(slack(20));
    expect(s.moving).toBe(false);
    expect(s.g.position.y).toBeCloseTo(2);
    // lo que está fijo al puesto gira con él
    expect(corner.distanceTo(s.world(6, 1, 0))).toBeLessThan(1e-6);
    expect(Math.hypot(corner.x - 10, corner.z + 4)).toBeCloseTo(6);
  }
  const s = buildStand({ x: 0, z: 0 }, 0, Math.PI / 2);
  run(s, { x: 0, z: -(FAR + 5) });
  expect(s.side).toBeCloseTo(Math.PI / 2);
  run(s, { x: 0, z: -12 }, true);
  expect(s.side).toBeCloseTo(Math.PI / 2);
  run(s, { x: 0, z: -12 });
  expect(off(s, -Math.PI / 2)).toBeLessThan(1e-6);
});

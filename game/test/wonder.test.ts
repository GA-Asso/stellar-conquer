import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { moduleDesign } from '../src/render/base';
import { raise, wonderDesign, WONDER_NAMES } from '../src/render/wonders';
import { BEACON_LEDGERS_TO_WIN, MODULES } from '../src/sim/defs';
import { hexToWorld } from '../src/sim/hex';
import { createSim } from '../src/sim/sim';
import type { Era, Module, ModuleType } from '../src/sim/types';
import { nearestPort } from '../src/ui/input';
import { wonderOf } from '../src/ui/wonder';

const verts = (type: ModuleType, era: Era) =>
  moduleDesign(type, era, 0).parts.reduce(
    (n, p) => n + Object.values(p.model).reduce((m, g) => m + g.attributes.position.count, 0),
    0,
  );

describe('eras a la vista', () => {
  it('todos los edificios cambian de forma en cada era', () => {
    for (const type of (Object.keys(MODULES) as ModuleType[]).filter(t => t !== 'beacon')) {
      expect(new Set(([1, 2, 3, 4] as Era[]).map(e => verts(type, e))).size, type).toBe(4);
    }
  });
});

describe('Maravilla', () => {
  it('cada bando levanta la suya, con piezas distintas', () => {
    expect(new Set(WONDER_NAMES).size).toBe(3);
    expect(new Set([0, 1, 2].map(wonderDesign)).size).toBe(3);
    expect(moduleDesign('beacon', 4, 2)).toBe(wonderDesign(2));
  });
  it('se levanta por etapas y queda entera al terminar', () => {
    const model = new THREE.Group();
    for (const stage of [0, 0.4, 0.8]) {
      const g = new THREE.Group();
      g.userData.stage = stage;
      model.add(g);
    }
    raise(model, 0.5);
    expect(model.children.map(g => g.visible)).toEqual([true, true, false]);
    raise(model, 1);
    expect(model.children.every(g => g.visible && g.scale.y === 1)).toBe(true);
  });
  it('la cuenta atrás empieza al terminarla y llega a cero con el quórum', () => {
    const s = createSim(5),
      core = [...s.entities.values()].find(e => e.kind === 'module' && e.type === 'core' && e.side === 1) as Module;
    expect(wonderOf(s, 1)).toBeNull();
    s.entities.set(9999, { ...core, id: 9999, type: 'beacon', built: 0.5 });
    const whole = wonderOf(s, 1)!.left;
    expect(wonderOf(s, 1)!.k).toBe(0);
    s.players[1].beaconLedgers = BEACON_LEDGERS_TO_WIN - 1;
    expect(wonderOf(s, 1)!.left).toBeLessThan(whole);
    s.players[1].beaconLedgers = BEACON_LEDGERS_TO_WIN;
    expect(wonderOf(s, 1)).toMatchObject({ left: 0, k: 1 });
  });
});

describe('construir con el dedo', () => {
  it('el toque se pega al hexágono libre más cercano, y lejos de todos no elige ninguno', () => {
    const ports = [
        { q: 0, r: 0 },
        { q: 3, r: 0 },
      ],
      at = hexToWorld(ports[1]);
    expect(nearestPort(ports, { x: at.x + 6, z: at.z - 5 })).toBe(ports[1]);
    expect(nearestPort(ports, { x: at.x + 500, z: at.z })).toBeNull();
    expect(nearestPort([], at)).toBeNull();
  });
});

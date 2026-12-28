import { expect, test } from 'vitest';
import { createWorld } from '../src/world/economy';
import { hull } from '../src/world/mothership';
import { buyShip, flyShip, owns, shipDef, SHIPS } from '../src/world/shipyard';

test('la Colibrí se paga con el saldo inicial y queda puesta', () => {
  const w = createWorld(1),
    mtl = w.wallet.MTL,
    nrg = w.wallet.NRG;
  expect(buyShip(w, 'colibri').ok).toBe(true);
  expect([w.wallet.MTL, w.wallet.NRG, w.ship]).toEqual([mtl - 160, nrg - 80, 'colibri']);
  // no se cobra dos veces
  expect(buyShip(w, 'colibri').ok).toBe(false);
  expect(w.wallet.MTL).toBe(mtl - 160);
});
test('sin saldo no se cobra nada ni se entrega la nave', () => {
  const w = createWorld(1),
    before = { ...w.wallet };
  expect(buyShip(w, 'aureola').ok).toBe(false);
  expect(flyShip(w, 'aureola').ok).toBe(false);
  expect(w.wallet).toEqual(before);
  expect(owns(w, 'aureola')).toBe(false);
});
test('la compra con STAR quema la mitad y la primera nave siempre se puede volver a usar', () => {
  const w = createWorld(1),
    burned = w.stats.burned;
  Object.assign(w.wallet, { STAR: 100, LMN: 1000, NRG: 1000 });
  expect(buyShip(w, 'aureola').ok).toBe(true);
  expect(w.wallet.STAR).toBe(0);
  expect(w.stats.burned - burned).toBe(50);
  expect(flyShip(w, 'lanza').ok).toBe(true);
  expect(shipDef(w.ship).id).toBe('lanza');
});
test('una nave guardada que ya no existe no rompe la partida', () => expect(shipDef('inventada').id).toBe('lanza'));
test('todas las naves caben en el hangar y en las cinemáticas', () => {
  for (const s of SHIPS) {
    const { parts, rig } = hull(s.id);
    expect(rig.hangars).toHaveLength(3);
    for (const geo of Object.values(parts)) {
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      expect([...geo.attributes.position.array].every(Number.isFinite), s.id).toBe(true);
      expect(Math.max(b.max.x, -b.min.x, b.max.y, -b.min.y), s.id).toBeLessThan(11);
      expect(b.max.z, s.id).toBeLessThan(17.5);
      expect(b.min.z, s.id).toBeGreaterThan(-11);
    }
  }
});

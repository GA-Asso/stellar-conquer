import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import raven from '../src/world/data/raven.json';
import { appeal } from '../src/world/appeal';
import type { RavenProject } from '../src/world/atlas';
import { leaveTour, nextStop, seeStop, startTour, TOUR_LENGTH, tourDone, tourSeen } from '../src/world/route';
import { keepWalk, walkOf } from '../src/surface/progress';

const box = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
  };
};
beforeEach(() => {
  vi.stubGlobal('localStorage', box());
  vi.stubGlobal('sessionStorage', box());
  vi.stubGlobal('location', { search: '', href: 'http://localhost/' });
});
afterEach(() => vi.unstubAllGlobals());

test('el recorrido sigue donde iba en otra pestaña u otro día', () => {
  startTour();
  seeStop('fly');
  seeStop('land');
  expect(tourSeen()).toEqual(['fly', 'land']);
  vi.stubGlobal('sessionStorage', box());
  expect(tourSeen()).toBeNull(); // no se abre solo…
  startTour();
  expect(nextStop(tourSeen()!)![0]).toBe('proof'); // …y al pedirlo continúa
});
test('salir del recorrido no borra lo visto, y las paradas hechas por cuenta propia cuentan', () => {
  expect(seeStop('swap')).toBe(true);
  expect(seeStop('swap')).toBe(false);
  startTour();
  leaveTour();
  expect(tourSeen()).toBeNull();
  expect(tourDone()).toEqual(['swap']);
  for (const id of ['fly', 'land', 'proof', 'market'] as const) seeStop(id);
  expect(tourDone()).toHaveLength(TOUR_LENGTH);
  expect(nextStop(tourDone())).toBeNull();
});
test('datos guardados estropeados no rompen el recorrido ni los mundos', () => {
  localStorage.setItem('stellar-conquer.tour', '{"a":1}');
  localStorage.setItem('stellar-conquer.walks', '{"blend":{"lit":"x"}}');
  expect(tourDone()).toEqual([]);
  expect(walkOf('blend')).toBeNull();
});
test('cada mundo guarda su propio avance', () => {
  keepWalk('blend', { lit: 2, learned: [1] });
  keepWalk('soroswap', { lit: 4, learned: [], again: true });
  expect(walkOf('blend')).toEqual({ lit: 2, learned: [1] });
  expect(walkOf('soroswap')?.again).toBe(true);
  expect(walkOf('aquarius')).toBeNull();
});
test('el siguiente objetivo prefiere proyectos conocidos y con web viva', () => {
  const all = raven.projects as unknown as RavenProject[],
    best = [...all].sort((a, b) => appeal(b, 'facil', 0) - appeal(a, 'facil', 0)).slice(0, 30);
  expect(best.every(p => p.web && !p.down && !p.gone)).toBe(true);
  const p = best[0];
  expect(appeal(p, 'facil', 0)).toBeGreaterThan(appeal(p, 'dificil', 0));
  expect(appeal(p, 'facil', 100)).toBeGreaterThan(appeal(p, 'facil', 900));
  expect(appeal({ ...p, down: 1 }, 'facil', 0)).toBeLessThan(appeal(p, 'facil', 3000 / 4));
});

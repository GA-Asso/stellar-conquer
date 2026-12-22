import { expect, test } from 'vitest';
import { universeTour } from '../src/world/tour';

const tour = (visiting: boolean, found: string[]) => universeTour('Zenit', 'Nova', () => visiting, q => (found.includes(q) ? ({} as Element) : null));

test('el paso de volar espera a que llegues a un astro', () => {
  expect(tour(false, [])[1].done!()).toBe(false);
  expect(tour(true, [])[1].done!()).toBe(true);
});
test('buscar objetivo termina al ver el botón de conquistar, y alejarse devuelve a ese paso', () => {
  const lejos = tour(true, []), cerca = tour(true, ['#u-siege']), i = lejos.findIndex(s => s.id === 'siege');
  expect(lejos[i - 1].done!()).toBe(false);
  expect(cerca[i - 1].done!()).toBe(true);
  expect(lejos[i].lost!()).toBe(true);
  expect(cerca[i].lost!()).toBe(false);
});
test('los avisos sin tarea avanzan con «Siguiente» y el último cierra el tutorial', () => {
  const t = tour(false, []);
  expect(t[0].done).toBeUndefined();
  expect(t[t.length - 1].done).toBeUndefined();
});

// Los dos catálogos de planetas: el nuevo, con la defensa rebajada, y el que el contrato usa hasta aplicarlo.
import { afterEach, describe, expect, it } from 'vitest';
import now from '../src/chain/catalog.json';
import before from '../src/chain/catalog.before.json';
import { hex, merkle, type CatalogEntry } from '../src/chain/merkle';
import { catalogEntry, siegeLevel, useCatalog } from '../src/world/factions';
import { starSize } from '../src/world/atlas';
import raven from '../src/world/data/raven.json';

const planets = now.planets as unknown as CatalogEntry[],
  old = planets.map(([s, , i], k): CatalogEntry => [s, Number(before.levels[k]), i]);
describe('catálogo de planetas', () => {
  afterEach(() => useCatalog(now.root));
  it('cada lista da su raíz', async () => {
    expect(hex((await merkle(planets)).root)).toBe(now.root);
    expect(hex((await merkle(old)).root)).toBe(before.root);
  });
  it('ningún planeta queda más difícil que antes y la mayoría es fácil', () => {
    planets.forEach(([s, level], k) => expect(level, s).toBeLessThanOrEqual(old[k][1]));
    expect(planets.filter(p => p[1] === 0).length / planets.length).toBeGreaterThan(0.75);
  });
  it('la defensa publicada es la de la regla', () => {
    const size = new Map(raven.projects.map(p => [p.s, starSize(p as never)]));
    for (const [s, level] of planets) expect(['facil', 'normal', 'dificil'][level], s).toBe(siegeLevel(size.get(s)!));
  });
  it('con wallet manda la raíz del contrato; sin ella, la defensa nueva', () => {
    const k = planets.findIndex((p, i) => p[1] !== old[i][1]),
      slug = planets[k][0],
      name = (n: number) => ['facil', 'normal', 'dificil'][n];
    useCatalog(before.root);
    expect(catalogEntry(slug, true)!.level).toBe(name(old[k][1]));
    expect(catalogEntry(slug, false)!.level).toBe(name(planets[k][1]));
    useCatalog(now.root);
    expect(catalogEntry(slug, true)!.level).toBe(name(planets[k][1]));
  });
});

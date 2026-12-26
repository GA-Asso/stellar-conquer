import { expect, it } from 'vitest';
import raven from '../src/world/data/raven.json';
import { galaxyForProject, type RavenSnapshot } from '../src/world/atlas';
import { createWorld } from '../src/world/economy';
import { CURATED_SLUGS, GALAXIES } from '../src/world/ecosystem';
import { answer, choices, collect, current, MISSIONS, PRIZE, progress, stopAt, wonIn } from '../src/world/missions';

const projects = new Map((raven as unknown as RavenSnapshot).projects.map(p => [p.s, p]));

it('cada galaxia con planetas tiene su misión', () => {
  expect(MISSIONS.map(m => m.galaxy).sort()).toEqual(GALAXIES.map(g => g.id).filter(id => id !== 'frontera' && id !== 'socios').sort());
});

it('las paradas son proyectos activos, con web, de su propia galaxia y sin repetir', () => {
  const all = MISSIONS.flatMap(m => m.stops.map(s => ({ m, p: projects.get(s.slug)!, slug: s.slug })));
  expect(new Set(all.map(x => x.slug)).size).toBe(all.length);
  for (const { m, p, slug } of all) {
    expect(p, slug).toBeDefined();
    expect([galaxyForProject(p), p.st, !!p.down, !!p.web, CURATED_SLUGS.has(slug)], slug).toEqual([m.galaxy, 'L', false, true, false]);
  }
});

it('cada pregunta trae tres respuestas distintas con la correcta, y no siempre en el mismo sitio', () => {
  for (const m of MISSIONS) {
    const at = m.stops.map(s => { const c = choices(m, s); expect(new Set(c).size).toBe(3); expect(c).toContain(s); return c.indexOf(s); });
    expect(new Set(at).size).toBeGreaterThan(1);
  }
});

it('una misión avanza al acertar, exige ganar una batalla y paga una sola vez, sin STAR', () => {
  const w = createWorld(1), m = MISSIONS[0], before = { ...w.wallet };
  wonIn(w, m.galaxy);
  expect(progress(w, m)).toMatchObject({ done: 0, started: false });
  expect(answer(w, m.stops[0].slug, m.stops[1].slug)).toBe(false);
  for (const s of m.stops) { expect(answer(w, s.slug, s.slug)).toBe(true); expect(answer(w, s.slug, s.slug)).toBe(false); }
  expect(stopAt(w, m.stops[0].slug)).toBeNull();
  expect(current(w)).toBe(m);
  expect(progress(w, m)).toMatchObject({ done: 4, total: 5, fight: true, over: false });
  expect(collect(w)).toBeNull();
  wonIn(w, 'defi');
  expect(progress(w, m).over).toBe(false);
  wonIn(w, m.galaxy);
  expect(collect(w)).toBe(m);
  expect(collect(w)).toBeNull();
  expect(current(w)).toBeNull();
  expect(w.wallet).toEqual({ ...before, LMN: before.LMN + PRIZE.LMN, MTL: before.MTL + PRIZE.MTL, NRG: before.NRG + PRIZE.NRG });
});

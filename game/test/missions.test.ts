import { expect, it } from 'vitest';
import raven from '../src/world/data/raven.json';
import { galaxyForProject, type RavenSnapshot } from '../src/world/atlas';
import { createWorld } from '../src/world/economy';
import { CURATED_SLUGS, GALAXIES } from '../src/world/ecosystem';
import {
  answer,
  choices,
  collect,
  current,
  MISSIONS as ALL,
  PRIZE,
  progress,
  stopAt,
  WORLD_PATH,
  wonIn,
} from '../src/world/missions';
import { WORLDS } from '../src/surface/worlds';

const MISSIONS = ALL.filter(m => m.chapter === 'conquista');
const projects = new Map((raven as unknown as RavenSnapshot).projects.map(p => [p.s, p]));

it('cada galaxia con planetas tiene su misión', () => {
  expect(MISSIONS.map(m => m.galaxy).sort()).toEqual(
    GALAXIES.map(g => g.id)
      .filter(id => id !== 'frontera' && id !== 'socios')
      .sort(),
  );
});

it('las paradas son proyectos activos, con web, de su propia galaxia y sin repetir', () => {
  const all = MISSIONS.flatMap(m => m.stops.map(s => ({ m, p: projects.get(s.slug)!, slug: s.slug })));
  expect(new Set(all.map(x => x.slug)).size).toBe(all.length);
  for (const { m, p, slug } of all) {
    expect(p, slug).toBeDefined();
    expect(p.st, slug).not.toBe('P');
    expect([galaxyForProject(p), !!p.down, !!p.web, CURATED_SLUGS.has(slug)], slug).toEqual([
      m.galaxy,
      false,
      true,
      false,
    ]);
  }
});

it('cada pregunta trae tres respuestas distintas con la correcta, y no siempre en el mismo sitio', () => {
  for (const m of MISSIONS) {
    const at = m.stops.map(s => {
      const c = choices(m, s);
      expect(new Set(c).size).toBe(3);
      expect(c).toContain(s);
      return c.indexOf(s);
    });
    expect(new Set(at).size).toBeGreaterThan(1);
  }
});

it('una misión avanza al acertar, exige ganar una batalla y paga una sola vez, sin STAR', () => {
  const w = createWorld(1),
    m = MISSIONS[0],
    before = { ...w.wallet };
  wonIn(w, m.galaxy);
  expect(progress(w, m)).toMatchObject({ done: 0, started: false });
  expect(answer(w, m.stops[0].slug, m.stops[1].slug)).toBe(false);
  for (const s of m.stops) {
    expect(answer(w, s.slug, s.slug)).toBe(true);
    expect(answer(w, s.slug, s.slug)).toBe(false);
  }
  expect(stopAt(w, m.stops[0].slug)).toBeNull();
  expect(current(w)).toBe(m);
  expect(progress(w, m)).toMatchObject({ done: 4, total: 5, fight: true, over: false });
  expect(collect(w)).toBeNull();
  wonIn(w, 'defi');
  expect(progress(w, m).over).toBe(false);
  wonIn(w, m.galaxy);
  expect(collect(w)).toBe(m);
  expect(collect(w)).toBeNull();
  expect(current(w)).not.toBe(m);
  expect(w.wallet).toEqual({
    ...before,
    LMN: before.LMN + PRIZE.LMN,
    MTL: before.MTL + PRIZE.MTL,
    NRG: before.NRG + PRIZE.NRG,
  });
});

it('el camino va en orden: primero los ocho mundos, luego las galaxias y al final la guerra', () => {
  expect([...new Set(ALL.map(m => m.chapter))]).toEqual(['explora', 'conquista', 'guerra']);
  expect([...WORLD_PATH].sort()).toEqual(WORLDS.map(w => w.node).sort());
  expect(new Set(ALL.map(m => m.galaxy)).size).toBe(ALL.length);
  const w = createWorld(1);
  expect(current(w)).toBe(ALL[0]);
  // completar un mundo a pie hace avanzar su misión, y al acabar los cuatro toca la siguiente
  WORLD_PATH.slice(0, 4).forEach((id, i) => {
    w.discovered.push(id);
    expect(progress(w, ALL[0]).done).toBe(i + 1);
  });
  expect(collect(w)).toBe(ALL[0]);
  expect(current(w)).toBe(ALL[1]);
  w.discovered.push(...WORLD_PATH.slice(4));
  expect(collect(w)).toBe(ALL[1]);
  expect(current(w)?.chapter).toBe('conquista');
  // se puede saltar el orden
  w.mission = 'guerra';
  expect(current(w)?.chapter).toBe('guerra');
  const war = current(w)!;
  expect(war.stops.map(s => s.slug)).toEqual(w.sectors.map(s => s.id));
  w.sectors.forEach(s => {
    s.owner = 'player';
  });
  expect(progress(w, war)).toMatchObject({ done: 5, total: 5, over: true });
  expect(collect(w)).toBe(war);
  expect(collect(w)).toBeNull();
});

import { describe, expect, it } from 'vitest';
import { layoutAtlas, type RavenSnapshot } from '../src/world/atlas';
import raven from '../src/world/data/raven.json';
import { START_STAR, createWorld } from '../src/world/economy';
import { CURATED_INNER, CURATED_SLUGS, GALAXIES, galaxyOf } from '../src/world/ecosystem';
import {
  chooseFaction,
  claimPlanet,
  initialOwner,
  ownerOf,
  SIEGE_STAR,
  siegeLevel,
  tally,
} from '../src/world/factions';

const snap = raven as unknown as RavenSnapshot;
const centers = Object.fromEntries(GALAXIES.map(g => [g.id, g.center])) as Record<string, [number, number]>;
const layout = layoutAtlas(snap, centers, CURATED_INNER, CURATED_SLUGS);
const projects = layout.stars.filter(s => s.kind === 'project');
const start = (s: (typeof projects)[number]) =>
  initialOwner(snap.projects[s.index].s, s.galaxy, s.x - centers[s.galaxy][0], s.z - centers[s.galaxy][1]);

describe('bandos', () => {
  it('el reparto inicial es repetible, equilibrado y deja planetas libres', () => {
    const owners = projects.map(start);
    expect(projects.map(start)).toEqual(owners);
    const c = tally(owners),
      n = projects.length;
    for (const f of ['nova', 'pulsar', 'quasar'] as const) expect(c[f] / n, f).toBeGreaterThan(0.12);
    expect(c.libre / n).toBeGreaterThan(0.35);
    expect(c.libre / n).toBeLessThan(0.55);
  });

  it('hay planetas de los tres niveles de defensa', () => {
    const levels = projects.map(s => siegeLevel(s.size / 2.1));
    for (const l of ['facil', 'normal', 'dificil'] as const)
      expect(levels.filter(x => x === l).length, l).toBeGreaterThan(10);
  });

  it('conquistar cambia el dueño y paga una sola vez', () => {
    const w = createWorld(1);
    expect(claimPlanet(w, 'blend', 'Blend', 'pulsar').ok).toBe(false); // sin bando no se puede
    chooseFaction(w, 'nova');
    expect(claimPlanet(w, 'blend', 'Blend', 'pulsar').ok).toBe(true);
    expect(ownerOf(w, 'blend', 'pulsar')).toBe('nova');
    expect(w.wallet.STAR).toBe(START_STAR + SIEGE_STAR);
    expect(claimPlanet(w, 'blend', 'Blend', 'pulsar').ok).toBe(false);
    expect(w.wallet.STAR).toBe(START_STAR + SIEGE_STAR);
  });

  it('lo conquistado sobrevive a guardar y cargar', () => {
    const w = createWorld(1);
    chooseFaction(w, 'quasar');
    claimPlanet(w, 'aquarius', 'Aquarius', null);
    const back = JSON.parse(JSON.stringify(w)) as typeof w;
    expect(back.faction).toBe('quasar');
    expect(ownerOf(back, 'aquarius', null)).toBe('quasar');
  });

  it('los planetas no se tocan y las galaxias no se pisan', () => {
    let touching = 0;
    for (let i = 0; i < layout.stars.length; i++)
      for (let j = i + 1; j < layout.stars.length; j++) {
        const a = layout.stars[i],
          b = layout.stars[j];
        if (Math.hypot(a.x - b.x, a.z - b.z) < a.size + b.size) touching++;
      }
    expect(touching).toBe(0);
    const ids = Object.keys(layout.radius);
    for (const a of ids)
      for (const b of ids)
        if (a < b)
          expect(
            Math.hypot(centers[a][0] - centers[b][0], galaxyOf(a).y - galaxyOf(b).y, centers[a][1] - centers[b][1]),
            `${a}-${b}`,
          ).toBeGreaterThan(layout.radius[a] + layout.radius[b]);
  });
});

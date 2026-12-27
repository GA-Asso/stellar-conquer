import { describe, expect, it } from 'vitest';
import { layoutAtlas, type RavenProject } from '../src/world/atlas';
import raven from '../src/world/data/raven.json';
import { CURATED_INNER, CURATED_SLUGS, GALAXIES, NODES, nodeWorldPos } from '../src/world/ecosystem';
import { GAP, Orbits, SWING, widen } from '../src/world/orbits';

const centers = Object.fromEntries(GALAXIES.map(g => [g.id, g.center])) as Record<string, [number, number]>;
const make = (at = 0) => { const l = layoutAtlas(raven as unknown as { projects: RavenProject[]; partners: never[] }, centers, CURATED_INNER, CURATED_SLUGS); const spiral = Object.fromEntries(Object.entries(l.spiral).map(([g, s]) => [g, widen(s)])); return { ...l, radius: Object.fromEntries(Object.entries(spiral).map(([g, s]) => [g, s.R + 26])), orbits: new Orbits(l.stars, centers, spiral, at) }; };

describe('órbitas de los planetas', () => {
  it('ningún planeta toca a otro ni a una estación, en ningún momento', () => {
    const { stars, orbits } = make(), posts = NODES.map(n => ({ n, p: nodeWorldPos(n) }));
    for (let k = 0; k < 40; k++) {
      let tight = Infinity, post = Infinity;
      for (let i = 0; i < stars.length; i++) {
        const a = stars[i];
        for (let j = i + 1; j < stars.length; j++) { const b = stars[j]; if (a.galaxy === b.galaxy) tight = Math.min(tight, Math.hypot(a.x - b.x, a.z - b.z) - a.size - b.size); }
        for (const { p } of posts) post = Math.min(post, Math.hypot(a.x - p[0], a.z - p[1]) - a.size);
      }
      expect(tight).toBeGreaterThan(GAP - 0.01); expect(post).toBeGreaterThan(14);
      orbits.advance(97.3);
    }
  });

  it('todas las galaxias tienen varias órbitas, dentro de su sitio y a alturas distintas', () => {
    const { stars, orbits, radius } = make();
    for (const g of Object.keys(radius)) {
      const own = orbits.orbits.filter(o => o.galaxy === g), list = stars.filter(s => s.galaxy === g), ys = list.map(s => s.y);
      expect(own.length, g).toBeGreaterThan(2);
      expect(Math.max(...own.map(o => o.r)), g).toBeLessThan(radius[g]);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(-SWING); expect(Math.max(...ys)).toBeLessThanOrEqual(SWING);
      expect(Math.max(...ys) - Math.min(...ys), g).toBeGreaterThan(150);
      // las de dentro dan la vuelta antes, y todas hacia el mismo lado
      for (let i = 1; i < own.length; i++) { expect(Math.abs(own[i].spin)).toBeLessThan(Math.abs(own[i - 1].spin)); expect(Math.sign(own[i].spin)).toBe(Math.sign(own[0].spin)); }
    }
  });

  it('las galaxias no se pisan', () => {
    const { radius } = make(), ids = Object.keys(radius);
    for (const a of ids) for (const b of ids) if (a < b) expect(Math.hypot(centers[a][0] - centers[b][0], centers[a][1] - centers[b][1]), a + b).toBeGreaterThan(radius[a] + radius[b]);
  });

  it('se mueven despacio y siempre igual: la nave los alcanza de sobra', () => {
    const a = make(), was = a.stars.map(s => ({ ...s })); a.orbits.advance(1);
    const moved = a.stars.map((s, i) => Math.hypot(s.x - was[i].x, s.y - was[i].y, s.z - was[i].z));
    expect(Math.min(...moved)).toBeGreaterThan(2); expect(Math.max(...moved)).toBeLessThan(11);
    expect(make(1).stars).toEqual(a.stars);
  });
});

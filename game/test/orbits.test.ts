import { Vector3 } from 'three';
import { clearYaw } from '../src/world/colossus';
import { describe, expect, it } from 'vitest';
import { layoutAtlas, type RavenProject } from '../src/world/atlas';
import raven from '../src/world/data/raven.json';
import {
  CLEARING,
  COLOSSUS,
  colossal,
  CURATED_INNER,
  CURATED_SLUGS,
  GALAXIES,
  NODES,
  nodeWorldPos,
  nodeY,
} from '../src/world/ecosystem';
import { GAP, Orbits, widen } from '../src/world/orbits';

const centers = Object.fromEntries(GALAXIES.map(g => [g.id, g.center])) as Record<string, [number, number]>;
const sites = Object.fromEntries(GALAXIES.map(g => [g.id, [g.center[0], g.y, g.center[1]] as const]));
const make = (at = 0) => {
  const l = layoutAtlas(
    raven as unknown as { projects: RavenProject[]; partners: never[] },
    centers,
    CURATED_INNER,
    CURATED_SLUGS,
  );
  const spiral = Object.fromEntries(Object.entries(l.spiral).map(([g, s]) => [g, widen(s, CLEARING[g])]));
  return {
    ...l,
    radius: Object.fromEntries(Object.entries(spiral).map(([g, s]) => [g, s.R + 26])),
    orbits: new Orbits(l.stars, sites, spiral, at),
  };
};

describe('órbitas de los planetas', () => {
  it('ningún planeta toca a otro ni a una estación, en ningún momento', () => {
    const { stars, orbits } = make(),
      posts = NODES.map(n => {
        const [x, z] = nodeWorldPos(n);
        return { p: [x, nodeY(n), z], size: colossal(n) ? COLOSSUS * 1.5 : 0 };
      });
    for (let k = 0; k < 40; k++) {
      let tight = Infinity,
        post = Infinity;
      for (let i = 0; i < stars.length; i++) {
        const a = stars[i];
        for (let j = i + 1; j < stars.length; j++) {
          const b = stars[j];
          if (a.galaxy === b.galaxy)
            tight = Math.min(tight, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - a.size - b.size);
        }
        for (const { p, size } of posts)
          post = Math.min(post, Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]) - a.size - size);
      }
      expect(tight).toBeGreaterThan(GAP - 0.01);
      expect(post).toBeGreaterThan(14);
      orbits.advance(97.3);
    }
  });

  it('los mundos gigantes son mucho mayores que cualquier planeta y no se tocan con sus vecinos', () => {
    const giants = NODES.filter(colossal),
      at = (n: (typeof NODES)[0]) => {
        const [x, z] = nodeWorldPos(n);
        return [x, nodeY(n), z];
      };
    expect(giants.length).toBe(8);
    expect(COLOSSUS).toBeGreaterThan(3 * Math.max(...make().stars.map(s => s.size)));
    for (const g of giants)
      for (const n of NODES)
        if (n !== g)
          expect(Math.hypot(...at(g).map((v, i) => v - at(n)[i])), `${g.id} ${n.id}`).toBeGreaterThan(
            COLOSSUS * 2 + (colossal(n) ? 100 : 15),
          );
  });

  it('la cámara encuentra un ángulo despejado en cada mundo gigante, venga la nave de donde venga', () => {
    const at = NODES.filter(colossal).map(n => {
      const [x, z] = nodeWorldPos(n);
      return new Vector3(x, nodeY(n), z);
    });
    for (const c of at)
      for (let a = 0; a < 6.28; a += 0.2)
        for (const far of [299, 332]) {
          const others = at.filter(o => o !== c),
            yaw = clearYaw(a, 0.4, far, c, others),
            eye = new Vector3(Math.sin(yaw) * Math.cos(0.4), Math.sin(0.4), Math.cos(yaw) * Math.cos(0.4))
              .multiplyScalar(far)
              .add(c);
          expect(Math.min(...others.map(o => o.distanceTo(eye)))).toBeGreaterThan(COLOSSUS * 2);
        }
  });

  it('todas las galaxias tienen varias órbitas, y llenan una esfera, no un plato', () => {
    const { stars, orbits, radius } = make();
    for (const g of Object.keys(radius)) {
      const own = orbits.orbits.filter(o => o.galaxy === g),
        list = stars.filter(s => s.galaxy === g),
        ys = list.map(s => s.y),
        wide = (f: (s: (typeof list)[0]) => number) => Math.max(...list.map(f)) - Math.min(...list.map(f));
      expect(own.length, g).toBeGreaterThan(2);
      expect(Math.max(...own.map(o => o.r)), g).toBeLessThan(radius[g]);
      expect(Math.max(...ys) - Math.min(...ys), g).toBeGreaterThan(
        0.6 *
          Math.max(
            wide(s => s.x),
            wide(s => s.z),
          ),
      );
      // las de dentro dan la vuelta antes, y todas hacia el mismo lado
      for (let i = 1; i < own.length; i++) {
        expect(Math.abs(own[i].spin)).toBeLessThan(Math.abs(own[i - 1].spin));
        expect(Math.sign(own[i].spin)).toBe(Math.sign(own[0].spin));
      }
    }
  });

  it('las galaxias no se pisan', () => {
    const { radius } = make(),
      ids = Object.keys(radius);
    for (const a of ids)
      for (const b of ids)
        if (a < b)
          expect(Math.hypot(...sites[a].map((v, i) => v - sites[b][i])), a + b).toBeGreaterThan(radius[a] + radius[b]);
  });

  it('se mueven despacio y siempre igual: la nave los alcanza de sobra', () => {
    const a = make(),
      was = a.stars.map(s => ({ ...s }));
    a.orbits.advance(1);
    const moved = a.stars.map((s, i) => Math.hypot(s.x - was[i].x, s.y - was[i].y, s.z - was[i].z));
    expect(Math.min(...moved)).toBeGreaterThan(2);
    expect(Math.max(...moved)).toBeLessThan(11);
    // y el mapa es tan alto como ancho
    const tall = (f: (s: (typeof was)[0]) => number) => Math.max(...was.map(f)) - Math.min(...was.map(f));
    expect(tall(s => s.y)).toBeGreaterThan(0.75 * tall(s => s.x));
    expect(make(1).stars).toEqual(a.stars);
  });
});

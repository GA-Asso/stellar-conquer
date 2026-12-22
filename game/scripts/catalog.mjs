// Genera el catálogo de planetas del contrato Galaxy a partir de la instantánea de Raven y escribe su raíz.
//   node scripts/catalog.mjs   →  src/chain/catalog.json
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const load = p => vite.ssrLoadModule(p);
const [{ layoutAtlas, starSize }, { GALAXIES, CURATED_INNER, CURATED_SLUGS }, f, m, raven] = await Promise.all([
  load('/src/world/atlas.ts'), load('/src/world/ecosystem.ts'), load('/src/world/factions.ts'), load('/src/chain/merkle.ts'), load('/src/world/data/raven.json')]);
const snap = raven.default, centers = Object.fromEntries(GALAXIES.map(g => [g.id, g.center]));
const planets = layoutAtlas(snap, centers, CURATED_INNER, CURATED_SLUGS).stars.filter(s => s.kind === 'project').map(s => {
  const p = snap.projects[s.index], [cx, cz] = centers[s.galaxy];
  const owner = f.initialOwner(p.s, s.galaxy, s.x - cx, s.z - cz);
  return [p.s, ['facil', 'normal', 'dificil'].indexOf(f.siegeLevel(starSize(p))), owner ? f.FACTIONS.findIndex(x => x.id === owner) : 3];
}).sort((a, b) => (a[0] < b[0] ? -1 : 1));
const root = m.hex((await m.merkle(planets)).root);
writeFileSync(new URL('../src/chain/catalog.json', import.meta.url), `{"root":"${root}","planets":[\n${planets.map(p => JSON.stringify(p)).join(',\n')}\n]}\n`);
console.log(planets.length, 'planetas · raíz', root, '· slug más largo', Math.max(...planets.map(p => new TextEncoder().encode(p[0]).length)), '· repetidos', planets.length - new Set(planets.map(p => p[0])).size);
await vite.close(); process.exit(0);

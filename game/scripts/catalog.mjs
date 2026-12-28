// Recalcula la defensa de cada planeta del contrato Galaxy a partir de la instantánea de Raven y escribe la raíz nueva.
// La lista de planetas y su dueño inicial no cambian: se toman del catálogo publicado.
//   node scripts/catalog.mjs   →  src/chain/catalog.json (después hay que anunciar la raíz en el contrato y esperar 24 h)
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const [{ starSize }, { siegeLevel }, m, raven] = await Promise.all(
  ['/src/world/atlas.ts', '/src/world/factions.ts', '/src/chain/merkle.ts', '/src/world/data/raven.json'].map(p =>
    vite.ssrLoadModule(p),
  ),
);
const file = new URL('../src/chain/catalog.json', import.meta.url),
  projects = new Map(raven.default.projects.map(p => [p.s, p]));
const planets = JSON.parse(readFileSync(file, 'utf8')).planets.map(([slug, level, initial]) => {
  const p = projects.get(slug);
  return [slug, p ? ['facil', 'normal', 'dificil'].indexOf(siegeLevel(starSize(p))) : level, initial];
});
const root = m.hex((await m.merkle(planets)).root);
writeFileSync(file, `{"root":"${root}","planets":[\n${planets.map(p => JSON.stringify(p)).join(',\n')}\n]}\n`);
console.log(
  planets.length,
  'planetas · raíz',
  root,
  '· fáciles, normales y difíciles:',
  [0, 1, 2].map(l => planets.filter(p => p[1] === l).length).join(', '),
);
await vite.close();
process.exit(0);

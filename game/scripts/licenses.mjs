// Reúne en public/licenses.txt las licencias de las librerías que viajan con el juego: al empaquetar se pierden sus avisos y
// MIT, Apache y BSD piden conservarlos.   pnpm licenses:write, tras cambiar una dependencia
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const found = JSON.parse(
  execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], { encoding: 'utf8', maxBuffer: 1 << 26 }),
);
const parts = Object.entries(found)
  .flatMap(([license, packages]) => packages.map(p => ({ license, ...p })))
  .sort((a, b) => a.name.localeCompare(b.name))
  .map(({ license, name, versions, paths, homepage, author }) => {
    const texts = readdirSync(paths[0])
      .filter(f => /^(licen[cs]e|copying|notice)/i.test(f))
      .map(f => readFileSync(join(paths[0], f), 'utf8').trim());
    return [
      `${name} ${versions.join(', ')} · ${license}${homepage ? ` · ${homepage}` : ''}`,
      ...(texts.length
        ? texts
        : [`The package doesn't include its license text. It declares ${license}${author ? `, by ${author}` : ''}.`]),
    ].join('\n\n');
  });
writeFileSync(
  'public/licenses.txt',
  `Stellar Conquer: licenses of the libraries included in the game

The game's own code: MIT, https://github.com/GA-Asso/stellar-conquer/blob/main/LICENSE
Fonts, served by Google Fonts under the SIL Open Font License 1.1: Inter Tight, JetBrains Mono and Saira Extra Condensed.

${parts.map(p => `${'='.repeat(80)}\n${p}`).join('\n\n')}
`,
);
console.log(`${parts.length} libraries`);

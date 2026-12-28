import { expect, test } from 'vitest';
import LINES from '../src/ui/voices.json';
import { STEPS } from '../src/ui/tutorial';

const files = import.meta.glob('../public/voz/**/*.mp3', { query: '?url' });
const source = import.meta.glob<string>(
  ['../src/conquest/{game,finale}.ts', '../src/ui/tutorial.ts', '../src/world/tour.ts'],
  { query: '?raw', import: 'default', eager: true },
);
const SIDES = ['nova', 'pulsar', 'quasar'];

test('cada frase tiene su grabación en los dos idiomas y con los tres comandantes', () => {
  const ids = ['a0', ...Object.values(LINES)];
  expect(new Set(ids).size).toBe(ids.length);
  for (const lang of ['es', 'en'])
    for (const side of SIDES)
      for (const id of ids) expect(files).toHaveProperty([`../public/voz/${lang}/${side}/${id}.mp3`]);
});

test('lo grabado sigue siendo lo que dice el juego', () => {
  const said = Object.values(source)
    .join('\n')
    .replace(/\btr\(\s+'/g, "tr('");
  for (const line of Object.keys(LINES)) expect(said, line).toContain(`tr('${line}'`);
  for (const s of STEPS) expect(LINES).toHaveProperty([s.how]);
  // los pasos del comandante que alguien añada también necesitan voz
  for (const m of said.matchAll(/say:\s*tr\('([^']+)'/g)) expect(LINES).toHaveProperty([m[1]]);
});

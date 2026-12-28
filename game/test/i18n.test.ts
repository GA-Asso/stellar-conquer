import { expect, test } from 'vitest';
import en from '../src/i18n/en.json';

const EN = en as Record<string, string>;
const used = new Set<string>();
const files = import.meta.glob<string>('../src/**/*.ts', { query: '?raw', import: 'default', eager: true });
for (const [f, code] of Object.entries(files)) {
  if (f.includes('/i18n/')) continue;
  for (const m of code.matchAll(/\btr\(\s*'((?:[^'\\]|\\.)*)'/g)) used.add(m[1].replace(/\\(.)/g, '$1'));
}
const marks = (s: string) =>
  [...s.matchAll(/\{\d+\}/g)]
    .map(m => m[0])
    .sort()
    .join();

test('todo texto del juego tiene inglés', () => {
  expect(used.size).toBeGreaterThan(800);
  expect([...used].filter(k => !EN[k])).toEqual([]);
});
test('las traducciones conservan sus valores y no traen español', () => {
  expect(Object.keys(EN).filter(k => marks(k) !== marks(EN[k]))).toEqual([]);
  expect(Object.values(EN).filter(v => /[áéíóúñ¿¡«»]/i.test(v))).toEqual([]);
});
test('no quedan traducciones sin usar', () => {
  expect(Object.keys(EN).filter(k => !used.has(k))).toEqual([]);
});

test('no hay texto en español fuera de tr', () => {
  const loose: string[] = [];
  for (const [f, code] of Object.entries(files)) {
    if (f.includes('/i18n/')) continue;
    const clean = code
      .replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ''))
      .replace(/(^|\s)\/\/.*$/gm, '')
      .replace(/\btr\(\s*'(?:[^'\\]|\\.)*'/g, 'tr(')
      .replace(/console\.\w+\(\s*'[^']*'/g, '')
      // no se ven: fallo interno, id viejo de una partida y un trozo que se busca en la fuente para traducirlo
      .replace(/new Error\(\s*'[^']*',?\s*\)|'vorágine'|\.replace\(' vía '/g, '');
    // con acentos siempre es español; sin ellos, solo un texto conocido que acaba dentro de una plantilla, aunque ocupe varias líneas
    clean.split('\n').forEach((line, i) => {
      if (/[áéíóúñ¿¡]/i.test(line)) loose.push(`${f}:${i + 1} ${line.trim().slice(0, 90)}`);
    });
    for (const m of clean.matchAll(/(?:\?\?|\?|:)\s*'([^']+)'[^{};'`]*\}/g))
      if (EN[m[1]] && EN[m[1]] !== m[1]) loose.push(`${f}: ${m[1]}`);
  }
  expect(loose).toEqual([]);
});

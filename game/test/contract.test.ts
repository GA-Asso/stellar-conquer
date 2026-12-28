// Las reglas viven dos veces: aquí en TypeScript y en contracts/galaxy en Rust. Este archivo genera partidas de
// muestra y comprueba que el fichero que usan las pruebas del contrato sigue al día.
// Si cambias las reglas a propósito: npx vitest run test/contract.test.ts -u, y después cargo test.
import { expect, it } from 'vitest';
import { think, type Level } from '../src/conquest/ai';
import { apply, createState, encodeOrders, fingerprint, mapOf, step, type Command } from '../src/conquest/sim';

const FILE = '../../contracts/galaxy/src/partidas.txt';
const LEVELS: Level[] = ['facil', 'normal', 'dificil'];

function sample(seed: number, level: number, player: Level | 'azar'): string {
  const s = createState(seed, mapOf(seed));
  let r = (seed ^ 0x5bd1e995) >>> 0;
  const rnd = (n: number) => {
    r ^= r << 13;
    r >>>= 0;
    r ^= r >>> 17;
    r ^= r << 5;
    r >>>= 0;
    return r % n;
  };
  while (s.winner === null) {
    if (player !== 'azar') think(s, 0, player);
    else if (rnd(6) === 0) {
      const a = rnd(14),
        b = rnd(14),
        k = rnd(9);
      const cmd: Command =
        k < 5
          ? { kind: 'send', from: a, to: b, percent: k % 2 ? 100 : 50 }
          : k < 7
            ? { kind: 'build', planet: a, building: (['mine', 'yard', 'shield'] as const)[rnd(3)] }
            : { kind: 'train', planet: a, unit: (['bomber', 'flagship'] as const)[rnd(2)] };
      apply(s, 0, cmd);
    }
    think(s, 1, LEVELS[level]);
    step(s);
  }
  const orders = Array.from(encodeOrders(s.log), b => b.toString(16).padStart(2, '0')).join('');
  return [s.seed, level, s.tick, s.winner, fingerprint(s), orders].join(' ');
}

it('las partidas de muestra del contrato coinciden con las reglas del juego', async () => {
  const lines: string[] = [];
  for (let i = 0; i < 120; i++)
    lines.push(sample((i * 2654435761 + 12345) >>> 0, i % 3, i % 5 === 4 ? 'azar' : LEVELS[(i >> 1) % 3]));
  await expect(lines.join('\n') + '\n').toMatchFileSnapshot(FILE);
});

import { describe, expect, it } from 'vitest';
import { createState, step as battleStep } from '../src/conquest/sim';
import { aiThink, createAi } from '../src/sim/ai';
import { packWar, unpackWar, type WarSave } from '../src/sim/save';
import { createSim, step } from '../src/sim/sim';

const rest = { sector: null, speed: 1, camera: { x: 0, z: 0, yaw: 0, pitch: 1, distance: 100 }, groups: [] };
type Match = { sim: ReturnType<typeof createSim>; ai: ReturnType<typeof createAi> };
function run(m: Match, ticks: number) {
  for (let i = 0; i < ticks; i++)
    step(m.sim, m.sim.tick % 10 === 5 ? aiThink(m.sim, m.ai).map(cmd => ({ side: m.ai.side, cmd })) : []);
}
const picture = (m: Match) => JSON.stringify(packWar(m.sim, m.ai, rest).sim);

describe('partida guardada', () => {
  it('una Guerra total guardada y recuperada sigue exactamente igual', () => {
    const a: Match = { sim: createSim(77), ai: createAi(1, 'dificil') };
    run(a, 1500);
    // ida y vuelta por texto, como en el navegador
    const b: Match = unpackWar(JSON.parse(JSON.stringify(packWar(a.sim, a.ai, rest))) as WarSave);
    expect(b.ai).toEqual(a.ai);
    run(a, 2500);
    run(b, 2500);
    expect(picture(b)).toBe(picture(a));
  });

  it('una batalla rápida guardada conserva su estado completo', () => {
    const a = createState(9);
    for (let i = 0; i < 300; i++) battleStep(a);
    const b = JSON.parse(JSON.stringify(a)) as typeof a;
    for (let i = 0; i < 300; i++) {
      battleStep(a);
      battleStep(b);
    }
    expect(b).toEqual(a);
  });
});

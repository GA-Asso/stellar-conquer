import { describe, expect, it } from 'vitest';
import { LEDGER_TICKS, MODULES, PLANET, TICK_HZ } from '../src/sim/defs';
import { hexDist, hexNeighbors, hexToWorld, worldToHex } from '../src/sim/hex';
import { asteroids, canPlace, coreOf, createSim, dist, freePorts, planets, popCap, step, units } from '../src/sim/sim';
import { waiting } from '../src/ui/production';
import type { SimState } from '../src/sim/types';

const run = (s: SimState, seconds: number) => {
  for (let i = 0; i < seconds * TICK_HZ; i++) step(s);
};

describe('grilla hexagonal', () => {
  it('ida y vuelta mundo ↔ hex', () => {
    for (const h of [
      { q: 0, r: 0 },
      { q: 3, r: -2 },
      { q: -7, r: 5 },
    ])
      expect(worldToHex(hexToWorld(h))).toEqual(h);
  });
});

describe('partida inicial', () => {
  it('es simétrica y reproducible', () => {
    const a = createSim(42),
      b = createSim(42);
    expect([...a.entities.values()].map(e => e.kind)).toEqual([...b.entities.values()].map(e => e.kind));
    const c0 = coreOf(a, 0)!,
      c1 = coreOf(a, 1)!;
    expect(c0.pos.x).toBeCloseTo(-c1.pos.x);
    expect(units(a, 0)).toHaveLength(4);
    // 4 planetas: el centro es del Mercado Central
    expect(planets(a)).toHaveLength(4);
    expect(asteroids(a).length).toBeGreaterThan(40);
  });

  it('los drones recolectan Lumens y los descargan en el núcleo', () => {
    const s = createSim(7);
    const core = coreOf(s, 0)!;
    const ast = asteroids(s)
      .filter(a => a.res === 'lumen')
      .sort((a, b) => dist(a.pos, core.pos) - dist(b.pos, core.pos))[0];
    const before = s.players[0].res.lumens;
    step(s, [{ side: 0, cmd: { kind: 'gather', units: units(s, 0).map(u => u.id), target: ast.id } }]);
    run(s, 60);
    expect(s.players[0].res.lumens).toBeGreaterThan(before + 40);
  });
});

describe('estación modular', () => {
  it('solo acepta módulos acoplados a un puerto libre', () => {
    const s = createSim(3);
    const core = coreOf(s, 0)!;
    const far = { q: core.hex.q + 4, r: core.hex.r };
    expect(canPlace(s, 0, 'habitat', far).ok).toBe(false);
    const ports = freePorts(s, 0, 'habitat');
    expect(ports.length).toBeGreaterThan(0);
    // el Núcleo ocupa su celda y las 6 vecinas: los módulos se acoplan al anillo siguiente
    expect(ports.every(p => hexDist(core.hex, p) === 2)).toBe(true);
    expect(canPlace(s, 0, 'habitat', hexNeighbors(core.hex)[0]).ok).toBe(false);
  });

  it('los drones ensamblan un hábitat y sube la población', () => {
    const s = createSim(3);
    const cap = popCap(s, 0);
    const port = freePorts(s, 0, 'habitat')[0];
    step(s, [{ side: 0, cmd: { kind: 'build', units: units(s, 0).map(u => u.id), module: 'habitat', hex: port } }]);
    run(s, MODULES.habitat.buildTime / 4 + 6);
    expect(popCap(s, 0)).toBe(cap + MODULES.habitat.pop);
  });

  it('el ancla se puede colocar lejos de la estación', () => {
    const s = createSim(3);
    const core = coreOf(s, 0)!;
    const hex = worldToHex({ x: core.pos.x + 40, z: core.pos.z - 30 });
    const chk = canPlace(s, 0, 'anchor', hex);
    expect(chk.ok).toBe(true);
  });
});

describe('producción y combate', () => {
  it('el núcleo entrena un dron', () => {
    const s = createSim(5);
    const core = coreOf(s, 0)!;
    step(s, [{ side: 0, cmd: { kind: 'train', module: core.id, unit: 'drone' } }]);
    run(s, 11);
    expect(units(s, 0)).toHaveLength(5);
  });

  it('destruir el núcleo da la victoria', () => {
    const s = createSim(5);
    coreOf(s, 1)!.hp = 1;
    const ids = units(s, 0).map(u => u.id);
    step(s, [{ side: 0, cmd: { kind: 'attack', units: ids, target: coreOf(s, 1)!.id } }]);
    run(s, 60);
    expect(s.winner).toBe(0);
  });
});

describe('planetas y ledgers', () => {
  it('un mecha conquista un planeta y cobra cada ledger', () => {
    const s = createSim(9);
    const p = planets(s)[0];
    // aparece un mecha junto al planeta
    const d = units(s, 0)[0];
    d.type = 'mecha';
    d.pos = { x: p.pos.x + p.radius + 2, z: p.pos.z };
    run(s, PLANET.captureSeconds + 1);
    expect(p.owner).toBe(0);
    const lumens = s.players[0].res.lumens;
    run(s, LEDGER_TICKS / TICK_HZ);
    expect(s.players[0].res.lumens).toBeGreaterThanOrEqual(lumens + PLANET.incomePerLedger);
    expect(s.ledger).toBeGreaterThan(0);
  });
});

describe('tecnología avanzada', () => {
  it('la antena SETI paga cada ledger, el escudo reduce daño y el replicador fabrica drones', async () => {
    const { MODULES } = await import('../src/sim/defs');
    const {
      applyCommand,
      coreOf: core,
      freePorts,
      modules: mods,
      step: st,
      units: us,
      createSim: mk,
    } = await import('../src/sim/sim');
    const s = mk(21);
    const pl = s.players[0];
    pl.era = 4;
    pl.res = { lumens: 1e5, metal: 1e5, energy: 1e5 };
    const drone = us(s, 0)[0].id;
    for (const t of ['habitat', 'seti', 'shield', 'replicator'] as const) {
      applyCommand(s, 0, { kind: 'build', units: [drone], module: t, hex: freePorts(s, 0, t)[0] });
    }
    for (const m of mods(s, 0)) {
      m.built = 1;
      m.hp = m.maxHp;
    }
    const before = { ...pl.res };
    const drones0 = us(s, 0).filter(u => u.type === 'drone').length;
    for (let t = 0; t < 100; t++) st(s);
    expect(pl.res.lumens).toBeGreaterThanOrEqual(before.lumens + MODULES.seti.perLedger!.lumens);
    expect(us(s, 0).filter(u => u.type === 'drone').length).toBeGreaterThan(drones0);
    // un disparo al núcleo, cubierto por el escudo, hace 35 % menos daño
    const c = core(s, 0)!;
    const enemy = us(s, 1)[0];
    enemy.type = 'interceptor';
    enemy.pos = { x: c.pos.x + 20, z: c.pos.z };
    enemy.order = { kind: 'attack', target: c.id };
    enemy.cooldown = 0;
    const hp = c.hp;
    st(s);
    expect(hp - c.hp).toBeCloseTo(7 * 0.5 * 0.65, 3);
  });
});

describe('anomalías', () => {
  it('cada 36 ledgers aparece un campo nuevo y su espejo', () => {
    const s = createSim(31);
    const n0 = asteroids(s).length;
    let events = 0;
    // los cometas también dejan cristales: se descuentan para contar solo los de la anomalía
    let fromComets = 0;
    for (let t = 0; t < 36 * LEDGER_TICKS; t++) {
      const before = asteroids(s).length;
      step(s);
      events += s.events.filter(e => e.kind === 'anomaly').length;
      if (s.events.some(e => e.kind === 'comet' && e.phase === 'drop')) fromComets += asteroids(s).length - before;
    }
    expect(events).toBe(2);
    expect(asteroids(s).length - fromComets).toBe(n0 + 10);
  });
});

describe('agujeros negros', () => {
  it('frenan a las naves que los cruzan y no dejan construir encima', async () => {
    const { holeDrag, applyCommand } = await import('../src/sim/sim');
    const { BLACK_HOLES } = await import('../src/sim/defs');
    const s = createSim(5);
    expect(s.holes).toHaveLength(4);
    const h = s.holes[0];
    expect(holeDrag(s.holes, h.pos)).toBeCloseTo(BLACK_HOLES.minSpeed, 5);
    expect(holeDrag(s.holes, { x: h.pos.x + h.radius + 1, z: h.pos.z })).toBe(1);
    // misma nave, mismo tramo: dentro del agujero avanza mucho menos
    const run1 = (from: { x: number; z: number }) => {
      const t = createSim(5);
      const u = units(t, 0)[0];
      u.pos = { ...from };
      applyCommand(t, 0, { kind: 'move', units: [u.id], to: { x: from.x + 60, z: from.z } });
      for (let i = 0; i < 20; i++) step(t);
      return u.pos.x - from.x;
    };
    const inside = run1({ x: h.pos.x - 3, z: h.pos.z });
    const outside = run1({ x: 0, z: 120 });
    expect(inside).toBeLessThan(outside * 0.6);
    expect(canPlace(s, 0, 'anchor', worldToHex(h.pos)).ok).toBe(false);
  });
});

describe('planetas destructibles', () => {
  it('un bombardeo rompe el planeta: botín, onda expansiva y escombros ricos', async () => {
    const { applyCommand, addUnit } = await import('../src/sim/sim');
    const s = createSim(9);
    const p = planets(s).find(x => x.name === 'Horizonte')!;
    const rocksBefore = asteroids(s).length;
    const titans = Array.from({ length: 6 }, (_, i) =>
      addUnit(s, 'titan', 0, { x: p.pos.x + p.radius + 6, z: p.pos.z - 10 + i * 4 }),
    );
    const near = addUnit(s, 'interceptor', 1, { x: p.pos.x - p.radius - 4, z: p.pos.z });
    near.hp = 40;
    s.players[1].holdFire = true;
    applyCommand(s, 0, { kind: 'attack', units: titans.map(t => t.id), target: p.id });
    const lumens0 = s.players[0].res.lumens;
    let broke = false;
    for (let i = 0; i < 20 * 120 && !broke; i++) {
      step(s);
      broke = s.events.some(e => e.kind === 'planetDestroyed');
    }
    expect(broke).toBe(true);
    expect(s.entities.has(p.id)).toBe(false);
    expect(s.players[0].res.lumens).toBeGreaterThan(lumens0 + p.radius * 10);
    expect(asteroids(s).length).toBeGreaterThan(rocksBefore);
    step(s);
    expect(s.entities.has(near.id)).toBe(false);
  });

  it('no puedes bombardear tus propios planetas', async () => {
    const { applyCommand, addUnit } = await import('../src/sim/sim');
    const s = createSim(9);
    const p = planets(s)[0];
    p.owner = 0;
    const t = addUnit(s, 'titan', 0, { x: p.pos.x + 30, z: p.pos.z });
    applyCommand(s, 0, { kind: 'attack', units: [t.id], target: p.id });
    expect(t.order.kind).toBe('idle');
  });
});

describe('agujeros de gusano', () => {
  it('las tropas enviadas a una boca salen por la otra y no rebotan', async () => {
    const { applyCommand, addUnit } = await import('../src/sim/sim');
    const s = createSim(4);
    const w = s.wormholes[0];
    const group = Array.from({ length: 5 }, (_, i) =>
      addUnit(s, 'interceptor', 0, { x: w.a.x + 30, z: w.a.z + i * 4 }),
    );
    applyCommand(s, 0, { kind: 'move', units: group.map(u => u.id), to: { ...w.a } });
    for (let i = 0; i < 20 * 8; i++) step(s);
    for (const u of group) {
      expect(dist(u.pos, w.b)).toBeLessThan(w.radius + 12);
      expect(u.order.kind).toBe('idle');
    }
  });

  it('una nave que solo pasa al lado no cruza', async () => {
    const { applyCommand, addUnit } = await import('../src/sim/sim');
    const s = createSim(4);
    const w = s.wormholes[0];
    const u = addUnit(s, 'interceptor', 0, { x: w.a.x + 40, z: w.a.z - 3 });
    applyCommand(s, 0, { kind: 'move', units: [u.id], to: { x: w.a.x - 40, z: w.a.z - 3 } });
    for (let i = 0; i < 20 * 6; i++) step(s);
    expect(dist(u.pos, w.b)).toBeGreaterThan(200);
  });
});

describe('nebulosas iónicas', () => {
  it('una nave escondida en la nebulosa no atrae disparos desde lejos, pero de cerca sí', async () => {
    const { addUnit } = await import('../src/sim/sim');
    const s = createSim(6);
    const n = s.nebulae[0];
    const hidden = addUnit(s, 'interceptor', 1, { ...n.pos });
    s.players[1].holdFire = true;
    const far = addUnit(s, 'frigate', 0, { x: n.pos.x + n.radius + 10, z: n.pos.z });
    for (let i = 0; i < 20; i++) step(s);
    expect(hidden.hp).toBe(hidden.maxHp);
    expect(far.order.kind).toBe('idle');
    far.pos = { x: n.pos.x + 8, z: n.pos.z };
    for (let i = 0; i < 60; i++) step(s);
    expect(hidden.hp).toBeLessThan(hidden.maxHp);
  });
});

describe('cometas', () => {
  it('avisa, cruza el mapa dañando lo que toca y deja cristales en espejo', async () => {
    const { COMET } = await import('../src/sim/defs');
    const s = createSim(12);
    s.ledger = COMET.offsetLedgers - 1;
    s.tick = LEDGER_TICKS - 1;
    step(s);
    expect(s.comet).not.toBeNull();
    expect(s.events.some(e => e.kind === 'comet' && e.phase === 'warn')).toBe(true);
    const crystals0 = asteroids(s).filter(a => a.res === 'energy').length;
    for (let i = 0; i < COMET.warnTicks + COMET.flightTicks + 2; i++) step(s);
    expect(s.comet).toBeNull();
    const crystals = asteroids(s).filter(a => a.res === 'energy');
    expect(crystals.length).toBeGreaterThan(crystals0);
    // simetría: cada cristal nuevo tiene su espejo
    const fresh = crystals.slice(crystals0);
    for (const c of fresh)
      expect(fresh.some(o => Math.abs(o.pos.x + c.pos.x) < 1e-6 && Math.abs(o.pos.z + c.pos.z) < 1e-6)).toBe(true);
  });
});

describe('Mercado Central', () => {
  it('solo comercia quien tiene flota junto al mercado, y los precios se mueven', async () => {
    const { applyCommand, addUnit, marketQuote } = await import('../src/sim/sim');
    const { MARKET } = await import('../src/sim/defs');
    const s = createSim(2);
    const pl = s.players[0];
    pl.res = { lumens: 1000, metal: 1000, energy: 1000 };
    applyCommand(s, 0, { kind: 'trade', give: 'lumens', get: 'metal' });
    expect(pl.res.lumens).toBe(1000);
    addUnit(s, 'interceptor', 0, { x: MARKET.pos.x + 20, z: MARKET.pos.z });
    const q = marketQuote(s, 'lumens', 'metal');
    expect(q).toBe(Math.floor(MARKET.lot * (1 - MARKET.fee)));
    applyCommand(s, 0, { kind: 'trade', give: 'lumens', get: 'metal' });
    expect(pl.res.lumens).toBe(900);
    expect(pl.res.metal).toBe(1000 + q);
    // vender más Lumens rinde menos
    expect(marketQuote(s, 'lumens', 'metal')).toBeLessThan(q);
    // con los ledgers el precio vuelve hacia la base
    const p0 = s.market.price.lumens;
    run(s, (LEDGER_TICKS / TICK_HZ) * 3);
    expect(s.market.price.lumens).toBeGreaterThan(p0);
  });
});

describe('drones constructores', () => {
  it('al terminar una obra pasan a la siguiente pendiente en vez de irse a minar', async () => {
    const { applyCommand, modules: mods } = await import('../src/sim/sim');
    const s = createSim(4);
    s.players[0].res = { lumens: 5000, metal: 5000, energy: 5000 };
    const d = units(s, 0)[0];
    applyCommand(s, 0, { kind: 'build', units: [d.id], module: 'habitat', hex: freePorts(s, 0, 'habitat')[0] });
    applyCommand(s, 0, {
      kind: 'build',
      units: [units(s, 0)[1].id],
      module: 'solar',
      hex: freePorts(s, 0, 'solar')[0],
    });
    const solar = mods(s, 0).find(m => m.type === 'solar')!;
    // el segundo dron se va: el panel queda a medias
    units(s, 0)[1].order = { kind: 'idle' };
    run(s, MODULES.habitat.buildTime + 4);
    expect(mods(s, 0).find(m => m.type === 'habitat')!.built).toBe(1);
    expect(d.order.kind).toBe('build');
    expect(d.order.kind === 'build' && d.order.target).toBe(solar.id);
  });

  it('la cola de fabricación admite hasta 15 unidades', async () => {
    const { applyCommand } = await import('../src/sim/sim');
    const { QUEUE_MAX } = await import('../src/sim/defs');
    const s = createSim(4);
    s.players[0].res = { lumens: 1e5, metal: 1e5, energy: 1e5 };
    const c = coreOf(s, 0)!;
    for (let i = 0; i < 20; i++) applyCommand(s, 0, { kind: 'train', module: c.id, unit: 'drone' });
    expect(c.queue.length).toBe(QUEUE_MAX);
  });
});

describe('producción', () => {
  it('quita de la cola justo lo que se pulsa y devuelve su costo', () => {
    const s = createSim(5),
      core = coreOf(s, 0)!;
    s.players[0].res = { lumens: 1000, metal: 1000, energy: 1000 };
    step(
      s,
      [0, 1, 2].map(() => ({
        side: 0 as const,
        cmd: { kind: 'train' as const, module: core.id, unit: 'drone' as const },
      })),
    );
    core.queue.push({ item: 'era', progress: 0, total: 40 });
    run(s, 2);
    const running = core.queue[0].progress,
      lumens = s.players[0].res.lumens;
    step(s, [{ side: 0, cmd: { kind: 'cancel', module: core.id, index: 1, item: 'drone' } }]);
    expect(core.queue.map(q => q.item)).toEqual(['drone', 'drone', 'era']);
    expect(core.queue[0].progress).toBeGreaterThan(running);
    expect(s.players[0].res.lumens).toBeGreaterThan(lumens);
    // la cola avanzó y en ese puesto hay otra cosa: no se quita nada
    step(s, [
      { side: 0, cmd: { kind: 'cancel', module: core.id, index: 2, item: 'drone' } },
      { side: 0, cmd: { kind: 'cancel', module: core.id, building: true } },
    ]);
    expect(core.queue).toHaveLength(3);
  });

  it('agrupa los iguales que esperan', () => {
    const q = (item: 'drone' | 'era') => ({ item, progress: 0, total: 5 });
    expect(waiting([q('drone'), q('drone'), q('drone'), q('era'), q('drone')])).toEqual([
      { item: 'drone', n: 2, last: 2 },
      { item: 'era', n: 1, last: 3 },
      { item: 'drone', n: 1, last: 4 },
    ]);
  });
});

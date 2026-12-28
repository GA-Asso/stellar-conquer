// Tres juegos del mundo de Reflector: la última hora de precios que su oráculo guardó de verdad, un tablero de espejos y seguir la luz del precio fresco.
import * as THREE from 'three';
import { LOCALE, tr } from '../i18n';
import type { Feed, Price } from '../chain/prices';
import type { Extra, Poi } from './extras';
import { type buildKit, glows, plate } from './kit';
import { buildRace } from './race';

const SKY = '#7fd6ff',
  ROSE = '#ff9fd8',
  GOLD = '#ffe08a',
  BAD = '#ff6a5a',
  GOOD = '#8dffc8';
export const HOUR_SITE = { x: -78, z: 72 },
  PUZZLE_SITE = { x: -10, z: -58 },
  FRESH_SITE = { x: 78, z: 72 };
/** tableros: el haz entra por la izquierda en `row`; los números son espejos, `T` el oráculo y `#` un muro. `start` y `solve`: hacia dónde mira cada espejo */
export const BOARDS = [
  { row: 3, rows: ['....T', '..1.2', '.....', '..3.#'], start: '100', solve: '111' },
  { row: 2, rows: ['....#', '1..2.', '3T.4.', '...#.'], start: '1000', solve: '1011' },
  { row: 3, rows: ['.#..#', '1..2.', '.T...', '34.5.'], start: '00000', solve: '10101' },
];
/** por dónde pasa la luz: las casillas donde dobla o termina, y si llegó al oráculo */
export function follow(board: { row: number; rows: string[] }, turned: boolean[]) {
  let x = -1,
    y = board.row,
    dx = 1,
    dy = 0;
  const path: [number, number][] = [[-1, y]];
  for (let n = 0; n < 60; n++) {
    x += dx;
    y += dy;
    const c = board.rows[y]?.[x];
    if (c === undefined || c === '#' || c === 'T') {
      path.push([x, y]);
      return { path, home: c === 'T' };
    }
    if (c !== '.') {
      path.push([x, y]);
      [dx, dy] = turned[Number(c) - 1] ? [-dy, -dx] : [dy, dx];
    }
  }
  return { path, home: false };
}

type Ray = { aim(a: THREE.Vector3, b: THREE.Vector3, color: string, k: number): void };
interface Parts {
  group: THREE.Group;
  floor(x: number, z: number): number;
  kit: ReturnType<typeof buildKit>;
  stone: THREE.Material;
  metal: THREE.Material;
  ink: THREE.Material;
  mirror: THREE.Material;
  ray(to: THREE.Object3D, thick: number): Ray;
  lamp: THREE.Vector3;
}

export function buildMirrorGames({ group, floor, kit, stone, metal, ink, mirror, ray, lamp }: Parts) {
  const { add, site, tag, ring, burst } = kit,
    pois: Poi[] = [],
    usd = (x: number) =>
      `$${x.toLocaleString(LOCALE, { minimumFractionDigits: x < 10 ? 4 : 2, maximumFractionDigits: x < 10 ? 4 : 2 })}`;

  // ---------- la última hora: trece precios de verdad convertidos en cristales ----------
  const hour = site(HOUR_SITE, Math.PI / 2),
    COLS = 13,
    SWEEP = 4.2,
    coins: Feed[] = ['XLM', 'BTC', 'ETH', 'SOL'],
    tints: Record<string, string> = { XLM: '#ffe27a', BTC: '#ffb85a', ETH: '#a9b8ff', SOL: '#c79bff' };
  const past = {
    coin: 'XLM' as Feed,
    list: [] as Price[],
    at: COLS - 1,
    t: 99,
    seen: false,
    asked: -1e3,
    asking: false,
    lost: false,
  };
  const load = async (now: number) => {
    past.asked = now;
    past.asking = true;
    const coin = past.coin;
    try {
      const list = await (await import('../chain/prices')).readHistory(coin, COLS);
      if (coin === past.coin) {
        past.list = list.slice(-COLS);
        past.at = Math.min(past.at, past.list.length - 1);
        if (past.at < 0) past.at = past.list.length - 1;
        past.lost = !past.list.length;
      }
    } catch {
      past.lost = !past.list.length;
      past.asked = now - 52; /* sin red: se intenta otra vez en unos segundos */
    }
    past.asking = false;
    if (coin !== past.coin) past.asked = -1e3;
  };
  const span = () => {
      const v = past.list.map(p => p.usd);
      return { lo: Math.min(...v), hi: Math.max(...v) };
    },
    ago = (p: Price) => tr('hace {0} min', Math.max(0, Math.round((Date.now() - p.at) / 60000)));
  add(hour.g, new THREE.BoxGeometry(26, 0.8, 5), stone, 0, 0.3);
  const cols = Array.from({ length: COLS }, (_, i) => {
      const x = (i - (COLS - 1) / 2) * 1.9,
        mat = new THREE.MeshStandardMaterial({
          color: '#dfe9ff',
          roughness: 0.12,
          metalness: 0.25,
          emissive: SKY,
          emissiveIntensity: 0.3,
          flatShading: true,
        }),
        body = add(hour.g, new THREE.CylinderGeometry(0.78, 0.86, 1, 6).translate(0, 0.5, 0), mat, x, 0.7),
        tip = add(hour.g, new THREE.ConeGeometry(0.78, 0.9, 6).translate(0, 0.45, 0), mat, x, 1.7);
      return { x, mat, body, tip, h: 0.6 };
    }),
    hourTag = tag(hour.g, 7.2, 0, 10),
    guide = ray(group, 0.12),
    tint = new THREE.Color();
  pois.push({
    name: tr('La última hora'),
    at: hour.world(0, 15),
    near: 14.5,
    walls: [-10, -5, 0, 5, 10].map(x => {
      const p = hour.world(x, 0);
      return [p.x, p.z, 2.8] as [number, number, number];
    }),
    hold: SWEEP + 0.8,
    id: () =>
      `hora${past.coin}${past.list.length ? past.list[past.list.length - 1].at : past.lost ? 'x' : ''}${past.seen ? 1 : 0}`,
    card: () => {
      const p = past.list[past.at];
      return p
        ? {
            text: tr(
              'Cada cristal es un precio de {0} que Reflector guardó de verdad en la red de pruebas, uno cada cinco minutos. Muévete por la hora y mira cómo cambia.',
              past.coin,
            ),
            extra: `<div class="sf-dials one"><label><span>${tr('Momento')}<output data-out="when">${ago(p)}</output></span><input type="range" data-dial="when" min="0" max="${past.list.length - 1}" value="${past.at}"></label></div><p class="sf-gain"><b data-out="usd">${usd(p.usd)}</b><span>${tr('Más bajo {0} · más alto {1}', usd(span().lo), usd(span().hi))}</span></p><p class="sf-sim">${tr('Las alturas exageran los cambios para que se noten.')}</p>`,
            choices: coins.filter(c => c !== past.coin),
            action: tr('Recorrer la hora'),
          }
        : {
            text: past.lost
              ? tr('Sin conexión con Stellar. Volvemos a intentarlo en unos segundos.')
              : tr('Leyendo los precios en Stellar…'),
          };
    },
    choose(n, fx) {
      past.coin = coins.filter(c => c !== past.coin)[n];
      past.list = [];
      past.at = COLS - 1;
      past.asked = -1e3;
      past.lost = false;
      ring(fx, hour.world(0, 0.8), tints[past.coin], 16);
    },
    dial(_, x) {
      past.at = x;
      past.t = 99;
      const p = past.list[x];
      return { when: ago(p), usd: usd(p.usd) };
    },
    act(fx) {
      past.t = 0;
      past.seen = true;
      ring(fx, hour.world(0, 0.8), SKY, 18);
    },
    shot: () => ({ at: hour.world(0, 2.6), size: 9.8, face: hour.side }),
    ready: () => past.seen && past.t > SWEEP && past.t < 90,
    cheer(fx) {
      for (const c of cols) burst(fx, hour.world(c.x, c.h + 1.4), tints[past.coin], 5);
      ring(fx, hour.world(0, 0.8), GOLD, 18);
    },
    ask: {
      q: tr('Alguien logra mover un precio durante un instante. ¿Cómo se protege un contrato que lo usa?'),
      options: [
        tr('Mirando varios precios seguidos y sacando un promedio'),
        tr('Usando siempre el precio más alto'),
        tr('Preguntando el precio a cada usuario'),
      ],
      answer: 0,
      why: tr(
        'Un salto de un momento pesa poco en un promedio. Por eso sirve que el oráculo guarde también los precios anteriores.',
      ),
    },
  });
  function tickHour(t: number, dt: number, near: boolean) {
    if (near && !past.asking && t - past.asked > 60) void load(t);
    if (!near && past.t >= 90) return;
    past.t = Math.min(past.t + dt, 99);
    const sweep = past.t < SWEEP,
      n = past.list.length,
      on = sweep ? Math.min(n - 1, Math.floor((past.t / SWEEP) * n)) : past.at,
      { lo, hi } = n ? span() : { lo: 0, hi: 1 };
    cols.forEach((c, i) => {
      const p = past.list[i],
        to = p ? 1 + (hi > lo ? (p.usd - lo) / (hi - lo) : 0.5) * 6 : 0.5 + Math.sin(t * 2 + i * 0.6) * 0.2;
      c.h += (to - c.h) * Math.min(1, dt * 5);
      c.body.scale.y = c.h;
      c.tip.position.y = 0.7 + c.h;
      const lit = !!p && i === on;
      c.mat.emissive.copy(tint.set(lit ? tints[past.coin] : p ? SKY : '#5a6aa8'));
      c.mat.emissiveIntensity +=
        ((lit ? 1.5 : sweep && i < on ? 0.7 : 0.28) - c.mat.emissiveIntensity) * Math.min(1, dt * 10);
    });
    const p = past.list[on],
      c = cols[on];
    guide.aim(lamp, hour.world(c?.x ?? 0, (c?.h ?? 1) + 1.4), tints[past.coin], p ? (sweep ? 0.7 : 0.12) : 0);
    if (p && near) {
      hourTag.sprite.position.set(Math.max(-9, Math.min(9, c.x)), c.h + 3.6, 0.6);
      hourTag.show(usd(p.usd), `${past.coin} · ${ago(p)}`, '#ffffff', 0.4);
    }
  }

  // ---------- el tablero de espejos: llevar la luz hasta el oráculo ----------
  const wall = site(PUZZLE_SITE, Math.PI / 2),
    game = { i: 0, turned: [] as boolean[], over: false, home: false, t: 99, turns: 0 },
    CELL = 2.15,
    spot = (x: number, y: number) => new THREE.Vector3((x - 2) * CELL, 3.3 + (3 - y) * CELL, 0.7),
    at = (x: number, y: number) => {
      const p = spot(x, y);
      return wall.world(p.x, p.y, p.z);
    };
  add(wall.g, new THREE.BoxGeometry(19, 1.2, 4), stone, 0, 0.4);
  add(wall.g, new THREE.BoxGeometry(5 * CELL + 1.2, 4 * CELL + 1, 0.6), ink, 0, 3.3 + 1.5 * CELL, -0.5);
  for (const s of [-1, 1])
    add(
      wall.g,
      new THREE.CylinderGeometry(0.3, 0.4, 4 * CELL + 2.4, 10),
      metal,
      s * (2.5 * CELL + 0.7),
      3.1 + 1.5 * CELL,
      -0.4,
    );
  const dots = new THREE.MeshBasicMaterial({ color: '#46558f' });
  for (let x = 0; x < 5; x++)
    for (let y = 0; y < 4; y++) {
      const p = spot(x, y);
      add(wall.g, new THREE.SphereGeometry(0.1, 8, 6), dots, p.x, p.y, -0.1).castShadow = false;
    }
  const source = new THREE.Group();
  wall.g.add(source);
  add(source, new THREE.IcosahedronGeometry(0.8, 1), glows(GOLD, 1.4)).castShadow = false;
  add(source, new THREE.TorusGeometry(1.15, 0.16, 8, 32), metal).rotation.y = Math.PI / 2;
  const heart = new THREE.MeshStandardMaterial({
      color: '#dfe9ff',
      roughness: 0.06,
      metalness: 0.2,
      emissive: SKY,
      emissiveIntensity: 0.3,
      flatShading: true,
    }),
    oracle = add(wall.g, new THREE.OctahedronGeometry(0.95), heart),
    oracleTag = tag(wall.g, 4.2, 0, 0, 1.6);
  const blocks = Array.from({ length: 2 }, () =>
    add(
      wall.g,
      new THREE.BoxGeometry(1.5, 1.5, 1.1),
      new THREE.MeshStandardMaterial({ color: '#7a4a78', roughness: 0.8, flatShading: true }),
    ),
  );
  const glasses = Array.from({ length: 5 }, (_, i) => {
    const g = new THREE.Group(),
      pane = new THREE.Group();
    wall.g.add(g);
    g.add(pane);
    add(pane, new THREE.BoxGeometry(1.9, 0.2, 1), mirror);
    add(pane, new THREE.BoxGeometry(2.1, 0.08, 1.15), glows(SKY, 0.7), 0, -0.14).castShadow = false;
    add(
      g,
      new THREE.CircleGeometry(0.52, 24),
      plate(String(i + 1), '#ffffff', '#26305e'),
      0.68,
      -0.68,
      0.75,
    ).castShadow = false;
    return { g, pane, k: 0 };
  });
  const beams = Array.from({ length: 8 }, () => ray(group, 0.15)),
    board = () => BOARDS[game.i],
    route = () => follow(board(), game.turned);
  const setUp = () => {
    game.turned = [...board().start].map(c => c === '1');
    game.home = false;
    game.t = 0;
    let b = 0;
    board().rows.forEach((r, y) =>
      [...r].forEach((c, x) => {
        const p = spot(x, y);
        if (c === 'T') {
          oracle.position.copy(p);
          oracleTag.sprite.position.set(p.x + 2.1, p.y, 1.6);
        } else if (c === '#') blocks[b++].position.copy(p).setZ(0.4);
        else if (c !== '.') {
          const m = glasses[Number(c) - 1];
          m.g.position.copy(p);
          m.k = game.turned[Number(c) - 1] ? 1 : 0;
        }
      }),
    );
    glasses.forEach((m, i) => {
      m.g.visible = i < game.turned.length;
    });
    blocks.forEach((m, i) => {
      m.visible = i < b;
    });
    source.position.copy(spot(-1, board().row));
  };
  setUp();
  pois.push({
    name: tr('El tablero de espejos'),
    at: wall.world(0, 15),
    near: 14.5,
    walls: [-7, -2.4, 2.4, 7].map(x => {
      const p = wall.world(x, 0);
      return [p.x, p.z, 2.8] as [number, number, number];
    }),
    id: () => `espejos${game.i}${game.home}${game.over}${game.turns}`,
    card: () =>
      game.over
        ? {
            text: tr(
              'La luz llegó en los tres tableros. Así viaja un precio: de quien lo observa al contrato que lo guarda, sin saltarse pasos.',
            ),
            action: tr('Volver a jugar'),
          }
        : game.home
          ? {
              text: tr('¡La luz llegó al oráculo! El precio ya está dentro de la red.'),
              action: game.i < BOARDS.length - 1 ? tr('Siguiente tablero') : tr('Terminar los tableros'),
            }
          : {
              text: tr(
                'El rayo dorado es un precio que viene de fuera. Gira los espejos para llevarlo hasta el cristal del oráculo.',
              ),
              extra: `<p class="sf-sim">${tr('Tablero {0} de {1}. Los muros detienen la luz.', game.i + 1, BOARDS.length)}</p>`,
              choices: game.turned.map((_, i) => tr('Girar {0}', i + 1)),
            },
    choose(n, fx) {
      if (game.home || game.over) return;
      game.turned[n] = !game.turned[n];
      game.turns++;
      game.t = 0;
      burst(fx, wall.world(glasses[n].g.position.x, glasses[n].g.position.y, 1), SKY, 8);
      game.home = route().home;
      if (game.home) {
        burst(fx, wall.world(oracle.position.x, oracle.position.y, 1), GOOD, 50);
        ring(fx, wall.world(0, 1), GOOD, 16);
      }
    },
    quick: true,
    act() {
      game.t = 0;
      if (game.over) {
        game.over = false;
        game.i = 0;
        setUp();
      } else if (game.home) {
        if (game.i === BOARDS.length - 1) {
          game.over = true;
          return;
        }
        game.i++;
        setUp();
      }
    },
    shot: () => ({ at: wall.world(0, 4, 1), size: 9.4, face: wall.side }),
    ready: () => game.over && game.t > 0.3,
    cheer(fx) {
      glasses.forEach((m, i) => burst(fx, wall.world(m.g.position.x, m.g.position.y, 1), i % 2 ? ROSE : SKY, 12));
      ring(fx, wall.world(0, 1), GOLD, 18);
    },
    ask: {
      q: tr('¿Por qué un contrato no busca el precio en internet por su cuenta?'),
      options: [
        tr('Porque le sale muy caro'),
        tr('Porque solo puede ver lo que está dentro de la red'),
        tr('Porque los precios son secretos'),
      ],
      answer: 1,
      why: tr(
        'Todos los equipos de la red tienen que obtener el mismo resultado. Por eso alguien trae el dato y lo deja guardado dentro.',
      ),
    },
  });
  function tickWall(t: number, dt: number, near: boolean) {
    game.t += dt;
    const { path, home } = route(),
      lit = near ? 0.9 : 0.4;
    oracle.rotation.y += dt * (home ? 3 : 0.7);
    heart.emissive.set(home ? GOOD : SKY);
    heart.emissiveIntensity = home ? 0.9 : 0.3 + Math.sin(t * 2) * 0.1;
    source.rotation.x = t * 0.8;
    glasses.forEach((m, i) => {
      m.k += ((game.turned[i] ? 1 : 0) - m.k) * Math.min(1, dt * 11);
      m.pane.rotation.z = ((m.k - 0.5) * Math.PI) / 2;
    });
    // la luz recorre el camino otra vez después de cada giro
    beams.forEach((b, i) => {
      const p = path[i],
        q = path[i + 1],
        k = Math.min(1, Math.max(0, game.t * 7 - i));
      if (!p || !q) {
        b.aim(lamp, lamp, GOLD, 0);
        return;
      }
      const from = at(...p),
        to = at(...q);
      b.aim(from, from.clone().lerp(to, Math.max(0.01, k)), home ? GOOD : GOLD, k > 0 ? lit : 0);
    });
    if (near) oracleTag.show(home ? tr('¡Llegó!') : tr('Oráculo'), '', home ? '#c4ffe2' : '#ffffff', 0.5);
  }

  // ---------- el precio fresco: seguir la luz del faro ----------
  const field = site(FRESH_SITE, Math.PI / 2),
    race = buildRace(kit, group, 100, 45),
    WIDE = 4.7,
    RED = 3.1;
  add(field.g, new THREE.CylinderGeometry(1.7, 2.2, 1.6, 8), stone, 0, 0.7);
  const clockFace = new THREE.Group();
  clockFace.position.y = 3.7;
  field.g.add(clockFace);
  add(clockFace, new THREE.CylinderGeometry(1.7, 1.7, 0.3, 6), mirror).rotation.x = Math.PI / 2;
  add(clockFace, new THREE.TorusGeometry(1.7, 0.18, 8, 6), ink).rotation.z = Math.PI / 6;
  const hand = new THREE.Group();
  hand.position.z = 0.24;
  clockFace.add(hand);
  add(hand, new THREE.BoxGeometry(0.16, 1.2, 0.08), ink, 0, 0.5);
  /** un círculo de luz en el suelo con su columna, que se deshace hacia arriba */
  const pool = (color: string, r: number) => {
    const g = new THREE.Group(),
      c = new THREE.Color(color),
      soft = (f: string) =>
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uC: { value: c } },
          vertexShader:
            'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `varying vec2 vU; uniform vec3 uC; void main() { ${f} }`,
        });
    g.visible = false;
    group.add(g);
    const col = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, 9, 40, 1, true).translate(0, 4.5, 0),
        soft('float k = clamp(1.0 - vU.y, 0.0, 1.0); gl_FragColor = vec4(uC * k * k * 0.45, 1.0);'),
      ),
      disc = new THREE.Mesh(
        new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2),
        soft(
          'float d = length(vU - 0.5) * 2.0; gl_FragColor = vec4(uC * (0.18 + 0.7 * smoothstep(0.86, 0.96, d)), 1.0);',
        ),
      );
    disc.position.y = 0.45;
    col.renderOrder = disc.renderOrder = 3;
    g.add(col, disc);
    return g;
  };
  const bright = pool(GOLD, WIDE),
    stale = pool(BAD, RED),
    follower = ray(group, 0.2),
    run = { u: 0, bank: 0, safe: 0 },
    where = new THREE.Vector3(),
    wrong = new THREE.Vector3();
  const place = (t: number) => {
    where.set(FRESH_SITE.x + Math.sin(run.u * 0.5) * 14.5, 0, FRESH_SITE.z + Math.sin(run.u * 0.83 + 0.9) * 11.5);
    where.y = floor(where.x, where.z);
    wrong.set(where.x + Math.cos(t * 0.9) * 10.5, 0, where.z + Math.sin(t * 0.9) * 10.5);
    wrong.y = floor(wrong.x, wrong.z);
    bright.position.copy(where);
    stale.position.copy(wrong);
  };
  pois.push({
    name: tr('El precio fresco'),
    at: field.world(0, 4.4),
    near: 8,
    walls: [[FRESH_SITE.x, FRESH_SITE.z, 2.1]],
    id: () => `fresco${race.state}`,
    card: () =>
      race.on
        ? { text: tr('Quédate dentro de la luz dorada. La roja es un precio viejo: si la pisas, pierdes tiempo.') }
        : {
            text: race.won
              ? tr('Llegaste a 100: tu precio estuvo fresco casi todo el camino.')
              : race.lost
                ? tr('Se acabó el tiempo. La luz va y vuelve: adelántate a ella en las curvas.')
                : tr(
                    'Un precio solo sirve mientras es reciente. Sigue la luz dorada del faro para mantener el tuyo fresco hasta juntar 100 puntos.',
                  ),
            action: race.state === 'idle' ? tr('Seguir la luz') : tr('Volver a jugar'),
          },
    quick: true,
    act(fx) {
      if (race.on) return;
      race.start();
      run.u = 0;
      run.bank = 0;
      run.safe = 2;
      ring(fx, field.world(0, 0.8), GOLD, 24);
    },
    shot: () => ({ at: field.world(0, 2), size: 9, face: field.side }),
    ready: () => race.won && race.t > 1,
    cheer(fx) {
      burst(fx, field.world(0, 5), GOLD, 50);
      ring(fx, field.world(0, 0.8), SKY, 24);
    },
    ask: {
      q: tr('El último precio guardado tiene tres horas. ¿Qué debería hacer un préstamo que lo necesita?'),
      options: [
        tr('Usarlo: un precio siempre sirve'),
        tr('Inventar uno parecido'),
        tr('No usarlo y esperar uno reciente'),
      ],
      answer: 2,
      why: tr('Cada precio lleva su hora. Un contrato cuidadoso la revisa y no presta con datos viejos.'),
    },
  });
  function tickFresh(t: number, dt: number, me: THREE.Vector3, fx: Parameters<Extra['tick']>[3]) {
    race.tick(dt, me, tr('fresco'));
    hand.rotation.z = -t * (race.on ? 2.6 : 0.4);
    clockFace.rotation.y = Math.sin(t * 0.5) * 0.4;
    bright.visible = stale.visible = race.on;
    if (!race.on) {
      follower.aim(lamp, lamp, GOLD, 0);
      return;
    }
    run.u += dt * (1 + race.got / 160);
    run.safe -= dt;
    place(t);
    follower.aim(lamp, where, GOLD, 0.35);
    if (Math.hypot(me.x - where.x, me.z - where.z) < WIDE)
      for (run.bank += dt * 4.4; run.bank >= 1; run.bank--) {
        race.hit();
        if (race.got % 10 === 0) burst(fx, new THREE.Vector3(me.x, me.y + 4, me.z), GOLD, 10);
      }
    if (run.safe < 0 && Math.hypot(me.x - wrong.x, me.z - wrong.z) < RED) {
      race.slip(3);
      run.safe = 1.5;
      burst(fx, new THREE.Vector3(me.x, me.y + 3, me.z), BAD, 26);
    }
  }

  const close = (me: THREE.Vector3, s: { x: number; z: number }) => Math.hypot(me.x - s.x, me.z - s.z) < 45;
  return {
    pois,
    racing: () => race.on,
    tick(t: number, dt: number, me: THREE.Vector3, fx: Parameters<Extra['tick']>[3]) {
      tickHour(t, dt, close(me, HOUR_SITE));
      tickWall(t, dt, close(me, PUZZLE_SITE));
      tickFresh(t, dt, me, fx);
    },
  };
}

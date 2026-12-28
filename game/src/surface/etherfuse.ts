// Lo propio del mundo de Etherfuse: el mostrador donde se compran de verdad CETES y TESOURO de prueba, el jardín donde un bono madura,
// la balanza del respaldo, la galería de los seis bonos y la caza de tokens con emisor verificado. Los retratos son los logos oficiales
// que Etherfuse publica en etherfuse.com/.well-known/stellar.toml, sin retocar; de ahí sale también qué deuda hay detrás de cada uno. El centro, la imprenta, está en `monuments.ts`.
// Que el número de tokens no cambia y lo que sube es el valor de cada uno sale de la ayuda de Etherfuse («How Stablebond yield works»).
import * as THREE from 'three';
import { LOCALE, tr } from '../i18n';
import type { BlendCoin } from '../world/blendCoins';
import { buildCoins } from './coins';
import type { Extra, ExtraContext, Poi } from './extras';
import { dice } from './ground';
import { buildKit, ease, glows } from './kit';
import { bondSheet, buildPress } from './monuments';
import { buildRace } from './race';

const LIME = '#dcff3a',
  LEAF = '#8fe01a',
  INK = '#12160a',
  GOOD = '#b4ff5a',
  BAD = '#ff5a4a',
  WHITE = '#ffffff';
const ART = import.meta.glob<string>('./bonds/*.webp', { query: '?url', import: 'default', eager: true });
export const DESK_SITE = { x: -40, z: 62 },
  GARDEN_SITE = { x: 40, z: 62 },
  SCALE_SITE = { x: 6, z: -62 },
  HALL_SITE = { x: -78, z: 72 },
  HUNT_SITE = { x: 78, z: 72 };
const num = (x: number, d = 2) => x.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d }),
  some = (x: number) => x.toLocaleString(LOCALE, { maximumFractionDigits: 4 });
/** el ejemplo del jardín: ocho tokens de 10 pesos y un bono inventado que rinde 9 % al año, sumado al precio */
export const HELD = 8,
  RATE = 0.09;
export const priceAt = (months: number) => 10 * (1 + RATE) ** (months / 12);
/** la balanza: cuántos bonos quedan guardados tras cada noticia, que es cuántos tokens debe haber */
export const VAULT = [4, 7, 4, 4];

/** los seis bonos: de quién es la deuda y, para la pregunta, otros dos que no son */
const bonds6 = () => [
  { code: 'CETES', who: tr('México'), no: [tr('Colombia'), tr('España')], at: 1 },
  { code: 'USTRY', who: tr('Estados Unidos'), no: [tr('Canadá'), tr('Reino Unido')], at: 0 },
  { code: 'TESOURO', who: tr('Brasil'), no: [tr('Portugal'), tr('Argentina')], at: 2 },
  { code: 'GILTS', who: tr('Reino Unido'), no: [tr('Australia'), tr('Alemania')], at: 1 },
  { code: 'KTB', who: tr('Corea del Sur'), no: [tr('Japón'), tr('Kenia')], at: 2 },
  { code: 'EUROB', who: tr('Países de la Unión Europea'), no: [tr('Suiza'), tr('Estados Unidos')], at: 0 },
];

export function buildEtherfuse(ctx: ExtraContext): Extra {
  const { floor, surface } = ctx,
    core = buildPress(ctx),
    group = core.group,
    pois: Poi[] = [],
    clock = { value: 0 },
    pilot = new THREE.Vector3(),
    r = dice(103);
  const paint = (color: string, o?: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, ...o });
  const stone = paint('#2a3314', { roughness: 0.85, flatShading: true }),
    metal = paint('#e4ff7a', { roughness: 0.25, metalness: 0.6, emissive: '#8fbf10', emissiveIntensity: 0.35 }),
    iron = paint(INK, { roughness: 0.4, metalness: 0.5 }),
    clay = paint('#3a4a14', { roughness: 0.7 });
  const images = new THREE.TextureLoader(),
    art = (code: string) => {
      const map = images.load(ART[`./bonds/${code.toLowerCase()}.webp`]);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      return new THREE.MeshBasicMaterial({ map, transparent: true });
    },
    portraits = Object.fromEntries(bonds6().map(b => [b.code, art(b.code)])),
    PIXEL = new THREE.BoxGeometry(1, 1, 1);
  const kit = buildKit(group, floor, clock, stone, metal),
    { add, site, tag, ring, burst } = kit,
    { cash, metal: coinMat, tick: tickCash } = buildCoins<BlendCoin>(group, ['XLM', 'USDC', 'CETES', 'TESOURO']),
    map = bondSheet();
  for (const [c, hue] of [
    ['CETES', LIME],
    ['TESOURO', LEAF],
  ] as const) {
    const rim = coinMat[c][0];
    rim.color.set(hue);
    rim.emissive.set(hue);
  }
  map.repeat.y = 0.5;
  const paper = new THREE.MeshStandardMaterial({
    map,
    side: THREE.DoubleSide,
    roughness: 0.8,
    emissive: '#ffffff',
    emissiveMap: map,
    emissiveIntensity: 0.3,
  });

  // ---------- el valle: arcos de píxeles, retratos a los lados del camino y bonos que se deshacen en píxeles ----------
  const arch = (x: number, z: number, R: number, turn: number) => {
    const g = new THREE.Group(),
      cells = new Map<string, [number, number, number]>(),
      feet = [-1, 1].map(s => [x + s * Math.cos(turn) * R, z - s * Math.sin(turn) * R] as const),
      S = 1.9;
    g.position.set(x, Math.min(...feet.map(([a, b]) => floor(a, b))) - 0.8, z);
    g.rotation.y = turn;
    group.add(g);
    for (let a = 0; a <= Math.PI; a += 0.035)
      for (const k of [-1, 0, 1])
        for (const d of [-0.5, 0.5]) {
          const c: [number, number, number] = [
            Math.round((Math.cos(a) * (R + k * S)) / S),
            Math.round((Math.sin(a) * (R + k * S) * 1.1) / S),
            d,
          ];
          if (r() > 0.03) cells.set(c.join(), c);
        }
    const list = [...cells.values()],
      lit = list.map(() => r() > 0.84),
      o = new THREE.Object3D();
    for (const on of [false, true]) {
      const mine = list.filter((_, i) => lit[i] === on),
        m = new THREE.InstancedMesh(PIXEL, on ? glows(LIME, 1.15) : stone, mine.length);
      m.castShadow = m.receiveShadow = !on;
      mine.forEach(([a, b, d], i) => {
        o.position.set(a * S, b * S, d * S);
        o.scale.setScalar(S * (on ? 1.03 : 0.99));
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.computeBoundingSphere();
      g.add(m);
    }
    return feet.map(([a, b]) => [a, b, S * 1.9] as [number, number, number]);
  };
  const legs = [...arch(0, 36, 18, 0), ...arch(-62, 32, 11, 0.9), ...arch(60, 34, 11, -0.8)];
  /** una pantalla con el retrato de un bono y el borde dentado de su logo */
  const screen = (to: THREE.Object3D, code: string, size: number) => {
    const g = new THREE.Group();
    to.add(g);
    add(g, new THREE.BoxGeometry(size + 0.5, size + 0.5, 0.5), iron, 0, 0, -0.3);
    for (const [a, b] of [
      [-1, 1],
      [1, -1],
    ])
      for (const [dx, dy, k] of [
        [0, 0, 0.7],
        [0.65, 0.1, 0.45],
        [0.05, 0.7, 0.4],
      ])
        add(g, PIXEL, glows(LIME, 1.1), a * (size / 2 + dx), b * (size / 2 + dy), -0.1).scale.setScalar(
          size * 0.11 * k * 1.6,
        );
    for (const back of [0, 1]) {
      const face = add(g, new THREE.PlaneGeometry(size, size), portraits[code], 0, 0, back * -0.6);
      face.rotation.y = back * Math.PI;
      face.castShadow = false;
    }
    return g;
  };
  const props = (
    [
      [22, 61],
      [21, 47],
      [-23, 77],
      [-21, 47],
      [-20, 17],
      [20, 17],
    ] as const
  ).map(([x, z], i) => {
    const s = Math.sign(x),
      code = bonds6()[i].code,
      all = new THREE.Group(),
      g = screen(all, code, 5.6);
    all.position.set(x, surface(x, z), z);
    group.add(all);
    g.position.y = 4.6;
    g.rotation.y = -s * 0.95;
    add(all, new THREE.BoxGeometry(0.8, 3, 0.8), iron, 0, 0.9);
    return all;
  });
  const loose = Array.from({ length: 34 }, () => ({
      x: (r() - 0.5) * 170,
      y: 2 + r() * 15,
      z: (r() - 0.5) * 170,
      v: 2 + r() * 2.6,
      o: r() * 9,
    })),
    sheets = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1.35, 1, 4), paper, loose.length),
    o3 = new THREE.Object3D();
  sheets.frustumCulled = false;
  group.add(sheets);
  {
    const g = sheets.geometry,
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 2.6) * 0.16);
    g.computeVertexNormals();
  }
  /** un agave: rosetas de hojas puntiagudas, con las puntas claras */
  const leaf = new THREE.ConeGeometry(0.24, 2, 5).translate(0, 1, 0).scale(1, 1, 0.45),
    agave = (to: THREE.Object3D, color: string) => {
      const g = new THREE.Group(),
        m = paint(color, { roughness: 0.6, emissive: color, emissiveIntensity: 0.12 });
      to.add(g);
      for (const [n, tilt, s] of [
        [8, 1.15, 0.95],
        [7, 0.75, 1],
        [5, 0.35, 0.95],
      ])
        for (let i = 0; i < n; i++) {
          const pivot = new THREE.Group();
          pivot.rotation.set(0, (i / n) * Math.PI * 2 + tilt * 3, 0);
          g.add(pivot);
          const l = add(pivot, leaf, m);
          l.rotation.x = tilt;
          l.scale.setScalar(s);
        }
      return g;
    };
  // cubitos que suben flotando desde el suelo, como el borde del logo
  const dust = Array.from({ length: 110 }, () => ({
      x: (r() - 0.5) * 190,
      z: (r() - 0.5) * 190,
      v: 0.5 + r() * 1.1,
      s: 0.12 + r() * 0.34,
      o: r() * 24,
    })),
    bits = new THREE.InstancedMesh(PIXEL, glows(LIME, 1.3), dust.length),
    ground = dust.map(d => surface(d.x, d.z));
  bits.frustumCulled = false;
  group.add(bits);
  for (const [x, z, s] of [
    [-13, 74, 0.9],
    [14, 72, 1.1],
    [-24, 30, 1.3],
    [26, 27, 1.1],
    [-58, 50, 1.2],
    [58, 52, 1.2],
    [-14, -34, 1.1],
    [22, -32, 1.2],
    [-52, 78, 1],
    [54, 78, 1],
  ]) {
    const g = agave(group, z % 4 ? '#7fc81a' : '#c8ff3a');
    g.position.set(x, surface(x, z) - 0.1, z);
    g.scale.setScalar(s);
  }

  // ---------- 1. el mostrador: comprar bonos de prueba de verdad ----------
  const desk = site(DESK_SITE, Math.PI / 2),
    feed = desk.fix(0, 5.4, 1.2);
  let hold = 0;
  add(desk.g, new THREE.BoxGeometry(20, 0.8, 6), stone, 0, 0.3);
  add(desk.g, new THREE.BoxGeometry(7, 6.4, 3), iron, 0, 3.8);
  add(desk.g, new THREE.BoxGeometry(7.8, 0.7, 3.8), metal, 0, 7.2);
  add(desk.g, new THREE.BoxGeometry(4.6, 0.7, 0.4), glows(LIME, 1.1), 0, 5.4, 1.5).castShadow = false;
  for (const s of [-1, 1]) add(desk.g, new THREE.CylinderGeometry(0.3, 0.3, 6, 10), metal, s * 3.3, 3.8, 1.5);
  const roll = add(desk.g, new THREE.PlaneGeometry(3.8, 4.6), paper, 0, 2.7, 1.62);
  // un retrato por bono: el de México a la izquierda y el de Brasil a la derecha
  const medals = (['CETES', 'TESOURO'] as const).map((c, i) => {
      const x = i ? 7.2 : -7.2,
        g = screen(desk.g, c, 5);
      add(desk.g, new THREE.CylinderGeometry(1.7, 2.2, 1.6, 8), iron, x, 1.4);
      g.position.set(x, 5.4, 0);
      return { c, g, x, k: 0, tag: tag(desk.g, 6, x, 10.4) };
    }),
    hands = () => pilot.clone().setY(pilot.y + 2);
  pois.push({
    name: tr('El mostrador de los bonos'),
    at: desk.world(0, 14),
    near: 14.5,
    walls: [
      ...[-7.2, -2, 2, 7.2].map(x => {
        const p = desk.world(x, 0);
        return [p.x, p.z, 2.7] as [number, number, number];
      }),
      ...legs,
    ],
    lends: 'swap',
    id: () => 'mostrador',
    card: () => ({
      text: tr(
        'CETES son bonos de México y TESOURO, de Brasil, convertidos en tokens. Cámbialos por tus XLM: el cambio es real, en la red de pruebas de Stellar.',
      ),
      extra: `<p class="sf-sim">${tr('Son versiones de prueba, sin valor. El cambio se hace en Soroswap.')}</p>`,
    }),
    offer: () => tr('Comprar un bono de prueba'),
    shot: () => ({ at: desk.world(0, 2.4), size: 9.4, face: desk.side }),
    stage() {
      hold = 10;
    },
    cheer(fx, m) {
      const from = (m?.r.coin ?? 'XLM') as BlendCoin,
        to = (m?.r.got?.coin ?? 'CETES') as BlendCoin,
        goal = medals.find(x => x.c === to),
        source = medals.find(x => x.c === from);
      hold = 9;
      cash[from].send(source ? desk.world(source.x, 5.4, 1) : hands(), feed, WHITE, {
        n: 14,
        lift: 4,
        span: 1.2,
        gap: 0.09,
        size: 1.2,
      });
      cash[to].send(feed, goal ? desk.world(goal.x, 6, 1) : hands(), WHITE, {
        n: 14,
        lift: 4,
        span: 1.2,
        gap: 0.1,
        size: 1.3,
        wait: 1.7,
        land: () => {
          if (goal) goal.k = 1;
        },
      });
      ring(fx, desk.world(0, 0.6), LIME, 16);
      burst(fx, feed, LIME, 24);
      if (m?.r.got) (goal ?? medals[0]).tag.show(`+${some(m.r.got.amount)}`, to, '#e6ff80', 9);
    },
  });
  function tickDesk(t: number, dt: number, near: boolean) {
    hold -= dt;
    map.offset.y = -t * (hold > 0 ? 0.5 : 0.06);
    roll.position.y = 2.7;
    for (const m of medals) {
      m.k = Math.max(0, m.k - dt * 1.4);
      m.g.rotation.y = Math.sin(t * 0.7 + m.x) * 0.45;
      m.g.scale.setScalar(1 + m.k * 0.12);
      if (near && hold <= 0)
        m.tag.show(m.c, m.c === 'CETES' ? tr('bonos de México') : tr('bonos de Brasil'), '#e6ff80', 0.6);
    }
  }

  // ---------- 2. el jardín: el bono madura y cada token vale más ----------
  const yard = site(GARDEN_SITE, Math.PI / 2),
    grow = { state: 0, months: 24, t: 99, now: 0, seen: false },
    SPAN = 4.6;
  add(yard.g, new THREE.BoxGeometry(19, 0.7, 9), stone, 0, 0.25);
  const plants = Array.from({ length: HELD }, (_, i) => {
    const back = i < 4,
      x = ((i % 4) - 1.5) * 4.5,
      z = back ? -2.4 : 2,
      y = back ? 1.5 : 0.6,
      g = new THREE.Group();
    g.position.set(x, y, z);
    yard.g.add(g);
    if (back) add(yard.g, new THREE.BoxGeometry(4.3, 1.2, 3.6), clay, x, 1, z);
    add(g, new THREE.CylinderGeometry(1.15, 0.85, 1.3, 12), clay, 0, 0.65);
    add(g, new THREE.TorusGeometry(1.15, 0.14, 8, 28), metal, 0, 1.3).rotation.x = Math.PI / 2;
    const token = add(g, new THREE.CylinderGeometry(0.62, 0.62, 0.16, 28), coinMat.CETES, 0, 0.72, 1.12);
    token.rotation.x = Math.PI / 2;
    const a = agave(g, i % 2 ? '#7fd01a' : '#b4f52a');
    a.position.y = 1.2;
    const stalk = new THREE.Group();
    stalk.position.y = 1.4;
    g.add(stalk);
    add(stalk, new THREE.CylinderGeometry(0.09, 0.15, 4, 8).translate(0, 2, 0), paint('#a8d84a'));
    for (let j = 0; j < 7; j++)
      add(
        stalk,
        new THREE.SphereGeometry(0.28, 10, 8),
        glows(j % 2 ? LIME : '#ffffff', 1.1),
        Math.cos(j * 2.4) * 0.5,
        2.7 + j * 0.24,
        Math.sin(j * 2.4) * 0.5,
      ).castShadow = false;
    return { a, stalk, o: r() * 6 };
  });
  // un sol que da la vuelta mientras pasan los meses
  const sun = add(yard.g, new THREE.SphereGeometry(0.85, 24, 16), glows('#f4ffb0', 1.6));
  sun.castShadow = false;
  const countTag = tag(yard.g, 5.6, -6.6, 9.6),
    worthTag = tag(yard.g, 6.4, 6.2, 9.6),
    monthTag = tag(yard.g, 5.4, 0, 12.4),
    pesos = (m: number) => tr('{0} pesos', num(HELD * priceAt(m)));
  pois.push({
    name: tr('El jardín de los bonos'),
    at: yard.world(0, 15),
    near: 14.5,
    walls: [-6.5, -2.2, 2.2, 6.5].map(x => {
      const p = yard.world(x, 0);
      return [p.x, p.z, 4.6] as [number, number, number];
    }),
    hold: SPAN + 1.2,
    id: () => `jardin${grow.state}`,
    card: () => ({
      text: grow.state
        ? tr(
            'Pasaron {0} meses. Sigues teniendo {1} tokens, pero cada uno pasó de valer 10 pesos a valer {2}.',
            grow.months,
            HELD,
            num(priceAt(grow.months)),
          )
        : tr(
            'Plantaste {0} tokens de un bono, de 10 pesos cada uno. ¿Qué crees que cambia con el tiempo: cuántos tienes o cuánto vale cada uno?',
            HELD,
          ),
      extra: `${grow.state ? `<p class="sf-gain"><b>${pesos(grow.months)}</b><span>${tr('antes, {0}', pesos(0))}</span></p>` : `<div class="sf-dials one"><label><span>${tr('Tiempo que dejas pasar')}<output data-out="months">${tr('{0} meses', grow.months)}</output></span><input type="range" data-dial="months" min="6" max="48" step="6" value="${grow.months}"></label></div>`}<p class="sf-sim">${tr('Simulación con un interés inventado del {0} al año. El de verdad cambia con cada bono y no está garantizado.', tr('{0} %', '9'))}</p>`,
      action: grow.state ? tr('Volver a plantar') : tr('Dejar pasar el tiempo'),
    }),
    dial(_, x) {
      grow.months = x;
      return { months: tr('{0} meses', x) };
    },
    act(fx) {
      grow.state = 1 - grow.state;
      grow.t = 0;
      ring(fx, yard.world(0, 0.6), LIME, 16);
      if (grow.state) grow.seen = true;
      else grow.now = 0;
    },
    shot: () => ({ at: yard.world(0, 2.4), size: 9.6, face: yard.side }),
    ready: () => grow.seen && grow.state === 1 && grow.t > SPAN + 1,
    cheer(fx) {
      for (let i = 0; i < 4; i++) burst(fx, yard.world((i - 1.5) * 4.5, 5), i % 2 ? LEAF : LIME, 14);
      ring(fx, yard.world(0, 0.6), LIME, 18);
    },
    ask: {
      q: tr('Guardas 8 CETES en tu wallet durante un año. ¿Qué ves al volver?'),
      options: [tr('Más de 8 CETES'), tr('8 CETES, y cada uno vale más pesos'), tr('8 CETES que valen lo mismo')],
      answer: 1,
      why: tr(
        'El interés del bono se suma al precio del token, no al número de tokens. Frente al dólar, su valor también depende del peso.',
      ),
    },
  });
  function tickYard(t: number, dt: number, near: boolean) {
    grow.t += dt;
    const k = grow.state ? ease(Math.min(1, grow.t / SPAN)) : 0;
    grow.now += ((grow.state ? k * grow.months : 0) - grow.now) * Math.min(1, dt * 8);
    const tall = grow.now / 48,
      moving = grow.state && grow.t < SPAN;
    plants.forEach((p, i) => {
      p.a.scale.setScalar(0.42 + Math.min(1, tall * 1.15) * 0.75);
      p.a.rotation.z = Math.sin(t * 1.3 + p.o) * 0.035;
      const s = THREE.MathUtils.smoothstep(tall, 0.42 + (i % 4) * 0.05, 0.75 + (i % 4) * 0.05);
      p.stalk.visible = s > 0.02;
      p.stalk.scale.setScalar(Math.max(0.02, s));
      p.stalk.rotation.z = Math.sin(t * 1.1 + p.o) * 0.05;
    });
    const a = moving ? Math.PI * (0.08 + ((grow.now / 6) % 1) * 0.84) : Math.PI * (grow.state ? 0.93 : 0.07);
    sun.position.set(-Math.cos(a) * 11, 3 + Math.sin(a) * 9, -5);
    if (!near) return;
    countTag.show(`${HELD} CETES`, tr('siempre los mismos'), '#e6ff80', 0.6);
    worthTag.show(pesos(grow.now), tr('valen todos'), '#ffffff', 0.6);
    if (grow.state) monthTag.show(tr('Mes {0}', Math.round(grow.now)), '', '#ffffff', 0.4);
  }

  // ---------- 3. la balanza: detrás de cada token, un bono ----------
  const hall = site(SCALE_SITE, Math.PI / 2),
    book = { i: 0, put: 2, said: null as null | boolean, over: false, t: 99 },
    news = [
      tr('Entran 4 bonos a la bóveda vacía. ¿Cuántos tokens debe haber?'),
      tr('Entran 5 bonos más, pero 2 se cobran y salen. ¿Cuántos tokens debe haber ahora?'),
      tr('Alguien devuelve 3 tokens para cobrar: se destruyen y salen 3 bonos. ¿Cuántos tokens quedan?'),
      tr('Alguien quiere 5 tokens más, pero todavía no entró ningún bono. ¿Cuántos tokens debe haber?'),
    ];
  add(hall.g, new THREE.CylinderGeometry(4.4, 5.2, 1, 8), stone, 0, 0.4);
  add(hall.g, new THREE.CylinderGeometry(0.5, 0.9, 9, 12), metal, 0, 5);
  add(hall.g, new THREE.SphereGeometry(0.8, 20, 14), glows(LIME, 1.1), 0, 9.8).castShadow = false;
  const beam = new THREE.Group();
  beam.position.y = 9;
  hall.g.add(beam);
  add(beam, new THREE.BoxGeometry(14, 0.5, 0.7), iron);
  for (const s of [-1, 1]) add(beam, new THREE.SphereGeometry(0.45, 14, 10), metal, s * 6.8);
  const pans = [-1, 1].map(s => {
    const g = new THREE.Group();
    hall.g.add(g);
    add(g, new THREE.CylinderGeometry(2.7, 2.1, 0.5, 32), metal, 0, -5.2);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2,
        rod = add(g, new THREE.CylinderGeometry(0.05, 0.05, 5.6, 6), iron, Math.cos(a) * 1.2, -2.5, Math.sin(a) * 1.2);
      rod.rotation.set(Math.sin(a) * -0.44, 0, Math.cos(a) * 0.44);
    }
    return { s, g };
  });
  const bonds = Array.from({ length: 10 }, (_, i) => {
    const m = add(
      pans[0].g,
      new THREE.BoxGeometry(2.5, 0.2, 1.7),
      [iron, iron, paper, iron, iron, iron],
      ((i % 2) - 0.5) * 0.3,
      -4.8 + i * 0.27,
    );
    m.rotation.y = ((i % 3) - 1) * 0.16;
    return { m, k: 0 };
  });
  const discs = Array.from({ length: 10 }, (_, i) => {
      const m = add(
        pans[1].g,
        new THREE.CylinderGeometry(1, 1, 0.24, 28),
        coinMat.CETES,
        i % 2 ? 0.95 : -0.95,
        -4.8 + Math.floor(i / 2) * 0.3,
        i % 4 < 2 ? 0.25 : -0.25,
      );
      return { m, k: 0 };
    }),
    bondTag = tag(hall.g, 5.4, -6.8, 12),
    discTag = tag(hall.g, 5.4, 6.8, 12);
  let tilt = 0;
  pois.push({
    name: tr('La balanza del respaldo'),
    at: hall.world(0, 14.5),
    near: 14.5,
    walls: [-6.8, 0, 6.8].map(x => {
      const p = hall.world(x, 0);
      return [p.x, p.z, x ? 3 : 4.6] as [number, number, number];
    }),
    hold: 3.6,
    id: () => `balanza${book.i}${book.said}${book.over}`,
    card: () =>
      book.over
        ? {
            text: tr('Las cuentas cuadran: por cada token que circula hay un bono guardado.'),
            action: tr('Volver a jugar'),
          }
        : {
            text:
              book.said === null
                ? news[book.i]
                : book.said
                  ? tr('Exacto. {0} bonos guardados y {0} tokens circulando.', VAULT[book.i])
                  : book.put > VAULT[book.i]
                    ? tr(
                        'Sobran tokens: hay {0} y solo {1} bonos detrás. Alguien se quedaría sin cobrar.',
                        book.put,
                        VAULT[book.i],
                      )
                    : tr('Faltan tokens: hay {0} bonos guardados y solo {1} tokens.', VAULT[book.i], book.put),
            extra: `${book.said === null ? `<div class="sf-dials one"><label><span>${tr('Tokens en circulación')}<output data-out="put">${book.put}</output></span><input type="range" data-dial="put" min="0" max="10" value="${book.put}"></label></div>` : ''}<p class="sf-sim">${tr('Movimiento {0} de {1}. Simulación del respaldo uno a uno.', book.i + 1, VAULT.length)}</p>`,
            action:
              book.said === null
                ? tr('Poner en la balanza')
                : book.said
                  ? book.i < VAULT.length - 1
                    ? tr('Siguiente movimiento')
                    : tr('Cerrar las cuentas')
                  : tr('Intentarlo otra vez'),
          },
    dial(_, x) {
      book.put = x;
      return { put: String(x) };
    },
    act(fx) {
      book.t = 0;
      if (book.over) {
        book.over = false;
        book.i = 0;
        book.put = 2;
        book.said = null;
        return;
      }
      if (book.said === null) {
        book.said = book.put === VAULT[book.i];
        ring(fx, hall.world(0, 0.6), book.said ? GOOD : BAD, 16);
        burst(fx, hall.world(0, 10), book.said ? GOOD : BAD, 30);
        return;
      }
      if (book.said) {
        if (book.i === VAULT.length - 1) {
          book.over = true;
          return;
        }
        book.i++;
      }
      book.said = null;
    },
    shot: () => ({ at: hall.world(0, 2.8), size: 9.8, face: hall.side }),
    ready: () => book.over && book.t > 0.3,
    cheer(fx) {
      for (const s of [-1, 1]) burst(fx, hall.world(s * 6.8, 6), s < 0 ? LEAF : LIME, 26);
      ring(fx, hall.world(0, 0.6), LIME, 18);
    },
    ask: {
      q: tr('¿Qué hay detrás de cada token de un Stablebond?'),
      options: [
        tr('Otro token'),
        tr('Nada: su precio es confianza'),
        tr('Un bono del gobierno guardado como respaldo'),
      ],
      answer: 2,
      why: tr(
        'Etherfuse dice respaldar cada token con el bono correspondiente. Por eso no debe haber más tokens que bonos.',
      ),
    },
  });
  function tickScale(t: number, dt: number, near: boolean) {
    book.t += dt;
    const kept = VAULT[book.i];
    tilt += (THREE.MathUtils.clamp((kept - book.put) * 0.055, -0.3, 0.3) - tilt) * Math.min(1, dt * 2.6);
    const a = tilt + Math.sin(t * 1.2) * 0.012;
    beam.rotation.z = a;
    for (const p of pans) p.g.position.set(p.s * 6.8 * Math.cos(a), 9 + p.s * 6.8 * Math.sin(a), 0);
    for (const [list, n] of [
      [bonds, kept],
      [discs, book.put],
    ] as const)
      list.forEach((x, i) => {
        x.k += ((i < n ? 1 : 0) - x.k) * Math.min(1, dt * 6);
        x.m.visible = x.k > 0.03;
        x.m.scale.setScalar(Math.max(0.03, x.k));
      });
    if (near) {
      bondTag.show(String(kept), tr('bonos guardados'), '#e6ff80', 0.6);
      discTag.show(String(book.put), tr('tokens'), book.said === false ? '#ffb0a4' : '#ffffff', 0.6);
    }
  }

  // ---------- 4. la galería: de quién es cada bono ----------
  const wall = site(HALL_SITE, Math.PI / 2),
    list = bonds6(),
    quiz = { i: 0, said: null as null | boolean, over: false, t: 99, pick: 0 },
    options = () => {
      const b = list[quiz.i],
        o = [...b.no];
      o.splice(b.at, 0, b.who);
      return o;
    };
  add(wall.g, new THREE.BoxGeometry(28, 0.9, 5), stone, 0, 0.3);
  add(wall.g, new THREE.BoxGeometry(27, 10.4, 0.8), iron, 0, 5.6, -1.6);
  const frames = list.map((b, i) => {
    return { g: screen(wall.g, b.code, 5.4), x: 0, y: 5, k: 0, tag: tag(wall.g, 4.6, 0, 0) };
  });
  // el bono de la pregunta, grande y al centro; los demás esperan a los lados. Al terminar, los seis juntos
  const SLOTS = [
      [-7.3, 7.7],
      [-7.3, 3.1],
      [7.3, 7.7],
      [7.3, 3.1],
      [-11.7, 5.4],
    ] as const,
    seat = (i: number): readonly [number, number, number] => {
      if (quiz.over) return [((i % 3) - 1) * 5.2, i < 3 ? 8.2 : 3.4, 0.76];
      if (i === quiz.i) return [0, 5.6, 1.4];
      const [x, y] = SLOTS[i < quiz.i ? i : i - 1];
      return [x, y, 0.72];
    };
  pois.push({
    name: tr('La galería de los bonos'),
    at: wall.world(0, 14.5),
    near: 14.5,
    walls: [-11, -6, 0, 6, 11].map(x => {
      const p = wall.world(x, 0);
      return [p.x, p.z, 3.4] as [number, number, number];
    }),
    hold: 2.6,
    id: () => `galeria${quiz.i}${quiz.said}${quiz.over}`,
    card: () => {
      const b = list[quiz.i];
      return quiz.over
        ? {
            text: tr(
              'Ya conoces los seis bonos: deuda de gobiernos de tres continentes, cada uno con su token en Stellar.',
            ),
            action: tr('Volver a jugar'),
          }
        : quiz.said === null
          ? {
              text: tr('El retrato encendido es {0}. ¿Qué gobierno debe ese dinero?', b.code),
              extra: `<p class="sf-sim">${tr('Bono {0} de {1}', quiz.i + 1, list.length)}</p>`,
              choices: options(),
            }
          : {
              text: quiz.said
                ? tr('Eso es. {0} es deuda de: {1}.', b.code, b.who)
                : tr('Ese no es. Fíjate en el retrato y en las letras del nombre.'),
              action: quiz.said
                ? quiz.i < list.length - 1
                  ? tr('Siguiente bono')
                  : tr('Terminar la visita')
                : tr('Intentarlo otra vez'),
            };
    },
    choose(n, fx) {
      quiz.said = options()[n] === list[quiz.i].who;
      quiz.t = 0;
      const f = frames[quiz.i];
      burst(fx, wall.world(f.x, f.y, 2), quiz.said ? GOOD : BAD, 30);
      if (quiz.said) ring(fx, wall.world(0, 0.8), LIME, 12);
    },
    quick: true,
    act() {
      quiz.t = 0;
      if (quiz.over) {
        quiz.over = false;
        quiz.i = 0;
        quiz.said = null;
        return;
      }
      if (!quiz.said) {
        quiz.said = null;
        return;
      }
      if (quiz.i === list.length - 1) {
        quiz.over = true;
        return;
      }
      quiz.i++;
      quiz.said = null;
    },
    shot: () => ({ at: wall.world(0, 3), size: 10, face: wall.side }),
    ready: () => quiz.over && quiz.t > 0.3,
    cheer(fx) {
      for (const f of frames) burst(fx, wall.world(f.x, f.y, 2), LIME, 10);
      ring(fx, wall.world(0, 0.8), LIME, 18);
    },
    ask: {
      q: tr('Compras un CETES en Stellar. ¿A quién le estás prestando, en el fondo?'),
      options: [tr('A la red de Stellar'), tr('Al gobierno de México'), tr('A otro jugador')],
      answer: 1,
      why: tr('El token representa un bono del gobierno mexicano. Stellar solo lleva la cuenta de quién lo tiene.'),
    },
  });
  function tickWall(t: number, dt: number, near: boolean) {
    quiz.t += dt;
    frames.forEach((f, i) => {
      const now = !quiz.over && i === quiz.i,
        known = quiz.over || i < quiz.i || (now && quiz.said === true);
      f.k += ((now ? 1 : 0) - f.k) * Math.min(1, dt * 5);
      const [x, y, size] = seat(i),
        go = Math.min(1, dt * 5);
      f.x += (x - f.x) * go;
      f.y += (y - f.y) * go;
      f.g.position.set(f.x, f.y, f.k * 1.2);
      f.g.scale.setScalar(f.g.scale.x + (size - f.g.scale.x) * go);
      f.tag.sprite.position.set(f.x, f.y - 2.5 * size, 2.6);
      f.g.rotation.z = now && quiz.said === false ? Math.sin(t * 26) * 0.05 * Math.max(0, 1 - quiz.t) : 0;
      portraits[list[i].code].color.setScalar(near && !known && !now ? 0.35 : 1);
      if (near && (known || now)) f.tag.show(list[i].code, known ? list[i].who : '?', '#e6ff80', 0.6);
    });
  }

  // ---------- 5. la caza: solo valen los tokens de un emisor verificado ----------
  const field = site(HUNT_SITE, Math.PI / 2),
    race = buildRace(kit, group, 10, 50),
    RADIUS = 21,
    halo = new THREE.TorusGeometry(1.75, 0.13, 8, 36),
    okMat = glows(LIME, 1.5),
    badMat = glows(BAD, 1.2),
    fake = paint('#5a5f52', { roughness: 0.6, metalness: 0.4 }),
    coin = new THREE.CylinderGeometry(1.25, 1.25, 0.26, 32);
  add(field.g, new THREE.CylinderGeometry(3, 3.6, 0.8, 8), stone, 0, 0.3);
  add(field.g, new THREE.TorusGeometry(3, 0.16, 8, 40), okMat, 0, 0.8).rotation.x = Math.PI / 2;
  const beacon = screen(field.g, 'CETES', 3.4);
  beacon.position.set(0, 4.4, 0);
  add(field.g, new THREE.BoxGeometry(0.6, 2.4, 0.6), iron, 0, 1.8);
  const prey = Array.from({ length: 16 }, (_, i) => {
    const good = i < 11,
      g = new THREE.Group();
    group.add(g);
    const d = add(g, coin, good ? coinMat[i % 2 ? 'CETES' : 'TESOURO'] : fake);
    d.rotation.x = Math.PI / 2;
    add(g, halo, good ? okMat : badMat).castShadow = false;
    if (!good)
      for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(1.5, 0.2, 0.36), badMat).rotation.z = (s * Math.PI) / 4;
    g.visible = false;
    return { g, good, a: 0, d: 0, h: 0, v: 0, wait: 0 };
  });
  const drop = (p: (typeof prey)[number]) => {
    p.a = Math.random() * Math.PI * 2;
    p.d = 7 + Math.random() * (RADIUS - 8);
    p.h = Math.random() < 0.35 ? 5 + Math.random() * 2.5 : 1.9;
    p.v = (Math.random() - 0.5) * 0.35;
  };
  pois.push({
    name: tr('La caza de los bonos'),
    at: field.world(0, 5),
    near: 9,
    walls: [[HUNT_SITE.x, HUNT_SITE.z, 2.2]],
    id: () => `caza${race.state}`,
    card: () =>
      race.on
        ? { text: tr('¡Corre! Toca los del aro verde y esquiva los del aro rojo. Algunos están en el aire: vuela.') }
        : {
            text: race.won
              ? tr('Diez bonos, todos de un emisor verificado.')
              : race.lost
                ? tr('Se acabó el tiempo. Los del aro verde están por todo el círculo; cada falso te quita 5 segundos.')
                : tr(
                    'En Stellar cualquiera puede crear un token y llamarlo CETES. Atrapa 10 de los que tienen aro verde, el del emisor verificado, y evita las copias.',
                  ),
            extra: `<p class="sf-sim">${tr('Etherfuse publica desde qué cuenta emite: {0}', '<a href="https://etherfuse.com/.well-known/stellar.toml" target="_blank" rel="noopener">stellar.toml</a>')}</p>`,
            action: race.state === 'idle' ? tr('Empezar la caza') : tr('Volver a jugar'),
          },
    quick: true,
    act(fx) {
      if (race.on) return;
      race.start();
      for (const p of prey) {
        drop(p);
        p.wait = 0;
      }
      ring(fx, field.world(0, 0.8), LIME, 24);
    },
    shot: () => ({ at: field.world(0, 2), size: 9, face: field.side }),
    ready: () => race.won && race.t > 1,
    cheer(fx) {
      burst(fx, field.world(0, 6), LIME, 40);
      ring(fx, field.world(0, 0.8), LIME, 22);
    },
    ask: {
      q: tr('Ves dos tokens llamados CETES. ¿Cómo sabes cuál es el de Etherfuse?'),
      options: [tr('Por la cuenta que lo emite'), tr('Por el nombre'), tr('Por el que sea más barato')],
      answer: 0,
      why: tr(
        'El nombre lo puede copiar cualquiera; la cuenta emisora, no. Compárala siempre con la que publica el proyecto.',
      ),
    },
  });
  function tickHunt(t: number, dt: number, me: THREE.Vector3, fx: Parameters<Extra['tick']>[3]) {
    race.tick(dt, me, tr('bonos'));
    beacon.rotation.y = Math.sin(t * 0.6) * 0.5;
    for (const p of prey) {
      p.wait -= dt;
      p.g.visible = race.on && p.wait <= 0;
      if (!p.g.visible) continue;
      p.a += p.v * dt;
      const x = HUNT_SITE.x + Math.cos(p.a) * p.d,
        z = HUNT_SITE.z + Math.sin(p.a) * p.d;
      p.g.position.set(x, floor(x, z) + p.h + Math.sin(t * 2 + p.d) * 0.3, z);
      p.g.rotation.y = t * 1.6 + p.d;
      if (Math.hypot(me.x - x, me.y + 1.8 - p.g.position.y, me.z - z) > 2.9) continue;
      burst(fx, p.g.position, p.good ? LIME : BAD, 22);
      drop(p);
      p.wait = 0.8;
      if (p.good) race.hit();
      else race.slip(5);
    }
  }

  const close = (me: THREE.Vector3, s: { x: number; z: number }) => Math.hypot(me.x - s.x, me.z - s.z) < 45;
  return {
    ...core,
    pois,
    props,
    stands: kit.stands,
    racing: () => race.on,
    tick(t, dt, me, fx) {
      core.tick(t, dt, me, fx);
      clock.value = t;
      pilot.copy(me);
      kit.tick(dt);
      tickCash(dt);
      loose.forEach((p, i) => {
        const x = THREE.MathUtils.euclideanModulo(p.x + t * p.v + 85, 170) - 85,
          z = p.z + Math.sin(t * 0.3 + p.o) * 6;
        o3.position.set(x, p.y + 4 + Math.sin(t * 0.8 + p.o) * 1.6, z);
        o3.rotation.set(Math.sin(t * 1.1 + p.o) * 0.9, t * 0.5 + p.o, Math.sin(t * 0.7 + p.o * 2) * 0.6);
        o3.scale.setScalar(Math.min(1, (85 - Math.abs(x)) / 8));
        o3.updateMatrix();
        sheets.setMatrixAt(i, o3.matrix);
      });
      sheets.instanceMatrix.needsUpdate = true;
      dust.forEach((d, i) => {
        const h = (t * d.v + d.o) % 24;
        o3.position.set(d.x, ground[i] + h, d.z);
        o3.rotation.set(0, 0, 0);
        o3.scale.setScalar(d.s * Math.min(1, h / 2, (24 - h) / 8));
        o3.updateMatrix();
        bits.setMatrixAt(i, o3.matrix);
      });
      bits.instanceMatrix.needsUpdate = true;
      tickDesk(t, dt, close(me, DESK_SITE));
      tickYard(t, dt, close(me, GARDEN_SITE));
      tickScale(t, dt, close(me, SCALE_SITE));
      tickWall(t, dt, close(me, HALL_SITE));
      tickHunt(t, dt, me, fx);
    },
  };
}

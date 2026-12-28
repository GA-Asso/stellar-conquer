// Lo propio del mundo de Reflector: un faro de espejos, los precios que su oráculo guarda en testnet y la votación de los nodos.
// Que un precio solo se guarda si firma más de la mitad, y que cada cinco minutos hay uno nuevo, sale de su repositorio (reflector-contract).
import * as THREE from 'three';
import { LOCALE, tr } from '../i18n';
import type { Feed, Price } from '../chain/prices';
import type { Extra, ExtraContext, Poi } from './extras';
import { buildKit, glows } from './kit';
import { buildMirrorGames } from './mirror-games';
import { buildStream } from './stream';

const SKY = '#7fd6ff',
  ROSE = '#ff9fd8',
  GOLD = '#ffe08a',
  BAD = '#ff6a5a',
  GOOD = '#8dffc8',
  AGAIN = 45,
  EVERY = 300;
export const PRICE_SITE = { x: -38, z: 60 },
  NODE_SITE = { x: 38, z: 60 };
const NODES = 7,
  MOST = Math.floor(NODES / 2) + 1,
  usd = (x: number) =>
    `$${x.toLocaleString(LOCALE, { minimumFractionDigits: x < 10 ? 4 : 2, maximumFractionDigits: x < 10 ? 4 : 2 })}`;
/** qué queda guardado cuando `liars` nodos dan otro precio: el que firme la mayoría, o nada */
export const verdict = (liars: number): 'true' | 'false' => (NODES - liars >= MOST ? 'true' : 'false');

export function buildReflector({ floor, surface }: ExtraContext): Extra {
  const group = new THREE.Group(),
    pois: Poi[] = [],
    clock = { value: 0 },
    v = new THREE.Vector3(),
    UP = new THREE.Vector3(0, 1, 0);
  const stone = new THREE.MeshStandardMaterial({ color: '#8d9ac4', roughness: 0.75, flatShading: true }),
    metal = new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.2, metalness: 0.8 });
  const ink = new THREE.MeshStandardMaterial({ color: '#26305e', roughness: 0.35, metalness: 0.4 }),
    mirror = new THREE.MeshStandardMaterial({
      color: '#e8f4ff',
      roughness: 0.04,
      metalness: 1,
      envMapIntensity: 4,
      emissive: '#7fa8e8',
      emissiveIntensity: 0.22,
    });
  const kit = buildKit(group, floor, clock, stone, metal),
    { add, site, tag, ring, burst } = kit,
    motes = buildStream(new THREE.OctahedronGeometry(0.34), 90, false);
  group.add(motes.mesh);
  /** un rayo entre dos puntos; `aim` lo coloca y `k` es su brillo */
  const ray = (to: THREE.Object3D, thick: number) => {
    const m = new THREE.Mesh(
        new THREE.CylinderGeometry(thick, thick, 1, 8, 1, true).translate(0, 0.5, 0),
        new THREE.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        }),
      ),
      d = new THREE.Vector3(),
      c = new THREE.Color();
    m.renderOrder = 3;
    m.visible = false;
    to.add(m);
    return {
      aim(a: THREE.Vector3, b: THREE.Vector3, color: string, k: number) {
        m.visible = k > 0.01;
        if (!m.visible) return;
        d.subVectors(b, a);
        m.position.copy(a);
        m.scale.set(1, d.length(), 1);
        m.quaternion.setFromUnitVectors(UP, d.normalize());
        m.material.color.copy(c.set(color)).multiplyScalar(k);
      },
    };
  };

  // ---------- el centro: el faro ----------
  const base = floor(0, 0) + 1.6,
    LAMP = base + 15.2;
  let power = 0,
    k = 0,
    party = 0,
    turn = 0;
  add(group, new THREE.CylinderGeometry(6.4, 7.4, 1.1, 8), stone, 0, base + 0.5);
  add(
    group,
    new THREE.LatheGeometry(
      [
        [4, 0],
        [3.4, 2.4],
        [2.7, 6.5],
        [2.3, 11],
        [2.5, 11.6],
        [3.7, 12],
        [3.7, 12.5],
        [0, 12.5],
      ].map(([r, h]) => new THREE.Vector2(r, h)),
      40,
    ),
    metal,
    0,
    base + 1,
  );
  const bands = [2.6, 5, 7.4, 9.8].map(h => {
    const m = new THREE.MeshStandardMaterial({ color: '#4a63c8', roughness: 0.3, emissive: SKY, emissiveIntensity: 0 }),
      r = 3.55 - h * 0.108;
    add(group, new THREE.CylinderGeometry(r - 0.06, r + 0.06, 1.05, 40, 1, true), m, 0, base + 1 + h);
    return m;
  });
  add(group, new THREE.TorusGeometry(3.6, 0.12, 8, 48), ink, 0, base + 14.4).rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    add(group, new THREE.CylinderGeometry(0.1, 0.1, 5, 6), ink, Math.cos(a) * 2.5, base + 16, Math.sin(a) * 2.5);
  }
  const bulb = new THREE.MeshBasicMaterial(),
    core = add(group, new THREE.IcosahedronGeometry(1.35, 1), bulb, 0, LAMP + 0.4);
  core.castShadow = false;
  add(group, new THREE.ConeGeometry(3.3, 2.6, 8), ink, 0, base + 19.7);
  add(group, new THREE.SphereGeometry(0.4, 14, 10), glows(ROSE, 1.3), 0, base + 21.3);
  // espejos en dos anillos que giran al revés y dos haces que barren el valle
  const halos = [
    [7.4, 8, 2],
    [9.6, 10, 1.3],
  ].map(([r, n, s], j) => {
    const g = new THREE.Group();
    g.position.y = LAMP + (j ? -5.4 : 0.4);
    group.add(g);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        h = new THREE.Group();
      h.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      h.rotation.y = -a - Math.PI / 2;
      g.add(h);
      add(h, new THREE.CylinderGeometry(s, s, 0.16, 6), mirror).rotation.x = Math.PI / 2;
      add(h, new THREE.TorusGeometry(s, 0.13, 6, 6), ink).rotation.z = Math.PI / 6;
    }
    return g;
  });
  const sweep = new THREE.Group();
  sweep.position.y = LAMP + 0.4;
  group.add(sweep);
  const shine = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uK: { value: 0 } },
    vertexShader:
      'varying vec2 vU; varying vec3 vN, vV; void main() { vU = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
    /* hacia los bordes se deshace: parece aire iluminado y no un cono */ fragmentShader:
      'varying vec2 vU; varying vec3 vN, vV; uniform float uK; void main() { float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(0.72, 0.88, 1.0) * uK * vU.y * vU.y * f * f * f * 0.34, 1.0); }',
  });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 6.5, 62, 24, 1, true).translate(0, -31, 0), shine);
    m.rotation.z = s * (Math.PI / 2 - 0.07);
    m.renderOrder = 3;
    sweep.add(m);
  }

  // ---------- espejitos por el valle que siempre miran al faro ----------
  const small = [
    [-13, 32],
    [15, 30],
    [-23, 40],
    [25, 43],
    [-9, 60],
    [10, 66],
    [-20, 72],
    [21, 74],
    [-56, 44],
    [56, 42],
    [-22, -24],
    [20, -26],
    [-34, -6],
    [36, -10],
  ].map(([x, z]) => {
    const y = surface(x, z),
      h = new THREE.Group();
    add(group, new THREE.CylinderGeometry(0.12, 0.2, 2.6, 8), ink, x, y + 1.2, z);
    h.position.set(x, y + 2.9, z);
    h.lookAt(0, LAMP, 0);
    group.add(h);
    const m = mirror.clone();
    add(h, new THREE.CylinderGeometry(1.15, 1.15, 0.12, 6), m).rotation.x = Math.PI / 2;
    return { m, a: Math.atan2(z, x) };
  });

  // ---------- 1. los precios de verdad ----------
  const shop = site(PRICE_SITE, Math.PI / 2),
    coins: Feed[] = ['BTC', 'ETH', 'SOL', 'XLM'],
    tints = ['#ffb85a', '#a9b8ff', '#c79bff', '#ffe27a'];
  let prices: Record<Feed, Price | null> | null = null,
    asked = -1e3,
    asking = false,
    flash = 0,
    seen = false,
    lost = false;
  const read = async (now: number) => {
    asked = now;
    asking = true;
    try {
      prices = await (await import('../chain/prices')).readPrices();
      lost = false;
    } catch {
      lost = true;
      asked = now - AGAIN + 8; /* sin red: se intenta otra vez en unos segundos */
    }
    asking = false;
  };
  const age = () => {
      const at = prices?.XLM?.at;
      return at ? Math.max(0, Math.round((Date.now() - at) / 1000)) : null;
    },
    clockText = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  add(shop.g, new THREE.BoxGeometry(24, 0.8, 4.6), stone, 0, 0.3);
  const boards = coins.map((c, i) => {
    const x = (i - 1.5) * 5.7,
      z = Math.abs(i - 1.5) * 0.7,
      g = new THREE.Group();
    g.position.set(x, 0.7, z);
    g.rotation.y = -(i - 1.5) * 0.13;
    shop.g.add(g);
    add(g, new THREE.CylinderGeometry(0.3, 0.5, 3.4, 10), ink, 0, 1.7);
    add(g, new THREE.CylinderGeometry(2.5, 2.5, 0.3, 6), mirror, 0, 5.4).rotation.x = Math.PI / 2;
    add(
      g,
      new THREE.TorusGeometry(2.5, 0.2, 8, 6),
      new THREE.MeshStandardMaterial({
        color: tints[i],
        roughness: 0.3,
        metalness: 0.4,
        emissive: tints[i],
        emissiveIntensity: 0.5,
      }),
      0,
      5.4,
    ).rotation.z = Math.PI / 6;
    return { c, beam: ray(group, 0.13), at: shop.fix(x, 6.1, z), tag: tag(g, 5, 0, 5.3, 1) };
  });
  const face = new THREE.Group();
  face.position.set(0, 11.2, 0);
  shop.g.add(face);
  add(face, new THREE.TorusGeometry(1.7, 0.16, 8, 48), metal);
  const beads = Array.from({ length: 15 }, (_, i) => {
    const a = Math.PI / 2 - (i / 15) * Math.PI * 2,
      m = new THREE.MeshBasicMaterial();
    add(face, new THREE.SphereGeometry(0.19, 10, 8), m, Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0.1).castShadow = false;
    return m;
  });
  pois.push({
    name: tr('Los precios del oráculo'),
    at: shop.world(0, 14.4),
    near: 15,
    walls: boards.map(b => [b.at.x, b.at.z, 2] as [number, number, number]),
    hold: 4.4,
    id: () => `precios${prices ? 1 : lost ? 2 : 0}${seen ? 1 : 0}`,
    card: () => ({
      text: prices
        ? tr(
            'Estos precios no los inventa el juego: los guardó Reflector en la red de pruebas de Stellar y cualquier contrato puede leerlos, igual que este juego.',
          )
        : lost
          ? tr('Sin conexión con Stellar. Volvemos a intentarlo en unos segundos.')
          : tr('Leyendo los precios en Stellar…'),
      extra: prices
        ? `<p class="sf-gain"><b>${prices.XLM ? tr('1 XLM = {0}', usd(prices.XLM.usd)) : ''}</b><span data-age></span></p><p class="sf-sim">${tr('Cada cinco minutos los nodos guardan un precio nuevo. Leerlo es gratis y no pide wallet.')}</p>`
        : '',
      action: prices ? tr('Pedir los precios al faro') : undefined,
    }),
    act(fx) {
      seen = true;
      flash = 4.2;
      void read(clock.value);
      ring(fx, shop.world(0, 0.6), SKY, 18);
      boards.forEach((b, i) =>
        motes.send(v.set(0, LAMP, 0).clone(), b.at, i % 2 ? ROSE : SKY, {
          n: 9,
          lift: 5,
          span: 1.3,
          gap: 0.05,
          wait: 0.2 + i * 0.35,
          size: 1.3,
          land: () => {
            tintSpark(fx, b.at, tints[i]);
          },
        }),
      );
    },
    shot: () => ({ at: shop.world(0, 2), size: 11.8, face: shop.side }),
    ready: () => seen && flash <= 0 && !!prices,
    cheer(fx) {
      boards.forEach((b, i) => burst(fx, b.at, tints[i], 16));
      ring(fx, shop.world(0, 0.6), GOLD, 18);
    },
    ask: {
      q: tr('Un mercado de préstamos necesita saber cuánto vale tu garantía. ¿Qué hace?'),
      options: [
        tr('Te lo pregunta a ti'),
        tr('Lee el precio guardado en el oráculo'),
        tr('Usa el precio del día en que se creó'),
      ],
      answer: 1,
      why: tr('Un contrato no puede mirar fuera de la red. Por eso lee el precio que el oráculo dejó guardado dentro.'),
    },
  });
  const tintSpark = (fx: Parameters<typeof burst>[0], at: THREE.Vector3, c: string) => {
    if (Math.random() < 0.4) burst(fx, at, c, 4);
  };
  function tickPrices(dt: number, near: boolean) {
    flash = Math.max(0, flash - dt);
    face.rotation.y = Math.sin(clock.value * 0.4) * 0.3;
    const s = age(),
      left = s === null ? 0 : 1 - (s % EVERY) / EVERY;
    beads.forEach((m, i) => {
      const on = i < left * 15;
      m.color.setRGB(on ? 0.6 : 0.12, on ? 1.35 : 0.16, on ? 1.7 : 0.3);
    });
    boards.forEach((b, i) => {
      b.beam.aim(
        v.set(0, LAMP + 0.4, 0),
        b.at,
        i % 2 ? ROSE : SKY,
        flash ? Math.min(1, Math.max(0, 4.2 - flash - i * 0.35) * 3) * Math.min(1, flash) * 0.8 : near ? 0.06 : 0,
      );
      const p = prices?.[b.c];
      if (near && p) b.tag.show(usd(p.usd), b.c, '#ffffff', 0.6);
    });
    if (near && s !== null) {
      const el = document.querySelector('.sf-card [data-age]'),
        text = tr('guardado hace {0}', clockText(s));
      if (el && el.textContent !== text) el.textContent = text;
    }
  }

  // ---------- 2. la votación de los nodos ----------
  const hall = site(NODE_SITE, Math.PI / 2),
    vote = { liars: 2, t: 99, last: 0, seen: false },
    TIME = 4.6,
    REAL = 0.11,
    FAKE = 9.99;
  add(hall.g, new THREE.CylinderGeometry(2.4, 3, 1.2, 6), stone, 0, 0.5);
  const gem = add(
      hall.g,
      new THREE.OctahedronGeometry(1.7),
      new THREE.MeshStandardMaterial({
        color: '#dfe9ff',
        roughness: 0.06,
        metalness: 0.2,
        emissive: SKY,
        emissiveIntensity: 0.4,
        flatShading: true,
      }),
      0,
      3.8,
    ),
    gemMat = gem.material as THREE.MeshStandardMaterial,
    gemAt = hall.fix(0, 3.8),
    gemTag = tag(hall.g, 6.6, 0, 8, 1.4);
  const nodes = Array.from({ length: NODES }, (_, i) => {
    const a = Math.PI * (1.08 + (i / (NODES - 1)) * 0.84),
      x = Math.cos(a) * 9.2,
      z = Math.sin(a) * 7.6 + 2.6,
      g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(-x, -z);
    hall.g.add(g);
    add(g, new THREE.CylinderGeometry(0.9, 1.3, 1, 6), stone, 0, 0.4);
    add(g, new THREE.CylinderGeometry(0.24, 0.34, 3.2, 8), ink, 0, 2.2);
    add(g, new THREE.CylinderGeometry(1.35, 1.35, 0.2, 6), mirror, 0, 4.6).rotation.x = Math.PI / 2;
    const lamp = new THREE.MeshBasicMaterial();
    add(g, new THREE.TorusGeometry(1.35, 0.17, 8, 6), lamp, 0, 4.6).rotation.z = Math.PI / 6;
    const at = hall.fix(x, 4.6, z);
    return { lamp, at, foot: hall.world(x, 0, z), beam: ray(group, 0.1), tag: tag(g, 3.2, 0, 7) };
  });
  /** los que mienten, repartidos para que no estén todos juntos */
  const lies = (i: number) => [1, 5, 3, 0, 6, 2, 4].indexOf(i) < vote.liars,
    sayVote = () => {
      const n = NODES - vote.liars;
      return n >= MOST
        ? tr('{0} de {1} coinciden en el precio correcto', n, NODES)
        : tr('{0} de {1} se pusieron de acuerdo para mentir', vote.liars, NODES);
    };
  pois.push({
    name: tr('La votación de los nodos'),
    at: hall.world(0, 13),
    near: 14.5,
    walls: [[NODE_SITE.x, NODE_SITE.z, 3], ...nodes.map(n => [n.foot.x, n.foot.z, 1.4] as [number, number, number])],
    hold: TIME + 0.8,
    id: () => `nodos${vote.seen ? vote.last : ''}`,
    card: () => ({
      text: !vote.seen
        ? tr(
            'Cada espejo es un nodo que calcula el precio por su cuenta. Elige cuántos dan uno falso y pídeles que firmen.',
          )
        : verdict(vote.last) === 'true'
          ? vote.last
            ? tr('Las firmas falsas no bastaron. Se guardó el precio en el que coincidió la mayoría.')
            : tr('Todos firmaron lo mismo y el precio quedó guardado. Prueba qué pasa si algunos mienten.')
          : tr(
              'Más de la mitad firmó el precio falso y ese se guardó. Por eso los nodos son de organizaciones distintas y conocidas.',
            ),
      extra: `<div class="sf-dials one"><label><span>${tr('Nodos con un precio falso')}<output data-out="liars">${tr('{0} de {1}', vote.liars, NODES)}</output></span><input type="range" data-dial="liars" min="0" max="${NODES}" value="${vote.liars}"></label></div><p class="sf-gain"><span data-out="says">${sayVote()}</span></p><p class="sf-sim">${tr('Simulación con siete nodos y precios inventados.')}</p>`,
      action: tr('Que firmen el precio'),
    }),
    dial(_, x) {
      vote.liars = x;
      return { liars: tr('{0} de {1}', x, NODES), says: sayVote() };
    },
    act(fx) {
      vote.t = 0;
      vote.last = vote.liars;
      vote.seen = true;
      ring(fx, hall.world(0, 0.6), SKY, 16);
      nodes.forEach((n, i) =>
        motes.send(n.at, gemAt, lies(i) ? BAD : GOOD, {
          n: 5,
          lift: 1.4,
          span: 0.9,
          gap: 0.09,
          wait: 0.5 + i * 0.22,
          size: 1.1,
        }),
      );
    },
    shot: () => ({ at: hall.world(0, 1.6, 1), size: 10.4, face: hall.side }),
    ready: () => vote.seen && vote.t > TIME,
    cheer(fx) {
      burst(fx, gemAt, SKY, 40);
      for (const n of nodes) burst(fx, n.at, ROSE, 6);
      ring(fx, hall.world(0, 0.6), GOLD, 16);
    },
    ask: {
      q: tr('De siete nodos, tres dan un precio falso. ¿Qué precio se guarda?'),
      options: [tr('El promedio de los siete'), tr('El falso'), tr('El que firman los otros cuatro')],
      answer: 2,
      why: tr('Hace falta más de la mitad de las firmas para el mismo precio. Cuatro de siete bastan; tres no.'),
    },
  });
  function tickNodes(t: number, dt: number, near: boolean) {
    vote.t += dt;
    const live = vote.t < TIME + 3,
      ok = verdict(vote.last) === 'true';
    nodes.forEach((n, i) => {
      const bad = lies(i),
        on = live ? Math.min(1, Math.max(0, vote.t - 0.4 - i * 0.22) * 3) : 0,
        c = bad ? BAD : GOOD;
      n.lamp.color.set(c).multiplyScalar(0.7 + on * 0.8);
      n.beam.aim(n.at, gemAt, c, on * (vote.t < TIME ? 0.8 : Math.max(0, 1 - (vote.t - TIME)) * 0.8));
      if (near)
        n.tag.show(
          `$${(bad ? FAKE : REAL).toLocaleString(LOCALE, { minimumFractionDigits: 2 })}`,
          '',
          bad ? '#ffb0a4' : '#c4ffe2',
          0.6,
        );
    });
    gem.rotation.y += dt * (live ? 2.4 : 0.6);
    gem.position.y = 3.8 + Math.sin(t * 1.5) * 0.18;
    const end = vote.seen && vote.t > 2.6;
    gemMat.emissive.set(end ? (ok ? GOOD : BAD) : SKY);
    gemMat.emissiveIntensity = 0.4 + (live && end ? 0.5 : 0);
    if (near && end && vote.t < TIME + 6)
      gemTag.show(
        `$${(ok ? REAL : FAKE).toLocaleString(LOCALE, { minimumFractionDigits: 2 })}`,
        tr('guardado en el oráculo'),
        ok ? '#c4ffe2' : '#ffb0a4',
        0.6,
      );
  }

  // ---------- 3, 4 y 5: la última hora de precios, el tablero de espejos y el precio fresco ----------
  const games = buildMirrorGames({
    group,
    floor,
    kit,
    stone,
    metal,
    ink,
    mirror,
    ray,
    lamp: new THREE.Vector3(0, LAMP + 0.4, 0),
  });
  pois.push(...games.pois);

  const close = (me: THREE.Vector3, s: { x: number; z: number }) => Math.hypot(me.x - s.x, me.z - s.z) < 45;
  return {
    group,
    pois,
    stands: kit.stands,
    wall: 8.4,
    racing: games.racing,
    power(x) {
      power = x;
    },
    solved() {
      party = 7;
    },
    tick(t, dt, me, fx) {
      clock.value = t;
      motes.tick(dt);
      kit.tick(dt);
      k += (power - k) * Math.min(1, dt * 1.8);
      turn += dt * (0.16 + k * 0.25 + (party > 0 ? 1.2 : 0));
      const lit = 0.35 + k * 0.65 + (party > 0 ? 0.4 : 0);
      bulb.color.setRGB(1.1 * lit + 0.2, 1.4 * lit + 0.2, 1.75 * lit + 0.2);
      core.rotation.set(t * 0.3, t * 0.5, 0);
      shine.uniforms.uK.value = lit;
      sweep.rotation.y = turn;
      halos[0].rotation.y = -turn * 0.7;
      halos[1].rotation.y = turn * 0.5;
      halos[1].rotation.x = Math.sin(t * 0.3) * 0.12;
      bands.forEach((m, i) => {
        m.emissiveIntensity = Math.max(0, Math.min(1, k * 4 - i)) * 0.9;
      });
      // al pasar el haz, cada espejito devuelve un destello
      for (const { m, a } of small) {
        const d = Math.abs(Math.sin(a + turn));
        m.emissiveIntensity = 0.2 + Math.max(0, 1 - d * 5) * 2.2 * lit;
      }
      if (!asking && t - asked > AGAIN && close(me, PRICE_SITE)) void read(t);
      tickPrices(dt, close(me, PRICE_SITE));
      tickNodes(t, dt, close(me, NODE_SITE));
      games.tick(t, dt, me, fx);
      if (party > 0) {
        const was = Math.floor(party * 3);
        party -= dt;
        if (Math.floor(party * 3) !== was) burst(fx, new THREE.Vector3(0, LAMP + 1, 0), [SKY, ROSE, GOLD][was % 3], 16);
      }
    },
  };
}

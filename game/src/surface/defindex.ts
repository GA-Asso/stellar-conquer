// Lo propio del mundo de DeFindex: una bóveda de engranes en la colina, la bóveda real de XLM en testnet y el tablero de estrategias.
// Que rescatar devuelve los fondos a la bóveda y pausa la estrategia sale del contrato publicado (paltalabs/defindex, vault/interface.rs).
import * as THREE from 'three';
import { LOCALE, tr } from '../i18n';
import type { VaultState } from '../chain/vault';
import { loadWallet } from '../chain/session';
import type { BlendCoin } from '../world/blendCoins';
import { buildCoins, TINT } from './coins';
import type { Extra, ExtraContext, Poi } from './extras';
import { dice } from './ground';
import { buildKit, ease, gear } from './kit';
import { buildStream } from './stream';
import { buildVaultGames } from './vault-games';

const TEAL = '#12806f',
  LIME = '#b9f25a',
  CORAL = '#ff7a59',
  MINT = '#7ff0d2',
  WHITE = '#ffffff',
  AGAIN = 20;
export const BANK_SITE = { x: -40, z: 60 },
  PLAN_SITE = { x: 40, z: 60 };
const num = (x: number, d = 2) => x.toLocaleString(LOCALE, { maximumFractionDigits: d }),
  percent = (x: number) => tr('{0} %', num(x, 0));

export function buildDefindex({ floor, surface }: ExtraContext): Extra {
  const group = new THREE.Group(),
    pois: Poi[] = [],
    clock = { value: 0 };
  const stone = new THREE.MeshStandardMaterial({ color: '#5f8478', roughness: 0.8, flatShading: true }),
    metal = new THREE.MeshStandardMaterial({ color: '#f7e6b8', roughness: 0.25, metalness: 0.75 });
  const teal = new THREE.MeshStandardMaterial({
      color: TEAL,
      roughness: 0.3,
      metalness: 0.45,
      emissive: '#0a4a42',
      emissiveIntensity: 0.5,
    }),
    lime = new THREE.MeshStandardMaterial({
      color: LIME,
      roughness: 0.35,
      metalness: 0.3,
      emissive: '#5f8f20',
      emissiveIntensity: 0.35,
    });
  const kit = buildKit(group, floor, clock, stone, metal),
    { add, site, tag, tank, ring, burst } = kit;
  const { metal: metalOf, cash, tick: tickCash } = buildCoins<BlendCoin>(group, ['XLM']);
  // las participaciones: fichas hexagonales, para no confundirlas con dinero
  const slips = buildStream(new THREE.CylinderGeometry(0.72, 0.72, 0.18, 6), 24, true, lime);
  group.add(slips.mesh);
  const pilot = new THREE.Vector3(),
    hands = () => pilot.clone().setY(pilot.y + 2);

  // ---------- el centro: la puerta de la gran bóveda, que se abre torre a torre ----------
  const base = floor(0, 0) + 1.6,
    MID = base + 9.4;
  let power = 0,
    k = 0,
    party = 0,
    turn = 0;
  add(group, new THREE.CylinderGeometry(7.2, 8.2, 1.2, 10), stone, 0, base + 0.5);
  for (const s of [-1, 1]) add(group, new THREE.BoxGeometry(1.4, 6, 3.4), teal, s * 5.4, base + 3.4);
  const shell = add(
    group,
    new THREE.CylinderGeometry(7.2, 7.2, 3.6, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: '#0f5f55', roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide }),
    0,
    MID,
    -0.6,
  );
  shell.rotation.x = Math.PI / 2;
  const back = add(
      group,
      new THREE.CircleGeometry(7.1, 48),
      new THREE.MeshStandardMaterial({ color: '#0a3f3a', emissive: '#ffcf5a', emissiveIntensity: 0.1 }),
      0,
      MID,
      -2.2,
    ),
    glow = back.material as THREE.MeshStandardMaterial;
  add(group, new THREE.TorusGeometry(7.2, 0.45, 14, 64), metal, 0, MID, 1.2);
  const crown = add(group, gear(9.3, 26, 1, 0.8), lime, 0, MID, -0.5),
    inner = [
      [-3.2, 1.7, 3.1, 14],
      [2.9, 2.6, 2.6, 12],
      [0.7, -3.1, 3.3, 15],
    ].map(([x, y, r, n], i) => ({
      m: add(group, gear(r, n, 0.7), i % 2 ? metal : lime, x, MID + y, -1.2 + i * 0.12),
      r,
      way: i % 2 ? -1 : 1,
    }));
  // el ahorro que se ve detrás cuando la puerta se abre
  for (let i = 0; i < 22; i++) {
    const row = i < 9 ? 0 : i < 16 ? 1 : 2,
      n = [9, 7, 6][row],
      j = i - [0, 9, 16][row],
      c = add(
        group,
        new THREE.CylinderGeometry(0.78, 0.78, 0.22, 24),
        metalOf.XLM,
        (j - (n - 1) / 2) * 1.12,
        MID - 5.6 + row * 0.6 + Math.abs(j - (n - 1) / 2) * 0.16,
        0.2 - row * 0.3,
      );
    c.rotation.set(1.2, i, 0.2);
  }
  const hinge = new THREE.Group();
  hinge.position.set(-6.9, MID, 1.5);
  group.add(hinge);
  const door = new THREE.Group();
  door.position.x = 6.9;
  hinge.add(door);
  add(door, new THREE.CylinderGeometry(6.6, 6.9, 1.1, 48), teal).rotation.x = Math.PI / 2;
  add(door, new THREE.TorusGeometry(5.4, 0.2, 10, 56), metal, 0, 0, 0.6);
  const bolts = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2,
      m = add(door, new THREE.CylinderGeometry(0.42, 0.42, 1.9, 14), metal, Math.cos(a) * 6.4, Math.sin(a) * 6.4, 0.2);
    m.rotation.z = a - Math.PI / 2;
    return { m, a };
  });
  const lights = Array.from({ length: 4 }, (_, i) => {
    const a = Math.PI * (0.25 + i / 2),
      m = new THREE.MeshBasicMaterial();
    add(door, new THREE.SphereGeometry(0.42, 14, 10), m, Math.cos(a) * 4.2, Math.sin(a) * 4.2, 0.7).castShadow = false;
    return m;
  });
  const wheel = new THREE.Group();
  wheel.position.z = 1.3;
  door.add(wheel);
  add(wheel, new THREE.TorusGeometry(2.3, 0.28, 12, 48), metal);
  for (let i = 0; i < 3; i++)
    add(wheel, new THREE.CylinderGeometry(0.2, 0.2, 5.6, 10), metal).rotation.z = (i / 3) * Math.PI;
  add(wheel, new THREE.SphereGeometry(0.7, 20, 14), lime);

  // ---------- engranes medio enterrados que giran: marcan hacia dónde hay algo ----------
  const r = dice(52),
    geos = [gear(2.6, 14, 0.7), gear(1.8, 11, 0.6), gear(3.4, 17, 0.8)],
    cogs = [
      [-13, 30],
      [-24, 41],
      [-22, 58],
      [14, 31],
      [25, 42],
      [22, 59],
      [-9, 66],
      [9, 64],
      [-56, 46],
      [56, 47],
      [-20, -24],
      [22, -22],
    ].map(([x, z], i) => {
      const m = add(group, geos[i % 3], [lime, teal, metal][i % 3], x, surface(x, z) + 0.5, z);
      m.rotation.y = r() * 3;
      return m;
    });

  // ---------- 1. la bóveda de verdad ----------
  const bank = site(BANK_SITE, Math.PI / 2);
  let own: VaultState | null = null,
    asked = -1e3,
    asking = false,
    hold = 0;
  const read = async (now: number) => {
    asked = now;
    asking = true;
    try {
      const w = loadWallet();
      own = await (await import('../chain/vault')).readVault(w?.funded ? w.id : null);
    } catch {
      asked = now - AGAIN + 6; /* sin red: se intenta otra vez en unos segundos */
    }
    asking = false;
  };
  const all = tank(TINT.XLM, -3.6, bank.g, 9.4, 3.4),
    yours = tank(MINT, 6, bank.g, 6, 2);
  all.set(0.7);
  yours.set(0.05);
  const cogA = add(bank.g, gear(2.5, 14, 0.6), lime, 1.6, 2.7, 1.4),
    cogB = add(bank.g, gear(1.7, 10, 0.6), metal, 3.6, 5.2, 1.4),
    allTag = tag(bank.g, 6, -3.6, 12.6),
    myTag = tag(bank.g, 5.6, 6, 9);
  const lid = add(bank.g, new THREE.CylinderGeometry(3.7, 3.7, 0.5, 40), teal, -3.6, 10.6);
  const mouths = () => [all.mouth(), yours.mouth()];
  pois.push({
    name: tr('La bóveda de XLM'),
    at: bank.world(0, 14),
    near: 15,
    walls: [
      [BANK_SITE.x - 3.6, BANK_SITE.z, 4.4],
      [BANK_SITE.x + 6, BANK_SITE.z, 2.9],
      [BANK_SITE.x + 2, BANK_SITE.z, 2.4],
    ],
    lends: 'vault',
    id: () => `boveda${own?.shares ? 1 : 0}`,
    card: () => ({
      text: own?.shares
        ? tr(
            'Tu depósito está en la bóveda de DeFindex. El tanque verde es tu parte: lo dicen tus participaciones, anotadas en Stellar.',
          )
        : tr(
            'Esta bóveda es real y vive en la red de pruebas de Stellar. Deposita XLM y te dará participaciones, que dicen qué parte es tuya.',
          ),
    }),
    offer: () => (own?.shares ? tr('Depositar más o retirar') : tr('Abrir la bóveda')),
    shot: () => ({ at: bank.world(0.6, 2.6), size: 8.6, face: bank.side }),
    stage(kind) {
      hold = 9;
      yours.set(kind === 'take' ? 0.6 : 0.06);
      lid.position.x = 2.6;
    },
    cheer(fx, m) {
      const [big, small] = mouths(),
        out = m?.kind === 'take';
      hold = 9;
      asked = -1e3;
      if (out) {
        slips.send(hands(), big, WHITE, { n: 10, lift: 6, span: 1.3, gap: 0.1 });
        cash.XLM.send(big, hands(), WHITE, { n: 18, lift: 5.5, span: 1.4, gap: 0.09, wait: 1.5, size: 1.15 });
        yours.fill = 0.05;
      } else {
        cash.XLM.send(hands(), big, WHITE, { n: 18, lift: 7, span: 1.4, gap: 0.09, size: 1.15 });
        slips.send(big, small, WHITE, { n: 10, lift: 4, span: 1.1, gap: 0.1, wait: 1.7 });
        yours.fill = 0.6;
      }
      if (m) allTag.show(`${out ? '−' : '+'}${num(m.r.amount)} XLM`, '', '#ffe08a', 7);
      myTag.show(out ? tr('Entregadas') : tr('Tuyas'), tr('participaciones'), '#d8ff9a', 7);
      ring(fx, bank.world(0, 0.6), LIME, 16);
      burst(fx, big, TINT.XLM, 18);
    },
  });
  function tickBank(dt: number, near: boolean) {
    hold -= dt;
    const spin = dt * (hold > 0 ? 2.6 : 0.4);
    cogA.rotation.z += spin;
    cogB.rotation.z -= spin * 1.4;
    lid.position.x += ((hold > 0 ? 2.6 : -3.6) - lid.position.x) * Math.min(1, dt * 2.5);
    lid.position.y = 10.6 + (hold > 0 ? 0.35 : 0);
    if (hold > 0 || !own) return;
    // la bóveda es mil veces más grande que un depósito: la raíz deja ver los dos
    yours.fill = own.mine > 0.01 ? Math.min(0.95, 0.12 + Math.sqrt(own.mine / 1000) * 0.8) : 0.04;
    if (!near) return;
    allTag.show(`${num(own.total, 0)} XLM`, tr('en la bóveda, en vivo'), '#ffe08a', 0.6);
    if (own.mine > 0.01) myTag.show(`${num(own.mine)} XLM`, tr('tu parte'), '#b8ffe8', 0.6);
  }

  // ---------- 2. el tablero de estrategias ----------
  const plan = site(PLAN_SITE, Math.PI / 2),
    names = [tr('Estrategia A'), tr('Estrategia B'), tr('Estrategia C')],
    tones = ['#ffb03a', '#4fd6a8', '#5aa8ff'],
    HIGH = 6.6,
    FILM = 4.8;
  const board = { state: 0, share: 60, t: 99, seen: false },
    loft = new THREE.Group();
  loft.position.set(0, 10.4, -1.2);
  plan.g.add(loft);
  const chest = tank(TINT.XLM, 0, loft, 3.8, 2.7, 0.7);
  chest.set(0.95);
  // la bóveda va en alto, sobre dos postes, con un tubo hacia cada estrategia
  for (const s of [-1, 1]) add(plan.g, new THREE.CylinderGeometry(0.28, 0.4, 10.4, 10), metal, s * 3.1, 5.2, -1.8);
  for (const x of [-6.4, 0, 6.4])
    add(
      plan.g,
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(x * 0.3, 10.7, -0.9),
          new THREE.Vector3(x * 0.8, 10.6, -0.2),
          new THREE.Vector3(x, 9.8, x ? 0.4 : 1.6),
          new THREE.Vector3(x, 8, x ? 0.4 : 1.6),
        ]),
        24,
        0.26,
        10,
      ),
      teal,
    );
  const cells = tones.map((c, i) => {
    const x = (i - 1) * 6.4,
      z = i === 1 ? 1.6 : 0.4,
      holder = new THREE.Group();
    holder.position.z = z;
    plan.g.add(holder);
    const it = tank(c, x, holder, HIGH, 1.9);
    it.set(0.04);
    const m = add(holder, gear(1.25, 10, 0.4), i === 1 ? metal : lime, x, 1.2, 2.5),
      lamp = new THREE.MeshBasicMaterial();
    add(holder, new THREE.SphereGeometry(0.36, 14, 10), lamp, x, HIGH + 1.5, 1.7).castShadow = false;
    return { x, it, m, lamp, tag: tag(holder, 4.8, x, 4.4, 3) };
  });
  const parts = () => [board.share, (100 - board.share) / 2, (100 - board.share) / 2],
    out = () => plan.world(0, 10.6, -0.4);
  pois.push({
    name: tr('El tablero de estrategias'),
    at: plan.world(0, 17.4),
    near: 15,
    walls: [
      [PLAN_SITE.x, PLAN_SITE.z + 0.8, 3],
      ...cells.map(c => {
        const at = plan.world(c.x, 0, 0.6);
        return [at.x, at.z, 2.8] as [number, number, number];
      }),
    ],
    hold: FILM + 0.8,
    id: () => `plan${board.state}`,
    card: () => ({
      text: [
        tr(
          'La bóveda no deja todo en un sitio: lo reparte entre estrategias. Decide cuánto va a la A y el resto se divide entre las otras dos.',
        ),
        tr('El dinero ya trabaja en tres sitios. ¿Y si uno tiene un problema? Ponlo a prueba.'),
        tr(
          'La estrategia A se detuvo con el {0} del dinero dentro. El encargado de emergencias puede rescatarlo.',
          percent(board.share),
        ),
        tr('Los fondos rescatados volvieron a la bóveda y la A quedó en pausa. Las otras dos nunca se detuvieron.'),
      ][board.state],
      extra: `${board.state ? '' : `<div class="sf-dials one"><label><span>${tr('Para la estrategia A')}<output data-out="a">${percent(board.share)}</output></span><input type="range" data-dial="a" min="20" max="80" step="10" value="${board.share}"></label></div><p class="sf-gain"><span data-out="rest">${tr('{0} para la B y {0} para la C', percent((100 - board.share) / 2))}</span></p>`}<p class="sf-sim">${tr('Simulación de cómo funciona una bóveda de DeFindex. Aquí no se mueve dinero.')}</p>`,
      action: [
        tr('Repartir el dinero'),
        tr('Detener la estrategia A'),
        tr('Rescatar los fondos'),
        tr('Volver a empezar'),
      ][board.state],
    }),
    dial(_, x) {
      board.share = x;
      return { a: percent(x), rest: tr('{0} para la B y {0} para la C', percent((100 - x) / 2)) };
    },
    act(fx) {
      board.state = (board.state + 1) % 4;
      board.t = 0;
      const share = parts(),
        top = plan.world(0, 15, -1.2);
      if (board.state === 1) {
        chest.fill = 0.06;
        cells.forEach((c, i) => {
          if (share[i])
            cash.XLM.send(out(), c.it.mouth(), WHITE, {
              n: 2 + Math.round(share[i] / 12),
              lift: 2,
              span: 1,
              gap: 0.14,
              wait: 0.6,
            });
        });
        ring(fx, plan.world(0, 0.6), LIME, 16);
      }
      if (board.state === 2) {
        burst(fx, cells[0].it.mouth(), CORAL, 40);
        ring(fx, plan.world(-6.4, 0.6), CORAL, 10);
      }
      if (board.state === 3) {
        board.seen = true;
        if (share[0])
          cash.XLM.send(cells[0].it.mouth(), top, WHITE, {
            n: 3 + Math.round(share[0] / 9),
            lift: 3,
            span: 1.3,
            gap: 0.12,
            wait: 0.5,
            size: 1.1,
          });
        ring(fx, plan.world(0, 0.6), MINT, 16);
      }
      if (!board.state) chest.fill = 0.95;
    },
    shot: () => ({ at: plan.world(0, 3.6), size: 10.4, face: plan.side }),
    ready: () => board.seen && board.state === 3 && board.t > FILM,
    cheer(fx) {
      cells.forEach((c, i) => burst(fx, c.it.mouth(), tones[i], 14));
      ring(fx, plan.world(0, 0.6), LIME, 16);
    },
    ask: {
      q: tr('Después de un rescate, ¿dónde queda el dinero?'),
      options: [tr('En otra estrategia'), tr('En la bóveda, sin invertir'), tr('En la wallet del encargado')],
      answer: 1,
      why: tr(
        'Rescatar lo devuelve a la bóveda y pausa la estrategia. Si la estrategia ya había perdido dinero, esa pérdida no se recupera.',
      ),
    },
  });
  function tickPlan(t: number, dt: number, near: boolean) {
    board.t += dt;
    const share = parts(),
      late = board.t > 1.5;
    cells.forEach((c, i) => {
      const gone = i === 0 && board.state === 3,
        stuck = i === 0 && board.state >= 2,
        has = board.state > 0 && !(gone && late) && !(board.state === 1 && !late);
      c.it.fill = has ? 0.05 + (share[i] / 100) * 0.9 : 0.04;
      if (board.state && !stuck) c.m.rotation.z += dt * (i % 2 ? -1.8 : 1.8);
      if (stuck && !gone) c.lamp.color.setRGB(1.7 * (0.5 + 0.5 * Math.sin(t * 7)), 0.25, 0.15);
      else
        c.lamp.color.setRGB(
          ...((gone ? [0.5, 0.5, 0.55] : board.state ? [0.6, 1.6, 0.6] : [0.25, 0.3, 0.3]) as [number, number, number]),
        );
      if (near)
        c.tag.show(
          gone && late ? tr('En pausa') : stuck ? tr('Detenida') : percent(share[i]),
          names[i],
          stuck ? '#ffb09a' : ['#ffd790', '#b0ffe0', '#b8dcff'][i],
          0.6,
        );
    });
    if (board.state === 3 && late) chest.fill = 0.06 + (share[0] / 100) * 0.88;
  }

  // ---------- 3, 4 y 5: los dos ahorradores, los cuatro puestos y la alarma ----------
  const games = buildVaultGames({
    group,
    floor,
    kit,
    stone,
    metal,
    teal,
    lime,
    coin: metalOf.XLM,
    cash: cash.XLM,
    slips,
  });
  pois.push(...games.pois);

  const close = (me: THREE.Vector3, s: { x: number; z: number }) => Math.hypot(me.x - s.x, me.z - s.z) < 45;
  return {
    group,
    pois,
    props: cogs,
    stands: kit.stands,
    wall: 9.4,
    racing: games.racing,
    power(x) {
      power = x;
    },
    solved() {
      party = 7;
    },
    tick(t, dt, me, fx) {
      clock.value = t;
      pilot.copy(me);
      tickCash(dt);
      slips.tick(dt);
      kit.tick(dt);
      k += (power - k) * Math.min(1, dt * 1.6);
      turn += dt * (0.12 + k * 0.4 + (party > 0 ? 1 : 0));
      crown.rotation.z = turn * 0.5;
      for (const { m, r, way } of inner) m.rotation.z = (turn * way * 5) / r;
      wheel.rotation.z = -k * Math.PI * 3;
      hinge.rotation.y = -ease(k) * 1.9;
      glow.emissiveIntensity = 0.1 + k * 0.8;
      for (const { m, a } of bolts) {
        const d = 6.4 - Math.min(1, k * 3) * 0.9;
        m.position.set(Math.cos(a) * d, Math.sin(a) * d, 0.2);
      }
      lights.forEach((m, i) => {
        const on = Math.max(0, Math.min(1, k * 4 - i));
        m.color.setRGB(0.15 + on * 1, 0.2 + on * 1.4, 0.15 + on * 0.4);
      });
      cogs.forEach((m, i) => {
        m.rotation.z = turn * (i % 2 ? -1.6 : 1.6);
      });
      if (!asking && t - asked > AGAIN && close(me, BANK_SITE)) void read(t);
      tickBank(dt, close(me, BANK_SITE));
      tickPlan(t, dt, close(me, PLAN_SITE));
      games.tick(t, dt, me, fx);
      if (party > 0) {
        const was = Math.floor(party * 3);
        party -= dt;
        if (Math.floor(party * 3) !== was) {
          const a = Math.random() * Math.PI;
          cash.XLM.send(
            new THREE.Vector3(0, MID - 3, 1),
            new THREE.Vector3(Math.cos(a) * 20, base, 4 + Math.sin(a) * 18),
            WHITE,
            { n: 5, lift: 9, span: 1.9, gap: 0.08, size: 1.4 },
          );
          burst(fx, new THREE.Vector3(0, MID, 2), [LIME, MINT, CORAL][was % 3], 10);
        }
      }
    },
  };
}

// Lo propio del mundo de Soroswap: un cruce de caminos de luz por donde viajan las monedas. En el centro giran dos flechas
// gigantes y hay cuatro sitios: el portal de cambio real, el pool que se inclina, la mesa de rutas y el tren de todo o nada.
// Los precios se leen de los mercados de Soroswap en testnet. Las formas son nuestras; su logo solo aparece, sin tocar, en el letrero de la entrada (`sign.ts`).
import * as THREE from 'three';
import { LOCALE, tr } from '../i18n';
import type { Effects } from '../conquest/fx';
import type { RoadCoin } from '../chain/trade';
import { hopOut, routes, type Pool, type Route } from '../world/economy';
import { buildCoins, face, TINT } from './coins';
import type { Extra, ExtraContext, Poi } from './extras';
import { dice, PAD, type Spot } from './ground';
import { buildKit, ease, flat, glows } from './kit';
import { buildStream } from './stream';

const VIOLET = '#8a5cf0',
  LILAC = '#cdb4ff',
  PINK = '#f07ae0',
  GOLD = '#ffd35a',
  RED = '#ff4d6d',
  WHITE = '#ffffff';
export const PORTAL_SITE = { x: -34, z: 62 },
  POOL_SITE = { x: 36, z: 64 },
  ROUTE_SITE = { x: 44, z: -26 },
  TRAIN_SITE = { x: -52, z: -14 };
const COINS: RoadCoin[] = ['XLM', 'USDC', 'CETES', 'TESOURO', 'STAR'],
  AGAIN = 60;
const amount = (x: number, c: RoadCoin) =>
  `${x.toLocaleString(LOCALE, { maximumFractionDigits: x >= 100 ? 0 : x >= 1 ? 2 : 5 })} ${c}`;
const percent = (x: number, d = 0) => tr('{0} %', x.toLocaleString(LOCALE, { maximumFractionDigits: d }));

/** un cambio del `share` de la reserva: lo que se da, lo que llega y cuánto peor sale que al precio de partida */
export function tip(p: Pool<RoadCoin>, from: RoadCoin, share: number) {
  const [rin, rout] = p.a === from ? [p.ra, p.rb] : [p.rb, p.ra],
    give = rin * share,
    get = hopOut(p, from, give);
  return {
    give,
    get,
    price: rout / rin,
    worse: give > 0 ? Math.max(0, 1 - get / give / (rout / rin)) : 0,
    left: rout ? 1 - get / rout : 1,
  };
}

export function buildSoroswap({ floor, surface, accent }: ExtraContext): Extra {
  const group = new THREE.Group(),
    pois: Poi[] = [],
    p = new THREE.Vector3(),
    v = new THREE.Vector3(),
    tint = new THREE.Color(),
    r = dice(271);
  const stone = new THREE.MeshStandardMaterial({ color: '#4b3d86', roughness: 0.85, flatShading: true }),
    metal = new THREE.MeshStandardMaterial({ color: '#d9d0f2', roughness: 0.3, metalness: 0.7 });
  const clock = { value: 0 },
    kit = buildKit(group, floor, clock, stone, metal),
    { add, site, tag, tank, ring, burst } = kit;
  const violet = new THREE.MeshStandardMaterial({
      color: VIOLET,
      roughness: 0.25,
      metalness: 0.35,
      emissive: VIOLET,
      emissiveIntensity: 0.45,
    }),
    lilac = new THREE.MeshStandardMaterial({
      color: LILAC,
      roughness: 0.25,
      metalness: 0.35,
      emissive: LILAC,
      emissiveIntensity: 0.3,
    });
  const { metal: metalOf, cash, tick: tickCash } = buildCoins<RoadCoin>(group, COINS),
    drip = buildStream(new THREE.SphereGeometry(0.26, 10, 8), 90, false);
  group.add(drip.mesh);
  const pilot = new THREE.Vector3(),
    hands = () => pilot.clone().setY(pilot.y + 2);
  /** dos flechas que se persiguen en círculo */
  const arrows = (radius: number, thick: number, mats: [THREE.Material, THREE.Material]) => {
    const g = new THREE.Group(),
      arc = 2.35;
    mats.forEach((mat, i) => {
      const a = new THREE.Group();
      a.rotation.z = i * Math.PI;
      add(a, new THREE.TorusGeometry(radius, thick, 16, 60, arc), mat);
      add(a, new THREE.SphereGeometry(thick, 16, 12), mat, radius);
      const tipAt = arc + (thick * 1.5) / radius,
        head = add(
          a,
          new THREE.ConeGeometry(thick * 2.3, thick * 3.8, 24),
          mat,
          Math.cos(tipAt) * radius,
          Math.sin(tipAt) * radius,
        );
      head.rotation.z = tipAt;
      g.add(a);
    });
    return g;
  };

  // ---------- mercados de verdad ----------
  let pools: Pool<RoadCoin>[] | null = null,
    asked = -1e3,
    asking = false;
  const read = async (now: number) => {
    asked = now;
    asking = true;
    try {
      pools = (await (await import('../chain/trade')).readRoads()).pools;
    } catch {
      asked = now - AGAIN + 10; /* sin red: se intenta otra vez en unos segundos */
    }
    asking = false;
  };
  const main = () => pools?.find(x => x.a === 'USDC' && x.b === 'XLM') ?? null;
  const reading = () => tr('Leyendo los mercados en Stellar…');

  // ---------- el centro: las dos flechas y la moneda que cambia de cara ----------
  const base = floor(0, 0) + 1.6,
    heart = new THREE.Group();
  heart.position.set(0, base + 11.6, 0);
  group.add(heart);
  const loop = arrows(8.4, 0.85, [violet, lilac]);
  heart.add(loop);
  const big = new THREE.Group();
  heart.add(big);
  add(big, new THREE.CylinderGeometry(4.1, 4.1, 0.8, 64), [
    metalOf.XLM[0],
    metalOf.XLM[1],
    metalOf.USDC[1],
  ]).rotation.x = Math.PI / 2;
  add(group, new THREE.CylinderGeometry(2.6, 4, 1.5, 8), stone, 0, base + 0.7);
  add(group, new THREE.CylinderGeometry(1.1, 2.1, 1.1, 8), violet, 0, base + 1.9);
  // un cuarto de aro por torre encendida
  const quarters = Array.from({ length: 4 }, (_, i) => {
    const m = add(
      group,
      new THREE.TorusGeometry(6.4, 0.16, 8, 30, Math.PI / 2 - 0.12),
      glows('#5a4a94', 1),
      0,
      base + 0.25,
    );
    m.rotation.set(-Math.PI / 2, 0, (i * Math.PI) / 2 + 0.06);
    m.castShadow = false;
    return m;
  });
  const shards = Array.from({ length: 12 }, (_, i) => ({
    m: add(group, new THREE.OctahedronGeometry(0.4 + r() * 0.5), i % 3 ? violet : lilac),
    a: (i / 12) * Math.PI * 2,
    d: 12 + r() * 4,
    h: base + 7 + r() * 11,
  }));
  let power = 0,
    party = 0;

  // ---------- caminos de luz entre el centro, la pista y los sitios ----------
  const road = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    uniforms: {
      uT: clock,
      uK: { value: 0 },
      uA: { value: new THREE.Color(VIOLET) },
      uB: { value: new THREE.Color(LILAC) },
    },
    vertexShader: flat.vertexShader,
    // galones que avanzan, bordes encendidos y puntas que se deshacen
    fragmentShader: `varying vec2 vU; uniform float uT, uK; uniform vec3 uA, uB; void main() { float x = abs(vU.x * 2.0 - 1.0), f = fract(vU.y / 5.0 + x * 0.22 - uT * 0.45), chevron = smoothstep(0.0, 0.08, f) * smoothstep(0.42, 0.3, f) * smoothstep(0.8, 0.66, x), edge = smoothstep(0.84, 0.92, x) * smoothstep(1.0, 0.97, x);
      gl_FragColor = vec4(mix(uA, uB, chevron) * (0.9 + chevron * 0.7 + edge * 1.1 + uK * 0.4), 0.3 + chevron * 0.5 + edge * 0.6); }`,
  });
  const paths: THREE.Vector3[][] = [];
  /** una cinta pegada al suelo entre dos sitios; guarda los puntos por donde pasa, a la altura de la mano */
  const pave = (a: Spot, b: Spot, from: number, to: number, bend: number) => {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      d = Math.hypot(dx, dz),
      curve = new THREE.QuadraticBezierCurve3(
        v.set(a.x + (dx / d) * from, 0, a.z + (dz / d) * from).clone(),
        v.set((a.x + b.x) / 2 - (dz / d) * bend, 0, (a.z + b.z) / 2 + (dx / d) * bend).clone(),
        v.set(b.x - (dx / d) * to, 0, b.z - (dz / d) * to).clone(),
      );
    const long = curve.getLength(),
      n = Math.ceil(long / 1.1),
      pos: number[] = [],
      uv: number[] = [],
      index: number[] = [],
      line: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const at = curve.getPointAt(i / n),
        t = curve.getTangentAt(i / n);
      for (let j = 0; j <= 4; j++) {
        const s = (j / 4 - 0.5) * 3.4,
          x = at.x - t.z * s,
          z = at.z + t.x * s;
        pos.push(x, surface(x, z) + 0.16, z);
        uv.push(j / 4, (i / n) * long);
        if (i < n && j < 4) {
          const q = i * 5 + j;
          index.push(q, q + 5, q + 1, q + 1, q + 5, q + 6);
        }
      }
      line.push(at.setY(surface(at.x, at.z) + 1.5).clone());
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    const m = new THREE.Mesh(geo, road);
    m.renderOrder = 1;
    group.add(m);
    paths.push(line);
  };
  pave(PAD, { x: 0, z: 0 }, 12, 14.5, 0);
  for (const [to, stop, bend] of [
    [PORTAL_SITE, 8, 7],
    [POOL_SITE, 8, -7],
    [ROUTE_SITE, 12, 6],
    [TRAIN_SITE, 9, -6],
  ] as const)
    pave({ x: 0, z: 0 }, to, 14.5, stop, bend);
  // monedas que van y vienen por ellos: una sola malla
  const WALKERS = 5,
    small = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.14, 20).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.12 }),
      paths.length * WALKERS,
    );
  small.frustumCulled = false;
  group.add(small);
  for (let i = 0; i < small.count; i++) small.setColorAt(i, tint.set(TINT[COINS[i % COINS.length]]));
  const spot = new THREE.Matrix4(),
    spin = new THREE.Quaternion(),
    UP = new THREE.Vector3(0, 1, 0),
    one = new THREE.Vector3(1, 1, 1);
  const traffic = (t: number) => {
    paths.forEach((line, i) => {
      for (let j = 0; j < WALKERS; j++) {
        const back = (i + j) % 2,
          k = ((t * 3.4) / line.length + j / WALKERS) % 1,
          at = (back ? 1 - k : k) * (line.length - 1),
          n = Math.min(line.length - 2, Math.floor(at)),
          size = Math.min(1, k * 9, (1 - k) * 9);
        p.lerpVectors(line[n], line[n + 1], at - n);
        p.y += Math.sin(t * 2 + j * 2) * 0.18;
        small.setMatrixAt(
          i * WALKERS + j,
          spot.compose(p, spin.setFromAxisAngle(UP, t * 1.6 + j), v.copy(one).multiplyScalar(size)),
        );
      }
    });
    small.instanceMatrix.needsUpdate = true;
  };

  // ---------- 1. el portal: aquí se cambia de verdad ----------
  const gate = site(PORTAL_SITE, Math.PI / 2),
    HUB = 7.6;
  add(gate.g, new THREE.CylinderGeometry(6.4, 7.2, 0.9, 8), stone, 0, 0.1);
  add(gate.g, new THREE.CylinderGeometry(3.4, 4.2, 1, 8), stone, 0, 0.9);
  const spinner = arrows(5.9, 0.5, [violet, lilac]);
  spinner.position.y = HUB;
  gate.g.add(spinner);
  const veil = new THREE.Mesh(
    new THREE.CircleGeometry(5.3, 64),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uT: clock, uHot: { value: 0 } },
      vertexShader: flat.vertexShader,
      fragmentShader: `varying vec2 vU; uniform float uT, uHot; void main() { vec2 q = vU * 2.0 - 1.0; float r = length(q), a = atan(q.y, q.x), s = sin(a * 2.0 + 8.0 * sqrt(r) - uT * 2.4) * 0.5 + 0.5, f = sin(a * 5.0 - 13.0 * sqrt(r) + uT * 3.3) * 0.5 + 0.5;
      vec3 c = mix(vec3(0.1, 0.03, 0.3), vec3(0.5, 0.27, 0.98), s * s * r) + vec3(0.95, 0.4, 0.85) * f * f * (1.0 - r) * 0.55; c += vec3(1.0, 0.9, 1.0) * uHot * smoothstep(0.9, 0.0, r) * 1.2; gl_FragColor = vec4(c, 0.92 * smoothstep(1.0, 0.9, r)); }`,
    }),
  );
  veil.position.y = HUB;
  gate.g.add(veil);
  const pile = new THREE.CylinderGeometry(0.95, 0.95, 0.26, 28);
  /** los dos montones: a la izquierda lo que se entrega y a la derecha lo que se recibe */
  const stacks = (
    [
      ['XLM', -1],
      ['USDC', 1],
    ] as [RoadCoin, number][]
  ).map(([c, s]) => {
    const discs: THREE.Mesh[] = [];
    add(gate.g, new THREE.CylinderGeometry(2, 2.3, 1.3, 8), stone, s * 8.4, 0.5, 1);
    for (let i = 0; i < 13; i++) {
      const col = i < 6 ? 0 : i < 10 ? 1 : 2,
        h = i < 6 ? i : i < 10 ? i - 6 : i - 10,
        d = add(
          gate.g,
          pile,
          metalOf[c],
          s * 8.4 + [0, 0.95, -0.95][col] + (r() - 0.5) * 0.12,
          1.3 + h * 0.28,
          1 + [-0.5, 0.65, 0.65][col] + (r() - 0.5) * 0.12,
        );
      d.rotation.y = r() * 6;
      discs.push(d);
    }
    return {
      c,
      top: gate.fix(s * 8.4, 3.4, 1),
      wear(to: RoadCoin) {
        this.c = to;
        for (const d of discs) d.material = metalOf[to];
      },
    };
  });
  const gotTag = tag(gate.g, 8, 0, 15.6, 1),
    eye = gate.fix(0, HUB, 0.4);
  let calm = 0,
    hot = 0;
  pois.push({
    name: tr('El portal de cambio'),
    at: gate.world(0, 14.6),
    near: 13,
    walls: [
      [PORTAL_SITE.x, PORTAL_SITE.z, 5.6],
      [PORTAL_SITE.x - 8.4, PORTAL_SITE.z + 1, 2.4],
      [PORTAL_SITE.x + 8.4, PORTAL_SITE.z + 1, 2.4],
    ],
    lends: 'swap',
    id: () => 'portal',
    card: () => ({
      text: tr(
        'Aquí el cambio es real: entregas una moneda, Soroswap la cambia en Stellar y la otra llega a tu wallet. Usa dinero de prueba.',
      ),
    }),
    offer: () => tr('Hacer un cambio real'),
    shot: () => ({ at: gate.world(0, 3), size: 9.6, face: gate.side }),
    stage() {
      calm = 12;
    },
    cheer(fx, m) {
      const from = (m?.r.coin ?? 'XLM') as RoadCoin,
        to = (m?.r.got?.coin ?? 'USDC') as RoadCoin;
      calm = 9;
      // XLM y USDC tienen su montón; con otra moneda, los montones se visten de las dos que se cambian
      const at = (c: RoadCoin) => stacks.find(x => x.c === c);
      if (!at(from) || !at(to)) {
        stacks[0].wear(from);
        stacks[1].wear(to);
      }
      cash[from].send(at(from)!.top, eye, WHITE, {
        n: 16,
        lift: 4,
        span: 1.2,
        gap: 0.09,
        size: 1.2,
        land: () => {
          hot = 1;
        },
      });
      cash[to].send(eye, at(to)!.top, WHITE, { n: 16, lift: 4, span: 1.3, gap: 0.1, size: 1.2, wait: 1.7 });
      ring(fx, gate.world(0, 1), TINT[from], 14);
      burst(fx, eye, PINK, 26);
      if (m?.r.got) gotTag.show(`+${amount(m.r.got.amount, to)}`, tr('de {0}', amount(m.r.amount, from)), '#d9c4ff', 9);
    },
  });

  // ---------- 2. el pool que se inclina: x · y = k ----------
  const well = site(POOL_SITE, Math.PI / 2),
    TALL = 8.6,
    WIDE = 2.7;
  const left = tank(TINT.XLM, -6.6, well.g, TALL, WIDE),
    right = tank(TINT.USDC, 6.6, well.g, TALL, WIDE);
  add(well.g, new THREE.CylinderGeometry(0.5, 0.5, 8, 16), violet, 0, 1.5).rotation.z = Math.PI / 2;
  for (const s of [-1, 1])
    add(well.g, new THREE.TorusGeometry(0.62, 0.16, 8, 24), metal, s * 3.5, 1.5).rotation.y = Math.PI / 2;
  // la curva del precio: el punto resbala por ella con cada cambio
  const chart = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 6.4),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uX: { value: 1 }, uT: clock },
      vertexShader: flat.vertexShader,
      fragmentShader: `varying vec2 vU; uniform float uX, uT; float dist(vec2 p) { float y = 1.0 / max(p.x, 0.05), s = 1.0 / max(p.x * p.x, 0.02); return abs(p.y - y) / sqrt(1.0 + s * s); }
      void main() { vec2 q = vU * 2.5, d = vec2(uX, 1.0 / uX); vec2 e = min(vU, 1.0 - vU); float box = smoothstep(0.0, 0.03, min(e.x, e.y));
        vec2 g = abs(fract(q * 2.0) - 0.5); float grid = smoothstep(0.47, 0.5, max(g.x, g.y)) * 0.22, line = smoothstep(0.045, 0.02, dist(q)), halo = smoothstep(0.3, 0.0, dist(q)) * 0.35, dot = smoothstep(0.12, 0.09, length(q - d)), glow = smoothstep(0.42, 0.0, length(q - d)) * (0.6 + 0.2 * sin(uT * 4.0));
        float guide = step(q.x, d.x) * smoothstep(0.022, 0.01, abs(q.y - d.y)) * step(0.5, fract(q.x * 9.0)) + step(q.y, d.y) * smoothstep(0.022, 0.01, abs(q.x - d.x)) * step(0.5, fract(q.y * 9.0));
        vec3 c = vec3(0.09, 0.04, 0.24) + vec3(0.55, 0.4, 1.0) * grid + vec3(0.8, 0.62, 1.0) * (line * 1.3 + halo) + vec3(1.0, 0.83, 0.35) * (dot * 1.5 + glow * 0.8 + guide * 0.7); gl_FragColor = vec4(c, box * 0.86); }`,
    }),
  );
  chart.position.set(0, 6.6, -0.4);
  well.g.add(chart);
  const frame = add(well.g, new THREE.TorusGeometry(4.75, 0.13, 4, 4), lilac, 0, 6.6, -0.42);
  frame.rotation.z = Math.PI / 4;
  const giveTag = tag(well.g, 6, -6.6, TALL + 2.6),
    getTag = tag(well.g, 6, 6.6, TALL + 2.6),
    priceTag = tag(well.g, 7, 0, TALL + 3.6);
  const PLAY = 4.4,
    dose = { share: 10, on: 0, want: 0, play: 0, rest: 0, seen: false };
  const deal = (share = dose.share) => {
    const m = main();
    return m ? tip(m, 'XLM', share / 100) : null;
  };
  const spoken = (): Record<string, string> => {
    const d = deal();
    return d
      ? {
          size: percent(dose.share),
          give: amount(d.give, 'XLM'),
          get: amount(d.get, 'USDC'),
          worse: tr('{0} peor que el precio de partida', percent(d.worse * 100, 1)),
        }
      : {};
  };
  pois.push({
    name: tr('El pool que se inclina'),
    at: well.world(0, TALL + 6),
    near: 13.5,
    walls: [
      [POOL_SITE.x - 6.6, POOL_SITE.z, 3.7],
      [POOL_SITE.x + 6.6, POOL_SITE.z, 3.7],
      [POOL_SITE.x, POOL_SITE.z, 2.8],
    ],
    hold: PLAY + 1.6,
    id: () => `pool${pools ? 1 : 0}`,
    card() {
      const d = deal(),
        s = spoken();
      return {
        text: !d
          ? reading()
          : dose.seen
            ? tr('Entregaste {0} y recibiste {1}: {2}.', s.give, s.get, s.worse)
            : tr(
                'Un pool son dos monedas en equilibrio. Al meter una, la otra baja y su precio sube. Prueba un cambio pequeño y luego uno enorme.',
              ),
        action: d ? tr('Hacer el cambio') : undefined,
        extra: !d
          ? ''
          : `<div class="sf-dials one"><label><span>${tr('Tamaño del cambio, respecto al pool')}<output data-out="size">${s.size}</output></span><input type="range" data-dial="share" min="1" max="100" value="${dose.share}"></label></div>
          <p class="sf-gain"><b><span data-out="give">${s.give}</span> → <span data-out="get">${s.get}</span></b><span data-out="worse">${s.worse}</span></p><p class="sf-sim">${tr('Cálculo con las reservas de ahora en Soroswap, en testnet. Aquí no se mueve dinero.')}</p>`,
      };
    },
    dial(_, x) {
      dose.share = x;
      dose.want = 1;
      dose.rest = 5;
      dose.play = 0;
      dose.seen = false;
      return spoken();
    },
    act(fx) {
      dose.play = PLAY;
      dose.on = dose.want = 0;
      dose.seen = false;
      const n = 6 + Math.round((dose.share / 100) * 16);
      cash.XLM.send(hands(), left.mouth(), WHITE, { n, lift: 6, span: 1.2, gap: 0.09, wait: 0.3 });
      cash.USDC.send(right.mouth(), hands(), WHITE, {
        n: Math.max(4, Math.round(n * (deal()?.left ?? 1))),
        lift: 6,
        span: 1.3,
        gap: 0.1,
        wait: 1.9,
      });
      ring(fx, well.world(0, 0.6), TINT.XLM);
    },
    shot: () => ({ at: well.world(0, 3), size: 10, face: well.side }),
    ready: () => dose.seen && dose.share >= 40,
    cheer(fx) {
      burst(fx, left.mouth(), TINT.XLM, 20);
      burst(fx, right.mouth(), TINT.USDC, 20);
      ring(fx, well.world(0, 0.6), LILAC, 14);
    },
    ask: {
      q: tr('¿Por qué un cambio enorme sale más caro?'),
      options: [
        tr('Porque Stellar cobra más comisión'),
        tr('Porque deja al pool con muy poca de la otra moneda'),
        tr('Por mala suerte'),
      ],
      answer: 1,
      why: tr(
        'Cuanta más moneda sacas, menos queda y más vale cada una. Por eso conviene un pool grande, o repartir el cambio.',
      ),
    },
  });
  function tickPool(dt: number, near: boolean) {
    if (dose.play > 0) {
      const was = dose.play;
      dose.play = Math.max(0, was - dt);
      dose.want = dose.play < PLAY - 1.4 ? 1 : 0;
      if (!dose.play) {
        dose.seen = true;
        dose.rest = 9;
      }
    } else if (dose.rest > 0 && (dose.rest -= dt) <= 0 && !(dose.seen && dose.share >= 40)) {
      dose.want = 0;
      dose.seen = false;
    }
    dose.on += (dose.want - dose.on) * Math.min(1, dt * 2.4);
    const d = deal(),
      x = 1 + (dose.share / 100) * dose.on;
    left.fill = 0.45 * x;
    right.fill = 0.45 * (1 + ((d?.left ?? 1 / x) - 1) * (d ? dose.on : 1));
    (chart.material as THREE.ShaderMaterial).uniforms.uX.value = x;
    const m = main(),
      on = near && d && m ? 1 : 0;
    if (on) {
      giveTag.show('XLM', dose.want ? `+${amount(d!.give, 'XLM')}` : amount(m!.rb, 'XLM'), '#ffe08a', 1);
      getTag.show('USDC', dose.want ? `−${amount(d!.get, 'USDC')}` : amount(m!.ra, 'USDC'), '#8fc1ff', 1);
      const now = dose.want ? d!.get / d!.give : d!.price;
      priceTag.show(
        `1 XLM = ${now.toLocaleString(LOCALE, { maximumSignificantDigits: 3 })}`,
        dose.want ? tr('USDC, lo que te dan') : tr('USDC, precio de partida'),
        '#e3d2ff',
        1,
      );
    }
    for (const [t, y] of [
      [giveTag, left.fill],
      [getTag, right.fill],
    ] as const)
      t.sprite.position.y = Math.max(TALL + 2.6, y);
  }

  // ---------- 3. la mesa de rutas ----------
  const table = site(ROUTE_SITE, Math.atan2(-ROUTE_SITE.z, -ROUTE_SITE.x)),
    POSTS: Record<RoadCoin, [number, number, number]> = {
      XLM: [-7.6, 2.2, 3.4],
      STAR: [-5.4, 5, -5],
      USDC: [0, 3.2, 0.4],
      TESOURO: [5.4, 5, -5],
      CETES: [7.6, 2.2, 3.4],
    };
  const turning = COINS.map(c => {
    const [x, h, z] = POSTS[c];
    add(table.g, new THREE.CylinderGeometry(1.25, 1.9, h + 0.6, 6), stone, x, h / 2 - 0.3, z);
    add(table.g, new THREE.TorusGeometry(1.3, 0.1, 6, 6), glows(TINT[c], 1.2), x, h, z).rotation.x = Math.PI / 2;
    const d = add(table.g, new THREE.CylinderGeometry(1.5, 1.5, 0.32, 40), metalOf[c], x, h + 2.1, z);
    d.rotation.x = Math.PI / 2;
    const turn = new THREE.Group();
    turn.position.copy(d.position);
    d.position.set(0, 0, 0);
    turn.add(d);
    table.g.add(turn);
    return turn;
  });
  const LINKS: [RoadCoin, RoadCoin][] = [
      ['USDC', 'XLM'],
      ['CETES', 'USDC'],
      ['TESOURO', 'USDC'],
      ['STAR', 'XLM'],
      ['STAR', 'USDC'],
    ],
    topOf = (c: RoadCoin) => new THREE.Vector3(POSTS[c][0], POSTS[c][1] + 0.5, POSTS[c][2]);
  const rails = LINKS.map(([a, b]) => {
    const A = topOf(a),
      B = topOf(b),
      mid = A.clone().lerp(B, 0.5);
    mid.y += 1.6;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: clock, uK: { value: 0.2 }, uWay: { value: 1 }, uC: { value: new THREE.Color(LILAC) } },
      vertexShader: flat.vertexShader,
      fragmentShader:
        'varying vec2 vU; uniform float uT, uK, uWay; uniform vec3 uC; void main() { float f = smoothstep(0.55, 1.0, fract(vU.x * 5.0 * uWay - uT * 1.1)); gl_FragColor = vec4(uC * (0.35 + uK * (0.8 + f * 1.8)), 0.45 + uK * 0.55); }',
    });
    table.g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, mid, B), 28, 0.17, 8), mat));
    return { a, b, mat, k: 0.2 };
  });
  const TRIPS: [RoadCoin, RoadCoin][] = [
      ['XLM', 'USDC'],
      ['CETES', 'XLM'],
      ['TESOURO', 'STAR'],
    ],
    UNITS = 100,
    prize = tag(table.g, 6.4, 0, 11.5),
    trip = { n: -1, best: null as Route<RoadCoin> | null, all: [] as Route<RoadCoin>[], show: 0 };
  const hops = (path: RoadCoin[]) => path.map(c => `${face(c, 20)}${c}`).join('<i>→</i>'),
    next = () => TRIPS[(trip.n + 1) % TRIPS.length];
  pois.push({
    name: tr('La mesa de rutas'),
    at: table.world(0, 13),
    near: 15,
    walls: COINS.map(c => {
      const at = table.world(POSTS[c][0], 0, POSTS[c][2]);
      return [at.x, at.z, 2] as [number, number, number];
    }),
    hold: 6.6,
    id: () => `rutas${trip.n}${pools ? 1 : 0}`,
    card: () => ({
      text: !pools
        ? reading()
        : trip.n < 0
          ? tr(
              'Entre dos monedas puede haber varios caminos. Aquí se comparan los de Soroswap en testnet con sus precios de ahora.',
            )
          : tr(
              'De {0} a {1} hay {2} caminos. Gana el que más entrega.',
              amount(UNITS, TRIPS[trip.n % 3][0]),
              TRIPS[trip.n % 3][1],
              trip.all.length,
            ),
      action: pools ? tr('Buscar ruta: {0} a {1}', ...next()) : undefined,
      extra: trip.all.length
        ? `<div class="sf-ways">${trip.all
            .slice(0, 3)
            .map(
              (x, i) =>
                `<p class="${i ? '' : 'best'}"><span>${hops(x.path)}</span><b>${amount(x.out, x.path.at(-1)!)}</b></p>`,
            )
            .join('')}</div><p class="sf-sim">${tr('Aquí no se mueve dinero.')}</p>`
        : '',
    }),
    act(fx) {
      if (!pools) return;
      const [from, to] = next();
      trip.n++;
      trip.all = routes({ pools }, from, to, UNITS);
      trip.best = trip.all[0] ?? null;
      trip.show = 9;
      prize.show('', '', '', 0);
      prizeIn = 99;
      const span = 1.15,
        at = (c: RoadCoin) => table.world(POSTS[c][0], POSTS[c][1] + 2, POSTS[c][2]);
      // la ruta que gana lleva más monedas; las otras se intentan antes, con pocas
      trip.all.slice(0, 3).forEach(({ path }, i) =>
        path.slice(1).forEach((c, j) => {
          cash[path[j]].send(at(path[j]), at(c), WHITE, {
            n: i ? 2 : 6,
            lift: 1.7,
            span,
            gap: 0.12,
            size: i ? 0.7 : 1.25,
            wait: (i ? 0.2 : 1.8) + j * (span + 0.15),
            land: undefined,
          });
        }),
      );
      if (trip.best) prizeIn = 1.8 + (trip.best.path.length - 1) * (span + 0.15) + 0.3;
      ring(fx, table.world(0, 0.6), LILAC, 14);
    },
    shot: () => ({ at: table.world(0, 3), size: 9.6, face: table.side }),
    ready: () => trip.n >= 1,
    cheer(fx) {
      for (const c of COINS) burst(fx, table.world(POSTS[c][0], POSTS[c][1] + 2, POSTS[c][2]), TINT[c], 9);
      ring(fx, table.world(0, 0.6), GOLD, 14);
    },
    ask: {
      q: tr('¿Qué camino elige el buscador?'),
      options: [tr('Siempre el más corto'), tr('El que más te entrega'), tr('Uno al azar')],
      answer: 1,
      why: tr(
        'A veces dar un rodeo por otra moneda entrega más que ir directo. Se calculan todos y gana el mejor resultado.',
      ),
    },
  });
  let prizeIn = 99;
  function tickTable(t: number, dt: number) {
    turning.forEach((g, i) => {
      g.rotation.y = Math.sin(t * 0.9 + i) * 0.7;
    });
    if (trip.show > 0) trip.show -= dt;
    if ((prizeIn -= dt) <= 0 && prizeIn > -1 && trip.best) {
      prizeIn = -2;
      const [x, h, z] = POSTS[trip.best.path.at(-1)!];
      prize.sprite.position.set(x, h + 5.4, z);
      prize.show(`+${amount(trip.best.out, trip.best.path.at(-1)!)}`, tr('mejor ruta'), '#ffe08a', 6);
    }
    const uses = (path: RoadCoin[] | undefined, a: RoadCoin, b: RoadCoin) => {
      const i = path?.indexOf(a) ?? -1,
        j = path?.indexOf(b) ?? -1;
      return i >= 0 && j >= 0 && Math.abs(i - j) === 1 ? Math.sign(j - i) : 0;
    };
    for (const x of rails) {
      const best = uses(trip.best?.path, x.a, x.b),
        some = trip.all.some(q => uses(q.path, x.a, x.b));
      x.k += ((best ? 1 : some ? 0.35 : 0.2) - x.k) * Math.min(1, dt * 4);
      x.mat.uniforms.uK.value = x.k;
      if (best) x.mat.uniforms.uWay.value = best;
      (x.mat.uniforms.uC.value as THREE.Color).lerp(tint.set(best ? GOLD : LILAC), Math.min(1, dt * 4));
    }
  }

  // ---------- 4. el tren de todo o nada ----------
  const line = site(TRAIN_SITE, Math.atan2(-TRAIN_SITE.z, -TRAIN_SITE.x)),
    GATES = [-3.6, 0, 3.6],
    END = 7.6,
    HIGH = 2.6;
  const from = tank(TINT.XLM, -END - 2, line.g, 4.6, 1.5, 0.7),
    to = tank(TINT.USDC, END + 2, line.g, 4.6, 1.5, 0.7);
  from.set(0.85);
  to.set(0.08);
  for (const s of [-0.42, 0.42])
    add(line.g, new THREE.CylinderGeometry(0.1, 0.1, END * 2, 8), metal, 0, HIGH - 0.75, s).rotation.z = Math.PI / 2;
  for (let i = -3; i <= 3; i++)
    add(line.g, new THREE.CylinderGeometry(0.16, 0.3, HIGH - 0.6, 6), stone, i * 2.3 + 0.9, (HIGH - 0.6) / 2 - 0.1);
  const doors = GATES.map(x => {
    const mat = glows(LILAC, 0.8),
      m = add(line.g, new THREE.TorusGeometry(1.75, 0.2, 10, 40), mat, x, HIGH);
    m.rotation.y = Math.PI / 2;
    m.castShadow = false;
    return { mat, x, m };
  });
  const wagon = new THREE.Group();
  wagon.position.set(-END, HIGH, 0);
  line.g.add(wagon);
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1.25, 28, 20),
    new THREE.MeshStandardMaterial({
      color: LILAC,
      transparent: true,
      opacity: 0.22,
      roughness: 0.05,
      depthWrite: false,
      envMapIntensity: 3,
      emissive: VIOLET,
      emissiveIntensity: 0.25,
    }),
  );
  bubble.renderOrder = 2;
  wagon.add(bubble);
  const cargo = (['XLM', 'USDC'] as const).map(c => {
    const m = add(wagon, new THREE.CylinderGeometry(0.8, 0.8, 0.2, 32), metalOf[c]);
    m.rotation.x = Math.PI / 2;
    const g = new THREE.Group();
    g.add(m);
    wagon.add(g);
    return g;
  });
  /** 0: esperando · 1: llega completo · 2: el último paso falla y vuelve */
  const run = { state: 0, t: 99, told: false },
    GO = 3.4,
    BACK = 1.5,
    note = tag(line.g, 7, 0, 7.4);
  pois.push({
    name: tr('El tren de todo o nada'),
    at: line.world(0, 9),
    near: 13.5,
    walls: [-END - 2, -4, 0, 4, END + 2].map((x, i) => {
      const at = line.world(x, 0);
      return [at.x, at.z, i % 4 ? 2.1 : 2.6] as [number, number, number];
    }),
    hold: GO + BACK + 1.4,
    id: () => `tren${run.state}`,
    card: () => ({
      text: [
        tr('Un cambio puede tener varios pasos. En Stellar viajan juntos, en una sola transacción. Envía uno y mira.'),
        tr('Los tres pasos se cumplieron y tu moneda llegó convertida. ¿Y si el precio empeora antes del último?'),
        tr(
          'El último paso no llegó al mínimo que pediste, así que se deshizo todo: tus monedas nunca salieron de tu wallet.',
        ),
      ][run.state],
      extra: `<p class="sf-sim">${tr('Simulación: aquí no se mueve dinero.')}</p>`,
      action: [tr('Enviar el cambio'), tr('Hacer que el precio empeore'), tr('Volver a empezar')][run.state],
    }),
    act(fx) {
      run.state = (run.state + 1) % 3;
      run.told = false;
      note.show('', '', '', 0);
      if (!run.state) {
        run.t = 99;
        from.fill = 0.85;
        to.fill = 0.08;
        return;
      }
      run.t = 0;
      from.fill = 0.35;
      to.fill = 0.08;
      ring(fx, line.world(-END, 0.6), TINT.XLM);
    },
    shot: () => ({ at: line.world(0, 1.6), size: 8.8, face: line.side }),
    ready: () => run.state === 2 && run.t > GO + BACK,
    cheer(fx) {
      for (const { x } of doors) burst(fx, line.world(x, HIGH), LILAC, 12);
      ring(fx, line.world(0, 0.6), GOLD, 14);
    },
    ask: {
      q: tr('Falla el último paso de tu cambio. ¿Dónde están tus monedas?'),
      options: [
        tr('Perdidas a medio camino'),
        tr('En tu wallet, como al principio'),
        tr('En la moneda del paso anterior'),
      ],
      answer: 1,
      why: tr('La transacción se cumple completa o no se cumple. No existe el cambio a medias.'),
    },
  });
  function tickTrain(t: number, dt: number, fx: Effects) {
    run.t += dt;
    const bad = run.state === 2,
      fail = 0.735 * GO,
      moving = run.state > 0;
    let k = moving ? ease(Math.min(1, run.t / GO)) : 0;
    const stopK = ease(0.735);
    if (bad && run.t > fail) k = stopK * (1 - ease(Math.min(1, Math.max(0, (run.t - fail - 0.5) / BACK))));
    const x = -END + k * END * 2;
    wagon.position.set(x, HIGH + Math.sin(t * 2.2) * 0.08, 0);
    wagon.visible = !(run.state === 1 && run.t > GO + 0.2);
    // pasa a ser la otra moneda al cruzar la puerta del medio
    cargo[0].visible = x < 0;
    cargo[1].visible = !cargo[0].visible;
    for (const c of cargo) c.rotation.y = t * 2.4;
    doors.forEach(({ mat, x: at, m }, i) => {
      const red = bad && i === 2 && run.t > fail,
        on = moving && x > at - 0.4;
      mat.color
        .set(red ? RED : on ? '#8dffb8' : LILAC)
        .multiplyScalar(red ? 1.6 : on ? 1.5 : 0.75 + 0.2 * Math.sin(t * 2 + i));
      m.scale.setScalar(red ? 1 + 0.08 * Math.sin(run.t * 26) * Math.exp(-(run.t - fail) * 2) : 1);
    });
    if (run.told || !moving) return;
    if (bad ? run.t > fail : run.t > GO) {
      run.told = true;
      if (bad) {
        burst(fx, line.world(GATES[2], HIGH), RED, 26);
        note.show(tr('Se deshace todo'), tr('precio por debajo de tu mínimo'), '#ff9db0', 5);
        from.fill = 0.85;
      } else {
        to.fill = 0.7;
        burst(fx, line.world(END, HIGH), TINT.USDC, 26);
        note.show(tr('Completo'), tr('tres pasos, una transacción'), '#9dffc4', 5);
      }
    }
  }

  void accent;
  traffic(0);
  const close = (me: THREE.Vector3, s: { x: number; z: number }, d: number) => Math.hypot(me.x - s.x, me.z - s.z) < d;
  return {
    group,
    pois,
    stands: kit.stands,
    wall: 4.4,
    power(k) {
      power = k;
      quarters.forEach((m, i) => {
        const on = k * 4 > i + 0.5;
        (m.material as THREE.MeshBasicMaterial).color.set(on ? GOLD : '#5a4a94').multiplyScalar(on ? 1.6 : 1);
      });
      road.uniforms.uK.value = k;
    },
    solved() {
      party = 7;
    },
    tick(t, dt, me, fx) {
      clock.value = t;
      pilot.copy(me);
      traffic(t);
      tickCash(dt);
      drip.tick(dt);
      kit.tick(dt);
      loop.rotation.z += dt * (0.35 + power * 0.9 + (party > 0 ? 2.5 : 0));
      heart.rotation.y = Math.sin(t * 0.3) * 0.35;
      heart.position.y = base + 11.6 + Math.sin(t * 0.9) * 0.25;
      big.rotation.y = t * (0.7 + power * 0.5);
      for (const s of shards) {
        s.m.position.set(
          Math.cos(s.a + t * 0.16) * s.d,
          s.h + Math.sin(t + s.a * 3) * 0.7,
          Math.sin(s.a + t * 0.16) * s.d,
        );
        s.m.rotation.set(t * 0.6 + s.a, t * 0.8, 0);
      }
      if (!asking && t - asked > AGAIN && (close(me, POOL_SITE, 45) || close(me, ROUTE_SITE, 45))) void read(t);
      spinner.rotation.z -= dt * (0.6 + hot * 5);
      hot = Math.max(0, hot - dt * 0.7);
      (veil.material as THREE.ShaderMaterial).uniforms.uHot.value = hot;
      // sin nadie cambiando, una moneda entra y otra sale de vez en cuando
      if ((calm -= dt) < 0 && close(me, PORTAL_SITE, 45)) {
        calm = 2.6;
        cash[stacks[0].c].send(stacks[0].top, eye, WHITE, { n: 2, lift: 2.5, span: 1.3, gap: 0.2 });
        cash[stacks[1].c].send(eye, stacks[1].top, WHITE, { n: 2, lift: 2.5, span: 1.3, gap: 0.2, wait: 1.3 });
      }
      tickPool(dt, close(me, POOL_SITE, 45));
      tickTable(t, dt);
      tickTrain(t, dt, fx);
      if (party > 0) {
        const was = Math.floor(party * 3);
        party -= dt;
        if (Math.floor(party * 3) !== was) {
          const a = Math.random() * 6.28,
            c = COINS[Math.floor(Math.random() * COINS.length)];
          cash[c].send(heart.position, v.set(Math.cos(a) * 24, base, Math.sin(a) * 24).clone(), WHITE, {
            n: 5,
            lift: 13,
            span: 2,
            gap: 0.08,
            size: 1.4,
          });
          burst(fx, heart.position, [VIOLET, PINK, GOLD][was % 3], 12);
        }
      }
    },
  };
}

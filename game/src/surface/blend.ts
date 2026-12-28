// Lo propio del mundo de Blend: un laboratorio de frascos. El centro es un frasco enorme que se llena con cada torre, y hay
// cuatro experimentos: juntar depósitos, ver que los pools están aislados, ver cuándo se liquida un préstamo y adelantar un año.
// Frascos y colores se inspiran en su marca, pero son nuestros: su kit no permite alterar el logo.
import * as THREE from 'three';
import { LOCALE, tr } from '../i18n';
import type { Effects } from '../conquest/fx';
import { ahead, fillJars, grownTo, health, JARS, jarSize, level, supplyRate } from '../world/yield';
import type { Extra, ExtraContext, Poi } from './extras';
import type { BlendState } from '../chain/blend';
import { BLEND_COINS, LIQUID, type BlendCoin } from '../world/blendCoins';
import { buildCoins } from './coins';
import { buildStand } from './stand';
import { buildStream, buildTag } from './stream';
import { dice } from './ground';

const GREEN = '#36c95a',
  BLUE = '#3aa7e8',
  PURPLE = '#a765ea',
  ORANGE = '#f0913a',
  GOLD = '#f3c83c';
export const POOL_SITE = { x: 38, z: 58 },
  TRIO_SITE = { x: -62, z: -16 },
  SCALE_SITE = { x: 66, z: -82 },
  SWAP_SITE = { x: 12, z: 32 },
  BANK_SITE = { x: -30, z: 60 },
  TIME_SITE = { x: -34, z: 90 };
const DROPS = 8;

// ---------- frascos ----------

const body = [
  [0, 0],
  [0.4, 0],
  [0.49, 0.05],
  [0.52, 0.13],
  [0.52, 0.56],
  [0.47, 0.69],
  [0.32, 0.78],
  [0.27, 0.82],
  [0.27, 0.93],
];
const v2 = (p: number[][], k = 1) => p.map(([r, y]) => new THREE.Vector2(r * k, y));
interface Jar {
  group: THREE.Group;
  cork: THREE.Mesh;
  /** 0..1 de lleno; llega poco a poco */ fill: number;
  /** cuánto le falta: por encima de cero, está subiendo */ rising(): number;
  /** lo deja en ese nivel sin esperar */ set(level: number): void;
  /** aparta el corcho unos segundos, hacia un lado que no tape el frasco */ open(
    seconds: number,
    side: 'x' | 'z',
  ): void;
  tint(color: string): void;
  tick(t: number, dt: number): void;
}
let parts: {
  glass: THREE.BufferGeometry;
  liquid: THREE.BufferGeometry;
  lip: THREE.BufferGeometry;
  cork: THREE.BufferGeometry;
} | null = null;

/** un frasco de altura 1 más el corcho; se agranda con la escala del grupo */
function buildJar(color: string, fill: number, size: number): Jar {
  parts ??= {
    glass: new THREE.LatheGeometry(v2(body), 40),
    liquid: new THREE.LatheGeometry(v2([[0, 0.025], ...body.slice(1).map(([r, y]) => [r - 0.028, y + 0.02])]), 40),
    lip: new THREE.TorusGeometry(0.29, 0.035, 10, 36).rotateX(Math.PI / 2).translate(0, 0.92, 0),
    cork: new THREE.CylinderGeometry(0.27, 0.23, 0.2, 20).translate(0, 0.99, 0),
  };
  const group = new THREE.Group(),
    c = new THREE.Color(color),
    uniforms = { uC: { value: c }, uLevel: { value: fill }, uT: { value: 0 }, uSlosh: { value: 0 } };
  const liquid = new THREE.Mesh(
    parts.liquid,
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader:
        'varying vec3 vP, vN, vV; void main() { vP = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
      // por encima del nivel no se dibuja; por ese hueco se ve la cara de atrás, que se pinta como la superficie del líquido
      fragmentShader: `varying vec3 vP, vN, vV; uniform vec3 uC; uniform float uLevel, uT, uSlosh;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
      void main() { float top = 0.03 + uLevel * 0.74 + (sin(vP.x * 9.0 + uT * 2.1) + sin(vP.z * 11.0 - uT * 1.7)) * (0.006 + uSlosh * 0.03);
        if (vP.y > top) discard;
        if (!gl_FrontFacing) { gl_FragColor = vec4(mix(uC, vec3(1.0), 0.32) * 1.05, 1.0); return; }
        float a = atan(vP.z, vP.x), face = abs(dot(normalize(vN), normalize(vV))), b = 0.0;
        for (int i = 0; i < 2; i++) { vec2 g = vec2(a * (3.2 + float(i) * 2.0), vP.y * (8.0 + float(i) * 5.0) - uT * (0.5 + float(i) * 0.35)), id = floor(g), f = fract(g) - 0.5; f += (vec2(h(id), h(id + 7.0)) - 0.5) * 0.5; float d = length(f), r = 0.1 + 0.14 * h(id + 3.0); b += step(0.55, h(id + 11.0)) * (smoothstep(r, r - 0.05, d) * 0.25 + smoothstep(0.05, 0.0, abs(d - r)) * 0.5); }
        float deep = clamp((top - vP.y) * 1.6, 0.0, 1.0);
        vec3 col = uC * mix(1.15, 0.4, deep) * (0.45 + 0.75 * face) + mix(uC, vec3(1.0), 0.5) * (b * 0.7 + smoothstep(0.035, 0.0, top - vP.y) * 0.6);
        // al subir, el líquido se enciende y deja una línea de luz en la superficie
        col *= 1.0 + uSlosh * 0.5; col += mix(uC, vec3(1.0), 0.4) * smoothstep(0.05, 0.0, top - vP.y) * uSlosh * 1.6;
        gl_FragColor = vec4(col, 1.0); }`,
    }),
  );
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#dff5ff',
    roughness: 0.06,
    metalness: 0.1,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    envMapIntensity: 3,
  });
  // el vidrio solo se nota en el borde y en los reflejos
  glassMat.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      'float rim = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.5); diffuseColor.a = clamp(0.1 + rim * 0.75, 0.0, 1.0); outgoingLight += vec3(0.5, 0.62, 0.66) * rim * 0.7;\n#include <opaque_fragment>',
    );
  };
  const glass = new THREE.Mesh(parts.glass, glassMat);
  glass.renderOrder = 2;
  glass.castShadow = true;
  const lip = new THREE.Mesh(
    parts.lip,
    new THREE.MeshStandardMaterial({ color: '#e9f7fa', roughness: 0.15, metalness: 0.2 }),
  );
  const cork = new THREE.Mesh(parts.cork, new THREE.MeshStandardMaterial({ color: '#b5773a', roughness: 0.95 }));
  cork.castShadow = lip.castShadow = true;
  group.add(liquid, glass, lip, cork);
  group.scale.setScalar(size);
  let now = fill,
    ajar = 0,
    aside = 0,
    way: 'x' | 'z' = 'x';
  const jar: Jar = {
    group,
    cork,
    fill,
    rising: () => jar.fill - now,
    set: l => {
      jar.fill = now = l;
    },
    open: (s, side) => {
      ajar = s;
      way = side;
    },
    tint: c => {
      uniforms.uC.value.set(c);
    },
    tick(t, dt) {
      // sube despacio, para que se vea llenarse
      const gap = jar.fill - now;
      now += Math.sign(gap) * Math.min(Math.abs(gap) * Math.min(1, dt * 2.4), 0.26 * dt);
      uniforms.uLevel.value = now;
      uniforms.uT.value = t;
      uniforms.uSlosh.value += (Math.min(1, Math.abs(gap) * 5) - uniforms.uSlosh.value) * Math.min(1, dt * 3);
      liquid.visible = now > 0.01;
      if (ajar > 0 || aside) {
        ajar -= dt;
        aside += ((ajar > 0 ? 1 : 0) - aside) * Math.min(1, dt * 7);
        if (ajar <= 0 && aside < 0.004) aside = 0;
        const a = aside * 0.55,
          dx = aside * 0.66 + Math.sin(a) * 0.99;
        cork.position.set(way === 'x' ? dx : 0, aside * 0.1 + 0.99 * (1 - Math.cos(a)), way === 'z' ? dx : 0);
        cork.rotation.set(way === 'z' ? a * -1 : 0, 0, way === 'x' ? -a : 0);
      }
    },
  };
  return jar;
}

// ---------- gotas: los depósitos ----------

function dropGeometry(): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    [
      [0, 0],
      [0.42, 0.02],
      [0.66, 0.2],
      [0.72, 0.46],
      [0.6, 0.78],
      [0.34, 1.06],
      [0.13, 1.3],
      [0, 1.44],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    22,
  );
}
interface Drop {
  group: THREE.Group;
  at: THREE.Vector3;
  home: THREE.Vector3;
  phase: number;
  state: 'idle' | 'follow' | 'jump' | 'in';
  k: number;
  from: THREE.Vector3;
  yaw: number;
}

export function buildBlend({ floor, accent }: ExtraContext): Extra {
  const group = new THREE.Group(),
    r = dice(77),
    jars: Jar[] = [],
    pois: Poi[] = [];
  const stone = new THREE.MeshStandardMaterial({ color: '#5a6a70', roughness: 0.9, flatShading: true }),
    metal = new THREE.MeshStandardMaterial({ color: '#cfd9de', roughness: 0.35, metalness: 0.7 }),
    slabGeo = new THREE.CylinderGeometry(1, 1.12, 1, 8);
  const put = (jar: Jar, x: number, z: number, slab: number, tall = 0.8) => {
    const y = floor(x, z),
      base = new THREE.Mesh(slabGeo, stone);
    base.position.set(x, y + tall / 2 - 0.2, z);
    base.scale.set(slab, tall + 0.4, slab);
    base.castShadow = base.receiveShadow = true;
    jar.group.position.set(x, y + tall, z);
    group.add(base, jar.group);
    jars.push(jar);
    return jar;
  };

  // el gran frasco del centro
  const main = buildJar(GREEN, 0.12, 19);
  main.group.position.set(0, floor(0, 0) + 1.6, 0);
  group.add(main.group);
  jars.push(main);
  let popped = 0;

  // 1. el pool común: las gotas que te siguen saltan dentro
  const pool = put(buildJar(GREEN, 0.06, 7), POOL_SITE.x, POOL_SITE.z, 4.6);
  const green = new THREE.MeshStandardMaterial({
      color: GREEN,
      emissive: GREEN,
      emissiveIntensity: 0.28,
      roughness: 0.12,
      metalness: 0,
    }),
    dark = new THREE.MeshBasicMaterial({ color: '#06140b' }),
    shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const dropGeo = dropGeometry(),
    eyeGeo = new THREE.SphereGeometry(0.1, 10, 8).scale(1, 1.45, 0.6),
    dotGeo = new THREE.SphereGeometry(0.035, 6, 5),
    drops: Drop[] = [];
  for (let i = 0; i < DROPS; i++) {
    const a = (i / DROPS) * Math.PI * 2 + r() * 0.5,
      d = 14 + r() * 20,
      home = new THREE.Vector3(POOL_SITE.x + Math.cos(a) * d, 0, POOL_SITE.z + Math.sin(a) * d),
      g = new THREE.Group(),
      skin = new THREE.Mesh(dropGeo, green);
    skin.castShadow = true;
    g.add(skin);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(eyeGeo, dark),
        w = new THREE.Mesh(dotGeo, shine);
      e.position.set(s * 0.24, 0.58, 0.6);
      w.position.set(s * 0.24 + 0.03, 0.66, 0.665);
      g.add(e, w);
    }
    home.y = floor(home.x, home.z);
    group.add(g);
    drops.push({
      group: g,
      at: home.clone(),
      home,
      phase: r() * 6,
      state: 'idle',
      k: 0,
      from: new THREE.Vector3(),
      yaw: r() * 6,
    });
  }
  // lo que viaja por el aire: gotas de intereses y monedas
  const drip = buildStream(new THREE.SphereGeometry(0.26, 12, 10), 90, false);
  group.add(drip.mesh);
  const { metal: metalOf, cash, tick: tickCash } = buildCoins(group);
  const WHITE = '#ffffff',
    amount = (x: number, c: BlendCoin) => `${x.toLocaleString(LOCALE, { maximumFractionDigits: x >= 1 ? 2 : 5 })} ${c}`;
  const mouth = (j: Jar) => {
    const at = j.group.getWorldPosition(new THREE.Vector3());
    at.y += j.group.getWorldScale(v).y * 0.95;
    return at;
  };
  /** donde está el piloto: de ahí salen y ahí vuelven las monedas */
  const pilot = new THREE.Vector3();
  const saved = () => drops.filter(d => d.state === 'in').length;
  pois.push({
    name: tr('El pool común'),
    at: new THREE.Vector3(POOL_SITE.x, floor(POOL_SITE.x, POOL_SITE.z) + 9, POOL_SITE.z),
    near: 11,
    wall: 4.4,
    id: () => String(saved()),
    card: () => ({
      text:
        saved() < DROPS
          ? tr('Estas gotas son depósitos. Acércate a ellas y te seguirán hasta el frasco.')
          : tr(
              'Pool lleno. Lo que depositaron muchos ahora se puede prestar, y cada uno gana intereses según su parte.',
            ),
      extra: `<p class="sf-lit">${tr('Depósitos: {0} de {1}', saved(), DROPS)}</p>`,
    }),
    shot: () => ({ at: pool.group.position, size: 7 }),
    busy: () => drops.some(d => d.state === 'jump'),
    ready: () => saved() === DROPS,
    cheer: fx => {
      splash(fx, pool, GREEN, 40);
      ring(fx, pool, GREEN);
    },
    ask: {
      q: tr('Una de estas 8 gotas es tuya. ¿Qué parte de los intereses te toca?'),
      options: [tr('Todos'), tr('Una octava parte'), tr('Ninguno')],
      answer: 1,
      why: tr('Los intereses se reparten según lo que puso cada quien: una gota de ocho, una octava parte.'),
    },
  });

  // el frasco de verdad: aquí se depositan XLM de prueba en el pool de Blend que vive en Stellar
  const bank = put(buildJar(GOLD, 0.2, 6), BANK_SITE.x, BANK_SITE.z, 4.2),
    by = floor(BANK_SITE.x, BANK_SITE.z);
  const halo = new THREE.MeshBasicMaterial({ color: GOLD }),
    bankTag = buildTag(7);
  group.add(bankTag.sprite);
  for (const i of [0, 1]) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(4.3 + i * 0.5, 0.07, 8, 72), halo);
    m.rotation.x = Math.PI / 2;
    m.position.set(BANK_SITE.x, by + 0.5 + i * 0.25, BANK_SITE.z);
    group.add(m);
  }
  // cinco frasquitos que se llenan con sus intereses, cuadro a cuadro; al completar la tanda caen en el grande
  const small = Array.from({ length: JARS }, (_, i) => {
    const a = ((JARS - 1) / 2 - i) * 0.36,
      x = BANK_SITE.x + Math.cos(a) * 7.4,
      z = BANK_SITE.z + Math.sin(a) * 7.4,
      jar = put(buildJar(GREEN, 0, 2.3), x, z, 1.35, 0.5);
    jar.cork.visible = false;
    return { jar, x, z };
  });
  let own: BlendState | null = null,
    had = 0,
    seen = -1,
    flow = 0,
    rain = 0,
    /** color del depósito */ shade = GOLD,
    /** segundos hasta que cae la primera moneda: el líquido la espera */ soak = 0;
  pois.push({
    name: tr('Deposita de verdad'),
    at: new THREE.Vector3(BANK_SITE.x, by + 8.5, BANK_SITE.z),
    near: 13,
    walls: [[BANK_SITE.x, BANK_SITE.z, 4.4], ...small.map(({ x, z }) => [x, z, 1.4] as [number, number, number])],
    lends: 'lend',
    id: () => `banco${own?.main.lent ? 1 : 0}`,
    card: () => ({
      text: own?.main.lent
        ? tr(
            'Tu depósito está trabajando en Blend. Los frasquitos verdes se llenan con tus intereses, según pasan los segundos.',
          )
        : tr(
            'Este frasco está conectado al pool de Blend en Stellar. Deposita USDC o XLM de prueba, mira cómo se llenan los frasquitos con tus intereses y retíralos cuando quieras.',
          ),
    }),
    offer: () => (own?.main.lent ? tr('Depositar más o retirar') : tr('Abrir el depósito')),
    shot: () => ({ at: bank.group.position, size: 7.6, face: 0 }),
    cheer(fx, m) {
      const c = (m?.r.coin ?? 'XLM') as BlendCoin,
        color = LIQUID[c],
        at = mouth(bank);
      ring(fx, bank, color);
      bank.open(m?.kind === 'out' ? 3 : 3.6, 'z');
      if (m?.kind === 'in') soak = 1.3;
      // en vertical no cabe a un lado: se acerca al frasco
      const tall = innerHeight > innerWidth;
      bankTag.sprite.position.set(BANK_SITE.x, by + (tall ? 7.6 : 6.9), BANK_SITE.z - (tall ? 4.7 : 7));
      if (m) bankTag.show(`${m.kind === 'out' ? '−' : '+'}${amount(m.r.amount, c)}`, '', color, 5);
      if (m?.kind === 'out') {
        splash(fx, bank, color, 20);
        cash[c].send(at, pilot.clone().setY(pilot.y + 2), WHITE, { n: 14, lift: 7, span: 1.5, gap: 0.11, wait: 0.35 });
        return;
      }
      // las monedas caen del cielo en espiral y cada una levanta el líquido
      for (let i = 0; i < 16; i++) {
        const a = i * 0.9;
        cash[c].send(p.set(at.x + Math.cos(a) * 4, at.y + 7, at.z + Math.sin(a) * 4).clone(), at, WHITE, {
          n: 1,
          lift: 1.5,
          span: 1.15,
          wait: 0.2 + i * 0.13,
          land: i % 3 ? undefined : () => splash(fx, bank, color, 9),
        });
      }
    },
  });

  // el cambio: dos frascos unidos por un arco. Lo que sale de uno llega al otro convertido
  const { x: wx, z: wz } = SWAP_SITE,
    wy = floor(wx, wz),
    gives = put(buildJar(LIQUID.XLM, 0.8, 5), wx - 5.4, wz, 3.2),
    gets = put(buildJar(LIQUID.USDC, 0.35, 5), wx + 5.4, wz, 3.2);
  gives.cork.visible = gets.cork.visible = false;
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(5.4, 0.42, 12, 60, Math.PI),
    new THREE.MeshStandardMaterial({
      color: '#dff5ff',
      roughness: 0.06,
      metalness: 0.1,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      envMapIntensity: 3,
    }),
  );
  arch.position.set(wx, wy + 5.7, wz);
  arch.renderOrder = 2;
  group.add(arch);
  for (const s of [-1, 1]) {
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.16, 8, 24), metal);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(wx + s * 5.4, wy + 5.8, wz);
    group.add(cuff);
  }
  const wheel = new THREE.Group();
  wheel.position.set(wx, wy + 14.4, wz);
  group.add(wheel);
  BLEND_COINS.forEach((c, i) => {
    const a = (i / BLEND_COINS.length) * Math.PI * 2,
      disc = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.26, 36), metalOf[c]);
    disc.rotation.set(Math.PI / 2, 0, 0);
    disc.castShadow = true;
    const arm = new THREE.Group();
    arm.position.set(Math.cos(a) * 4.4, 0, Math.sin(a) * 4.4);
    arm.add(disc);
    wheel.add(arm);
  });
  let traded = 0,
    idle = 0;
  pois.push({
    name: tr('El arco de cambio'),
    at: new THREE.Vector3(wx, wy + 12, wz),
    near: 11,
    walls: [
      [wx - 5.4, wz, 3],
      [wx + 5.4, wz, 3],
    ],
    lends: 'swap',
    id: () => 'cambio',
    card: () => ({
      text: tr(
        'Aquí cambias unos activos por otros en Soroswap: XLM, USDC, CETES y TESOURO. Lo que recibas lo puedes depositar en Blend.',
      ),
    }),
    offer: () => tr('Cambiar activos'),
    shot: () => ({ at: p.set(wx, wy + 2.6, wz).clone(), size: 9.4, face: Math.PI / 2 }),
    cheer(fx, m) {
      const from = LIQUID[(m?.r.coin ?? 'XLM') as BlendCoin],
        to = LIQUID[(m?.r.got?.coin ?? 'USDC') as BlendCoin];
      gives.tint(from);
      gets.tint(to);
      gives.fill = 0.1;
      gets.fill = 0.9;
      traded = 4.6;
      ring(fx, gives, from);
      drip.send(mouth(gives), mouth(gets), from, { n: 46, lift: 5.4, span: 1.25, gap: 0.075, to, size: 1.15 });
      cash[(m?.r.got?.coin ?? 'USDC') as BlendCoin].send(mouth(gets), pilot.clone().setY(pilot.y + 2), WHITE, {
        n: 10,
        lift: 8,
        span: 1.6,
        gap: 0.12,
        wait: 4.4,
      });
    },
  });

  // 2. tres pools que no se tocan y el respaldo del naranja
  const { x: tx, z: tz } = TRIO_SITE;
  put(buildJar(BLUE, 0.7, 6), tx - 7, tz - 5, 3.9);
  const orange = put(buildJar(ORANGE, 0.66, 6), tx, tz + 6, 3.9);
  put(buildJar(PURPLE, 0.58, 6), tx + 7, tz - 5, 3.9);
  const backstop = put(buildJar(GOLD, 0.8, 3.2), tx + 6, tz + 9, 2.2, 1.6);
  let trouble = 0;
  pois.push({
    name: tr('Tres pools aislados'),
    at: new THREE.Vector3(tx, floor(tx, tz) + 9, tz),
    near: 15,
    walls: [
      [tx - 7, tz - 5, 3.8],
      [tx, tz + 6, 3.8],
      [tx + 7, tz - 5, 3.8],
      [tx + 6, tz + 9, 2.2],
    ],
    id: () => String(trouble),
    card: () => ({
      text: [
        tr('Cada frasco es un pool distinto, con sus activos y sus reglas. No comparten dinero entre ellos.'),
        tr('Alguien no pagó y el pool naranja tiene una pérdida. El azul y el morado siguen igual.'),
        tr(
          'Cada pool tiene su propio fondo de respaldo, el frasco dorado. Quienes depositan en él ganan parte de los intereses y, a cambio, cubren las pérdidas.',
        ),
      ][trouble],
      action: [tr('Simular un problema'), tr('Usar el respaldo'), tr('Volver a empezar')][trouble],
    }),
    act(fx) {
      trouble = (trouble + 1) % 3;
      orange.fill = trouble === 1 ? 0.14 : 0.66;
      backstop.fill = trouble === 2 ? 0.3 : 0.8;
      splash(fx, trouble === 2 ? backstop : orange, trouble === 2 ? GOLD : ORANGE);
    },
    shot: () => ({ at: orange.group.position, size: 6 }),
    ready: () => trouble === 2,
    cheer(fx) {
      orange.fill = 0.66;
      splash(fx, orange, ORANGE, 30);
      ring(fx, orange, GOLD);
    },
    ask: {
      q: tr('¿Quién cubrió la pérdida del pool naranja?'),
      options: [tr('Su propio fondo de respaldo'), tr('Los pools azul y morado'), tr('Nadie')],
      answer: 0,
      why: tr('Cada pool responde con su propio respaldo. Por eso el azul y el morado ni se enteraron.'),
    },
  });

  // 3. la balanza de la garantía
  const { x: sx, z: sz } = SCALE_SITE,
    sy = floor(sx, sz),
    stand = new THREE.Group(),
    beam = new THREE.Group();
  stand.position.set(sx, sy, sz);
  stand.rotation.y = Math.atan2(-sx, -sz);
  group.add(stand);
  const add = (to: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    to.add(m);
    return m;
  };
  add(stand, new THREE.CylinderGeometry(3.4, 4, 1, 8), stone, 0, 0.2);
  add(stand, new THREE.CylinderGeometry(0.3, 0.7, 8.6, 10), metal, 0, 4.6);
  add(
    stand,
    new THREE.SphereGeometry(0.6, 16, 12),
    new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.8, roughness: 0.25 }),
    0,
    9.1,
  );
  beam.position.y = 9;
  stand.add(beam);
  add(beam, new THREE.BoxGeometry(13, 0.36, 0.5), metal, 0, 0);
  const pans = [-1, 1].map(s => {
    const p = new THREE.Group();
    p.position.x = s * 6.2;
    beam.add(p);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2,
        rope = add(
          p,
          new THREE.CylinderGeometry(0.05, 0.05, 3.7, 5),
          metal,
          Math.cos(a) * 0.95,
          -1.75,
          Math.sin(a) * 0.95,
        );
      rope.rotation.set(-Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5);
    }
    add(p, new THREE.CylinderGeometry(2, 1.6, 0.3, 24), metal, 0, -3.5);
    const jar = buildJar(s < 0 ? LIQUID.XLM : LIQUID.USDC, s < 0 ? 0.92 : 0.5, 2.8),
      tag = buildTag(5.6);
    jar.group.position.y = -3.35;
    tag.sprite.position.y = 1.7;
    p.add(jar.group, tag.sprite);
    jars.push(jar);
    return { p, jar, tag };
  });
  /** desde dónde se filma: hacia el centro del mundo, con el cielo de fondo en vez del monte en sombra */
  const FACE = Math.atan2(sz, sx);
  // garantía de ejemplo por cada 100 de deuda
  const LINE = 117;
  let base = 170,
    price = 0,
    tilt = 0.2,
    /** segundos que faltan de un préstamo o una devolución que se está viendo */ moving = 0;
  /** garantía por cada 100 de deuda en cada paso: la del préstamo real, si hay uno, y de ahí hacia abajo */
  const weigh = (i: number) => [base, Math.round((base + LINE) / 2), LINE - 5, 0][i];
  pois.push({
    name: tr('La balanza del préstamo'),
    at: new THREE.Vector3(sx, sy + 12, sz),
    near: 13,
    wall: 4,
    lends: 'loan',
    id: () => `${price}${own?.owes ? 'real' : ''}`,
    card: () => ({
      text: [
        own?.owes
          ? tr(
              'Este es tu préstamo real en Blend: en el frasco dorado, tu garantía en XLM; en el azul, los dólares que debes. Prueba qué pasaría si XLM baja de precio.',
            )
          : tr(
              'En el frasco dorado está la garantía, en XLM; en el azul, la deuda, en USDC. Mientras la garantía pese bastante más, el préstamo está sano.',
            ),
        tr('La garantía bajó de precio. Quien pidió prestado aún puede añadir más o devolver una parte.'),
        tr('Ya no llega al margen que exige el pool. Ahora se puede abrir una subasta.'),
        tr('Otra persona se queda con la garantía y asume la deuda. Si pasa a tiempo, quienes depositaron no pierden.'),
      ][price],
      extra:
        price < 3
          ? `<div class="sf-weigh"><span style="--w:${weigh(price) / Math.max(1.8, base / 95)}%;--c:${LIQUID.XLM}">${tr('Garantía: {0}', weigh(price))}</span><span style="--w:${100 / Math.max(1.8, base / 95)}%;--c:${LIQUID.USDC}">${tr('Deuda: {0}', 100)}</span><small>${!own?.owes ? tr('Números de ejemplo') : price ? tr('Simulación a partir de tu préstamo: aquí no se mueve nada') : tr('Tu garantía por cada 100 de deuda, leída de Blend')}</small></div>`
          : '',
      action: [tr('Bajar el precio'), tr('Bajarlo otra vez'), tr('Abrir la subasta'), tr('Volver a empezar')][price],
    }),
    act(fx) {
      price = (price + 1) % 4;
      moving = 0;
      pans[0].jar.fill = [0.92, 0.72, 0.52, 0][price];
      pans[1].jar.fill = price === 3 ? 0 : 0.5;
      if (price === 3) for (const { jar } of pans) splash(fx, jar, GOLD);
    },
    offer: () => (own?.owes ? tr('Ver mi préstamo') : tr('Pedir un préstamo real')),
    shot: () => ({ at: p.set(sx, sy + 2.5, sz).clone(), size: 9.5, face: FACE }),
    ready: () => price === 3,
    // un préstamo empieza con la balanza vacía; una devolución, con lo que había
    stage(kind) {
      price = 0;
      moving = 11;
      const full = kind === 'back';
      pans[0].jar.set(full ? 0.92 : 0);
      pans[1].jar.set(full ? 0.5 : 0);
      for (const { tag } of pans) tag.show('', '', '', 0);
    },
    cheer(fx, m) {
      if (!m) for (const { jar } of pans) splash(fx, jar, GOLD, 30);
      // la garantía entra por un lado y los dólares salen por el otro; al devolver, al revés
      if (m) {
        const you = pilot.clone().setY(pilot.y + 2),
          [c, d] = pans.map(({ jar }) => mouth(jar)),
          lent = m.kind === 'loan';
        const [left, right] = pans.map(({ jar }) => jar),
          N = 14,
          K = 10;
        left.open(lent ? 3.4 : 5.4, 'x');
        right.open(lent ? 5.6 : 3, 'x');
        // cada moneda que entra o sale mueve su frasco, y la balanza se inclina con ellos
        cash.XLM.send(lent ? you : c, lent ? c : you, WHITE, {
          n: N,
          lift: 6,
          span: 1.4,
          gap: 0.12,
          wait: lent ? 0.3 : 2.2,
          land: () => {
            left.fill = Math.max(0, Math.min(0.92, left.fill + ((lent ? 1 : -1) * 0.92) / N));
            if (lent) splash(fx, left, LIQUID.XLM, 5);
          },
        });
        cash.USDC.send(lent ? d : you, lent ? you : d, WHITE, {
          n: K,
          lift: 6,
          span: 1.4,
          gap: 0.14,
          wait: lent ? 2.6 : 0.3,
          land: () => {
            right.fill = Math.max(0, Math.min(0.5, right.fill + ((lent ? 1 : -1) * 0.5) / K));
            if (!lent) splash(fx, right, LIQUID.USDC, 5);
          },
        });
      }
      tint.set(GOLD);
      fx.wave(p.set(sx, sy + 1, sz), tint, 24, 1.2);
    },
    ask: {
      q: tr('¿Cómo podía evitar la subasta quien pidió prestado?'),
      options: [
        tr('Cambiando de wallet'),
        tr('Esperando sin hacer nada'),
        tr('Añadiendo garantía o devolviendo una parte'),
      ],
      answer: 2,
      why: tr('Con más garantía o menos deuda, la balanza vuelve a inclinarse a su favor y nadie puede subastar.'),
    },
  });

  // 4. la máquina del tiempo: cuánto daría un depósito con la fórmula de este mercado, según los días y el dinero prestado
  const { x: mx, z: mz } = TIME_SITE,
    my = floor(mx, mz),
    dial = buildStand(TIME_SITE, my, 0),
    clock = dial.g;
  group.add(clock);
  const HUB = 8.6,
    RIM = 6.3,
    glow = (color: string, k = 1.5) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }),
    gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.8, roughness: 0.28 });
  add(clock, new THREE.CylinderGeometry(5.6, 6.2, 0.9, 8), stone, 0, 0.1);
  add(clock, new THREE.CylinderGeometry(3.6, 4.2, 0.7, 8), stone, 0, 0.8);
  add(clock, new THREE.TorusGeometry(RIM, 0.46, 14, 72), metal, 0, HUB);
  add(clock, new THREE.TorusGeometry(RIM - 0.62, 0.1, 8, 72), glow('#5ad7ff'), 0, HUB);
  add(clock, new THREE.TorusGeometry(RIM + 0.62, 0.12, 8, 72), gold, 0, HUB);
  const vortex = new THREE.Mesh(
    new THREE.CircleGeometry(RIM - 0.5, 64),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 } },
      vertexShader:
        'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform float uT; void main() { float r = length(vP), a = atan(vP.y, vP.x), s = sin(a * 3.0 + 9.0 * sqrt(r) - uT * 2.0) * 0.5 + 0.5, f = sin(a * 7.0 - 14.0 * sqrt(r) + uT * 3.1) * 0.5 + 0.5;
      vec3 c = mix(vec3(0.07, 0.05, 0.3), vec3(0.16, 0.55, 0.95), s * s * r) + vec3(0.5, 0.32, 0.95) * f * f * (1.0 - r) * 0.7; gl_FragColor = vec4(c * mix(0.3, 0.75, r), 0.92 * smoothstep(1.0, 0.9, r)); }`,
    }),
  );
  vortex.position.y = HUB;
  clock.add(vortex);
  // una luz por mes: se encienden según pasa el año
  const months = Array.from({ length: 12 }, (_, i) => {
    const a = Math.PI / 2 - ((i + 1) / 12) * Math.PI * 2;
    return add(
      clock,
      new THREE.SphereGeometry(0.42, 14, 10),
      glow('#2c4a78', 1),
      Math.cos(a) * RIM,
      HUB + Math.sin(a) * RIM,
      0.46,
    );
  }) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  const hand = (long: number, wide: number) => {
      const g = new THREE.Group();
      g.position.set(0, HUB, 0.5);
      add(g, new THREE.BoxGeometry(wide, long, 0.16), glow(GOLD, 1.15), 0, long / 2 - 0.4);
      clock.add(g);
      return g;
    },
    slow = hand(5, 0.42),
    fast = hand(3.4, 0.28);
  add(clock, new THREE.SphereGeometry(0.6, 16, 12), gold, 0, HUB, 0.5);
  /** un frasco de la máquina: `x` hacia la derecha y `z` hacia quien mira */
  const post = (color: string, fill: number, size: number, x: number, z: number, y: number, slab = 0) => {
    const jar = buildJar(color, fill, size);
    jar.group.position.set(x, y, z);
    if (slab) add(clock, slabGeo, stone, x, y / 2 - 0.2, z).scale.set(slab, y + 0.4, slab);
    clock.add(jar.group);
    jars.push(jar);
    jar.cork.visible = false;
    return jar;
  };
  const won = post(GREEN, 0, 4.6, 0, 3, 1.1),
    mine = post(LIQUID.USDC, 0.5, 3, -8.2, 2, 0.8, 2),
    lentOut = post(ORANGE, 0.07, 3, 8.2, 2, 0.8, 2);
  const sign = (size: number, x: number, y: number, z: number) => {
      const s = buildTag(size);
      s.sprite.position.set(x, y, z);
      clock.add(s.sprite);
      return s;
    },
    dayTag = sign(8, 0, 17, 0.5),
    gainTag = sign(6.4, 0, 7.6, 3.6),
    mineTag = sign(5, -8.2, 5.2, 2),
    lentTag = sign(5, 8.2, 5.2, 2);
  /** `use` vacío: el de hoy, leído de la red */
  const time = { days: 30, use: null as number | null, play: 0, far: false, spin: 0, rain: 0 },
    YEAR_IN = 5.4;
  const short = (x: number, d = 2) => x.toLocaleString(LOCALE, { maximumSignificantDigits: x >= 100 ? 4 : d + 1 });
  const future = () => {
    const v = own ? (own.main.lent ? own.main : own.vaults.USDC) : null;
    if (!v) return null;
    const put = v.lent || 500,
      now = v.supplied ? v.borrowed / v.supplied : 0,
      u = time.use ?? now,
      gain = (days: number, x: number) => ahead(v.curve, x, v.share, put, days);
    return {
      coin: v.coin,
      real: !!v.lent,
      put,
      now,
      u,
      got: gain(time.days, u),
      most: gain(365, 0.95),
      yearly: supplyRate(v.curve, u, v.share),
    };
  };
  const said = (): Record<string, string> => {
    const f = future();
    return {
      days: time.days === 365 ? tr('1 año') : tr('{0} días', time.days),
      use: f ? `${tr('{0} %', Math.round(f.u * 100))}${time.use === null ? ` (${tr('hoy')})` : ''}` : '…',
      gain: f ? `+${short(f.got)} ${f.coin}` : '…',
      rate: f ? tr('{0} % al año', short(f.yearly * 100, 1)) : '',
    };
  };
  pois.push({
    name: tr('La máquina del tiempo'),
    at: new THREE.Vector3(mx, my + 17, mz),
    near: 14,
    walls: [
      [mx, mz, 5.8],
      [mx + 3, mz, 4.4],
      [mx + 2, mz + 8.2, 2.4],
      [mx + 2, mz - 8.2, 2.4],
    ],
    hold: YEAR_IN + 2.6,
    id: () => {
      const f = future();
      return `tiempo${f ? `${f.coin}${f.real ? f.put.toFixed(2) : ''}` : ''}`;
    },
    card() {
      const f = future(),
        s = said();
      return {
        text: !f
          ? tr('Leyendo el mercado en Stellar…')
          : time.far
            ? tr('En un año, con el {0} % prestado: +{1}.', Math.round(f.u * 100), `${short(f.got)} ${f.coin}`)
            : f.real
              ? tr('¿Cuánto ganaría tu depósito de {0}? Mueve los controles o adelanta un año.', amount(f.put, f.coin))
              : tr('¿Cuánto ganaría un depósito de {0}? Mueve los controles o adelanta un año.', amount(f.put, f.coin)),
        action: f ? tr('Adelantar un año') : undefined,
        extra: !f
          ? ''
          : `<div class="sf-dials"><label><span>${tr('Tiempo')}<output data-out="days">${s.days}</output></span><input type="range" data-dial="days" min="0" max="365" value="${time.days}"></label>
          <label><span>${tr('Prestado')}<output data-out="use">${s.use}</output></span><input type="range" data-dial="use" min="0" max="95" value="${Math.round(f.u * 100)}"></label></div>
          <p class="sf-gain"><b data-out="gain">${s.gain}</b><span data-out="rate">${s.rate}</span></p><p class="sf-sim">${tr('Simulación con la fórmula de intereses de este mercado de pruebas. Aquí no se mueve dinero.')}</p>`,
      };
    },
    dial(name, value) {
      if (name === 'days') time.days = value;
      else if (name === 'use') time.use = value / 100;
      time.play = 0;
      time.far = false;
      return said();
    },
    act(fx) {
      time.play = YEAR_IN;
      time.days = 0;
      time.far = (future()?.u ?? 0) >= 0.6;
      won.set(0);
      tint.set('#5ad7ff');
      fx.wave(p.set(mx, my + 0.6, mz), tint, 22, 1.2);
    },
    shot: () => ({ at: new THREE.Vector3(mx, my + 3.4, mz), size: 11, face: dial.side }),
    ready: () => time.far && !time.play,
    cheer(fx) {
      const at = mouth(won);
      tint.set(GREEN);
      fx.wave(p.set(mx, my + 0.6, mz), tint, 24, 1.2);
      for (let i = 0; i < 30; i++)
        fx.spark(
          at,
          v
            .randomDirection()
            .multiplyScalar(3 + Math.random() * 5)
            .setY(5 + Math.random() * 7),
          tint,
          0.9,
          0.9,
        );
    },
    ask: {
      q: tr('¿Qué hace crecer más tus intereses?'),
      options: [tr('Mirar los frascos'), tr('Que suba el precio de XLM'), tr('Que más gente pida prestado')],
      answer: 2,
      why: tr(
        'Los intereses los pagan quienes piden prestado. Cuanta más gente pide, más cobra el mercado y más te toca.',
      ),
    },
  });
  /** mueve la máquina: agujas, luces, frascos y letreros */
  function tickTime(dt: number, near: boolean) {
    const f = future(),
      on = near && f ? 1 : 0,
      busy = time.play > 0;
    if (busy) {
      time.play = Math.max(0, time.play - dt);
      const k = 1 - time.play / YEAR_IN;
      time.days = Math.round(365 * (k * k * (3 - 2 * k)));
    }
    time.spin += dt * (busy ? 7 : 0.5);
    vortex.material.uniforms.uT.value = time.spin;
    const turn = (-time.days / 365) * Math.PI * 2;
    slow.rotation.z += (turn - slow.rotation.z) * Math.min(1, dt * 12);
    fast.rotation.z += (turn * 12 - fast.rotation.z) * Math.min(1, dt * 12);
    months.forEach((m, i) => {
      const lit = time.days >= ((i + 1) / 12) * 365 - 0.5;
      if (m.userData.lit !== lit) {
        m.userData.lit = lit;
        m.material.color.set(lit ? GOLD : '#2c4a78').multiplyScalar(lit ? 1.7 : 1);
        m.scale.setScalar(lit ? 1.3 : 1);
      }
    });
    if (f) {
      // la altura va por raíz: así también se ve lo poco que se gana con el uso de hoy. La cantidad exacta la dice el letrero
      won.fill = f.got > 0 && f.most > 0 ? 0.05 + 0.85 * Math.sqrt(Math.min(1, f.got / f.most)) : 0;
      mine.tint(LIQUID[f.coin]);
      mine.fill = 0.72;
      lentOut.fill = 0.04 + f.u * 0.86;
      // quien pide prestado paga los intereses: del frasco naranja sale lo que llega al verde
      if (near && f.u > 0 && (time.rain -= dt) < 0) {
        time.rain = busy ? 0.34 - f.u * 0.26 : 2.4;
        drip.send(mouth(lentOut), mouth(won), ORANGE, {
          n: busy ? 2 : 1,
          lift: 3.4,
          span: busy ? 0.8 : 1.5,
          gap: 0.06,
          size: 0.9,
          to: GREEN,
        });
      }
      const day = busy ? Math.floor(time.days / 5) * 5 : time.days;
      dayTag.show(day === 365 ? tr('1 año') : tr('Día {0}', day), tr('Simulación'), GOLD, on);
      gainTag.show(`+${short(f.got)} ${f.coin}`, tr('de intereses'), '#5cf08f', on);
      mineTag.show(amount(f.put, f.coin), f.real ? tr('Tu depósito') : tr('Ejemplo'), LIQUID[f.coin], on);
      lentTag.show(tr('{0} %', Math.round(f.u * 100)), tr('Prestado'), '#ffb56b', on);
    }
    for (const s of [dayTag, gainTag, mineTag, lentTag]) s.tick(dt);
  }

  // burbujas que suben por todo el laboratorio: una sola llamada de dibujo, el movimiento lo hace la tarjeta
  const n = 46,
    seeds = new Float32Array(n * 4).map(() => r()),
    bubbleGeo = new THREE.InstancedBufferGeometry(),
    ball = new THREE.IcosahedronGeometry(1, 3);
  bubbleGeo.setAttribute('position', ball.attributes.position);
  bubbleGeo.setAttribute('normal', ball.attributes.normal);
  bubbleGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  bubbleGeo.instanceCount = n;
  const bubbles = new THREE.Mesh(
    bubbleGeo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uC: { value: accent } },
      vertexShader: `attribute vec4 aSeed; uniform float uT; varying float vF; varying vec3 vC; void main() { float k = fract(aSeed.y + uT * (0.012 + aSeed.w * 0.016)), a = aSeed.x * 6.283, d = 18.0 + aSeed.z * 105.0, s = (0.35 + aSeed.w * 1.3) * smoothstep(0.0, 0.08, k) * smoothstep(1.0, 0.9, k);
      vec3 c = vec3(cos(a) * d + sin(uT * 0.4 + aSeed.x * 40.0) * 2.0, -3.0 + k * 52.0, sin(a) * d + cos(uT * 0.33 + aSeed.y * 40.0) * 2.0); vec4 m = modelViewMatrix * vec4(position * s + c, 1.0); vF = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-m.xyz)));
      vC = aSeed.z < 0.5 ? vec3(0.2, 0.9, 0.42) : aSeed.z < 0.75 ? vec3(0.3, 0.65, 1.0) : vec3(0.72, 0.42, 1.0); gl_Position = projectionMatrix * m; }`,
      fragmentShader:
        'varying float vF; varying vec3 vC; void main() { gl_FragColor = vec4(vC * pow(clamp(vF, 0.0, 1.0), 2.6) * 0.75, 1.0); }',
    }),
  );
  bubbles.frustumCulled = false;
  group.add(bubbles);

  const p = new THREE.Vector3(),
    v = new THREE.Vector3(),
    tint = new THREE.Color();
  function splash(fx: Effects, jar: Jar, color: string, power = 16) {
    jar.group.getWorldPosition(p);
    const size = jar.group.getWorldScale(v).y;
    p.y += size;
    tint.set(color);
    for (let i = 0; i < power; i++)
      fx.spark(
        p,
        v
          .randomDirection()
          .multiplyScalar(3 + Math.random() * 5)
          .setY(5 + Math.random() * 7),
        tint,
        0.7 + Math.random() * 0.8,
        0.9,
      );
  }
  const ring = (fx: Effects, jar: Jar, color: string) => {
    tint.set(color);
    fx.wave(p.copy(jar.group.position).setY(jar.group.position.y + 0.4), tint, 20, 1.2);
  };
  /** chorro que cae dentro del frasco mientras sube */
  function pour(fx: Effects, jar: Jar, color: string) {
    const size = jar.group.scale.y;
    p.copy(jar.group.position);
    p.y += size * 1.75;
    p.x += (Math.random() - 0.5) * size * 0.14;
    p.z += (Math.random() - 0.5) * size * 0.14;
    tint.set(color);
    fx.spark(p, v.set(0, -size * 0.6, 0), tint, 0.5 + size * 0.07, 0.55);
  }
  const corkHome = 0;
  return {
    group,
    pois,
    stands: [dial],
    wall: 10,
    power(k) {
      main.fill = 0.12 + k * 0.8;
      popped = 0;
      main.cork.position.y = corkHome;
      main.cork.rotation.set(0, 0, 0);
      main.cork.visible = true;
    },
    solved() {
      popped = 0.001;
    },
    live(s, now) {
      own = s;
      const own1 = s?.main,
        g = own1?.lent ? grownTo(own1, now) : null;
      // la altura compara activos distintos por su valor en XLM
      if (soak <= 0) bank.fill = level(g ? (g.lent * own1!.price) / s!.vaults.XLM.price : 0);
      flow = g ? own1!.rate : 0;
      if (soak <= 0) {
        if (own1?.lent) shade = LIQUID[own1.coin];
        else if (bank.rising() > -0.01) shade = GOLD;
      } // al retirar, se vacía con su color
      bank.tint(shade);
      halo.color.set(shade).multiplyScalar(1.3);
      const j = fillJars(g?.earned ?? 0, jarSize(flow));
      small.forEach(({ jar }, i) => {
        jar.fill = j.levels[i] * 0.94;
      });
      had = g ? j.full : 0;
      base = s?.owes ? Math.min(400, Math.round(health(s.loan) * LINE)) : 170;
      const [c, d] = pans,
        on = s?.owes && !price ? 1 : 0;
      c.tag.show(on ? amount(s!.loan.collateral, 'XLM') : '', tr('Tu garantía'), LIQUID.XLM, on);
      d.tag.show(on ? amount(s!.loan.debt, 'USDC') : '', tr('Tu deuda'), '#8fc1ff', on);
    },
    tick(t, dt, me, fx) {
      for (const j of jars) j.tick(t, dt);
      if (soak > 0) soak -= dt;
      tickTime(dt, Math.hypot(me.x - mx, me.z - mz) < 55);
      pilot.copy(me);
      drip.tick(dt);
      tickCash(dt);
      bankTag.tick(dt);
      for (const { tag } of pans) tag.tick(dt);
      wheel.rotation.y = t * 0.45;
      wheel.position.y = wy + 14.4 + Math.sin(t * 1.1) * 0.3;
      for (const arm of wheel.children) arm.rotation.y = -wheel.rotation.y + Math.sin(t * 0.8 + arm.position.x) * 0.35;
      // sin cambios, una gota de vez en cuando recuerda para qué sirve el arco
      if (traded > 0) {
        traded -= dt;
        if (traded <= 0) idle = 6;
      } else if ((idle -= dt) < 0 && Math.hypot(me.x - wx, me.z - wz) < 45) {
        idle = 1.6;
        drip.send(mouth(gives), mouth(gets), LIQUID.XLM, { n: 3, lift: 5.4, span: 1.5, gap: 0.16, to: LIQUID.USDC });
      }
      for (const [j, c] of [
        [main, GREEN],
        [bank, shade],
        [orange, GOLD],
      ] as const)
        if (j.rising() > 0.015) for (let i = 0; i < 2; i++) pour(fx, j, c);
      // los intereses: gotas verdes en el frasquito que toca, un destello al llenarse y la tanda completa vuelve al grande
      if (flow) {
        const i = had % JARS;
        // los intereses llegan volando desde el gran frasco del pool
        if ((rain -= dt) < 0 && Math.hypot(me.x - BANK_SITE.x, me.z - BANK_SITE.z) < 60) {
          rain = 0.55;
          const from = p.set(0, main.group.position.y + 16, 0).clone(),
            to = mouth(small[i].jar);
          [0.7, 0.48, 0.3].forEach((size, j) =>
            drip.send(from, to, GREEN, { n: 1, lift: 10, span: 2.2, size, wait: j * 0.045 }),
          );
        }
        if (Math.random() < dt * 9) pour(fx, small[i].jar, GREEN);
        if (seen >= 0 && had > seen) {
          const last = small[(had - 1) % JARS].jar;
          splash(fx, last, GREEN, 14);
          ring(fx, last, GREEN);
          if (!(had % JARS)) {
            splash(fx, bank, shade, 34);
            for (const { jar } of small) {
              splash(fx, jar, GREEN, 6);
              drip.send(mouth(jar), mouth(bank), GREEN, { n: 7, lift: 3.4, span: 0.9, gap: 0.07, to: shade });
            }
          }
        }
        seen = had;
      } else seen = -1;
      bubbles.material.uniforms.uT.value = t;
      // mientras se mueve dinero, pesa lo que hay en cada frasco; al terminar una devolución vuelve el ejemplo
      const live = moving > 0;
      if (live && (moving -= dt) <= 0 && !own?.owes) {
        pans[0].jar.fill = 0.92;
        pans[1].jar.fill = 0.5;
      }
      const heavy = live
        ? Math.max(-1, Math.min(1.25, ((pans[0].jar.fill / 0.92) * base) / 100 - pans[1].jar.fill / 0.5))
        : price === 3
          ? 0
          : (weigh(price) - 100) / 100;
      tilt += (heavy * 0.32 - tilt) * Math.min(1, dt * 2);
      beam.rotation.z = tilt + Math.sin(t * 1.3) * 0.012;
      for (const { p: pan } of pans) pan.rotation.z = -beam.rotation.z;
      // el corcho salta y el frasco hace de fuente
      if (popped) {
        popped += dt;
        main.cork.position.y = corkHome + popped * 2.2 - popped * popped * 0.35;
        main.cork.rotation.set(popped * 3, 0, popped * 2);
        main.cork.visible = popped < 5;
        if (popped < 7)
          for (let i = 0; i < 3; i++) {
            p.set(0, main.group.position.y + 18, 0);
            tint.set([GREEN, BLUE, PURPLE, ORANGE][Math.floor(Math.random() * 4)]);
            fx.spark(
              p,
              v.set((Math.random() - 0.5) * 13, 20 + Math.random() * 12, (Math.random() - 0.5) * 13),
              tint,
              1.8 + Math.random() * 1.6,
              1.9,
            );
          }
      }
      let order = 0;
      for (const d of drops) {
        if (d.state === 'in') continue;
        d.phase += dt * (d.state === 'follow' ? 7 : 3.4);
        const hop = Math.abs(Math.sin(d.phase)),
          away = Math.hypot(d.at.x - POOL_SITE.x, d.at.z - POOL_SITE.z);
        if (d.state === 'jump') {
          d.k = Math.min(1, d.k + dt / 0.95);
          const e = d.k;
          d.group.position.lerpVectors(d.from, p.copy(pool.group.position).setY(pool.group.position.y + 5.5), e);
          d.group.position.y += Math.sin(e * Math.PI) * 5;
          d.group.scale.setScalar(1.15 * (1 - 0.45 * e));
          d.group.rotation.x = e * 6.28;
          if (e === 1) {
            d.state = 'in';
            d.group.visible = false;
            pool.fill = 0.06 + (saved() / DROPS) * 0.84;
            splash(fx, pool, GREEN);
          }
          continue;
        }
        if (d.state === 'idle' && Math.hypot(me.x - d.at.x, me.z - d.at.z) < 5.5) {
          d.state = 'follow';
          tint.set(GREEN);
          fx.wave(p.copy(d.at).setY(d.at.y + 0.3), tint, 5, 0.6);
        }
        if (d.state === 'follow' && away < 11) {
          d.state = 'jump';
          d.k = 0;
          d.from.copy(d.group.position);
          continue;
        }
        // quien sigue forma fila detrás; quien espera da vueltas por su sitio
        const goal =
          d.state === 'follow'
            ? p.set(me.x, 0, me.z)
            : p.set(d.home.x + Math.cos(t * 0.25 + d.phase * 0.02) * 3, 0, d.home.z + Math.sin(t * 0.25) * 3);
        v.copy(goal).sub(d.at).setY(0);
        const dist = v.length(),
          stop = d.state === 'follow' ? 2.6 + order++ * 1.5 : 0.4;
        if (dist > stop) {
          d.at.addScaledVector(v.divideScalar(dist), Math.min(dist - stop, (d.state === 'follow' ? 17 : 1.6) * dt));
          const want = Math.atan2(v.x, v.z);
          d.yaw += Math.atan2(Math.sin(want - d.yaw), Math.cos(want - d.yaw)) * Math.min(1, dt * 7);
        }
        d.at.y = floor(d.at.x, d.at.z);
        d.group.position.copy(d.at).y += hop * (d.state === 'follow' ? 1.1 : 0.5);
        d.group.rotation.y = d.yaw;
        const s = 0.9 + hop * 0.22;
        d.group.scale.set(1.15 / Math.sqrt(s), 1.15 * s, 1.15 / Math.sqrt(s));
      }
    },
  };
}

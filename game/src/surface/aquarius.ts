// Lo propio del mundo de Aquarius: mareas de noche violeta y agua que brilla. En el centro una ánfora flotante llena una fuente, y hay tres
// sitios: el manantial (el pool real de XLM y AQUA, con sus premios), la marea de los votos y el glaciar de ICE. Las reglas de votos y de
// ICE son las de docs.aqua.network. Las formas son nuestras; su logo solo aparece, sin tocar, en el letrero de la entrada (`sign.ts`).
import * as THREE from 'three';
import { LOCALE, tr } from '../i18n';
import type { AquaState } from '../chain/aqua';
import { loadWallet } from '../chain/session';
import { digits } from '../world/blendCoins';
import { AQUA_TINT, CAP, drippedTo, FLOOR, iceFor, prizeFor } from '../world/tides';
import { buildCoins, TINT } from './coins';
import type { Extra, ExtraContext, Poi } from './extras';
import { PAD } from './ground';
import { buildKit, ease, flat, glows } from './kit';
import { buildStream } from './stream';

const SEA = '#2fe3ee',
  FOAM = '#d9fbff',
  PLUM = '#872ab0',
  PINK = '#ff8fe6',
  GOLD = '#ffd35a',
  ICE = '#bdeaff',
  WHITE = '#ffffff',
  AGAIN = 20;
export const SPRING_SITE = { x: -36, z: 62 },
  VOTE_SITE = { x: 38, z: 62 },
  ICE_SITE = { x: 0, z: -56 };
const num = (x: number, d = 1) => x.toLocaleString(LOCALE, { maximumFractionDigits: d }),
  percent = (x: number, d = 1) => tr('{0} %', num(x, d));

export function buildAquarius({ floor, surface }: ExtraContext): Extra {
  const group = new THREE.Group(),
    pois: Poi[] = [],
    clock = { value: 0 },
    v = new THREE.Vector3(),
    tint = new THREE.Color();
  const stone = new THREE.MeshStandardMaterial({ color: '#5b3a8c', roughness: 0.8, flatShading: true }),
    metal = new THREE.MeshStandardMaterial({ color: '#f0dcff', roughness: 0.28, metalness: 0.7 });
  const plum = new THREE.MeshStandardMaterial({
    color: PLUM,
    roughness: 0.22,
    metalness: 0.35,
    emissive: PLUM,
    emissiveIntensity: 0.4,
  });
  const kit = buildKit(group, floor, clock, stone, metal),
    { add, site, tag, tank, ring, burst } = kit;
  const { metal: metalOf, cash, tick: tickCash } = buildCoins<'XLM' | 'AQUA'>(group, ['XLM', 'AQUA']),
    drip = buildStream(new THREE.SphereGeometry(0.24, 10, 8), 120, false);
  group.add(drip.mesh);
  const pilot = new THREE.Vector3(),
    hands = () => pilot.clone().setY(pilot.y + 2);
  /** agua que corre por un tubo: `uK` es el caudal, de 0 (seco) a 1 */
  const flowing = (color = SEA, speed = 1) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uT: clock, uK: { value: 0 }, uC: { value: new THREE.Color(color) } },
      vertexShader: flat.vertexShader,
      fragmentShader: `varying vec2 vU; uniform float uT, uK; uniform vec3 uC; float h(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      void main() { if (uK < 0.02) discard; float a = n(vec2(vU.x * 16.0 - uT * ${(5 * speed).toFixed(1)}, vU.y * 7.0)), b = n(vec2(vU.x * 34.0 - uT * ${(9 * speed).toFixed(1)}, vU.y * 13.0)), foam = smoothstep(0.62, 0.86, a * 0.6 + b * 0.5);
        gl_FragColor = vec4(uC * (0.55 + a * 0.5) + vec3(0.85, 0.95, 1.0) * foam * 0.8, (0.55 + foam * 0.45) * uK * smoothstep(0.0, 0.04, vU.x) * smoothstep(1.0, 0.96, vU.x)); }`,
    });
  const hose = (to: THREE.Object3D, pts: THREE.Vector3[], thick: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, thick, 12), mat);
    m.renderOrder = 1;
    to.add(m);
    return m;
  };

  // ---------- el centro: la ánfora que nunca se vacía ----------
  const base = floor(0, 0) + 1.6,
    BOWL = 7.4;
  const rim = add(
    group,
    new THREE.LatheGeometry(
      [
        [BOWL + 0.9, 0],
        [BOWL + 1.1, 1.5],
        [BOWL + 0.5, 1.9],
        [BOWL - 0.1, 1.6],
        [BOWL - 0.3, 0.2],
      ].map(([r, h]) => new THREE.Vector2(r, h)),
      48,
    ),
    plum,
    0,
    base,
  );
  rim.castShadow = false;
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(BOWL, 56),
    new THREE.ShaderMaterial({
      uniforms: { uT: clock, uK: { value: 0 } },
      vertexShader: flat.vertexShader,
      // ondas que salen de donde cae el chorro
      fragmentShader: `varying vec2 vU; uniform float uT, uK; void main() { vec2 q = vU * 2.0 - 1.0, c = q - vec2(0.28, 0.0); float d = length(c), w = sin(d * 26.0 - uT * 5.0) * exp(-d * 1.5) + 0.4 * sin(q.x * 9.0 + uT) * sin(q.y * 11.0 - uT * 1.3), f = smoothstep(0.55, 1.1, w) + smoothstep(0.22, 0.05, d) * 0.7 + smoothstep(0.93, 1.0, length(q)) * 0.6;
      gl_FragColor = vec4(mix(vec3(0.07, 0.12, 0.42), vec3(0.12, 0.72, 0.85), 0.45 + 0.3 * w + uK * 0.2) + vec3(0.75, 0.95, 1.0) * f * (0.3 + uK * 0.5), 1.0); }`,
    }),
  );
  pond.rotation.x = -Math.PI / 2;
  pond.position.y = base + 1.35;
  group.add(pond);
  const jar = new THREE.Group(),
    clay = new THREE.MeshStandardMaterial({
      color: '#c9a2f5',
      roughness: 0.22,
      metalness: 0.25,
      emissive: PLUM,
      emissiveIntensity: 0.28,
      side: THREE.DoubleSide,
    });
  jar.scale.setScalar(1.28);
  group.add(jar);
  add(
    jar,
    new THREE.LatheGeometry(
      (
        [
          [0, -4.6],
          [1.1, -4.5],
          [1.25, -4.1],
          [0.8, -3.7],
          [2.3, -1.7],
          [2.9, 0.4],
          [2.5, 2.1],
          [1.2, 3.3],
          [1, 4.1],
          [1.6, 4.8],
          [1.45, 4.9],
          [0.8, 4.1],
        ] as const
      ).map(([r, h]) => new THREE.Vector2(r, h)),
      48,
    ),
    clay,
  );
  for (const h of [-0.7, 0.3, 1.3])
    add(
      jar,
      new THREE.TorusGeometry(h < 0 ? 2.72 : h < 1 ? 2.94 : 2.85, h === 0.3 ? 0.2 : 0.1, 10, 56),
      h === 0.3 ? glows(SEA, 1.1) : metal,
      0,
      h,
    ).rotation.x = Math.PI / 2;
  for (const s of [-1, 1])
    add(jar, new THREE.TorusGeometry(1.35, 0.24, 10, 28, Math.PI * 1.15), plum, 0, 2.9, s * 1.7).rotation.set(
      0,
      Math.PI / 2,
      s * 0.2,
    );
  const TILT = -1.95;
  jar.rotation.z = TILT;
  jar.position.set(-4.4, base + 15.6, 0);
  jar.updateMatrixWorld(true);
  const lip = jar.localToWorld(new THREE.Vector3(0, 4.7, 0)),
    fall = flowing(SEA, 1),
    pour = hose(
      group,
      [
        lip.clone(),
        lip.clone().add(v.set(1.2, -0.6, 0)),
        new THREE.Vector3(lip.x + 1.9, lip.y - 3.4, 0),
        new THREE.Vector3(2.1, base + 1.3, 0),
      ],
      0.85,
      fall,
    );
  fall.uniforms.uK.value = 0.35;
  // dos cintas de agua que la rodean y un surtidor por cada torre encendida
  const belts = [
    [8.6, 0.42],
    [10.2, 0.26],
  ].map(([r, w], i) => {
    const mat = flowing(i ? PINK : SEA, 0.7),
      m = new THREE.Mesh(new THREE.TorusGeometry(r, w, 10, 110), mat);
    mat.uniforms.uK.value = 0.6;
    m.position.set(0, base + 13.6, 0);
    m.renderOrder = 1;
    group.add(m);
    return { m, mat };
  });
  const jets = Array.from({ length: 4 }, (_, i) => {
    const a = ((i + 0.5) / 4) * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      mat = flowing(FOAM, 1);
    add(group, new THREE.CylinderGeometry(0.4, 0.7, 1.3, 10), metal, c * (BOWL + 0.4), base + 2.2, s * (BOWL + 0.4));
    hose(
      group,
      [
        [1, 2.8],
        [0.86, 7.4],
        [0.6, 8.6],
        [0.36, 6],
        [0.24, 1.4],
      ].map(([k, h]) => new THREE.Vector3(c * (BOWL + 0.4) * k, base + h, s * (BOWL + 0.4) * k)),
      0.26,
      mat,
    );
    return mat;
  });
  let power = 0,
    party = 0,
    spray = 0;

  // ---------- charcos sueltos hacia cada sitio: el agua salta de uno a otro (los caminos continuos son de Soroswap) ----------
  const step = { value: new THREE.Vector3(0, 0, 1e3) },
    puddle = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      uniforms: { uT: clock, uK: { value: 0 }, uMe: step },
      vertexShader:
        'attribute vec2 aP; varying vec2 vU, vP; varying vec3 vW; void main() { vU = uv; vP = aP; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // orilla irregular, una onda propia que se abre despacio y otra que sale de los pies de quien la pisa
      fragmentShader: `varying vec2 vU, vP; varying vec3 vW; uniform float uT, uK; uniform vec3 uMe; void main() { float d = length(vU), a = atan(vU.y, vU.x), s = vP.x, shore = 0.84 + 0.07 * sin(a * 3.0 + s) + 0.05 * sin(a * 5.0 - s * 2.0); if (d > shore) discard;
      float k = fract(uT * 0.35 + s), ring = smoothstep(0.09, 0.0, abs(d - k * shore)) * (1.0 - k), m = distance(vW.xz, uMe.xz), foot = smoothstep(4.5, 0.0, m) * smoothstep(0.35, 1.0, sin(m * 5.5 - uT * 9.0)), rim = smoothstep(shore - 0.13, shore - 0.03, d);
      gl_FragColor = vec4(mix(vec3(0.16, 0.86, 0.95), vec3(0.1, 0.3, 0.74), smoothstep(shore, 0.1, d)) * (0.8 + uK * 0.35) + vec3(0.8, 0.96, 1.0) * (ring * 0.45 + foot * 0.7 + rim * 0.5), 0.9); }`,
    });
  const trails = (
    [
      [PAD, { x: 0, z: 0 }, 13, 16, 1],
      [{ x: 0, z: 0 }, SPRING_SITE, 16, 11, -1],
      [{ x: 0, z: 0 }, VOTE_SITE, 16, 12, 1],
      [{ x: 0, z: 0 }, ICE_SITE, 16, 10, -1],
    ] as const
  ).map(([a, b, from, to, turn], n) => {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      d = Math.hypot(dx, dz),
      count = Math.round((d - from - to) / 5.4) + 1;
    return Array.from({ length: count }, (_, i) => {
      const along = from + ((d - from - to) * i) / (count - 1),
        k = i * 7 + n * 13,
        side = turn * (i % 2 ? 1 : -1) * (1.5 + (k % 3) * 0.6) + Math.sin((i / (count - 1)) * Math.PI) * turn * 5,
        x = a.x + (dx / d) * along - (dz / d) * side,
        z = a.z + (dz / d) * along + (dx / d) * side;
      return { r: 1.5 + ((k * 5) % 7) * 0.2, seed: k * 0.61, at: new THREE.Vector3(x, surface(x, z) + 0.3, z) };
    });
  });
  {
    const pos: number[] = [],
      uv: number[] = [],
      own: number[] = [],
      index: number[] = [],
      R = 5,
      A = 24;
    // cada charco se pega al suelo punto por punto; todos van en una sola malla
    for (const { r, seed, at } of trails.flat()) {
      const first = pos.length / 3;
      for (let i = 0; i <= R; i++)
        for (let j = 0; j < A; j++) {
          const k = i / R,
            a = (j / A) * Math.PI * 2,
            x = at.x + Math.cos(a) * k * r,
            z = at.z + Math.sin(a) * k * r;
          pos.push(x, surface(x, z) + 0.14, z);
          uv.push(Math.cos(a) * k, Math.sin(a) * k);
          own.push(seed, r);
          if (i < R) {
            const q = first + i * A + j,
              w = first + i * A + ((j + 1) % A);
            index.push(q, w, q + A, w, w + A, q + A);
          }
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aP', new THREE.Float32BufferAttribute(own, 2));
    geo.setIndex(index);
    const m = new THREE.Mesh(geo, puddle);
    m.renderOrder = 1;
    group.add(m);
  }
  let hop = 0,
    leap = 0;
  function tickTrails(dt: number, me: THREE.Vector3) {
    step.value.copy(me);
    if ((hop -= dt) > 0) return;
    hop = 0.75;
    leap++;
    for (const t of trails) {
      const i = leap % t.length;
      if (i && me.distanceTo(t[i].at) < 65)
        drip.send(t[i - 1].at, t[i].at, i % 3 ? SEA : FOAM, { n: 6, lift: 3.2, span: 0.72, gap: 0.035, size: 0.95 });
    }
  }

  // ---------- 1. el manantial: el pool de verdad ----------
  const spring = site(SPRING_SITE, Math.PI / 2),
    TALL = 7.4;
  let own: AquaState | null = null,
    asked = -1e3,
    asking = false,
    idle = 0,
    hold = 0;
  const read = async (now: number) => {
    asked = now;
    asking = true;
    try {
      const w = loadWallet();
      own = await (await import('../chain/aqua')).readAqua(w?.funded ? w.id : null);
    } catch {
      asked = now - AGAIN + 6; /* sin red: se intenta otra vez en unos segundos */
    }
    asking = false;
  };
  const xlm = tank(TINT.XLM, -7, spring.g, TALL, 2.4),
    aqua = tank(AQUA_TINT, 7, spring.g, TALL, 2.4),
    cup = tank(PINK, 0, spring.g, 3, 1.7, 1.5);
  xlm.set(0.5);
  aqua.set(0.5);
  cup.set(0.1);
  // la gota grande de donde caen los premios, alimentada por los dos tanques
  const bead = new THREE.Mesh(
    new THREE.LatheGeometry(
      Array.from({ length: 25 }, (_, i) => {
        const a = (i / 24) * Math.PI,
          s = Math.sin(a);
        return new THREE.Vector2(1.55 * s * Math.pow(Math.sin(a / 2), 1.6), Math.cos(a) * 2.1);
      }),
      36,
    ),
    new THREE.MeshStandardMaterial({
      color: AQUA_TINT,
      roughness: 0.08,
      metalness: 0.15,
      emissive: AQUA_TINT,
      emissiveIntensity: 0.55,
    }),
  );
  bead.position.set(0, 10.4, 0);
  bead.castShadow = true;
  spring.g.add(bead);
  const feeds = [-1, 1].map(s => {
    const mat = flowing(s < 0 ? TINT.XLM : AQUA_TINT, 0.8);
    hose(
      spring.g,
      [
        new THREE.Vector3(s * 7, TALL + 0.9, 0),
        new THREE.Vector3(s * 6.2, TALL + 4, 0),
        new THREE.Vector3(s * 3.4, TALL + 5, 0),
        new THREE.Vector3(s * 1, 10.9, 0),
      ],
      0.24,
      mat,
    );
    return mat;
  });
  const prizeTag = tag(spring.g, 6.4, 0, 6.9, 2.6),
    sideTags = [tag(spring.g, 5, -7, TALL + 3), tag(spring.g, 5, 7, TALL + 3)];
  const cupMouth = spring.fix(0, 4.6),
    beadAt = spring.fix(0, 8.6);
  pois.push({
    name: tr('El manantial de AQUA'),
    at: spring.world(0, 13.4),
    near: 13.5,
    walls: [
      [SPRING_SITE.x - 7, SPRING_SITE.z, 3.3],
      [SPRING_SITE.x + 7, SPRING_SITE.z, 3.3],
      [SPRING_SITE.x, SPRING_SITE.z, 2.7],
    ],
    lends: 'aqua',
    id: () => `manantial${own?.mine.shares ? 1 : 0}`,
    card: () => ({
      text: own?.mine.shares
        ? tr(
            'Tu aporte está trabajando en Aquarius. De la gota cae tu parte de los premios, segundo a segundo. Cóbrala cuando quieras.',
          )
        : tr(
            'Este pool es real y vive en la red de pruebas de Stellar. Pon XLM y AQUA para que otros puedan cambiarlos y te caerán premios en AQUA.',
          ),
    }),
    offer: () => (own?.mine.shares ? tr('Cobrar premios o retirar') : tr('Aportar al manantial')),
    shot: () => ({ at: spring.world(0, 2.4), size: 9.6, face: spring.side }),
    stage(kind) {
      hold = 9;
      if (kind === 'join') {
        xlm.set(0.3);
        aqua.set(0.3);
      }
      if (kind === 'leave') {
        xlm.set(0.85);
        aqua.set(0.85);
      }
      if (kind === 'claim') cup.set(0.95);
    },
    cheer(fx, m) {
      const kind = m?.kind ?? 'join',
        tops = [xlm.mouth(), aqua.mouth()],
        coins = ['XLM', 'AQUA'] as const;
      hold = 9;
      asked = -1e3;
      const send = (i: 0 | 1, put: boolean, wait = 0) => {
        cash[coins[i]].send(put ? hands() : tops[i], put ? tops[i] : hands(), WHITE, {
          n: 14,
          lift: 5.5,
          span: 1.3,
          gap: 0.1,
          wait,
          size: 1.15,
        });
      };
      const say = (i: 0 | 1, sign: string, x: number) =>
        sideTags[i].show(`${sign}${num(x, 2)}`, coins[i], i ? '#eec5ff' : '#ffe08a', 8);
      if (kind === 'get') {
        send(0, true);
        send(1, false, 1.6);
        if (m) {
          say(0, '', m.r.amount);
          say(1, '', m.r.got?.amount ?? 0);
        }
      } else if (kind === 'claim') {
        cup.fill = 0.06;
        cash.AQUA.send(cupMouth, hands(), WHITE, { n: 18, lift: 6, span: 1.4, gap: 0.09, size: 1.2 });
        burst(fx, cupMouth, PINK, 30);
        if (m) prizeTag.show(`+${num(m.r.amount, 7)} AQUA`, tr('premio cobrado'), '#ffc4f2', 8);
      } else {
        const put = kind !== 'leave';
        send(0, put);
        send(1, put, 0.3);
        xlm.fill = aqua.fill = put ? 0.85 : 0.35;
        if (m) {
          say(0, put ? '+' : '−', m.r.amount);
          say(1, put ? '+' : '−', m.r.got?.amount ?? 0);
        }
      }
      ring(fx, spring.world(0, 0.6), SEA, 16);
      burst(fx, tops[0], TINT.XLM, 14);
      burst(fx, tops[1], AQUA_TINT, 14);
    },
  });
  function tickSpring(t: number, dt: number, near: boolean) {
    bead.position.y = 10.4 + Math.sin(t * 1.3) * 0.2;
    bead.rotation.y = t * 0.5;
    for (const f of feeds) f.uniforms.uK.value = 0.75;
    hold -= dt;
    if (hold < 0) {
      xlm.fill = 0.55 + Math.sin(t * 0.5) * 0.03;
      aqua.fill = 0.55 - Math.sin(t * 0.5) * 0.03;
    }
    if (!near) return;
    const rate = own?.drip.rate ?? 0,
      won = own ? drippedTo(own.drip, Date.now()) : 0;
    // cada gota son dos segundos de premio: la copa se llena con treinta y vuelve a empezar
    if (hold < 0) cup.fill = rate ? 0.08 + 0.87 * ((won / rate / 60) % 1) : won > 1e-7 ? 0.6 : 0.08;
    if ((idle -= dt) < 0) {
      idle = rate ? 0.5 : 2.4;
      drip.send(beadAt, cupMouth, rate ? PINK : '#8a5cc0', { n: 1, lift: 0, span: 0.75, size: rate ? 1.5 : 0.9 });
    }
    if ((rate || won > 1e-7) && hold < 5) {
      const d = Math.min(6, digits(rate));
      prizeTag.show(
        `+${won.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d })} AQUA`,
        tr('tus premios, en vivo'),
        '#ffc4f2',
        0.6,
      );
    }
  }

  // ---------- 2. la marea de los votos ----------
  const vote = site(VOTE_SITE, Math.PI / 2),
    HIGH = 8.4,
    MOST = 14,
    level = (x: number) => Math.sqrt(x / MOST);
  const names = [tr('Mercado A'), tr('Mercado B'), tr('Tu mercado')],
    tones = ['#3f8cff', '#27d3b4', '#ff6fcf'],
    share = [6, 2, 0.3],
    prize = [0, 0, 0];
  const cells = tones.map((c, i) => {
    const x = (i - 1) * 6.9,
      it = tank(c, x, vote.g, HIGH, 2);
    it.set(level(share[i]));
    // la raya dorada es el mínimo para entrar en el reparto; la rosa, el tope
    for (const [at, color] of [
      [FLOOR, GOLD],
      [CAP, PINK],
    ] as const) {
      const m = add(vote.g, new THREE.TorusGeometry(2.1, 0.09, 8, 48), glows(color, 1.3), x, 0.9 + level(at) * HIGH);
      m.rotation.x = Math.PI / 2;
      m.castShadow = false;
    }
    const mat = flowing(AQUA_TINT, 1.1);
    hose(
      vote.g,
      [
        new THREE.Vector3((i - 1) * 1.6, 13.4, 0),
        new THREE.Vector3(x * 0.8, 13.2, 0),
        new THREE.Vector3(x, 11.6, 0),
        new THREE.Vector3(x, HIGH + 0.4, 0),
      ],
      0.34,
      mat,
    );
    return { it, mat, x, tag: tag(vote.g, 5.4, x, HIGH + 2.3, 3.2) };
  });
  const store = add(
    vote.g,
    new THREE.SphereGeometry(2.1, 36, 24),
    new THREE.MeshStandardMaterial({
      color: AQUA_TINT,
      roughness: 0.1,
      metalness: 0.2,
      emissive: AQUA_TINT,
      emissiveIntensity: 0.5,
    }),
    0,
    14.2,
  );
  const RUN = 4.4,
    poll = { play: 0, seen: false, last: 0 },
    mineText = () => {
      const x = share[2];
      return x < FLOOR
        ? tr('Le falta llegar al {0}', percent(FLOOR))
        : x > CAP
          ? tr('Pasa del tope: solo cuenta el {0}', percent(CAP))
          : tr('Entra en el reparto');
    };
  pois.push({
    name: tr('La marea de los votos'),
    at: vote.world(0, 18),
    near: 14,
    walls: cells.map(({ x }) => {
      const at = vote.world(x, 0);
      return [at.x, at.z, 3] as [number, number, number];
    }),
    hold: RUN + 1.4,
    id: () => `votos${poll.seen ? poll.last : ''}`,
    card: () => ({
      text: !poll.seen
        ? tr(
            'Quien tiene ICE vota por los mercados que necesitan liquidez. Sube los votos del tuyo y abre las compuertas.',
          )
        : poll.last < FLOOR
          ? tr('Tu mercado se quedó seco: con menos del {0} de los votos no hay premio. Súbelos.', percent(FLOOR))
          : poll.last > CAP
            ? tr('Tu mercado llegó al tope. Por encima del {0}, más votos no dan más premio.', percent(CAP))
            : tr(
                'Tu mercado recibió el {0} del premio del día. Con más votos recibiría más, hasta el tope.',
                percent(prizeFor(poll.last)),
              ),
      extra: `<div class="sf-dials one"><label><span>${tr('Votos para tu mercado')}<output data-out="votes">${percent(share[2])}</output></span><input type="range" data-dial="votes" min="0" max="${MOST * 10}" value="${Math.round(share[2] * 10)}"></label></div><p class="sf-gain"><span data-out="says">${mineText()}</span></p><p class="sf-sim">${tr('Simulación con las reglas de Aquarius. Aquí no se mueve dinero.')}</p>`,
      action: tr('Abrir las compuertas'),
    }),
    dial(_, x) {
      share[2] = x / 10;
      return { votes: percent(share[2]), says: mineText() };
    },
    act(fx) {
      poll.play = RUN;
      poll.last = share[2];
      poll.seen = true;
      cells.forEach((c, i) => {
        prize[i] = prizeFor(share[i]);
        if (prize[i])
          cash.AQUA.send(vote.world(c.x * 0.3, 13), c.it.mouth(), WHITE, {
            n: 2 + Math.round(prize[i] * 1.1),
            lift: 1.4,
            span: 1,
            gap: 0.14,
            wait: 0.5,
            size: 1.1,
          });
      });
      ring(fx, vote.world(0, 0.6), AQUA_TINT, 16);
    },
    shot: () => ({ at: vote.world(0, 3.4), size: 10.6, face: vote.side }),
    ready: () => poll.seen && poll.last >= FLOOR && !poll.play,
    cheer(fx) {
      cells.forEach((c, i) => burst(fx, c.it.mouth(), tones[i], 16));
      ring(fx, vote.world(0, 0.6), GOLD, 16);
    },
    ask: {
      q: tr('Un mercado tiene el 20 % de los votos. ¿Qué parte del premio recibe?'),
      options: [tr('El 20 %'), tr('El 10 %, que es el tope'), tr('Todo el premio')],
      answer: 1,
      why: tr(
        'El tope evita que un solo mercado se lleve casi todo. Y con menos del 0,5 % de los votos no se recibe nada.',
      ),
    },
  });
  function tickVote(t: number, dt: number, near: boolean) {
    poll.play = Math.max(0, poll.play - dt);
    store.scale.setScalar(
      1 + Math.sin(t * 1.7) * 0.03 - (poll.play ? 0.14 * Math.sin((1 - poll.play / RUN) * Math.PI) : 0),
    );
    cells.forEach((c, i) => {
      c.it.fill = level(share[i]);
      const on = poll.play > 0.5 && poll.play < RUN - 0.3 && prize[i] ? 1 : 0,
        u = c.mat.uniforms.uK;
      u.value += (on * (0.45 + (prize[i] / CAP) * 0.55) - u.value) * Math.min(1, dt * 5);
      if (near)
        c.tag.show(
          poll.play && poll.play < RUN - 1.4
            ? prize[i]
              ? `+${percent(prize[i])}`
              : tr('Sin premio')
            : percent(share[i]),
          poll.play && poll.play < RUN - 1.4 ? tr('del premio del día') : names[i],
          poll.play ? '#ffe08a' : ['#a9cbff', '#a4f3e2', '#ffc2ec'][i],
          0.6,
        );
    });
  }

  // ---------- 3. el glaciar de ICE ----------
  const berg = site(ICE_SITE, Math.PI / 2),
    LOCK = 1000,
    frost = { months: 12, left: 0, state: 0, t: 99, size: 0 },
    SHOW = 4.6; // 0: libre · 1: congelado · 2: pasó el tiempo
  const ice = new THREE.MeshStandardMaterial({
    color: ICE,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.72,
    emissive: '#5fb8ff',
    emissiveIntensity: 0.32,
    flatShading: true,
    envMapIntensity: 2.4,
  });
  add(berg.g, new THREE.CylinderGeometry(6, 7, 0.9, 8), stone, 0, 0.1);
  add(berg.g, new THREE.CylinderGeometry(2.2, 3, 1.4, 8), plum, 0, 1.1);
  const heart = new THREE.Group();
  heart.position.set(0, 4.6, 0);
  berg.g.add(heart);
  add(heart, new THREE.CylinderGeometry(2.1, 2.1, 0.45, 48), metalOf.AQUA).rotation.x = Math.PI / 2;
  const spikes = Array.from({ length: 26 }, (_, i) => {
    const a = i * 2.4,
      far = i < 8 ? 1.9 : 3 + (i % 4) * 0.6,
      tall = i < 8 ? 11.5 - i * 0.55 : 7.6 - (i % 5) * 1.05,
      m = add(
        berg.g,
        new THREE.ConeGeometry(1.35 - (i % 3) * 0.2, 1, 6).translate(0, 0.5, 0),
        ice,
        Math.cos(a) * far,
        0.5,
        Math.sin(a) * far,
      );
    m.rotation.set(Math.sin(a) * 0.09 * far, a, -Math.cos(a) * 0.09 * far);
    m.castShadow = i % 2 === 0;
    return { m, tall, wait: (i % 6) * 0.05 };
  });
  const iceTag = tag(berg.g, 7.6, 0, 11.6, 4),
    amount = (months: number) => num(LOCK * iceFor(months), 0);
  const spoken = (): Record<string, string> => ({
    months: frost.months === 1 ? tr('1 mes') : tr('{0} meses', frost.months),
    ice: `${amount(frost.months)} ICE`,
    times: tr('{0} veces tu AQUA', num(iceFor(frost.months), 2)),
  });
  pois.push({
    name: tr('El glaciar de ICE'),
    at: berg.world(0, 13),
    near: 13,
    walls: [[ICE_SITE.x, ICE_SITE.z, 6.6]],
    hold: SHOW + 1,
    id: () => `hielo${frost.state}`,
    card() {
      const s = spoken();
      return {
        text: [
          tr(
            'Al bloquear AQUA recibes ICE, tu poder de voto. Cuanto más tiempo lo bloqueas, más recibes: hasta diez veces.',
          ),
          tr(
            'Tus {0} AQUA quedaron bloqueados y tienes {1} ICE para votar. ¿Qué pasa con el tiempo?',
            num(LOCK, 0),
            amount(frost.months),
          ),
          tr(
            'El ICE se derritió poco a poco hasta quedar en {0}. Terminó el plazo y tu AQUA vuelve a estar libre.',
            num(LOCK, 0),
          ),
        ][frost.state],
        extra: `${frost.state ? '' : `<div class="sf-dials one"><label><span>${tr('Tiempo bloqueado')}<output data-out="months">${s.months}</output></span><input type="range" data-dial="months" min="1" max="36" value="${frost.months}"></label></div><p class="sf-gain"><b>${num(LOCK, 0)} AQUA → <span data-out="ice">${s.ice}</span></b><span data-out="times">${s.times}</span></p>`}<p class="sf-sim">${tr('Simulación con la fórmula de Aquarius. Aquí no se mueve dinero.')}</p>`,
        action: [tr('Congelar mi AQUA'), tr('Dejar pasar el tiempo'), tr('Volver a empezar')][frost.state],
      };
    },
    dial(_, x) {
      frost.months = x;
      return spoken();
    },
    act(fx) {
      frost.state = (frost.state + 1) % 3;
      frost.t = 0;
      if (frost.state === 1) {
        frost.left = frost.months;
        burst(fx, berg.world(0, 4.6), ICE, 40);
        ring(fx, berg.world(0, 0.8), ICE, 18);
      }
      if (!frost.state) {
        frost.left = 0;
        frost.t = 99;
      }
    },
    shot: () => ({ at: berg.world(0, 2.2), size: 9.6, face: berg.side }),
    ready: () => frost.state === 2 && frost.t > SHOW,
    cheer(fx) {
      burst(fx, berg.world(0, 6), ICE, 40);
      ring(fx, berg.world(0, 0.8), SEA, 18);
    },
    ask: {
      q: tr('Bloqueaste AQUA por un año y pasaron seis meses. ¿Cómo está tu ICE?'),
      options: [tr('Creció'), tr('Tienes menos que al principio'), tr('Igual que el primer día')],
      answer: 1,
      why: tr(
        'El ICE depende del tiempo que falta, así que baja cada día. Para conservar tu voto puedes alargar el plazo.',
      ),
    },
  });
  function tickIce(t: number, dt: number, near: boolean) {
    frost.t += dt;
    const melting = frost.state === 2;
    if (melting) frost.left = frost.months * (1 - ease(Math.min(1, Math.max(0, frost.t - 0.4) / (SHOW - 0.8))));
    const want =
      frost.state === 1
        ? ((iceFor(frost.left) - 1) / 9) * 0.65 + 0.35
        : melting
          ? (frost.left / 36) * 0.65 + 0.35 * Math.min(1, frost.left)
          : 0;
    frost.size += (want - frost.size) * Math.min(1, dt * (melting ? 9 : 3));
    for (const { m, tall, wait } of spikes) {
      const k = Math.max(0.001, Math.min(1.1, frost.size * 1.15 - wait)),
        pop = frost.state === 1 && frost.t < 2 ? 1 + Math.sin(frost.t * 9) * 0.08 * Math.exp(-frost.t * 2.4) : 1;
      m.visible = k > 0.02;
      m.scale.set(0.5 + k * 0.7, k * tall * pop, 0.5 + k * 0.7);
    }
    heart.rotation.y += dt * (frost.state === 1 ? 0.12 : 0.9);
    heart.position.y = 4.6 + (frost.state === 1 ? 0 : Math.sin(t * 1.4) * 0.22);
    if (melting && frost.t < SHOW && (idle -= dt) < 0) {
      idle = 0.06;
      const a = Math.random() * 6.28,
        d = 2 + Math.random() * 2.4;
      drip.send(
        berg.world(Math.cos(a) * d, 2 + Math.random() * 4 * frost.size, Math.sin(a) * d),
        berg.world(Math.cos(a) * d * 1.2, 0.5, Math.sin(a) * d * 1.2),
        ICE,
        { n: 1, lift: 0, span: 0.6 },
      );
    }
    if (near && frost.state && (frost.state === 1 || frost.t < SHOW + 6))
      iceTag.show(
        `${amount(frost.left)} ICE`,
        melting && frost.left < 0.05 ? tr('tu AQUA quedó libre') : tr('faltan {0} meses', num(frost.left, 0)),
        '#d8f3ff',
        0.6,
      );
  }

  // ---------- mantas de luz que planean sobre el mundo ----------
  const skin = new THREE.MeshStandardMaterial({
      color: '#4a2ac0',
      roughness: 0.35,
      metalness: 0.2,
      emissive: '#6a3cff',
      emissiveIntensity: 0.35,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
    glow = glows(SEA, 1.3);
  const wing = new THREE.BufferGeometry();
  wing.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [0, 0.25, 1.9, 0, 0.25, -1.7, 1.9, 0.12, -0.9, 0, 0.25, 1.9, 1.9, 0.12, -0.9, 1.7, 0.14, 0.9],
      3,
    ),
  );
  wing.computeVertexNormals();
  const tipGeo = new THREE.BufferGeometry();
  tipGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.9, 0.2, 0, -0.9, 2.5, 0, -1.3], 3));
  tipGeo.computeVertexNormals();
  const rays = Array.from({ length: 3 }, (_, i) => {
    const g = new THREE.Group(),
      wings: THREE.Group[] = [],
      tips: THREE.Group[] = [];
    g.scale.setScalar(1.7 - i * 0.3);
    group.add(g);
    const belly = add(g, new THREE.SphereGeometry(1, 18, 12), skin);
    belly.scale.set(0.75, 0.42, 2);
    for (const s of [-1, 1]) {
      const w = new THREE.Group(),
        e = new THREE.Group();
      w.scale.x = s;
      e.position.set(1.8, 0.13, 0);
      add(w, wing, skin);
      add(e, tipGeo, skin);
      w.add(e);
      g.add(w);
      wings.push(w);
      tips.push(e);
      add(g, new THREE.SphereGeometry(0.13, 8, 6), glow, s * 0.55, 0.12, 1.55).castShadow = false;
    }
    const tail = add(g, new THREE.ConeGeometry(0.1, 3.4, 6), glow, 0, 0.05, -3.4);
    tail.rotation.x = -Math.PI / 2;
    tail.castShadow = false;
    return { g, wings, tips };
  });
  const glide = (t: number) =>
    rays.forEach(({ g, wings, tips }, i) => {
      const a = t * (0.09 - i * 0.012) + i * 2.1,
        d = 46 + i * 17,
        y = 22 + i * 7 + Math.sin(t * 0.35 + i) * 4;
      g.position.set(Math.cos(a) * d, base + y, Math.sin(a) * d);
      g.rotation.set(-Math.cos(t * 0.35 + i) * 0.1, -a, 0.22, 'YXZ');
      const f = Math.sin(t * 1.7 + i * 2);
      wings.forEach((w, j) => {
        w.rotation.z = (j ? 1 : -1) * f * 0.34;
      });
      for (const e of tips) e.rotation.z = Math.sin(t * 1.7 + i * 2 - 0.9) * 0.5;
    });

  const close = (me: THREE.Vector3, s: { x: number; z: number }, d: number) => Math.hypot(me.x - s.x, me.z - s.z) < d;
  glide(0);
  return {
    group,
    pois,
    stands: kit.stands,
    wall: BOWL + 1.6,
    power(k) {
      power = k;
      puddle.uniforms.uK.value = k;
    },
    solved() {
      party = 7;
    },
    tick(t, dt, me, fx) {
      clock.value = t;
      pilot.copy(me);
      tickCash(dt);
      drip.tick(dt);
      kit.tick(dt);
      glide(t);
      tickTrails(dt, me);
      const want = 0.35 + power * 0.65;
      fall.uniforms.uK.value += (want - fall.uniforms.uK.value) * Math.min(1, dt * 2);
      (pond.material as THREE.ShaderMaterial).uniforms.uK.value = power;
      jets.forEach((m, i) => {
        m.uniforms.uK.value += ((power * 4 > i + 0.5 ? 0.9 : 0) - m.uniforms.uK.value) * Math.min(1, dt * 2);
      });
      belts.forEach(({ m }, i) =>
        m.rotation.set(
          Math.PI / 2 + Math.sin(t * 0.4 + i * 2) * 0.3,
          Math.cos(t * 0.33 + i) * 0.3,
          t * (i ? -0.2 : 0.3) * (1 + power),
        ),
      );
      pour.scale.z = 1 + Math.sin(t * 3) * 0.04;
      if (close(me, { x: 0, z: 0 }, 70) && (spray -= dt) < 0) {
        spray = 0.11;
        const a = Math.random() * 6.28,
          d = 1.2 + Math.random() * 1.6;
        drip.send(
          v.set(2.1, base + 1.6, 0).clone(),
          v.set(2.1 + Math.cos(a) * d, base + 1.4, Math.sin(a) * d).clone(),
          FOAM,
          { n: 1, lift: 0.9 + Math.random() * 1.2, span: 0.7, size: 0.6 },
        );
      }
      if (!asking && t - asked > AGAIN && close(me, SPRING_SITE, 45)) void read(t);
      tickSpring(t, dt, close(me, SPRING_SITE, 45));
      tickVote(t, dt, close(me, VOTE_SITE, 45));
      tickIce(t, dt, close(me, ICE_SITE, 45));
      if (party > 0) {
        const was = Math.floor(party * 3);
        party -= dt;
        if (Math.floor(party * 3) !== was) {
          const a = Math.random() * 6.28;
          cash.AQUA.send(
            v.set(0, base + 12, 0).clone(),
            v.set(Math.cos(a) * 24, base, Math.sin(a) * 24).clone(),
            WHITE,
            { n: 5, lift: 13, span: 2, gap: 0.08, size: 1.4 },
          );
          tint.set(SEA);
          burst(fx, v.set(0, base + 12, 0).clone(), [SEA, PINK, GOLD][was % 3], 12);
        }
      }
    },
  };
}

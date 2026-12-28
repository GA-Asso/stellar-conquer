// Lo propio del mundo de Varial (antes Freighter): la forja donde nace un par de llaves de verdad, el sello que rompe quien cambia
// una transacción, el guardián de las doce palabras, los cristales que se tocan en orden y el vuelo hasta los validadores. El centro, la llave gigante, está en `monuments.ts`.
import * as THREE from 'three';
import { LOCALE, tr } from '../i18n';
import type { Pen } from '../chain/keys';
import type { Extra, ExtraContext, Poi } from './extras';
import { dice } from './ground';
import { buildKit, glows } from './kit';
import { buildKeys } from './monuments';
import { buildRace } from './race';
import { buildStream } from './stream';

const BLUE = '#2f7bff',
  ICE = '#a8dcff',
  GOLD = '#ffd76a',
  GOOD = '#7dffc8',
  BAD = '#ff5f6e';
export const FORGE_SITE = { x: -40, z: 62 },
  SEAL_SITE = { x: 40, z: 62 },
  GUARD_SITE = { x: 7, z: -52 },
  CHIME_SITE = { x: -78, z: 72 },
  FLIGHT_SITE = { x: 78, z: 72 };
const num = (x: number) => x.toLocaleString(LOCALE, { maximumFractionDigits: 7 }),
  short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const code = (b: Uint8Array) => Array.from(b.slice(0, 6), x => x.toString(16).padStart(2, '0')).join('');

/** quien se acerca a pedir algo; `ok`: hacerle caso es lo correcto */
const visitors = () => [
  {
    who: tr('«Soporte técnico»'),
    says: tr('Hay un error en tu cuenta. Dame tus doce palabras y lo arreglo.'),
    ok: false,
    why: tr('El soporte de verdad nunca pide tus palabras. Con ellas, cualquiera se lleva todo.'),
  },
  {
    who: tr('Una app donde pediste cambiar 20 XLM'),
    says: tr('Firma este cambio: 20 XLM por USDC.'),
    ok: true,
    why: tr('Tú lo pediste y la transacción dice lo mismo. Firmar no enseña tu llave.'),
  },
  {
    who: tr('«Sorteo de monedas gratis»'),
    says: tr('¡Ganaste! Escribe tus doce palabras para cobrar.'),
    ok: false,
    why: tr('Para recibir basta tu dirección pública. Si piden las palabras, es una trampa.'),
  },
  {
    who: tr('Una app que solo querías mirar'),
    says: tr('Firma para entrar. La transacción dice: enviar 5.000 XLM.'),
    ok: false,
    why: tr('Entrar no cuesta 5.000 XLM. Manda lo que dice la transacción, no lo que dice la app.'),
  },
  {
    who: tr('Tu wallet, recién instalada en tu teléfono nuevo'),
    says: tr('Escribe tus doce palabras para recuperar tu cuenta.'),
    ok: true,
    why: tr('Para eso sirven: recuperar tu cuenta en la app oficial, que instalaste y abriste tú.'),
  },
];

export function buildVarial(ctx: ExtraContext): Extra {
  const { floor, surface } = ctx,
    core = buildKeys(ctx),
    group = core.group,
    pois: Poi[] = [],
    clock = { value: 0 },
    me0 = new THREE.Vector3();
  const stone = new THREE.MeshStandardMaterial({ color: '#7f9fd8', roughness: 0.75, flatShading: true }),
    metal = new THREE.MeshStandardMaterial({ color: '#eaf4ff', roughness: 0.22, metalness: 0.8 }),
    dark = new THREE.MeshStandardMaterial({ color: '#12285e', roughness: 0.4, metalness: 0.4 });
  const gold = new THREE.MeshStandardMaterial({
      color: GOLD,
      roughness: 0.22,
      metalness: 0.85,
      emissive: '#a86a10',
      emissiveIntensity: 0.35,
    }),
    blue = new THREE.MeshStandardMaterial({
      color: '#3f8bff',
      roughness: 0.2,
      metalness: 0.6,
      emissive: '#0f4fff',
      emissiveIntensity: 0.6,
    });
  const ice = (k = 0.45) =>
    new THREE.MeshStandardMaterial({
      color: ICE,
      roughness: 0.07,
      transparent: true,
      opacity: k,
      depthWrite: false,
      emissive: '#2a80ff',
      emissiveIntensity: 0.25,
      envMapIntensity: 2.6,
    });
  const kit = buildKit(group, floor, clock, stone, metal),
    { add, site, tag, ring, burst } = kit,
    sparks = buildStream(new THREE.OctahedronGeometry(0.3), 80, false);
  group.add(sparks.mesh);
  /** una llave de unos 5 de alto, con la cabeza arriba */
  const keyOf = (to: THREE.Object3D, mat: THREE.Material) => {
    const g = new THREE.Group();
    to.add(g);
    add(g, new THREE.CylinderGeometry(0.26, 0.26, 3.6, 14), mat, 0, 1.8);
    add(g, new THREE.TorusGeometry(0.95, 0.27, 12, 32), mat, 0, 4.4);
    add(g, new THREE.TorusGeometry(0.4, 0.09, 8, 24), mat, 0, 3.4).rotation.x = Math.PI / 2;
    for (const [h, w] of [
      [0.35, 1],
      [0.95, 0.65],
      [1.5, 0.9],
    ])
      add(g, new THREE.BoxGeometry(w, 0.3, 0.26), mat, w / 2 + 0.1, h);
    return g;
  };

  // ---------- el cielo: auroras que ondean sobre las montañas ----------
  const veil = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: clock, uK: { value: 0.6 } },
    vertexShader:
      'varying vec2 vU; uniform float uT; void main() { vU = uv; vec3 p = position; float a = uv.x * 21.0; p.xz *= 1.0 + 0.06 * sin(a + uT * 0.22) + 0.03 * sin(a * 2.7 - uT * 0.31); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: `varying vec2 vU; uniform float uT, uK; void main() { float x = vU.x * 60.0, r = 0.5 + 0.25 * sin(x * 2.3 + uT * 0.7 + sin(x * 0.7) * 2.0) + 0.25 * sin(x * 5.1 - uT * 0.5), y = clamp(vU.y, 0.0, 1.0), up = smoothstep(0.0, 0.1, y) * pow(max(1.0 - y, 0.0001), 1.7), side = smoothstep(0.0, 0.14, vU.x) * smoothstep(1.0, 0.86, vU.x);
      vec3 c = mix(vec3(0.12, 1.0, 0.72), mix(vec3(0.16, 0.42, 1.0), vec3(0.62, 0.3, 1.0), smoothstep(0.45, 0.95, y)), smoothstep(0.05, 0.5, y)); gl_FragColor = vec4(c * up * side * (0.25 + 0.75 * r) * (0.75 + 0.25 * sin(x * 0.4 - uT * 0.25)) * uK, 1.0); }`,
  });
  for (const [r, h, y, a, w] of [
    [330, 130, 34, 2.2, 1.9],
    [390, 160, 62, 2.75, 1.7],
    [300, 110, 44, 4.1, 1.3],
  ]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r, h, 120, 1, true, a, w), veil);
    m.position.y = y + h / 2;
    m.renderOrder = -1;
    m.frustumCulled = false;
    group.add(m);
  }
  // nieve: una nube de copos que acompaña al piloto; la mueve la tarjeta gráfica
  const r = dice(74),
    N = 420,
    BOX = 46,
    flakes = new Float32Array(N * 3).map(() => r() * BOX),
    snow = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: clock, uMe: { value: me0 }, uPx: { value: 1 } },
      vertexShader: `uniform float uT, uPx; uniform vec3 uMe; varying float vA; void main() { vec3 q = position; q.y -= uT * (1.6 + fract(position.x * 7.3) * 1.2); q.x += sin(uT * 0.6 + position.z) * 1.3 + uT * 0.8; vec3 b = vec3(${BOX.toFixed(1)}), p = uMe + mod(q - uMe, b) - b * 0.5 + vec3(0.0, 8.0, 0.0);
      vec4 m = modelViewMatrix * vec4(p, 1.0); float d = -m.z; vA = smoothstep(2.0, 6.0, d) * smoothstep(30.0, 14.0, length(p - uMe)); gl_PointSize = clamp(uPx * 0.16 / d, 1.5, 9.0); gl_Position = projectionMatrix * m; }`,
      fragmentShader:
        'varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.92, 0.97, 1.0), smoothstep(0.5, 0.15, d) * vA * 0.75); }',
    });
  const drift = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(flakes, 3)),
    snow,
  );
  drift.frustumCulled = false;
  drift.renderOrder = 5;
  drift.onBeforeRender = gl => {
    snow.uniforms.uPx.value = gl.domElement.height;
  };
  group.add(drift);
  // farolillos de hielo que se encienden al pasar cerca
  const lamps = [
    [-12, 72],
    [13, 70],
    [-19, 50],
    [20, 49],
    [-8, 34],
    [9, 33],
    [-58, 50],
    [58, 47],
    [-27, 82],
    [28, 82],
    [-22, -14],
    [22, -20],
    [-6, -30],
    [22, -40],
    [-38, 30],
    [38, 34],
  ].map(([x, z]) => {
    const y = surface(x, z),
      g = new THREE.Group();
    g.position.set(x, y, z);
    group.add(g);
    add(g, new THREE.CylinderGeometry(0.75, 1, 0.7, 6), stone, 0, 0.2);
    const shell = add(g, new THREE.CylinderGeometry(0.45, 0.72, 1.9, 6), ice(0.4), 0, 1.5);
    shell.castShadow = false;
    shell.renderOrder = 2;
    const m = new THREE.MeshBasicMaterial(),
      f = add(g, new THREE.OctahedronGeometry(0.36), m, 0, 1.35);
    f.castShadow = false;
    f.scale.y = 1.5;
    add(g, new THREE.ConeGeometry(0.7, 0.55, 6), metal, 0, 2.7);
    return { x, z, m, f, k: 0 };
  });

  // ---------- 1. la forja: un par de llaves de verdad ----------
  const forge = site(FORGE_SITE, Math.PI / 2),
    made = { state: 0, t: 99, busy: false, wrong: '', pen: null as Pen | null, xlm: 0, seen: false };
  add(forge.g, new THREE.CylinderGeometry(3.2, 3.9, 1.6, 8), stone, 0, 0.7);
  add(forge.g, new THREE.CylinderGeometry(2.5, 2.1, 1.5, 24, 1, true), dark, 0, 2.2);
  add(forge.g, new THREE.TorusGeometry(2.5, 0.22, 10, 40), metal, 0, 2.95).rotation.x = Math.PI / 2;
  const fire = new THREE.Group();
  fire.position.y = 2.2;
  forge.g.add(fire);
  const flames = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2,
      m = add(
        fire,
        new THREE.ConeGeometry(0.62, 2.6, 7).translate(0, 1.3, 0),
        glows(i % 2 ? '#4fa8ff' : '#1f5fff', 1.5),
        i === 6 ? 0 : Math.cos(a) * 1.25,
        0,
        i === 6 ? 0 : Math.sin(a) * 1.25,
      );
    m.castShadow = false;
    return m;
  });
  // la pública, a la vista de todos; la secreta, dentro de un bloque de hielo con candado
  for (const s of [-1, 1]) {
    add(forge.g, new THREE.CylinderGeometry(1.9, 2.3, 1.2, 8), stone, s * 7, 0.5);
    add(forge.g, new THREE.TorusGeometry(1.9, 0.14, 8, 40), s < 0 ? gold : blue, s * 7, 1.15).rotation.x = Math.PI / 2;
  }
  const secret = keyOf(forge.g, gold),
    open = keyOf(forge.g, blue),
    block = add(forge.g, new THREE.BoxGeometry(3.3, 6.6, 2.7), ice(0.6), -7, 4.5);
  block.castShadow = false;
  block.renderOrder = 2;
  const latch = new THREE.Group();
  latch.position.set(-7, 2.7, 1.6);
  forge.g.add(latch);
  add(latch, new THREE.BoxGeometry(1.2, 1, 0.45), dark);
  add(latch, new THREE.TorusGeometry(0.38, 0.11, 8, 24, Math.PI), metal, 0, 0.5);
  const secretTag = tag(forge.g, 5.4, -7, 9.4),
    openTag = tag(forge.g, 6.4, 7, 9.2),
    forgeMouth = () => forge.world(0, 3.4);
  pois.push({
    name: tr('La forja de llaves'),
    at: forge.world(0, 13),
    near: 14.5,
    walls: [-7, 0, 7].map(x => {
      const p = forge.world(x, 0);
      return [p.x, p.z, x ? 2.6 : 4] as [number, number, number];
    }),
    hold: 5,
    id: () => `forja${made.state}${made.busy ? 'b' : ''}${made.wrong}${made.pen?.address ?? ''}`,
    card: () => ({
      text: made.busy
        ? tr('Abriendo tu cuenta en la red de pruebas de Stellar…')
        : [
            tr(
              'Aquí nace una cuenta de Stellar. Forja un par de llaves: una pública, que puedes compartir, y una secreta, que nunca sale de tu dispositivo.',
            ),
            tr(
              'Son llaves de verdad. La azul es tu dirección. La dorada quedó dentro del hielo: el juego no te la enseña ni la guarda.',
            ),
            tr('Tu cuenta ya existe en la red de pruebas de Stellar, con XLM de prueba para practicar.'),
          ][made.state],
      proof: made.pen
        ? `<p class="sf-gain"><b>${short(made.pen.address)}</b>${made.state === 2 ? `<span>${num(made.xlm)} XLM · <a href="https://stellar.expert/explorer/testnet/account/${made.pen.address}" target="_blank" rel="noopener">${tr('Ver la cuenta en Stellar')}</a></span>` : ''}</p>`
        : '',
      extra: `${made.wrong ? `<p class="sf-wrong" role="alert">${made.wrong}</p>` : ''}<p class="sf-sim">${tr('Es una cuenta para practicar: al salir de este mundo, su llave se borra. No es tu wallet del juego.')}</p>`,
      action: made.busy
        ? undefined
        : [tr('Forjar mis llaves'), tr('Abrir la cuenta en Stellar'), tr('Forjar otras llaves')][made.state],
    }),
    act(fx) {
      made.wrong = '';
      if (made.state !== 1) {
        made.t = 0;
        made.state = 0;
        made.pen = null;
        made.busy = true;
        ring(fx, forge.world(0, 0.6), BLUE, 16);
        burst(fx, forgeMouth(), '#5fb0ff', 40);
        void import('../chain/keys')
          .then(k => {
            made.pen = k.forge();
            made.state = 1;
          })
          .catch(() => {
            made.wrong = tr('No se pudieron forjar las llaves. Inténtalo otra vez.');
          })
          .finally(() => {
            made.busy = false;
          });
        return;
      }
      const pen = made.pen!;
      made.busy = true;
      sparks.send(forgeMouth(), forge.world(7, 5), BLUE, { n: 14, lift: 4, span: 1.2, gap: 0.12 });
      void import('../chain/keys')
        .then(k => k.openAccount(pen.address))
        .then(xlm => {
          made.xlm = xlm;
          made.state = 2;
          made.seen = true;
          made.t = 0;
          burst(fx, forge.world(7, 5), GOOD, 40);
          ring(fx, forge.world(7, 0.6), GOOD, 10);
        })
        .catch(() => {
          made.wrong = tr('Stellar no respondió. Inténtalo otra vez en unos segundos.');
        })
        .finally(() => {
          made.busy = false;
        });
    },
    shot: () => ({ at: forge.world(0, 2.4), size: 9.4, face: forge.side }),
    ready: () => made.seen && made.state === 2 && made.t > 2.5,
    cheer(fx) {
      burst(fx, forge.world(7, 6), BLUE, 24);
      burst(fx, forge.world(-7, 6), GOLD, 24);
      ring(fx, forge.world(0, 0.6), ICE, 18);
    },
    ask: {
      q: tr('Un amigo quiere enviarte XLM. ¿Qué le das?'),
      options: [tr('Tu llave secreta'), tr('Tu llave pública'), tr('Tus doce palabras')],
      answer: 1,
      why: tr(
        'La pública es tu dirección, como un número de cuenta. La secreta y las doce palabras no se comparten con nadie.',
      ),
    },
  });
  function tickForge(t: number, dt: number, near: boolean) {
    made.t += dt;
    const k = made.pen ? THREE.MathUtils.smoothstep(made.state === 2 ? 9 : made.t, 0.3, 2.2) : 0,
      hot = made.busy || (made.pen && made.t < 2.4 && made.state === 1) ? 1.7 : 0.8;
    flames.forEach((m, i) => {
      m.scale.set(1, hot * (0.6 + 0.3 * Math.sin(t * 7 + i * 2.1) + 0.12 * Math.sin(t * 13 + i)), 1);
    });
    for (const [m, s] of [
      [secret, -1],
      [open, 1],
    ] as const) {
      m.visible = k > 0;
      m.position.set(
        s * 7 * k,
        2.2 + Math.sin(k * Math.PI) * 5.5 - k * 0.4 + (s > 0 ? Math.sin(t * 1.4) * 0.2 * k : 0),
        0,
      );
      m.rotation.y = s > 0 ? t * 0.8 : (1 - k) * 8;
      m.scale.setScalar(0.4 + k * 0.7);
    }
    const shut = k > 0.95 ? 1 : 0;
    block.scale.y += ((shut || 0.02) - block.scale.y) * Math.min(1, dt * 5);
    block.position.y = 1.2 + 3.3 * block.scale.y;
    block.visible = latch.visible = block.scale.y > 0.05;
    latch.scale.setScalar(Math.max(0.01, block.scale.y));
    if (near && shut) {
      secretTag.show(tr('Secreta'), tr('solo tuya'), '#ffe49a', 0.6);
      openTag.show(
        short(made.pen!.address),
        made.state === 2 ? `${num(made.xlm)} XLM` : tr('tu dirección'),
        '#a9d0ff',
        0.6,
      );
    }
  }

  // ---------- 2. el sello: una firma vale para una sola transacción ----------
  const seal = site(SEAL_SITE, Math.PI / 2),
    pact = {
      state: 0,
      xlm: 20,
      t: 99,
      sign: null as Uint8Array | null,
      ok: false,
      seen: false,
      pen: null as Pen | null,
      busy: false,
      wrong: '',
    };
  add(seal.g, new THREE.BoxGeometry(17, 0.9, 5), stone, 0, 0.3);
  const slab = add(
    seal.g,
    new THREE.BoxGeometry(6.6, 7, 0.9),
    new THREE.MeshStandardMaterial({ color: '#5f7da6', roughness: 0.8 }),
    -4.4,
    4.4,
  );
  slab.rotation.x = -0.06;
  add(seal.g, new THREE.BoxGeometry(7.2, 0.5, 1.4), blue, -4.4, 8.1);
  for (let i = 0; i < 3; i++)
    add(
      seal.g,
      new THREE.BoxGeometry(4.6 - i * 1.1, 0.24, 0.1),
      dark,
      -4.9 + (i ? -0.55 * i : 0) + 0.5,
      3.6 - i * 0.62,
      0.62,
    ).castShadow = false;
  const stampGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.36, 8).rotateX(Math.PI / 2),
    wax = add(
      seal.g,
      stampGeo,
      new THREE.MeshStandardMaterial({ color: BLUE, roughness: 0.3, emissive: BLUE, emissiveIntensity: 0.7 }),
      -2.3,
      2.3,
      0.75,
    ),
    waxMat = wax.material as THREE.MeshStandardMaterial,
    pen = keyOf(seal.g, gold);
  // la puerta de la red: se abre solo si la firma corresponde
  for (const s of [-1, 1]) add(seal.g, new THREE.BoxGeometry(0.8, 8, 1.6), metal, 5 + s * 2.9, 4.4);
  add(seal.g, new THREE.BoxGeometry(7.6, 0.9, 1.9), metal, 5, 8.6);
  const doors = [-1, 1].map(s => {
      const m = add(seal.g, new THREE.BoxGeometry(2.45, 7.4, 0.5), ice(0.6), 5 + s * 1.24, 4.4);
      m.renderOrder = 2;
      return m;
    }),
    glow = add(seal.g, new THREE.PlaneGeometry(5, 7.4), new THREE.MeshBasicMaterial(), 5, 4.4, -0.5),
    glowMat = glow.material as THREE.MeshBasicMaterial;
  glow.castShadow = false;
  const payTag = tag(seal.g, 6.2, -4.4, 5.9, 1.2),
    gateTag = tag(seal.g, 6.2, 5, 10.6),
    wrote = () => (pact.state === 2 ? pact.xlm * 100 : pact.xlm),
    say = (x: number) => `Stellar Conquer: pagar ${x} XLM`;
  pois.push({
    name: tr('El sello de la firma'),
    at: seal.world(0, 13),
    near: 14.5,
    walls: [-6, -3, 2.4, 7.6].map(x => {
      const p = seal.world(x, 0);
      return [p.x, p.z, 2.6] as [number, number, number];
    }),
    hold: 4.4,
    id: () => `sello${pact.state}${pact.busy ? 'b' : ''}${pact.wrong}`,
    card: () => ({
      text: [
        tr('Elige cuánto pagar y firma. Tu llave deja un sello que solo vale para ese pago exacto.'),
        tr(
          'La puerta comprobó la firma con tu llave pública y se abrió. ¿Y si alguien cambia la cantidad por el camino?',
        ),
        tr(
          'Alguien cambió {0} XLM por {1} XLM. El sello ya no corresponde y la puerta se cerró.',
          num(pact.xlm),
          num(pact.xlm * 100),
        ),
      ][pact.state],
      extra: `${pact.state ? `<p class="sf-gain"><span>${tr('Firma {0}…', code(pact.sign!))}</span><span>${pact.ok ? tr('Válida') : tr('No válida')}</span></p>` : `<div class="sf-dials one"><label><span>${tr('Cantidad del pago')}<output data-out="xlm">${num(pact.xlm)} XLM</output></span><input type="range" data-dial="xlm" min="5" max="50" step="5" value="${pact.xlm}"></label></div>`}${pact.wrong ? `<p class="sf-wrong" role="alert">${pact.wrong}</p>` : ''}<p class="sf-sim">${tr('La firma y la comprobación son reales y se hacen en tu navegador. No se envía ningún pago.')}</p>`,
      action: pact.busy
        ? undefined
        : [tr('Firmar el pago'), tr('Cambiar la cantidad a escondidas'), tr('Volver a empezar')][pact.state],
    }),
    dial(_, x) {
      pact.xlm = x;
      return { xlm: `${num(x)} XLM` };
    },
    act(fx) {
      pact.t = 0;
      pact.wrong = '';
      if (pact.state === 2) {
        pact.state = 0;
        pact.sign = null;
        return;
      }
      pact.busy = true;
      void import('../chain/keys')
        .then(k => {
          if (!pact.state) {
            pact.pen ??= k.forge();
            pact.sign = pact.pen.sign(say(pact.xlm));
            pact.state = 1;
          } else {
            pact.state = 2;
            pact.seen = true;
          }
          pact.ok = k.valid(pact.pen!.address, say(wrote()), pact.sign!);
          ring(fx, seal.world(-4.4, 0.6), pact.ok ? BLUE : BAD, 9);
          if (!pact.ok) burst(fx, seal.world(-2.3, 2.6, 1), BAD, 50);
        })
        .catch(() => {
          pact.wrong = tr('No se pudo firmar. Inténtalo otra vez.');
        })
        .finally(() => {
          pact.busy = false;
        });
    },
    shot: () => ({ at: seal.world(0, 2.4), size: 9.4, face: seal.side }),
    ready: () => pact.seen && pact.state === 2 && pact.t > 3,
    cheer(fx) {
      burst(fx, seal.world(-4.4, 6), ICE, 30);
      burst(fx, seal.world(5, 6), GOOD, 30);
      ring(fx, seal.world(0, 0.6), BLUE, 18);
    },
    ask: {
      q: tr('Firmaste un pago de 5 XLM. ¿Puede alguien usar esa firma para cobrar 500?'),
      options: [tr('Sí, la firma es tuya'), tr('Solo si es rápido'), tr('No, vale solo para lo que firmaste')],
      answer: 2,
      why: tr('La firma sale de tu llave y del contenido exacto. Si cambia una sola letra, deja de valer.'),
    },
  });
  function tickSeal(t: number, dt: number, near: boolean) {
    pact.t += dt;
    const on = pact.state > 0,
      press = on && pact.state === 1 ? Math.max(0, 1 - Math.abs(pact.t - 0.7) * 1.6) : 0,
      open = pact.state === 1 && pact.t > 1.5 ? 1 : 0;
    pen.position.set(-2.3, 4.6 - press * 1.6 + Math.sin(t * 1.6) * 0.15, 2.2 - press * 0.9);
    pen.rotation.set(-0.5, t * (press ? 0 : 0.6), 0);
    pen.scale.setScalar(0.62);
    wax.visible = on && (pact.state === 2 || pact.t > 0.7);
    waxMat.color.set(pact.ok ? BLUE : BAD);
    waxMat.emissive.set(pact.ok ? BLUE : BAD);
    wax.rotation.z = pact.state === 2 ? Math.sin(t * 22) * 0.08 * Math.max(0, 1.6 - pact.t) : 0;
    doors.forEach((m, i) => {
      const s = i ? 1 : -1,
        to = 5 + s * (1.24 + open * 2.1);
      m.position.x += (to - m.position.x) * Math.min(1, dt * 4);
      m.scale.x += ((open ? 0.2 : 1) - m.scale.x) * Math.min(1, dt * 4);
    });
    glowMat.color.set(on && !pact.ok ? BAD : GOOD).multiplyScalar(open ? 0.9 : on && !pact.ok ? 0.5 : 0.08);
    if (near) {
      payTag.show(`${num(wrote())} XLM`, tr('pago'), pact.state === 2 ? '#ffb0b6' : '#ffffff', 0.6);
      if (open || pact.state === 2)
        gateTag.show(
          pact.ok ? tr('Válida') : tr('No válida'),
          tr('la red comprueba la firma'),
          pact.ok ? '#b0ffdc' : '#ffb0b6',
          0.6,
        );
    }
  }

  // ---------- 3. el guardián de las doce palabras ----------
  const den = site(GUARD_SITE, Math.PI / 2),
    all = visitors(),
    watch = { i: 0, said: null as null | boolean, t: 99, over: false };
  add(den.g, new THREE.CylinderGeometry(5.6, 6.4, 1, 8), stone, 0, 0.4);
  const chest = new THREE.Group();
  chest.position.y = 1;
  den.g.add(chest);
  add(chest, new THREE.BoxGeometry(3.4, 1.7, 2.2), dark, 0, 0.85);
  const lid = add(
    chest,
    new THREE.CylinderGeometry(1.1, 1.1, 3.4, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2),
    blue,
    0,
    1.7,
  );
  lid.rotation.x = 0;
  for (const x of [-1.2, 1.2]) add(chest, new THREE.BoxGeometry(0.3, 1.8, 2.3), gold, x, 0.86);
  const words = Array.from({ length: 12 }, (_, i) => {
    const m = add(
      den.g,
      new THREE.BoxGeometry(1.25, 0.7, 0.16),
      new THREE.MeshStandardMaterial({ color: '#eef7ff', roughness: 0.3, emissive: '#4fa8ff', emissiveIntensity: 0.3 }),
    );
    add(m, new THREE.BoxGeometry(0.5 + ((i * 7) % 4) * 0.13, 0.1, 0.2), glows(BLUE, 1)).castShadow = false;
    return m;
  });
  const wall = Array.from({ length: 5 }, (_, i) => {
    const a = Math.PI * (1.12 + (i / 4) * 0.76),
      m = add(
        den.g,
        new THREE.ConeGeometry(1.9, 8, 5).translate(0, 4, 0),
        ice(0.55),
        Math.cos(a) * 6.4,
        0.6,
        Math.sin(a) * 5,
      );
    m.scale.z = 0.5;
    m.renderOrder = 2;
    return { m, k: 0.35, shake: 0 };
  });
  // el visitante: una capucha con ojos que se acerca por el frente
  const guest = new THREE.Group();
  den.g.add(guest);
  const cloak = new THREE.MeshStandardMaterial({ color: '#33406e', roughness: 0.8 }),
    eyes = new THREE.MeshBasicMaterial();
  add(guest, new THREE.ConeGeometry(1.35, 3.6, 12), cloak, 0, 1.9);
  add(guest, new THREE.SphereGeometry(0.85, 20, 14), cloak, 0, 3.7);
  const visor = add(guest, new THREE.SphereGeometry(0.62, 18, 12), dark, 0, 3.7, -0.38);
  visor.castShadow = false;
  for (const s of [-1, 1])
    add(guest, new THREE.SphereGeometry(0.13, 10, 8), eyes, s * 0.24, 3.76, -0.94).castShadow = false;
  guest.rotation.y = Math.PI;
  const guardTag = tag(den.g, 6, 0, 10.4);
  pois.push({
    name: tr('El guardián de las doce palabras'),
    at: den.world(0, 13),
    near: 14.5,
    walls: [[GUARD_SITE.x, GUARD_SITE.z, 6.8]],
    hold: 2.6,
    id: () => `guarda${watch.i}${watch.said}${watch.over}`,
    card: () => {
      const v = all[watch.i];
      return watch.over
        ? {
            text: tr('El muro está completo: pasaron cinco visitantes y tus palabras siguen a salvo.'),
            action: tr('Volver a jugar'),
          }
        : watch.said === null
          ? {
              text: `${v.who}: ${v.says}`,
              extra: `<p class="sf-sim">${tr('Visitante {0} de {1}. ¿Le haces caso?', watch.i + 1, all.length)}</p>`,
              choices: [tr('Sí, lo hago'), tr('No, lo rechazo')],
            }
          : {
              text: `${watch.said ? tr('Bien hecho.') : tr('Cuidado.')} ${v.why}`,
              action: watch.said
                ? watch.i < all.length - 1
                  ? tr('Que pase el siguiente')
                  : tr('Cerrar la puerta')
                : tr('Intentarlo otra vez'),
            };
    },
    choose(n, fx) {
      const v = all[watch.i],
        good = (n === 0) === v.ok;
      watch.said = good;
      watch.t = 0;
      const w = wall[watch.i];
      if (good) {
        burst(fx, den.world(0, 5), GOOD, 30);
        ring(fx, den.world(0, 0.6), GOOD, 12);
      } else {
        w.shake = 1;
        burst(fx, den.world(0, 4), BAD, 40);
        ring(fx, den.world(0, 0.6), BAD, 12);
      }
    },
    act() {
      watch.t = 0;
      if (watch.over) {
        watch.over = false;
        watch.i = 0;
        watch.said = null;
        return;
      }
      if (!watch.said) {
        watch.said = null;
        return;
      }
      if (watch.i === all.length - 1) {
        watch.over = true;
        return;
      }
      watch.i++;
      watch.said = null;
    },
    shot: () => ({ at: den.world(0, 2.4), size: 9, face: den.side }),
    ready: () => watch.over && watch.t > 0.3,
    cheer(fx) {
      for (const { m } of wall) burst(fx, m.getWorldPosition(new THREE.Vector3()).setY(den.y + 7), ICE, 10);
      ring(fx, den.world(0, 0.6), BLUE, 18);
    },
    ask: {
      q: tr('¿Quién puede pedirte tus doce palabras?'),
      options: [
        tr('El soporte de la wallet, si hay un error'),
        tr('Nadie: solo las escribes tú para recuperar tu wallet'),
        tr('Una app, para conectarse'),
      ],
      answer: 1,
      why: tr(
        'Quien tiene tus doce palabras tiene tu dinero. Guárdalas en papel y no las escribas en webs ni en chats.',
      ),
    },
  });
  function tickGuard(t: number, dt: number, near: boolean) {
    watch.t += dt;
    const gone = watch.over || watch.said === true,
      bad = watch.said === false,
      come = THREE.MathUtils.smoothstep(watch.t, 0, 1.6);
    guest.visible = !watch.over && !(gone && watch.t > 1.4);
    guest.position.set(
      gone ? come * 9 : 0,
      Math.abs(Math.sin(t * 2.2)) * 0.18 + 0.2,
      gone ? 8.2 + come * 2 : 12.5 - (watch.said === null ? come : 1) * 4.3,
    );
    guest.scale.setScalar(gone ? 1 - come * 0.9 : 1);
    eyes.color.set(bad ? BAD : '#ffe08a').multiplyScalar(1.6);
    wall.forEach((w, i) => {
      const up = watch.over || i < watch.i || (i === watch.i && watch.said === true) ? 1 : 0.35;
      w.k += (up - w.k) * Math.min(1, dt * 3);
      w.shake = Math.max(0, w.shake - dt);
      w.m.scale.set(1, w.k, 0.5);
      w.m.rotation.z = Math.sin(t * 30) * 0.06 * w.shake;
    });
    lid.rotation.x += ((bad ? -0.9 : 0) - lid.rotation.x) * Math.min(1, dt * 5);
    words.forEach((m, i) => {
      const a = (i / 12) * Math.PI * 2 + t * 0.35;
      m.position.set(
        Math.cos(a) * (bad ? 4.6 : 3.4),
        5.4 + Math.sin(a * 2 + t) * 0.5 + (bad ? Math.sin(t * 9 + i) * 0.4 : 0),
        Math.sin(a) * 2.6,
      );
      m.rotation.y = Math.PI / 2 - a;
    });
    if (near)
      guardTag.show(
        `${watch.over ? all.length : watch.i + (watch.said ? 1 : 0)} / ${all.length}`,
        tr('visitas bien resueltas'),
        '#cfe4ff',
        0.6,
      );
  }

  // ---------- 4. los cristales: las palabras solo sirven en su orden ----------
  const chime = site(CHIME_SITE, Math.PI / 2),
    tale = [tr('luna'), tr('río'), tr('llave'), tr('nieve')],
    tones = ['#ffd76a', '#4fb4ff', '#c08aff', '#7dffd0'],
    song = {
      mode: 'idle' as 'idle' | 'show' | 'ask' | 'bad' | 'good' | 'over',
      n: 0,
      notes: [] as number[],
      put: 0,
      t: 99,
    },
    BEAT = 0.75;
  add(chime.g, new THREE.BoxGeometry(22, 0.9, 5), stone, 0, 0.3);
  const pillars = tale.map((word, i) => {
    const x = (i - 1.5) * 5.4,
      g = new THREE.Group(),
      m = new THREE.MeshStandardMaterial({
        color: tones[i],
        roughness: 0.1,
        transparent: true,
        opacity: 0.82,
        emissive: tones[i],
        emissiveIntensity: 0.25,
        flatShading: true,
      });
    g.position.set(x, 0.7, 0);
    chime.g.add(g);
    const body = add(g, new THREE.CylinderGeometry(0.5, 1.35, 6, 6).translate(0, 3, 0), m);
    body.renderOrder = 2;
    const tip = add(g, new THREE.ConeGeometry(0.5, 1.5, 6), m, 0, 6.75);
    tip.renderOrder = 2;
    for (const [dx, h, z] of [
      [-1.3, 2.6, 0.5],
      [1.25, 3.2, 0.3],
    ]) {
      const c = add(g, new THREE.ConeGeometry(0.6, h, 5).translate(0, h / 2, 0), m, dx, 0, z);
      c.rotation.z = -dx * 0.16;
      c.renderOrder = 2;
    }
    add(g, new THREE.TorusGeometry(1.9, 0.12, 8, 32), metal, 0, 0.15).rotation.x = Math.PI / 2;
    return { g, m, x, word, k: 0, tag: tag(chime.g, 4.6, x, 9.9) };
  });
  const strike = (i: number, fx: Parameters<Extra['tick']>[3]) => {
      pillars[i].k = 1;
      ring(fx, chime.world(pillars[i].x, 0.8), tones[i], 6);
      burst(fx, chime.world(pillars[i].x, 7.4), tones[i], 10);
    },
    compose = (n: number) => {
      const out: number[] = [];
      while (out.length < n) {
        const x = Math.floor(Math.random() * 4);
        if (x !== out[out.length - 1]) out.push(x);
      }
      return out;
    };
  pois.push({
    name: tr('Los cristales de la frase'),
    at: chime.world(0, 14.5),
    near: 14.5,
    walls: pillars.map(p => {
      const at = chime.world(p.x, 0);
      return [at.x, at.z, 2.3] as [number, number, number];
    }),
    id: () => `cristal${song.mode}${song.n}${song.put}`,
    card: () =>
      ({
        idle: {
          text: tr(
            'Tu frase de recuperación abre tu wallet solo si las palabras van en su orden. Mira en qué orden se encienden los cristales y repítelo.',
          ),
          action: tr('Ver la primera frase'),
        },
        show: { text: tr('Mira y recuerda…') },
        ask: { text: tr('Tu turno. Van {0} de {1} palabras.', song.put, song.notes.length), choices: tale },
        bad: {
          text: tr(
            'Son las mismas palabras, pero en otro orden no abren tu wallet. Era: {0}.',
            song.notes.map(i => tale[i]).join(' · '),
          ),
          action: tr('Intentarlo con otra frase'),
        },
        good: {
          text: tr('¡Exacto! La wallet se abrió. Ahora una frase más larga.'),
          action: tr('Ver la siguiente frase'),
        },
        over: {
          text: tr(
            'Tres frases sin un fallo. Una de verdad tiene doce palabras o más: por eso se escribe en papel, no de memoria.',
          ),
          action: tr('Volver a jugar'),
        },
      })[song.mode],
    choose(i, fx) {
      if (song.mode !== 'ask') return;
      strike(i, fx);
      if (i !== song.notes[song.put]) {
        song.mode = 'bad';
        song.t = 0;
        burst(fx, chime.world(pillars[i].x, 5), BAD, 40);
        return;
      }
      if (++song.put < song.notes.length) return;
      song.t = 0;
      song.n++;
      song.mode = song.n > 2 ? 'over' : 'good';
      pillars.forEach(p => burst(fx, chime.world(p.x, 7), GOOD, 10));
      ring(fx, chime.world(0, 0.8), GOOD, 18);
    },
    quick: true,
    act() {
      if (song.mode === 'over') song.n = 0;
      song.notes = compose(3 + song.n);
      song.put = 0;
      song.t = -0.6;
      song.mode = 'show';
    },
    shot: () => ({ at: chime.world(0, 2.4), size: 9.4, face: chime.side }),
    ready: () => song.mode === 'over' && song.t > 0.3,
    cheer(fx) {
      pillars.forEach((p, i) => burst(fx, chime.world(p.x, 7.5), tones[i], 18));
      ring(fx, chime.world(0, 0.8), ICE, 20);
    },
    ask: {
      q: tr('Anotaste tus doce palabras, pero no en qué orden van. ¿Qué pasa?'),
      options: [
        tr('Nada: la wallet las ordena sola'),
        tr('Quizá no puedas recuperar tu wallet'),
        tr('Stellar te las recuerda'),
      ],
      answer: 1,
      why: tr('El orden forma parte de la frase y nadie más la tiene. Numera las palabras al escribirlas.'),
    },
  });
  let struck = -1;
  function tickChime(t: number, dt: number, near: boolean, fx: Parameters<Extra['tick']>[3]) {
    song.t += dt;
    if (song.mode === 'show') {
      const i = Math.floor(song.t / BEAT);
      if (song.t >= 0 && i !== struck && i < song.notes.length) {
        struck = i;
        strike(song.notes[i], fx);
      }
      if (song.t > song.notes.length * BEAT + 0.2) {
        song.mode = 'ask';
        song.t = 0;
      }
    } else struck = -1;
    pillars.forEach((p, i) => {
      p.k = Math.max(0, p.k - dt * 1.7);
      const all = song.mode === 'over' ? 0.5 + 0.4 * Math.sin(t * 3 + i) : 0;
      p.m.emissiveIntensity = 0.18 + p.k * 2.2 + all;
      p.g.scale.setScalar(1 + p.k * 0.1);
      if (near) p.tag.show(p.word, '', p.k > 0.2 ? '#ffffff' : tones[i], 0.6);
    });
  }

  // ---------- 5. el vuelo: la transacción firmada va de validador en validador ----------
  const port = site(FLIGHT_SITE, Math.PI / 2),
    race = buildRace(kit, group, 9, 60),
    waiting = new THREE.MeshStandardMaterial({ color: '#7fb0ff', transparent: true, opacity: 0.4, roughness: 0.2 }),
    nextMat = glows(GOLD, 1.5),
    doneMat = glows(GOOD, 1.1);
  add(port.g, new THREE.CylinderGeometry(3.2, 3.8, 0.9, 8), stone, 0, 0.3);
  const letter = add(
    port.g,
    new THREE.BoxGeometry(2.4, 1.6, 0.16),
    new THREE.MeshStandardMaterial({ color: '#7f96b8', roughness: 0.8, emissive: '#4fa8ff', emissiveIntensity: 0.25 }),
    0,
    3.4,
  );
  add(letter, new THREE.CylinderGeometry(0.32, 0.32, 0.24, 8).rotateX(Math.PI / 2), blue, 0.7, -0.35);
  const hoops = Array.from({ length: race.goal }, (_, i) => {
    const a = Math.PI / 2 + 0.55 + (i / (race.goal - 1)) * (Math.PI * 2 - 1.1),
      d = 17 + Math.sin(i * 2.1) * 3,
      x = FLIGHT_SITE.x + Math.cos(a) * d,
      z = FLIGHT_SITE.z + Math.sin(a) * d,
      y = floor(x, z) + (i % 2 ? 6.6 : 3),
      g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = -a;
    group.add(g);
    const m = add(g, new THREE.TorusGeometry(2.7, 0.24, 10, 40), waiting);
    m.castShadow = false;
    const pole = add(
      g,
      new THREE.CylinderGeometry(0.12, 0.2, y - floor(x, z) - 2.4, 8),
      dark,
      0,
      -(y - floor(x, z)) / 2 - 1.2,
    );
    pole.castShadow = false;
    const core = add(g, new THREE.OctahedronGeometry(0.55), waiting, 0, 3.5);
    core.castShadow = false;
    return { g, m, core, at: new THREE.Vector3(x, y, z) };
  });
  pois.push({
    name: tr('El vuelo de la transacción'),
    at: port.world(0, 5),
    near: 8.5,
    walls: [[FLIGHT_SITE.x, FLIGHT_SITE.z, 2.6]],
    id: () => `vuelo${race.state}`,
    card: () =>
      race.on
        ? {
            text: tr(
              'Cruza el aro dorado. Al pasar, ese validador aprueba y se enciende el siguiente. Los altos se alcanzan volando.',
            ),
          }
        : {
            text: race.won
              ? tr('Los nueve validadores aprobaron: la transacción ya está en el ledger.')
              : race.lost
                ? tr('Se acabó el tiempo. Suelta los propulsores entre aro y aro para que se recarguen.')
                : tr(
                    'Tu transacción ya está firmada. Llévala por los nueve aros, que son los validadores, antes de que se acabe el tiempo.',
                  ),
            extra: race.on
              ? ''
              : `<p class="sf-sim">${tr('Es una imagen para jugar: en Stellar los validadores se ponen de acuerdo entre sí en unos cinco segundos.')}</p>`,
            action: race.state === 'idle' ? tr('Despegar') : tr('Volver a volar'),
          },
    quick: true,
    act(fx) {
      if (race.on) return;
      race.start();
      ring(fx, port.world(0, 0.8), GOLD, 22);
    },
    shot: () => ({ at: port.world(0, 2), size: 9, face: port.side }),
    ready: () => race.won && race.t > 1,
    cheer(fx) {
      for (const h of hoops) burst(fx, h.at, GOOD, 8);
      ring(fx, port.world(0, 0.8), GOOD, 24);
    },
    ask: {
      q: tr('Ya firmaste. ¿Quién decide si tu transacción entra en el ledger?'),
      options: [tr('La wallet'), tr('La app que te la propuso'), tr('Los validadores, poniéndose de acuerdo')],
      answer: 2,
      why: tr('La wallet firma y la app propone, pero son los validadores quienes revisan la firma y la confirman.'),
    },
  });
  function tickFlight(t: number, dt: number, me: THREE.Vector3, fx: Parameters<Extra['tick']>[3]) {
    race.tick(dt, me, tr('validadores'));
    if (race.on) letter.position.copy(port.g.worldToLocal(new THREE.Vector3(me.x, me.y + 4.2, me.z)));
    else letter.position.set(0, 3.4 + Math.sin(t * 1.6) * 0.2, 0);
    letter.rotation.y = t * 0.9;
    hoops.forEach((h, i) => {
      const now = race.on && i === race.got,
        ok = race.won || (race.on && i < race.got);
      h.m.material = h.core.material = now ? nextMat : ok ? doneMat : waiting;
      h.core.rotation.y = t * 2;
      h.g.scale.setScalar(now ? 1.06 + Math.sin(t * 6) * 0.05 : 1);
    });
    const h = race.on ? hoops[race.got] : null;
    if (h && h.at.distanceTo(new THREE.Vector3(me.x, me.y + 1.8, me.z)) < 3.3) {
      burst(fx, h.at, GOLD, 24);
      ring(fx, h.at, GOLD, 8);
      race.hit();
    }
  }

  const close = (me: THREE.Vector3, s: { x: number; z: number }) => Math.hypot(me.x - s.x, me.z - s.z) < 45;
  let power = 0,
    k = 0,
    party = 0;
  return {
    ...core,
    pois,
    stands: kit.stands,
    racing: () => race.on,
    power(x) {
      power = x;
      core.power(x);
    },
    solved() {
      party = 8;
      core.solved();
    },
    tick(t, dt, me, fx) {
      core.tick(t, dt, me, fx);
      clock.value = t;
      me0.copy(me);
      kit.tick(dt);
      sparks.tick(dt);
      k += (power - k) * Math.min(1, dt);
      party = Math.max(0, party - dt);
      veil.uniforms.uK.value = 0.95 + k * 0.5 + Math.min(1, party) * 0.5;
      for (const l of lamps) {
        l.k += ((Math.hypot(me.x - l.x, me.z - l.z) < 15 ? 1 : 0.12) - l.k) * Math.min(1, dt * 3);
        l.m.color.setRGB(0.25 + l.k * 0.5, 0.45 + l.k * 1.1, 0.8 + l.k * 1.3);
        l.f.rotation.y = t;
      }
      tickForge(t, dt, close(me, FORGE_SITE));
      tickSeal(t, dt, close(me, SEAL_SITE));
      tickGuard(t, dt, close(me, GUARD_SITE));
      tickChime(t, dt, close(me, CHIME_SITE), fx);
      tickFlight(t, dt, me, fx);
    },
  };
}

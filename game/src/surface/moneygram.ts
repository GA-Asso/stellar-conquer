// Lo propio del mundo de MoneyGram: la ventanilla de ida y vuelta, el barco que cruza lo que tarda un pago real y el clasificador de memos.
// Que se cobra con número de referencia e identificación sale de la ayuda de MoneyGram. El centro, la agencia, está en `monuments.ts`.
import * as THREE from 'three';
import { LOCALE, tr } from '../i18n';
import type { Paid, Pen } from '../chain/keys';
import type { BlendCoin } from '../world/blendCoins';
import { txUrl } from '../world/moves';
import { buildCoins } from './coins';
import type { Extra, ExtraContext, Poi } from './extras';
import { dice } from './ground';
import { buildKit, ease, glows } from './kit';
import { buildCounter } from './monuments';
import { buildStream } from './stream';

const RED = '#e8232c', SUN = '#ffd35a', SEA = '#3fd0d8', GOOD = '#8dffc0', WHITE = '#ffffff';
export const CASH_SITE = { x: -38, z: 62 }, SHIP_SITE = { x: 38, z: 62 }, MEMO_SITE = { x: -6, z: -58 };
const num = (x: number, d = 2) => x.toLocaleString(LOCALE, { maximumFractionDigits: d }), secs = (x: number) => tr('{0} s', x.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
/** cuánto ha cruzado el barco sin saber todavía cuándo llegará: siempre avanza y nunca termina antes que la red */
export const sail = (seconds: number) => 0.9 * (1 - Math.exp(-Math.max(0, seconds) / 3.2));
/** los casilleros de la cuenta compartida y los paquetes que llegan, con su memo o sin él */
export const LOCKERS = [208, 280, 802], PARCELS: (number | null)[] = [280, 802, null, 208, 280];
/** a dónde va un paquete: el casillero de su memo, o la mesa de los que no traen (3) */
export const lockerFor = (memo: number | null) => memo === null ? 3 : LOCKERS.indexOf(memo);

export function buildMoneygram(ctx: ExtraContext): Extra {
  const { floor, surface } = ctx, core = buildCounter(ctx), group = core.group, pois: Poi[] = [], clock = { value: 0 };
  const paint = (color: string, o?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1, ...o });
  const stone = paint('#e8cfae', { roughness: 0.85, flatShading: true }), metal = paint('#fff6ee', { roughness: 0.25, metalness: 0.6 }), red = paint(RED), cream = paint('#fff4e6'), wood = paint('#a8623c', { roughness: 0.8 }), dark = paint('#4a1a20'), warm = paint('#ffd9a0', { emissive: '#ffb04a', emissiveIntensity: 0.9 });
  const kit = buildKit(group, floor, clock, stone, metal), { add, site, tag, tank, ring, burst } = kit, { cash, metal: coinMat, tick: tickCash } = buildCoins<BlendCoin>(group, ['USDC', 'XLM']);
  const notes = buildStream(new THREE.BoxGeometry(1.5, 0.07, 0.75), 40, true, paint('#7fcf8f', { emissive: '#3f9f58', emissiveIntensity: 0.4 })); group.add(notes.mesh);

  // ---------- el puerto: banderines que se mueven con el viento y boyas en el agua ----------
  const r = dice(86), poles = [[[-14, 76], [-22, 66]], [[14, 76], [22, 66]], [[-15, 40], [-24, 48]], [[15, 40], [25, 48]], [[-22, -30], [-32, -36]], [[-56, 48], [-54, 36]], [[56, 48], [54, 36]]], flagGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.42, 0, 0, 0.42, 0, 0, 0, -1, 0], 3)); flagGeo.computeVertexNormals();
  const flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), flags = new THREE.InstancedMesh(flagGeo, flagMat, poles.length * 11), spots: { p: THREE.Vector3; a: number; o: number }[] = [], o3 = new THREE.Object3D(); flags.frustumCulled = false; flags.castShadow = true; group.add(flags);
  for (const [a, b] of poles) { const ends = [a, b].map(([x, z]) => { const y = floor(x, z); add(group, new THREE.CylinderGeometry(0.13, 0.18, 6.4, 8), wood, x, y + 3, z); add(group, new THREE.SphereGeometry(0.3, 12, 10), red, x, y + 6.3, z); return new THREE.Vector3(x, y + 6.1, z); }), at = (k: number) => ends[0].clone().lerp(ends[1], k).add(new THREE.Vector3(0, -Math.sin(k * Math.PI) * 1.3, 0));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(i / 8))), 16, 0.04, 5), dark)); for (let i = 0; i < 11; i++) spots.push({ p: at((i + 0.5) / 11), a: Math.atan2(-(b[1] - a[1]), b[0] - a[0]), o: r() * 6 }); }
  const tones = [RED, '#fff4e6', SUN, '#1fa6b8'].map(c => new THREE.Color(c)); spots.forEach((_, i) => flags.setColorAt(i, tones[i % 4]));
  const buoys: { g: THREE.Group; y: number; o: number }[] = []; for (let i = 0; i < 140 && buoys.length < 9; i++) { const x = (r() - 0.5) * 170, z = (r() - 0.5) * 170, y = surface(x, z); if (y - floor(x, z) < 1 || Math.hypot(x, z) < 24) continue; const g = new THREE.Group(); g.position.set(x, y, z); group.add(g); add(g, new THREE.CylinderGeometry(0.5, 0.95, 1.5, 12), red, 0, 0.5); add(g, new THREE.CylinderGeometry(0.62, 0.78, 0.45, 12), cream, 0, 0.75); add(g, new THREE.SphereGeometry(0.26, 12, 8), glows(SUN, 1.6), 0, 1.6).castShadow = false; buoys.push({ g, y, o: r() * 6 }); }
  /** un puesto con toldo a rayas; `side` dice hacia dónde queda su letrero */
  const booth = (to: THREE.Group, x: number, z = 0) => { const g = new THREE.Group(); g.position.set(x, 0, z); to.add(g); add(g, new THREE.BoxGeometry(5.6, 0.6, 4), stone, 0, 0.3); add(g, new THREE.BoxGeometry(4.8, 2, 2.8), red, 0, 1.6); add(g, new THREE.BoxGeometry(5.3, 0.28, 3.3), metal, 0, 2.7); add(g, new THREE.BoxGeometry(4.6, 3, 0.2), warm, 0, 4.2, -1.2).castShadow = false; for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.4, 3.4, 2.6), cream, s * 2.3, 4.4);
    for (let i = 0; i < 7; i++) { const m = add(g, new THREE.BoxGeometry(0.8, 0.16, 2.9), i % 2 ? cream : red, (i - 3) * 0.8, 6.1, 0.7); m.rotation.x = 0.34; } add(g, new THREE.BoxGeometry(5.6, 0.35, 3.2), cream, 0, 6.6, -0.7); return g; };

  // ---------- 1. la ventanilla de ida y vuelta ----------
  const till = site(CASH_SITE, Math.PI / 2), trade = { state: 0, usd: 100, t: 99, seen: false }; booth(till.g, -7); booth(till.g, 7); const pot = tank('#3f8ff0', 0, till.g, 5, 1.8); pot.set(0.03);
  const inTag = tag(till.g, 5.4, -7, 8.8), potTag = tag(till.g, 5.4, 0, 8.2), outTag = tag(till.g, 6, 7, 8.8), person = (to: THREE.Group, x: number, z: number, c: string) => { const g = new THREE.Group(); g.position.set(x, 0.1, z); to.add(g); add(g, new THREE.CapsuleGeometry(0.55, 1.2, 6, 14), paint(c), 0, 1.3); add(g, new THREE.SphereGeometry(0.5, 18, 14), paint('#ffd9b8'), 0, 2.75); return g; }, buyer = person(till.g, -7, 4.2, '#1fa6b8'), family = person(till.g, 7, 4.2, '#ffb03a');
  pois.push({ name: tr('La ventanilla de ida y vuelta'), at: till.world(0, 14), near: 14.5, walls: [[-7, 0, 3.4], [0, 0, 2.9], [7, 0, 3.4], [-7, 4.2, 0.9], [7, 4.2, 0.9]].map(([x, z, w]) => { const p = till.world(x, 0, z); return [p.x, p.z, w] as [number, number, number]; }), hold: 4,
    id: () => `caja${trade.state}`,
    card: () => ({ text: [tr('Alguien quiere mandar efectivo a su familia en otro país. Elige cuánto entrega en la agencia.'), tr('Los billetes se quedaron en la agencia y a su wallet llegaron {0} USDC.', num(trade.usd)), tr('El USDC ya está en la wallet de su familia. Allí pide un retiro y MoneyGram le da un número de referencia.'), tr('Con el número de referencia y una identificación, su familia recogió el efectivo.')][trade.state],
      extra: `${trade.state ? '' : `<div class="sf-dials one"><label><span>${tr('Efectivo que entrega')}<output data-out="usd">$${num(trade.usd)}</output></span><input type="range" data-dial="usd" min="20" max="500" step="20" value="${trade.usd}"></label></div>`}<p class="sf-sim">${tr('Simulación sin comisiones ni datos personales. El servicio real pide identificarse, cobra comisiones y no está en todos los países.')}</p>`,
      action: [tr('Entregar los billetes'), tr('Enviar el USDC a su familia'), tr('Recoger el efectivo'), tr('Volver a empezar')][trade.state] }),
    dial(_, x) { trade.usd = x; return { usd: `$${num(x)}` }; },
    act(fx) {
      trade.state = (trade.state + 1) % 4; trade.t = 0; const n = 4 + Math.round(trade.usd / 60), left = till.world(-7, 3.2, 1), right = till.world(7, 3.2, 1);
      if (trade.state === 1) { notes.send(till.world(-7, 2.4, 4.2), left, WHITE, { n, lift: 1.6, span: 0.8, gap: 0.1 }); cash.USDC.send(left, pot.mouth(), WHITE, { n, lift: 3.4, span: 1.1, gap: 0.1, wait: 1.2 }); pot.fill = 0.1 + trade.usd / 500 * 0.8; }
      if (trade.state === 2) { cash.USDC.send(pot.mouth(), till.world(7, 3, 4.2), WHITE, { n, lift: 3.4, span: 1.2, gap: 0.1 }); pot.fill = 0.03; }
      if (trade.state === 3) { trade.seen = true; cash.USDC.send(till.world(7, 3, 4.2), right, WHITE, { n, lift: 1.4, span: 0.7, gap: 0.08 }); notes.send(right, till.world(7, 2.4, 4.2), WHITE, { n, lift: 2, span: 0.9, gap: 0.1, wait: 1.4 }); }
      ring(fx, till.world([0, -7, 7, 7][trade.state], 0.6), SUN, 10);
    },
    shot: () => ({ at: till.world(0, 2, 1), size: 9.2, face: till.side }), ready: () => trade.seen && trade.state === 3 && trade.t > 3,
    cheer(fx) { for (const x of [-7, 7]) burst(fx, till.world(x, 7), x < 0 ? '#ff8a7a' : SUN, 24); ring(fx, till.world(0, 0.6), SUN, 18); },
    ask: { q: tr('¿Qué lleva a la agencia quien va a recoger el efectivo?'), options: [tr('La llave secreta de su wallet'), tr('El número de referencia y una identificación'), tr('Un recibo del banco')], answer: 1, why: tr('El número de referencia dice qué retiro es y la identificación, quién lo cobra. La llave secreta no se entrega a nadie.') } });
  function tickTill(t: number, dt: number, near: boolean) {
    trade.t += dt; buyer.position.y = 0.1 + (trade.state === 1 && trade.t < 3 ? Math.abs(Math.sin(t * 6)) * 0.35 : 0); family.position.y = 0.1 + (trade.state >= 2 && trade.t < 3.5 ? Math.abs(Math.sin(t * 6)) * 0.45 : 0); if (!near) return;
    if (trade.state < 2) inTag.show(`$${num(trade.usd)}`, tr('en billetes'), '#c8ffd2', 0.6); if (trade.state === 1) potTag.show(`${num(trade.usd)} USDC`, tr('en su wallet'), '#b8dcff', 0.6);
    if (trade.state === 2) outTag.show('4821 0937', tr('número de referencia'), '#ffe6a0', 0.6); if (trade.state === 3) outTag.show(`$${num(trade.usd)}`, tr('en su mano'), '#c8ffd2', 0.6);
  }

  // ---------- 2. el barco: cruza lo que tarda un pago de verdad ----------
  const dock = site(SHIP_SITE, Math.PI / 2), trip = { state: 0, busy: false, sending: false, t: 99, k: 0, xlm: 25, a: null as Pen | null, b: null as Pen | null, paid: null as Paid | null, wrong: '', seen: false };
  const pool = new THREE.ShaderMaterial({ uniforms: { uT: clock }, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vP; uniform float uT; void main() { vec2 p = vP.xz; float w = sin(p.x * 1.7 + uT * 1.6 + sin(p.y * 1.3 + uT)) * 0.5 + sin(p.y * 2.6 - uT * 1.2 + p.x * 0.6) * 0.5; gl_FragColor = vec4(mix(vec3(0.02, 0.34, 0.42), vec3(0.12, 0.72, 0.74), 0.5 + 0.4 * w) * 0.75 + smoothstep(0.82, 0.98, w) * 0.4, 1.0); }' });
  add(dock.g, new THREE.BoxGeometry(23, 1.2, 8.6), stone, 0, 0.3); add(dock.g, new THREE.BoxGeometry(21.6, 0.1, 7.2), pool, 0, 0.94).castShadow = false; for (const s of [-1, 1]) { add(dock.g, new THREE.BoxGeometry(3.4, 0.5, 5), wood, s * 9.4, 1.3); for (const z of [-2, 2]) add(dock.g, new THREE.CylinderGeometry(0.24, 0.28, 2.4, 8), wood, s * 7.9, 1.4, z); add(dock.g, new THREE.CylinderGeometry(0.7, 1, 4.4, 14), cream, s * 9.8, 3.6, -1.2); add(dock.g, new THREE.CylinderGeometry(0.88, 0.94, 1, 14), red, s * 9.8, 3.4, -1.2); add(dock.g, new THREE.SphereGeometry(0.62, 16, 12), glows(s < 0 ? '#ff8a6a' : SEA, 1.4), s * 9.8, 6.3, -1.2).castShadow = false; }
  const boat = new THREE.Group(); boat.scale.setScalar(1.25); dock.g.add(boat); const hull = new THREE.Shape(); hull.moveTo(-2, 0.9); hull.quadraticCurveTo(-1.7, -0.3, -1, -0.35); hull.lineTo(1.2, -0.35); hull.quadraticCurveTo(2, -0.1, 2.5, 1.1); hull.closePath(); add(boat, new THREE.ExtrudeGeometry(hull, { depth: 1.3, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 2 }).translate(0, 0, -0.65), red); add(boat, new THREE.CylinderGeometry(0.08, 0.1, 4.4, 8), wood, 0.1, 2.7); for (let i = 0; i < 4; i++) add(boat, new THREE.BoxGeometry(2.5 - i * 0.45, 0.72, 0.08), i % 2 ? red : cream, -0.75 + i * 0.16, 1.9 + i * 0.74, 0).rotation.y = 0.18; const cargo = add(boat, new THREE.CylinderGeometry(0.62, 0.62, 0.5, 24), coinMat.XLM, 1.15, 1.35);
  const face = new THREE.Group(); face.position.set(0, 9.2, -1.4); dock.g.add(face); add(face, new THREE.CylinderGeometry(2.5, 2.5, 0.4, 40), cream).rotation.x = Math.PI / 2; add(face, new THREE.TorusGeometry(2.5, 0.26, 10, 48), red); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(face, new THREE.BoxGeometry(0.12, i % 3 ? 0.3 : 0.55, 0.1), dark, Math.sin(a) * 2, Math.cos(a) * 2, 0.24).rotation.z = -a; } const hand = new THREE.Group(); hand.position.z = 0.32; face.add(hand); add(hand, new THREE.BoxGeometry(0.17, 1.9, 0.1), red, 0, 0.8); add(face, new THREE.SphereGeometry(0.22, 12, 10), dark, 0, 0, 0.34); for (const s of [-1, 1]) add(dock.g, new THREE.CylinderGeometry(0.16, 0.2, 6.4, 8), metal, s * 1.5, 4, -1.8);
  const timeTag = tag(dock.g, 6.4, 0, 13.4), fromTag = tag(dock.g, 5, -9.6, 8.6), toTag = tag(dock.g, 5, 9.6, 8.6), brief = (p: Pen) => `${p.address.slice(0, 4)}…${p.address.slice(-4)}`;
  pois.push({ name: tr('El barco de los cinco segundos'), at: dock.world(0, 14), near: 14.5, walls: [-9, -4.5, 0, 4.5, 9].map(x => { const p = dock.world(x, 0); return [p.x, p.z, 4.4] as [number, number, number]; }), hold: 9,
    id: () => `barco${trip.state}${trip.busy ? 'b' : ''}${trip.wrong}${trip.paid?.hash ?? ''}`,
    card: () => ({ text: trip.busy ? trip.state ? tr('El pago va camino de Stellar. El barco llega cuando la red lo confirme.') : tr('Abriendo las dos cuentas en la red de pruebas de Stellar…') : [tr('¿Cuánto tarda un pago real? Abre dos cuentas de prueba, una en cada orilla, y compruébalo con el reloj. No necesitas wallet.'), tr('Las dos orillas ya existen en la red de pruebas de Stellar. Elige cuánto enviar y suelta amarras.'), tr('Llegó. Es un pago de verdad en la red de pruebas y cualquiera puede comprobarlo.')][trip.state],
      proof: `${trip.paid && trip.state === 2 ? `<p class="sf-gain"><b>${secs(trip.paid.seconds)}</b><span>${tr('Comisión de la red: {0} XLM', num(trip.paid.fee, 7))}</span><span><a href="${txUrl(trip.paid.hash)}" target="_blank" rel="noopener">${tr('Ver la transacción en Stellar')}</a></span></p>` : ''}`,
      extra: `${trip.state === 1 && !trip.busy ? `<div class="sf-dials one"><label><span>${tr('Cantidad que viaja')}<output data-out="xlm">${num(trip.xlm)} XLM</output></span><input type="range" data-dial="xlm" min="25" max="1000" step="25" value="${trip.xlm}"></label></div>` : ''}${trip.wrong ? `<p class="sf-wrong" role="alert">${trip.wrong}</p>` : ''}<p class="sf-sim">${tr('El pago lo hace el juego entre dos cuentas de prueba. No pasa por MoneyGram ni toca tu wallet.')}</p>`,
      action: trip.busy ? undefined : [tr('Abrir las dos cuentas'), tr('Zarpar'), tr('Enviar otro pago')][trip.state] }),
    dial(_, x) { trip.xlm = x; return { xlm: `${num(x)} XLM` }; },
    act(fx) {
      trip.wrong = ''; if (trip.state === 2) { trip.state = 1; trip.paid = null; trip.k = 0; return; }
      trip.busy = true; trip.t = 0; const fail = () => { trip.wrong = tr('Stellar no respondió. Inténtalo otra vez en unos segundos.'); trip.sending = false; trip.k = 0; }, end = () => { trip.busy = false; };
      if (!trip.state) { void import('../chain/keys').then(async k => { const a = k.forge(), b = k.forge(); await Promise.all([k.openAccount(a.address), k.openAccount(b.address)]); trip.a = a; trip.b = b; trip.state = 1; for (const s of [-1, 1]) { burst(fx, dock.world(s * 9.8, 6.5, -1.2), s < 0 ? '#ff9a7a' : SEA, 24); ring(fx, dock.world(s * 9.6, 0.8), SUN, 7); } }).catch(fail).finally(end); return; }
      trip.sending = false; trip.k = 0; void import('../chain/keys').then(k => k.pay(trip.a!, trip.b!.address, trip.xlm, () => { trip.t = 0; trip.sending = true; })).then(p => { trip.paid = p; trip.sending = false; trip.state = 2; trip.seen = true; trip.t = 0; burst(fx, dock.world(7, 4), GOOD, 50); ring(fx, dock.world(7, 0.8), GOOD, 12); cash.XLM.send(dock.world(6, 3), dock.world(9.6, 2.4), WHITE, { n: 10, lift: 2.4, span: 0.9, gap: 0.08 }); }).catch(fail).finally(end);
    },
    shot: () => ({ at: dock.world(0, 2.6), size: 10.6, face: dock.side }), ready: () => trip.seen && trip.state === 2 && trip.t > 3,
    cheer(fx) { for (const s of [-1, 1]) burst(fx, dock.world(s * 9.6, 7), s < 0 ? '#ff8a7a' : SEA, 24); ring(fx, dock.world(0, 0.8), SUN, 18); },
    ask: { q: tr('Si en vez de 25 XLM envías 1.000, ¿cuánto sube la comisión de la red?'), options: [tr('Cuarenta veces'), tr('Nada: no depende de la cantidad'), tr('Un porcentaje de lo enviado')], answer: 1, why: tr('Stellar cobra por operación, no por cantidad. Por eso sirve también para envíos pequeños.') } });
  function tickDock(t: number, dt: number, near: boolean) {
    trip.t += dt; const arrived = trip.state === 2, to = arrived ? 1 : trip.sending ? sail(trip.t) : 0; trip.k += (to - trip.k) * Math.min(1, dt * (arrived ? 3 : 5)); const x = -6 + ease(Math.min(1, trip.k)) * 12;
    boat.position.set(x, 1.4 + Math.sin(t * 1.7) * 0.12, 0.6); boat.rotation.z = Math.sin(t * 1.3) * 0.05 - (trip.sending ? 0.06 : 0); cargo.visible = trip.state > 0 && !(arrived && trip.t > 0.6); const time = trip.sending ? trip.t : trip.paid?.seconds ?? 0; hand.rotation.z = -time / 12 * Math.PI * 2;
    if (!near) return; if (trip.a && trip.b) { fromTag.show(tr('Origen'), brief(trip.a), '#ffc0b0', 0.6); toTag.show(tr('Destino'), brief(trip.b), '#b0f4f4', 0.6); }
    if (trip.sending) timeTag.show(secs(trip.t), tr('esperando a Stellar'), '#ffffff', 0.4); else if (arrived && trip.paid) timeTag.show(secs(trip.paid.seconds), tr('confirmado'), '#c0ffd8', 0.6); else if (trip.busy) timeTag.show('…', trip.state ? tr('firmando') : tr('abriendo cuentas'), '#ffffff', 0.4);
  }

  // ---------- 3. el clasificador de memos ----------
  const post = site(MEMO_SITE, Math.PI / 2), sort = { i: 0, said: null as null | boolean, t: 99, over: false, to: 0 }, places = [-7.2, -2.4, 2.4, 7.2], hues = [RED, '#1fa6b8', SUN, '#c9b8a6'], names = ['Ana', 'Leo', 'Mar'];
  add(post.g, new THREE.BoxGeometry(20.5, 0.8, 5), stone, 0, 0.3); const boxes = places.map((x, i) => { const g = new THREE.Group(); g.position.set(x, 0.7, -0.4); post.g.add(g); add(g, new THREE.BoxGeometry(4, 4.4, 3), paint(hues[i])); g.children[0].position.y = 2.2; add(g, new THREE.BoxGeometry(3.2, 2.1, 0.2), dark, 0, 2.5, 1.45).castShadow = false; add(g, new THREE.BoxGeometry(4.4, 0.4, 3.4), cream, 0, 4.5); return { g, k: 0, tag: tag(post.g, 4.4, x, 7) }; });
  const parcel = new THREE.Group(); post.g.add(parcel); add(parcel, new THREE.BoxGeometry(1.7, 1.3, 1.3), paint('#e0a868')); for (const s of [0, 1]) add(parcel, new THREE.BoxGeometry(s ? 0.24 : 1.74, 1.34, s ? 1.34 : 0.24), red); const memoTag = tag(post.g, 5.2, 0, 4.6, 6.4), memoOf = () => PARCELS[sort.i];
  pois.push({ name: tr('El clasificador de memos'), at: post.world(0, 14.5), near: 14.5, walls: places.map(x => { const p = post.world(x, 0, -0.4); return [p.x, p.z, 3.2] as [number, number, number]; }), hold: 2.4,
    id: () => `memo${sort.i}${sort.said}${sort.over}`,
    card: () => sort.over ? { text: tr('Los cinco paquetes están donde deben. Así una sola cuenta de Stellar puede recibir por miles de personas.'), action: tr('Volver a jugar') }
      : sort.said === null ? { text: tr('Tres personas comparten una cuenta. El memo, un número que va con el pago, dice de quién es. ¿Dónde pones este paquete?'), extra: `<p class="sf-gain"><b>${memoOf() === null ? tr('Sin memo') : tr('Memo {0}', memoOf()!)}</b><span>${tr('Paquete {0} de {1}', sort.i + 1, PARCELS.length)}</span></p>`, choices: [...names.map((n, i) => `${n} · ${LOCKERS[i]}`), tr('Apartarlo')] }
        : { text: sort.said ? memoOf() === null ? tr('Bien. El dinero llegó a la cuenta, pero sin memo nadie sabe de quién es: toca averiguarlo a mano.') : tr('Bien. El memo coincide y el pago ya tiene dueño.') : tr('Ese casillero no es. Mira el número otra vez: un memo equivocado le da el dinero a otra persona.'), action: sort.said ? sort.i < PARCELS.length - 1 ? tr('Siguiente paquete') : tr('Terminar el reparto') : tr('Intentarlo otra vez') },
    choose(n, fx) { sort.to = n; sort.t = 0; sort.said = n === lockerFor(memoOf()); const at = post.world(places[n], 4, 1); burst(fx, at, sort.said ? GOOD : '#ff5f5f', 26); ring(fx, post.world(places[n], 0.7), sort.said ? GOOD : '#ff5f5f', 7); if (sort.said) boxes[n].k = 1; },
    act() { sort.t = 0; if (sort.over) { sort.over = false; sort.i = 0; sort.said = null; return; } if (!sort.said) { sort.said = null; return; } if (sort.i === PARCELS.length - 1) { sort.over = true; return; } sort.i++; sort.said = null; },
    shot: () => ({ at: post.world(0, 2, 1), size: 9.4, face: post.side }), ready: () => sort.over && sort.t > 1.5,
    cheer(fx) { places.forEach((x, i) => burst(fx, post.world(x, 6), hues[i], 14)); ring(fx, post.world(0, 0.7), SUN, 18); },
    ask: { q: tr('Envías a una cuenta compartida y olvidas el memo. ¿Qué pasa?'), options: [tr('El pago llega, pero no saben que es tuyo'), tr('Stellar lo devuelve solo'), tr('El pago desaparece')], answer: 0, why: tr('La red entrega el pago igual. Quien administra la cuenta tiene que averiguar de quién es, así que revisa siempre el memo.') } });
  function tickPost(t: number, dt: number, near: boolean) {
    sort.t += dt; const k = THREE.MathUtils.smoothstep(sort.t, 0, 0.9), put = sort.said !== null, fall = THREE.MathUtils.smoothstep(sort.t, 0, 0.8);
    parcel.visible = !sort.over && !(sort.said && k >= 1); if (put && sort.said) parcel.position.set(places[sort.to] * k, 2.6 + Math.sin(k * Math.PI) * 3, 6.4 + (1.2 - 6.4) * k); else if (put) { const b = Math.sin(Math.min(1, sort.t / 1.2) * Math.PI); parcel.position.set(places[sort.to] * b * 0.8, 2.4 + b * 2, 6.4 - b * 3.6); } else parcel.position.set(0, 2.4 + (1 - fall) * 9 + Math.sin(t * 2) * 0.14, 6.4); parcel.rotation.y = t * 0.7; parcel.scale.setScalar(put && sort.said ? 1 - k * 0.5 : 1);
    boxes.forEach((b, i) => { b.k = Math.max(0, b.k - dt); b.g.scale.set(1 + b.k * 0.05, 1 + Math.sin(b.k * Math.PI * 2) * 0.08, 1); if (near) b.tag.show(i < 3 ? String(LOCKERS[i]) : tr('Sin memo'), i < 3 ? names[i] : tr('por averiguar'), ['#ffc0b8', '#b8f0f4', '#ffeeb0', '#ffffff'][i], 0.6); });
    if (near && !sort.over && !put && sort.t > 0.5) memoTag.show(memoOf() === null ? '—' : String(memoOf()), tr('memo'), '#ffffff', 0.4);
  }

  const close = (me: THREE.Vector3, s: { x: number; z: number }) => Math.hypot(me.x - s.x, me.z - s.z) < 45;
  return { ...core, pois,
    tick(t, dt, me, fx) {
      core.tick(t, dt, me, fx); clock.value = t; kit.tick(dt); tickCash(dt); notes.tick(dt);
      spots.forEach(({ p, a, o }, i) => { o3.position.copy(p); o3.rotation.set(Math.sin(t * 2.6 + o) * 0.35 + 0.15, a, 0, 'YXZ'); o3.updateMatrix(); flags.setMatrixAt(i, o3.matrix); }); flags.instanceMatrix.needsUpdate = true;
      for (const b of buoys) { b.g.position.y = b.y + Math.sin(t * 1.4 + b.o) * 0.15; b.g.rotation.set(Math.sin(t * 1.1 + b.o) * 0.12, 0, Math.cos(t * 0.9 + b.o) * 0.12); }
      tickTill(t, dt, close(me, CASH_SITE)); tickDock(t, dt, close(me, SHIP_SITE)); tickPost(t, dt, close(me, MEMO_SITE));
    } };
}

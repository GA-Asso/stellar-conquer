// Tres juegos del mundo de DeFindex: cuánto vale una participación, quién puede hacer qué en una bóveda y rescatar estrategias a tiempo.
// Los puestos y lo que puede hacer cada uno salen del contrato publicado (paltalabs/defindex, vault/lib.rs): `rebalance`, `rescue`,
// `set_rebalance_manager` y `withdraw`, que solo acepta la firma de quien ahorra. Una estrategia en pausa rechaza dinero nuevo.
import * as THREE from 'three';
import { LOCALE, tr } from '../i18n';
import type { Extra, Poi } from './extras';
import { type buildKit, gear, plate } from './kit';
import { buildRace } from './race';
import type { buildStream } from './stream';

const LIME = '#b9f25a',
  CORAL = '#ff7a59',
  MINT = '#7ff0d2',
  SUN = '#ffcf5a',
  GOOD = '#8dffb0',
  BAD = '#ff5f5f',
  WHITE = '#ffffff';
export const SHARE_SITE = { x: -78, z: 72 },
  CREW_SITE = { x: 6, z: -58 },
  ALARM_SITE = { x: 78, z: 72 };
/** participaciones que entrega una bóveda por un depósito, y lo que valen al salir */
export const sharesFor = (put: number, total: number, supply: number) => (supply ? (put * supply) / total : put);
export const worth = (shares: number, total: number, supply: number) => (shares * total) / supply;
/** la historia: Ana mete 100, la bóveda gana hasta 125 y entonces entra Leo con otros 100 */
export const TALE = { ana: 100, grown: 125, leo: 100 };
const LEO = sharesFor(TALE.leo, TALE.grown, TALE.ana),
  ANSWERS = [1, 2, 0];
/** a quién le toca cada encargo: 0 administración, 1 reparto, 2 emergencias, 3 quien ahorra */
export const DUTIES = [1, 2, 3, 0, 3];

interface Parts {
  group: THREE.Group;
  floor(x: number, z: number): number;
  kit: ReturnType<typeof buildKit>;
  stone: THREE.Material;
  metal: THREE.Material;
  teal: THREE.Material;
  lime: THREE.Material;
  coin: THREE.Material[];
  cash: ReturnType<typeof buildStream>;
  slips: ReturnType<typeof buildStream>;
}

export function buildVaultGames({ group, floor, kit, stone, metal, teal, lime, coin, cash, slips }: Parts) {
  const { add, site, tag, tank, ring, burst } = kit,
    pois: Poi[] = [],
    num = (x: number, d = 2) => x.toLocaleString(LOCALE, { maximumFractionDigits: d }),
    xlm = (x: number) => `${num(x)} XLM`;
  const paint = (color: string, glow = 0.25) =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.45,
        metalness: 0.15,
        emissive: color,
        emissiveIntensity: glow,
      }),
    skin = paint('#ffd9b0', 0.1),
    dark = new THREE.MeshStandardMaterial({ color: '#0d3b36', roughness: 0.5, metalness: 0.3 });
  /** alguien con collar de engrane, para que se note de qué mundo es */
  const person = (to: THREE.Object3D, x: number, y: number, z: number, color: string, s = 1) => {
    const g = new THREE.Group(),
      body = paint(color);
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    to.add(g);
    add(g, new THREE.CapsuleGeometry(0.72, 1.3, 6, 18), body, 0, 1.35);
    add(g, gear(1, 12, 0.2, 0.5).rotateX(Math.PI / 2), metal, 0, 2.35);
    add(g, new THREE.SphereGeometry(0.62, 20, 16), skin, 0, 3.05);
    for (const e of [-1, 1])
      add(g, new THREE.SphereGeometry(0.09, 8, 6), dark, e * 0.22, 3.12, 0.56).castShadow = false;
    return g;
  };

  // ---------- los dos ahorradores ----------
  const duo = site(SHARE_SITE, Math.PI / 2),
    tale = { i: 0, said: null as null | boolean, pick: 0, over: false, t: 99 };
  add(duo.g, new THREE.BoxGeometry(25, 0.8, 6.4), stone, 0, 0.3, 0.6);
  const pot = tank(SUN, 0, duo.g, 6.4, 2.7, 1.2);
  pot.set(0.4);
  for (const s of [-1, 1]) add(duo.g, gear(2, 12, 0.5), s < 0 ? lime : metal, s * 4.3, 2.9, -1.4);
  const wheels = duo.g.children.slice(-2);
  const savers = [
      [-9.4, CORAL, 'Ana', 10],
      [9.4, '#5aa8ff', 'Leo', LEO / 10],
    ].map(([x, color, name, n], i) => {
      const at = x as number,
        who = person(duo.g, at, 0.7, -0.6, color as string, 1.25),
        step = at * 0.62;
      add(
        duo.g,
        new THREE.PlaneGeometry(2.7, 1.1),
        plate(name as string, color as string, '#ffffff', 2.4),
        at,
        1.35,
        2.55,
      ).rotation.x = -0.3;
      // cada ficha del montón son diez participaciones
      const pile = Array.from({ length: n as number }, (_, k) => {
        const m = add(duo.g, new THREE.CylinderGeometry(1.15, 1.15, 0.36, 6), lime, step, 0.95 + k * 0.42, 2.2);
        m.rotation.y = k * 0.18;
        return m;
      });
      return {
        who,
        x: at,
        step,
        pile,
        k: 0,
        name: name as string,
        tag: tag(duo.g, 6, step, i ? 6.3 : 7.1, 2.2),
        purse: tag(duo.g, 6, at, 7.4),
      };
    }),
    potTag = tag(duo.g, 7.6, 0, 9.6, 1);
  const inside = () =>
    tale.over || (tale.i === 2 && tale.said)
      ? 0
      : tale.i === 0
        ? TALE.grown
        : tale.i === 1 && !tale.said
          ? TALE.grown
          : TALE.grown + TALE.leo;
  pois.push({
    name: tr('Los dos ahorradores'),
    at: duo.world(0, 14.5),
    near: 14.5,
    walls: [-9.4, -5.6, 0, 5.6, 9.4].map(x => {
      const p = duo.world(x, 0, 0.8);
      return [p.x, p.z, 3.1] as [number, number, number];
    }),
    id: () => `duo${tale.i}${tale.said}${tale.over}`,
    card: () =>
      tale.over
        ? {
            text: tr(
              'Ana ganó 25 XLM por estar desde antes y Leo recuperó lo suyo. Entrar tarde no le quita nada a quien ya estaba.',
            ),
            action: tr('Volver a jugar'),
          }
        : tale.said === null
          ? {
              text: [
                tr(
                  'Ana metió 100 XLM y recibió 100 participaciones. La bóveda ganó intereses y ya guarda 125 XLM. ¿Cuánto vale cada participación?',
                ),
                tr('Ahora llega Leo con otros 100 XLM. Cada participación ya vale 1,25 XLM. ¿Cuántas le tocan?'),
                tr('La bóveda guarda 225 XLM. Ana y Leo retiran a la vez. ¿Cuánto recibe Ana?'),
              ][tale.i],
              extra: `<p class="sf-sim">${tr('Pregunta {0} de {1}. Simulación con cifras inventadas y sin comisiones.', tale.i + 1, ANSWERS.length)}</p>`,
              choices: [
                [xlm(1), xlm(1.25), xlm(0.8)],
                ['100', '125', num(LEO)],
                [xlm(worth(TALE.ana, 225, 180)), xlm(112.5), xlm(100)],
              ][tale.i],
            }
          : {
              text: tale.said
                ? [
                    tr(
                      'Eso es: 125 XLM entre 100 participaciones. Ana tiene las mismas de antes, pero cada una vale más.',
                    ),
                    tr('Bien: 100 entre 1,25 son 80. Si le dieran 100, se llevaría parte de lo que ganó Ana.'),
                    tr('Exacto: 100 participaciones por 1,25. Leo recibe 80 por 1,25, que son sus 100 XLM.'),
                  ][tale.i]
                : [
                    tr('Reparte los 125 XLM que hay dentro entre las 100 participaciones que existen.'),
                    tr('Divide lo que trae Leo entre lo que cuesta cada participación.'),
                    tr('No se reparte a medias. Multiplica las participaciones de Ana por lo que vale cada una.'),
                  ][tale.i],
              action: tale.said
                ? tale.i < ANSWERS.length - 1
                  ? tr('Seguir la historia')
                  : tr('Terminar la historia')
                : tr('Intentarlo otra vez'),
            },
    choose(n, fx) {
      tale.pick = n;
      tale.t = 0;
      tale.said = n === ANSWERS[tale.i];
      const top = pot.mouth(),
        [ana, leo] = savers,
        chest = (s: typeof ana) => duo.world(s.x, 3.6, 1),
        heap = (s: typeof ana) => duo.world(s.step, 2, 2.2);
      ring(fx, duo.world(0, 0.8), tale.said ? GOOD : BAD, 14);
      if (!tale.said) {
        burst(fx, top, BAD, 24);
        return;
      }
      if (tale.i === 0) {
        ana.k = 1;
        burst(fx, heap(ana), GOOD, 40);
      }
      if (tale.i === 1) {
        leo.k = 1;
        cash.send(chest(leo), top, WHITE, { n: 10, lift: 4, span: 1, gap: 0.07 });
        slips.send(top, heap(leo), WHITE, { n: 8, lift: 3, span: 0.9, gap: 0.08, wait: 0.8 });
      }
      if (tale.i === 2) {
        for (const s of savers) {
          s.k = 1.6;
          slips.send(heap(s), top, WHITE, { n: 6, lift: 3, span: 0.8, gap: 0.06 });
          cash.send(top, chest(s), WHITE, {
            n: s === ana ? 12 : 9,
            lift: 3.4,
            span: 1,
            gap: 0.07,
            wait: 0.8,
            size: 1.15,
          });
        }
      }
    },
    quick: true,
    act() {
      tale.t = 0;
      if (tale.over) {
        tale.over = false;
        tale.i = 0;
      } else if (tale.said) {
        if (tale.i === ANSWERS.length - 1) {
          tale.over = true;
          return;
        }
        tale.i++;
      }
      tale.said = null;
    },
    shot: () => ({ at: duo.world(0, 2.4, 1), size: 9.8, face: duo.side }),
    ready: () => tale.over && tale.t > 0.3,
    cheer(fx) {
      for (const s of savers) burst(fx, duo.world(s.x, 6), s.x < 0 ? CORAL : '#8ac4ff', 24);
      ring(fx, duo.world(0, 0.8), LIME, 18);
    },
    ask: {
      q: tr('¿Por qué Leo recibió menos participaciones que Ana por los mismos 100 XLM?'),
      options: [
        tr('Porque la bóveda castiga a quien llega tarde'),
        tr('Porque cada participación ya valía más'),
        tr('Porque Ana se quedó con una parte'),
      ],
      answer: 1,
      why: tr('Las participaciones se dan al precio del momento. Así nadie se lleva lo que otros ganaron antes.'),
    },
  });
  function tickDuo(t: number, dt: number, near: boolean) {
    tale.t += dt;
    const late = tale.t > 1.4,
      leoIn = tale.over || tale.i > 1 || (tale.i === 1 && !!tale.said && late),
      out = tale.over || (tale.i === 2 && !!tale.said);
    pot.fill = 0.04 + (inside() / 250) * 0.95;
    wheels[0].rotation.z += dt * 0.7;
    wheels[1].rotation.z -= dt * 0.7;
    savers.forEach((s, i) => {
      s.k = Math.max(0, s.k - dt * 0.6);
      s.who.position.y = 0.7 + Math.abs(Math.sin(t * 7)) * 0.8 * Math.min(1, s.k);
      s.who.rotation.y = Math.sin(t * 0.7 + i) * 0.2;
      const has = (i === 0 || leoIn) && !out;
      s.pile.forEach((m, n) => {
        m.visible = has && (i === 0 || tale.i > 1 || tale.t > 1.4 + n * 0.08);
      });
      if (!near) return;
      if (has) s.tag.show(num(s.pile.length * 10), tr('participaciones'), '#d8ff9a', 0.6);
      if (out && (late || tale.over)) s.purse.show(xlm(worth(s.pile.length * 10, 225, 180)), s.name, '#ffe08a', 0.6);
      else if (i === 0 && tale.i === 0 && tale.said) s.purse.show(xlm(TALE.grown), s.name, '#ffe08a', 0.6);
    });
    if (near && !out) potTag.show(xlm(inside()), tr('en la bóveda'), '#ffe08a', 0.6);
  }

  // ---------- los cuatro puestos: cada llave abre solo lo suyo ----------
  const crew = site(CREW_SITE, Math.PI / 2),
    job = { i: 0, said: null as null | boolean, to: 0, over: false, t: 99, spin: 0 },
    posts = [tr('Administración'), tr('Reparto'), tr('Emergencias'), tr('Ana, la dueña')],
    hues = ['#8f7bff', '#3fc98f', CORAL, '#f2b01e'],
    spots = [-9, -3, 3, 9];
  add(crew.g, new THREE.BoxGeometry(25, 0.8, 6), stone, 0, 0.3);
  const desks = spots.map((x, i) => {
    const who = person(crew.g, x, 2.2, 0, hues[i], 1.1),
      lamp = new THREE.MeshBasicMaterial(),
      cog = add(crew.g, gear(2.7, 16, 0.6, 0.42), paint(hues[i], 0.2), x, 8.5 + (i % 2 ? 0.6 : -0.4), -1.8);
    add(crew.g, new THREE.CylinderGeometry(1.9, 2.2, 1.7, 8), teal, x, 1.4);
    add(crew.g, new THREE.PlaneGeometry(4.7, 1.35), plate(posts[i], hues[i], '#ffffff', 3.5), x, 1.45, 2.3).castShadow =
      false;
    add(crew.g, new THREE.CylinderGeometry(0.18, 0.24, 9, 8), metal, x, 4.8, -2.3);
    add(crew.g, new THREE.SphereGeometry(0.75, 18, 12), lamp, x, cog.position.y, -1.7).castShadow = false;
    return { who, cog, lamp, k: 0 };
  });
  const steps = DUTIES.map((_, i) => {
    const m = new THREE.MeshBasicMaterial();
    add(crew.g, new THREE.SphereGeometry(0.34, 14, 10), m, (i - 2) * 4.6, 0.3, 3).castShadow = false;
    return m;
  });
  pois.push({
    name: tr('Los cuatro puestos'),
    at: crew.world(0, 14.5),
    near: 14.5,
    walls: spots.map(x => {
      const p = crew.world(x, 0);
      return [p.x, p.z, 3] as [number, number, number];
    }),
    id: () => `puesto${job.i}${job.said}${job.over}`,
    card: () =>
      job.over
        ? {
            text: tr('Los cuatro engranes giran juntos. Cada llave hace su parte y ninguna sirve para todo.'),
            action: tr('Volver a jugar'),
          }
        : job.said === null
          ? {
              text: [
                tr('Una estrategia rinde poco. Toca pasar parte del dinero a otra. ¿De quién es el trabajo?'),
                tr('¡Una estrategia falla! Hay que sacar el dinero y ponerla en pausa cuanto antes. ¿Quién va?'),
                tr(
                  'Es hora de recuperar un ahorro: 50 XLM salen de la bóveda hacia la wallet de Ana. ¿Quién lo firma?',
                ),
                tr('Quien repartía el dinero se va. Hay que nombrar a alguien más. ¿Quién puede?'),
                tr(
                  'Una llamada urgente dice: «Somos la bóveda, vamos a retirar el ahorro de Ana». ¿Qué firma hace falta?',
                ),
              ][job.i],
              extra: `<p class="sf-sim">${tr('Encargo {0} de {1}', job.i + 1, DUTIES.length)}</p>`,
              choices: posts,
            }
          : {
              text: job.said
                ? [
                    tr('Sí. Reparto mueve el dinero entre estrategias, pero no puede llevárselo.'),
                    tr('Sí. Emergencias rescata los fondos a la bóveda y pausa la estrategia.'),
                    tr('Sí. El retiro solo sale con la firma de quien ahorra.'),
                    tr('Sí. Administración nombra a los demás. Por eso esa llave es la más delicada.'),
                    tr('Sí: la de Ana y de nadie más. Si te piden firmar con prisa, cuelga.'),
                  ][job.i]
                : [
                    tr('Ese puesto no mueve dinero de una estrategia a otra. Busca a quien reparte.'),
                    tr('Esto no puede esperar. Hay un puesto pensado solo para los problemas.'),
                    tr('El ahorro no es de quien cuida la bóveda. ¿A quién le pertenece?'),
                    tr('Ese puesto no nombra a nadie. ¿Quién organiza a los demás?'),
                    tr('La bóveda no puede firmar por ella. ¿De quién es el ahorro?'),
                  ][job.i],
              action: job.said
                ? job.i < DUTIES.length - 1
                  ? tr('Siguiente encargo')
                  : tr('Poner todo en marcha')
                : tr('Intentarlo otra vez'),
            },
    choose(n, fx) {
      job.to = n;
      job.t = 0;
      job.said = n === DUTIES[job.i];
      const at = crew.world(spots[n], 9.4, -1);
      burst(fx, at, job.said ? hues[n] : BAD, 34);
      ring(fx, crew.world(spots[n], 0.8), job.said ? GOOD : BAD, 8);
      if (job.said) desks[n].k = 1;
      if (job.said && n === 3)
        cash.send(crew.world(0, 9, -1), crew.world(9, 5.4, 1), WHITE, { n: 10, lift: 2.6, span: 0.9, gap: 0.07 });
    },
    quick: true,
    act(fx) {
      job.t = 0;
      if (job.over) {
        job.over = false;
        job.i = 0;
      } else if (job.said) {
        if (job.i === DUTIES.length - 1) {
          job.over = true;
          ring(fx, crew.world(0, 0.8), LIME, 20);
          return;
        }
        job.i++;
      }
      job.said = null;
    },
    shot: () => ({ at: crew.world(0, 3.4, 1), size: 10.2, face: crew.side }),
    ready: () => job.over && job.t > 0.3,
    cheer(fx) {
      spots.forEach((x, i) => burst(fx, crew.world(x, 9.4), hues[i], 18));
      ring(fx, crew.world(0, 0.8), LIME, 20);
    },
    ask: {
      q: tr('Alguien roba la llave de reparto. ¿Qué puede hacer con ella?'),
      options: [
        tr('Retirar los ahorros a su wallet'),
        tr('Mover el dinero entre las estrategias de la bóveda'),
        tr('Nombrarse administrador'),
      ],
      answer: 1,
      why: tr('Es un problema, pero limitado: esa llave no retira ahorros ni cambia puestos. Para eso se separan.'),
    },
  });
  function tickCrew(t: number, dt: number, near: boolean) {
    job.t += dt;
    const jam = job.said === false && job.t < 0.9;
    job.spin += dt * (job.over ? 2.2 : 0);
    desks.forEach((d, i) => {
      d.k = Math.max(0, d.k - dt * 0.35);
      const mine = d.k > 0 || job.over,
        way = i % 2 ? -1 : 1;
      d.cog.rotation.z = job.over ? job.spin * way : d.cog.rotation.z + dt * way * (d.k * 3.2 + 0.06);
      if (jam && i === job.to) d.cog.position.x = spots[i] + Math.sin(t * 60) * 0.12;
      else d.cog.position.x = spots[i];
      d.who.position.y = 2.2 + (d.k > 0.4 || job.over ? Math.abs(Math.sin(t * 7 + i)) * 0.5 : 0);
      d.lamp.color.set(jam && i === job.to ? BAD : mine ? GOOD : '#2a4a46').multiplyScalar(mine || jam ? 1.3 : 0.8);
    });
    if (near)
      steps.forEach((m, i) =>
        m.color.set(job.over || i < job.i || (i === job.i && job.said) ? GOOD : '#24504a').multiplyScalar(1.2),
      );
  }

  // ---------- la alarma: llegar a cada estrategia antes de que se vacíe ----------
  const base = site(ALARM_SITE, Math.PI / 2),
    race = buildRace(kit, group, 8, 60),
    LAST = 8,
    NEAR = 4.7,
    shaft = new THREE.CylinderGeometry(0.9, 1.6, 22, 16, 1, true).translate(0, 11, 0);
  add(base.g, new THREE.CylinderGeometry(2.4, 2.8, 1.6, 10), stone, 0, 0.7);
  const safe = add(base.g, new THREE.CylinderGeometry(1.7, 1.7, 1.3, 32), teal, 0, 3.4);
  safe.rotation.x = Math.PI / 2;
  add(base.g, new THREE.TorusGeometry(1.7, 0.2, 10, 40), metal, 0, 3.4, 0.66);
  const dialWheel = add(base.g, gear(1, 9, 0.24), lime, 0, 3.4, 0.86),
    siren = new THREE.MeshBasicMaterial();
  add(base.g, new THREE.SphereGeometry(0.5, 18, 12), siren, 0, 5.6).castShadow = false;
  const plants = Array.from({ length: 6 }, (_, i) => {
    const a = Math.PI / 6 + (i / 6) * Math.PI * 2,
      x = ALARM_SITE.x + Math.cos(a) * 15.5,
      z = ALARM_SITE.z + Math.sin(a) * 15.5,
      y = floor(x, z),
      g = new THREE.Group(),
      lamp = new THREE.MeshBasicMaterial();
    g.position.set(x, y, z);
    g.rotation.y = Math.atan2(ALARM_SITE.x - x, ALARM_SITE.z - z);
    group.add(g);
    add(g, new THREE.CylinderGeometry(1.7, 2, 0.9, 8), stone, 0, 0.3);
    const pile = add(g, new THREE.CylinderGeometry(0.95, 0.95, 1, 28).translate(0, 0.5, 0), coin, 0, 0.75),
      cog = add(g, gear(1.7, 11, 0.4, 0.62), i % 2 ? metal : lime, 0, 5.3, 0);
    for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.12, 0.12, 4.4, 8), metal, s * 1.25, 2.9);
    add(g, new THREE.SphereGeometry(0.72, 18, 12), lamp, 0, 5.3).castShadow = false;
    const beam = new THREE.Mesh(
      shaft,
      new THREE.MeshBasicMaterial({
        color: '#ff5a3a',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    beam.position.y = 5;
    beam.renderOrder = 3;
    beam.visible = false;
    g.add(beam);
    return { x, y, z, pile, cog, lamp, beam, left: 0, full: 1, tag: tag(group, 4.4, x, y + 8.6, z) };
  });
  let quiet = 0,
    last = -1;
  pois.push({
    name: tr('La alarma de las estrategias'),
    at: base.world(0, 4.8),
    near: 8,
    walls: [[ALARM_SITE.x, ALARM_SITE.z, 2.7], ...plants.map(p => [p.x, p.z, 2] as [number, number, number])],
    id: () => `alarma${race.state}`,
    card: () =>
      race.on
        ? { text: tr('Corre a la luz roja y toca la máquina antes de que se vacíe. Volar es más rápido.') }
        : {
            text: race.won
              ? tr('Ocho rescates a tiempo. El dinero volvió a la bóveda y las estrategias quedaron en pausa.')
              : race.lost
                ? tr('Se acabó el tiempo. Mira las columnas de luz roja y ve primero a la más vacía.')
                : tr(
                    'Seis estrategias trabajan alrededor. Cuando una falle verás una columna roja: llega antes de que se vacíe y rescata el dinero. Son ocho.',
                  ),
            action: race.state === 'idle' ? tr('Empezar la guardia') : tr('Volver a jugar'),
          },
    quick: true,
    act(fx) {
      if (race.on) return;
      race.start();
      quiet = 0.6;
      last = -1;
      for (const p of plants) {
        p.left = 0;
        p.full = 1;
      }
      ring(fx, base.world(0, 0.8), CORAL, 24);
    },
    shot: () => ({ at: base.world(0, 2), size: 9, face: base.side }),
    ready: () => race.won && race.t > 1,
    cheer(fx) {
      for (const p of plants) burst(fx, new THREE.Vector3(p.x, p.y + 5, p.z), LIME, 14);
      ring(fx, base.world(0, 0.8), MINT, 24);
    },
    ask: {
      q: tr('Una estrategia está en pausa. ¿Qué pasa si alguien intenta meterle más dinero?'),
      options: [tr('La bóveda lo rechaza'), tr('Entra, pero sin intereses'), tr('La estrategia se activa sola')],
      answer: 0,
      why: tr(
        'El contrato lo comprueba antes de invertir. Para volver a usarla, alguien autorizado tiene que quitar la pausa.',
      ),
    },
  });
  function tickAlarm(t: number, dt: number, me: THREE.Vector3, fx: Parameters<Extra['tick']>[3]) {
    race.tick(dt, me, tr('rescates'));
    quiet -= dt;
    dialWheel.rotation.z += dt * (race.on ? 2.4 : 0.4);
    const blink = 0.5 + 0.5 * Math.sin(t * 9),
      loud = plants.filter(p => p.left > 0).length;
    if (race.on && quiet < 0 && loud < (race.got > 2 ? 2 : 1)) {
      let i = Math.floor(Math.random() * plants.length);
      while (i === last || plants[i].left > 0) i = (i + 1) % plants.length;
      last = i;
      plants[i].left = LAST;
      plants[i].full = 1;
      quiet = race.got > 2 ? 1.4 : 0.5;
    }
    siren.color.set(race.on && loud ? CORAL : LIME).multiplyScalar(race.on && loud ? 0.6 + blink : 0.8);
    for (const p of plants) {
      const at = new THREE.Vector3(p.x, p.y + 4, p.z);
      if (!race.on) p.left = 0;
      if (p.left > 0) {
        p.left -= dt;
        p.full = Math.max(0, p.left / LAST);
        p.tag.show(tr('{0} s', Math.max(0, Math.ceil(p.left))), tr('se vacía'), '#ff9a8a', 0.3);
        if (Math.hypot(me.x - p.x, me.z - p.z) < NEAR) {
          p.left = 0;
          cash.send(at, base.world(0, 4), WHITE, { n: 8, lift: 5, span: 0.9, gap: 0.05, size: 1.2 });
          burst(fx, at, GOOD, 30);
          ring(fx, at.clone().setY(p.y + 0.5), GOOD, 9);
          p.full = 0;
          race.hit();
        } else if (p.left <= 0) {
          burst(fx, at, BAD, 34);
          race.slip(4);
        }
      } else p.full = Math.min(1, p.full + dt * 0.4);
      const bad = p.left > 0;
      p.pile.scale.y = Math.max(0.05, p.full) * 3.2;
      p.cog.rotation.z += dt * (bad ? 0 : 1.2);
      p.cog.position.x = bad ? Math.sin(t * 50) * 0.07 : 0;
      p.beam.visible = bad;
      p.lamp.color.set(bad ? '#ff4a30' : GOOD).multiplyScalar(bad ? 0.6 + blink : 0.7);
    }
  }

  const close = (me: THREE.Vector3, s: { x: number; z: number }) => Math.hypot(me.x - s.x, me.z - s.z) < 45;
  return {
    pois,
    racing: () => race.on,
    tick(t: number, dt: number, me: THREE.Vector3, fx: Parameters<Extra['tick']>[3]) {
      tickDuo(t, dt, close(me, SHARE_SITE));
      tickCrew(t, dt, close(me, CREW_SITE));
      tickAlarm(t, dt, me, fx);
    },
  };
}

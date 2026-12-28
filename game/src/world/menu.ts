// Menú de entrada: tu comandante al frente y los rivales detrás, con el mismo arte de la portada. Son imágenes: mientras
// está abierto no se dibuja nada en 3D, así que esperar aquí no calienta el equipo.
import './menu.css';
import TESTNET from '../chain/deployment.testnet.json';
import { langButton, LOCALE, tr, wireLang } from '../i18n';
import { soundButton } from '../ui/audio';
import sky from '../landing/frames/d2.webp';
import type { Difficulty } from '../sim/ai';
import { ask } from '../ui/dialog';
import { COMMANDERS } from '../ui/guide';
import {
  chooseFaction,
  CATALOG_SLUGS,
  catalogEntry,
  factionOf,
  FACTIONS,
  lean,
  leaning,
  ownerOf,
  syncOwners,
  tally,
  walletSide,
  type FactionId,
} from './factions';
import { loadWorld, resetWorld, savedWorld, saveWorld, type WorldState } from './economy';
import { playIntro, warmIntro } from './intro';
import battleImg from './img/battle.webp';
import nova from './img/nova.webp';
import pulsar from './img/pulsar.webp';
import quasar from './img/quasar.webp';
import novaBig from './img/nova@2x.webp';
import pulsarBig from './img/pulsar@2x.webp';
import quasarBig from './img/quasar@2x.webp';
import warImg from './img/war.webp';

/** partida a medias que se puede retomar */
export interface Saved {
  id: string;
  name: string;
  note: string;
  resume(): void;
  drop(): void;
}
export interface MenuEvents {
  universe(): void;
  battle(level: Difficulty): void;
  war(level: Difficulty): void;
  saved: Saved[];
  /** fecha de los datos de proyectos */
  date: Promise<string | null>;
}

const FIGURE: Record<FactionId, string> = { nova, pulsar, quasar };
/** la misma figura al doble, para pantallas grandes o de alta densidad */
const BIG: Record<FactionId, string> = { nova: novaBig, pulsar: pulsarBig, quasar: quasarBig };
const ARROW =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" aria-hidden="true"><path d="M4 12h15M13 5.500l6.500 6.500-6.500 6.500"/></svg>';

/** abre el menú y devuelve cómo cerrarlo */
export function showMenu(host: HTMLElement, ev: MenuEvents): () => void {
  const saved = savedWorld(),
    mine = walletSide() ?? factionOf(saved?.faction)?.id ?? null;
  let side: FactionId = mine ?? leaning() ?? 'nova',
    level: Difficulty = 'facil';
  const count = (chain: Map<string, { faction: number }> | null) => {
    const w: Pick<WorldState, 'owners'> = { owners: saved?.owners };
    if (chain) syncOwners(w, chain);
    return tally(CATALOG_SLUGS.map(slug => ownerOf(w, slug, catalogEntry(slug)!.initial)));
  };
  let now = count(null);

  const d = document.createElement('div');
  d.className = mine ? 'mn' : 'mn mn-new';
  d.innerHTML = `
    <div class="mn-scene"><img class="mn-sky" src="${sky}" alt=""><b class="mn-word" aria-hidden="true"></b>
      ${FACTIONS.map(f => `<button class="mn-fig" data-side="${f.id}" style="--f:${f.color}" ${mine ? 'tabindex="-1" disabled' : ''} aria-label="${COMMANDERS[f.id].name}, ${f.name}"><img src="${FIGURE[f.id]}" srcset="${FIGURE[f.id]} 1200w, ${BIG[f.id]} 2400w" sizes="95vh" alt=""><i></i><span class="mn-hit"></span></button>`).join('')}</div>
    <header class="mn-top"><span class="mn-brand"><i class="logo"></i>Stellar Conquer</span><span>${soundButton('mn-lang')}${langButton('mn-lang')}</span></header>
    <main class="mn-main">
      <h1 id="mn-title"></h1><p class="mn-lead" id="mn-lead"></p>
      ${mine ? `<button class="mn-meet" id="mn-meet">${tr('Ver la entrada de {0}', COMMANDERS[mine].name)}</button>` : ''}
    </main>
    <div class="mn-sheet">
      <section class="mn-go">
        ${mine ? '' : `<div class="mn-pick" role="group" aria-label="${tr('Elige tu bando')}">${FACTIONS.map(f => `<button data-side="${f.id}" style="--f:${f.color}">${f.name}</button>`).join('')}</div>`}
        <button class="mn-play" id="go-universe"><span></span>${ARROW}</button>
        ${ev.saved.map((x, i) => `<div class="mn-saved"><div><strong>${x.name}</strong><span>${tr('Guardada')} · ${x.note}</span></div><button data-resume="${x.id}" data-i="${i}">${tr('Continuar')}</button><button class="mn-drop" data-drop="${x.id}" data-i="${i}" aria-label="${tr('Borrar partida guardada')}">✕</button></div>`).join('')}
        <div class="mn-war" role="group" aria-label="${tr('Estado de la guerra')}"><div id="mn-bar"></div><p id="mn-note"></p></div>
      </section>
      <section class="mn-train"><header><h2>${tr('Entrena sin arriesgar nada')}</h2><div class="mn-levels" role="group" aria-label="${tr('Dificultad')}"><button data-d="facil" class="on">${tr('Fácil')}</button><button data-d="normal">${tr('Normal')}</button><button data-d="dificil">${tr('Difícil')}</button></div></header>
        <button id="go-conquest"><img src="${battleImg}" alt=""><strong>${tr('Batalla rápida')}</strong><span>${tr('De 3 a 5 minutos, sin wallet')}</span></button>
        <button id="go-match"><img src="${warImg}" alt=""><strong>${tr('Guerra total')}</strong><span>${tr('Partida larga, con base')}</span></button></section>
      <footer class="mn-foot"><a href="https://stellar.expert/explorer/testnet/contract/${TESTNET.contracts.galaxy}" target="_blank" rel="noopener">${tr('Contrato en Stellar testnet')}</a><a href="${location.pathname}">${tr('Ver la portada')}</a><span id="mn-data">${tr('Datos: Stellar Scout vía Raven')}</span>${saved ? `<button id="mn-reset">${tr('Empezar de cero')}</button>` : ''}</footer>
    </div>`;
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => d.querySelector<T>(q)!;
  const all = (q: string, f: (b: HTMLButtonElement) => void) =>
    d.querySelectorAll<HTMLButtonElement>(q).forEach(b => b.addEventListener('click', () => f(b)));

  const paint = () => {
    const f = factionOf(side)!,
      order = [side, ...FACTIONS.map(x => x.id).filter(x => x !== side)];
    d.style.setProperty('--side', f.color);
    $('.mn-word').textContent = f.name;
    d.style.setProperty('--n', String(f.name.length));
    $('.mn-word').classList.toggle('tilde', /[^ -~]/.test(f.name)); // sitio para el acento, que sobresale por arriba
    $('#mn-title').textContent = mine ? tr('{0} te espera', COMMANDERS[side].name) : tr('Elige tu bando');
    $('#mn-lead').textContent = mine
      ? tr(
          '{0} controla {1} planetas y quedan {2} libres. Cada uno es un proyecto real de Stellar.',
          f.name,
          now[side],
          now.libre,
        )
      : `${f.motto} ${tr('Conquista proyectos reales de Stellar para tu bando.')}`;
    $('.mn-play span').textContent = mine ? tr('Continuar la guerra') : tr('Luchar con {0}', f.name);
    d.querySelectorAll<HTMLElement>('.mn-fig').forEach(b => {
      b.dataset.at = String(order.indexOf(b.dataset.side as FactionId));
    });
    d.querySelectorAll<HTMLElement>('.mn-pick button').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.side === side)),
    );
    $('#mn-bar').innerHTML = [
      ...FACTIONS.map(x => [x.name, now[x.id], x.color] as const),
      [tr('Libres'), now.libre, '#7f8aa8'] as const,
    ]
      .map(([name, n, color]) => `<div style="flex:${n};--f:${color}"><b>${n}</b> ${name}<i></i></div>`)
      .join('');
  };
  const say = (text: string) => {
    $('#mn-note').innerHTML = text;
  };

  const close = () => {
    d.remove();
  };
  all('[data-side]', b => {
    side = b.dataset.side as FactionId;
    lean(side);
    paint();
    warmIntro(side);
  });
  all('[data-d]', b => {
    $('[data-d].on').classList.remove('on');
    b.classList.add('on');
    level = b.dataset.d as Difficulty;
  });
  all('[data-resume]', b => ev.saved[Number(b.dataset.i)].resume());
  all('[data-drop]', async b => {
    if (
      (await ask(host, tr('¿Borrar esta partida?'), tr('No se puede recuperar.'), [
        { id: 'no', label: tr('Conservar'), kind: 'main' },
        { id: 'yes', label: tr('Borrar'), kind: 'danger' },
      ])) !== 'yes'
    )
      return;
    ev.saved[Number(b.dataset.i)].drop();
    b.closest('.mn-saved')!.remove();
  });
  all('#go-universe', async b => {
    b.disabled = true;
    if (!mine) {
      const w = loadWorld();
      chooseFaction(w, side);
      saveWorld(w);
      await playIntro(side);
    }
    ev.universe();
  });
  all('#mn-meet', () => void playIntro(side));
  all('#go-conquest', () => ev.battle(level));
  all('#go-match', () => ev.war(level));
  all('#mn-reset', async () => {
    if (
      (await ask(
        host,
        tr('¿Borrar tu progreso?'),
        tr(
          'Pierdes tu bando, tus visitas y tu inventario de este navegador. Tu wallet y tus planetas en Stellar se quedan.',
        ),
        [
          { id: 'no', label: tr('Conservar'), kind: 'main' },
          { id: 'yes', label: tr('Sí, borrar'), kind: 'danger' },
        ],
      )) !== 'yes'
    )
      return;
    resetWorld();
    location.reload();
  });
  wireLang(d);
  // la escena acompaña al cursor; el movimiento lo suaviza el CSS
  d.addEventListener('pointermove', e => {
    d.style.setProperty('--mx', (e.clientX / innerWidth - 0.5).toFixed(3));
    d.style.setProperty('--my', (e.clientY / innerHeight - 0.5).toFixed(3));
  });
  paint();
  say(tr('Leyendo el mapa en Stellar…'));
  host.append(d);

  void import('../chain/galaxy')
    .then(c => c.readMap())
    .then(
      m => {
        now = count(m);
        paint();
        say(
          `<b>${m.size}</b> ${m.size === 1 ? tr('conquista confirmada') : tr('conquistas confirmadas')} ${tr('en Stellar')}`,
        );
      },
      () => say(tr('Sin conexión con Stellar. Este es el último mapa que conoces.')),
    );
  void ev.date.then(iso => {
    if (iso)
      $('#mn-data').textContent = tr('Datos: Stellar Scout vía Raven, {0}', new Date(iso).toLocaleDateString(LOCALE));
  });
  return close;
}

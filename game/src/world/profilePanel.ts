// Panel con dos pestañas: el perfil del piloto (datos, victorias, objetos y recursos) y la clasificación de jugadores.
import { esc } from '../ui/esc';
import { LOCALE, tr } from '../i18n';
import type { ChainPlanet } from '../chain/galaxy';
import type { Funds } from '../chain/dex';
import type { PublicProfile } from '../chain/profile';
import { loadWallet, short } from '../chain/session';
import { COMMANDERS } from '../ui/guide';
import { coin } from './coinsPanel';
import { GAME_ASSETS, itemDef, warRecord, type WorldState } from './economy';
import { FACTIONS, factionOf } from './factions';
import { BIO_MAX, loadProfile, NAME_MAX, rankOf, saveProfile, standings, warRankOf, type Row } from './profile';
import { gem, RESOURCES } from './resources';
import { emblem } from './goalIcons';
import { MISSIONS } from './missions';
import nova from './img/nova.webp';
import pulsar from './img/pulsar.webp';
import quasar from './img/quasar.webp';

export type ProfileTab = 'perfil' | 'tabla';
export interface ProfileOptions {
  tab: ProfileTab;
  /** mapa compartido: undefined = cargando, null = sin conexión */
  map(): Map<string, ChainPlanet> | null | undefined;
  funds(): Funds | null;
  planet(slug: string): string;
  onPlanet(slug: string): void;
  onWallet(): void;
  onInventory(): void;
}
const FIGURE = { nova, pulsar, quasar };
const n = (v: number, digits = 2) => v.toLocaleString(LOCALE, { maximumFractionDigits: digits });
const account = (id: string) =>
  `https://stellar.expert/explorer/testnet/${id.startsWith('C') ? 'contract' : 'account'}/${id}`;
const SHOWN = 50,
  PLANETS_SHOWN = 12;

/** devuelve la función que lo apaga */
export function profilePanel(root: HTMLElement, w: WorldState, o: ProfileOptions): () => void {
  let tab = o.tab,
    rows: Row[] | null = null,
    failed = false,
    reading = false,
    alive = true,
    edit = false,
    note = '',
    bad = false,
    busy = '';
  /** perfiles públicos; null mientras no se hayan podido leer */
  let shared: Map<string, PublicProfile> | null = null;
  const wallet = loadWallet(),
    me = wallet?.id ?? '';

  const load = async () => {
    const map = o.map();
    if (reading || map === undefined) return;
    if (map === null) {
      failed = true;
      draw();
      return;
    }
    reading = true;
    try {
      // quien ganó y ya no tiene planetas no sale del mapa: por eso el jugador se añade aparte
      const ids = new Set([...map.values()].map(p => p.player));
      if (me) ids.add(me);
      const [galaxy, profile] = await Promise.all([import('../chain/galaxy'), import('../chain/profile')]);
      const [pilots, names] = await Promise.all([
        galaxy.readPilots([...ids]),
        profile.readProfiles([...ids]).catch(e => {
          console.warn('Profile:', e);
          return null;
        }),
      ]);
      rows = standings(pilots, map.values());
      shared = names;
      failed = false;
      // en un navegador nuevo se recupera el perfil que ya era público, si no se ha empezado a escribir otro
      const mine = names?.get(me),
        form = root.querySelector('form');
      if (
        mine &&
        !loadProfile().name &&
        ![...(form?.querySelectorAll<HTMLInputElement>('input, textarea') ?? [])].some(i => i.value) &&
        saveProfile(mine.name, mine.bio)
      )
        edit = false;
    } catch (e) {
      console.warn('Galaxy:', e);
      failed = true;
    }
    reading = false;
    if (alive) refresh();
  };
  /** lo que llega de la red no debe borrar lo que se está escribiendo */
  const refresh = () => {
    if (tab === 'perfil' && edit && root.querySelector('form')) {
      root.querySelector('.pf-data')!.outerHTML = data();
      wireData();
    } else draw();
  };

  /** si el perfil guardado aquí ya es el que ven los demás, y el botón para publicarlo o quitarlo */
  function sharing(): string {
    const p = loadProfile(),
      out = shared?.get(me);
    if (!p.name) return '';
    if (!me) return `<small>${tr('Solo tú lo ves. Con una wallet puedes publicarlo en la clasificación.')}</small>`;
    if (!shared) return '';
    const same = out && out.name === p.name && out.bio === p.bio,
      clear = out ? `<button class="u-btn" data-clear>${tr('Dejar de mostrarlo')}</button>` : '';
    return same
      ? `${clear}<small>${tr('Todos lo ven en la clasificación')}</small>`
      : `<button class="u-cta" data-publish>${out ? tr('Publicar cambios') : tr('Publicar en Stellar')}</button>${clear}<small>${tr('Todos verán tu nombre y tu bio, y se firma con tu huella. Aunque lo quites después, el historial de Stellar no se borra.')}</small>`;
  }
  async function share(on: boolean) {
    const { name, bio } = loadProfile();
    busy = tr('Confirma con tu huella…');
    note = '';
    draw();
    try {
      const c = await import('../chain/profile');
      if (on) {
        await c.publishProfile({ name, bio });
        shared?.set(me, { name, bio });
      } else {
        await c.clearProfile();
        shared?.delete(me);
      }
      note = on ? tr('Perfil publicado') : tr('Tu perfil ya no se muestra');
      bad = false;
    } catch (e) {
      note = esc(e instanceof Error ? e.message : String(e));
      bad = true;
    }
    busy = '';
    if (alive) refresh();
  }

  function head(): string {
    const p = loadProfile(),
      side = factionOf(w.faction) ?? FACTIONS[0],
      rank = rankOf(rows?.find(r => r.id === me)?.wins ?? 0);
    const who = edit
      ? `<form class="pf-form"><label>${tr('Nombre de piloto')}<input name="name" maxlength="${NAME_MAX}" value="${esc(p.name)}" autocomplete="off" spellcheck="false" placeholder="${tr('Cómo quieres que te llamen')}"></label>
        <label>${tr('Bio corta')}<textarea name="bio" maxlength="${BIO_MAX}" rows="2" placeholder="${tr('Una o dos frases sobre ti')}">${esc(p.bio)}</textarea></label>
        <div class="pf-acts"><button class="u-cta">${tr('Guardar')}</button><button class="u-btn" type="button" data-cancel>${tr('Cancelar')}</button><small>${tr('Se guarda en este navegador. Después decides si lo publicas.')}</small></div></form>`
      : `<h2>${esc(p.name || tr('Piloto sin nombre'))}</h2>
        <p class="pf-id">${tr('{0} de {1}', rank.name, side.name)}${me ? ` · <a href="${account(me)}" target="_blank" rel="noopener">${short(me)}</a>` : ''}</p>${p.bio ? `<p class="pf-bio">${esc(p.bio)}</p>` : ''}
        ${busy ? `<p class="pf-id" role="status">${busy}</p>` : `<div class="pf-acts"><button class="${p.name ? 'u-btn' : 'u-cta'}" data-edit>${p.name ? tr('Editar') : tr('Ponerme nombre')}</button>${sharing()}</div>`}`;
    return `<div class="pf-card" style="--f:${side.color}"><img src="${FIGURE[side.id]}" alt="${COMMANDERS[side.id].name}"><div>${note ? `<p class="${bad ? 'w-error' : 'd-ok'}" role="status">${note}</p>` : ''}${who}</div></div>`;
  }

  /** cuánto falta para el rango siguiente */
  const climb = (k: number, text: string) =>
    `<div class="pf-next"><i><i style="transform:scaleX(${k})"></i></i><span>${text}</span></div>`;
  function data(): string {
    const mine = rows?.find(r => r.id === me),
      wins = mine?.wins ?? 0,
      rank = rankOf(wins),
      map = o.map(),
      funds = o.funds();
    const planets = map ? [...map].filter(([, p]) => p.player === me).map(([slug]) => slug) : [];
    const wait = me && !rows && !failed ? '…' : failed ? '—' : null;
    const chain = me
      ? `<div class="pf-nums"><div><b>${wait ?? n(wins)}</b><span>${tr('Batallas ganadas')}</span></div><div><b>${wait ?? n(planets.length)}</b><span>${tr('Planetas tuyos ahora')}</span></div><div><b>${wait ?? (mine ? `#${mine.place}` : '—')}</b><span>${tr('Puesto')}</span></div></div>
        ${rank.next && !wait ? climb(rank.next.k, rank.next.left === 1 ? tr('Falta 1 victoria para {0}', rank.next.name) : tr('Faltan {0} victorias para {1}', rank.next.left, rank.next.name)) : ''}`
      : `<p class="pf-empty">${tr('Con una wallet, cada victoria queda registrada en Stellar y cuenta para la clasificación.')} <button class="u-btn" data-wallet>${tr('Crear wallet')}</button></p>`;
    const war = warRecord(w),
      warRank = warRankOf(war.points);
    const items = Object.entries(w.inventory).filter(([, k]) => k > 0);
    const money = (icon: string, k: number, name: string) => `<span>${icon}<b>${n(k)}</b>${name}</span>`;
    return `<div class="pf-data"><section><h3>${tr('En Stellar')}</h3><p>${tr('Registrado en el contrato Galaxy, red de pruebas')}</p>${chain}
        ${
          planets.length
            ? `<div class="pf-chips">${planets
                .slice(0, PLANETS_SHOWN)
                .map(s => `<button data-planet="${esc(s)}">${esc(o.planet(s))}</button>`)
                .join(
                  '',
                )}${planets.length > PLANETS_SHOWN ? `<span>${tr('y {0} más', planets.length - PLANETS_SHOWN)}</span>` : ''}</div>`
            : ''
        }</section>
      ${funds ? `<section><h3>${tr('Tu wallet')}</h3><p>${tr('Dinero y activos de prueba')}</p><div class="pf-coins">${(['XLM', 'USDC', ...GAME_ASSETS] as const).map(a => money(coin(a, 32), funds.coins[a], a)).join('')}${RESOURCES.map((r, i) => money(gem(i, 28), funds.resources[i], r.name)).join('')}</div></section>` : ''}
      <section><h3>${tr('Insignias')}</h3><p>${tr('Una por cada misión que completes')}</p>
        <ul class="pf-badges">${MISSIONS.map(m => `<li class="${w.missions?.[m.galaxy]?.paid ? 'on' : ''}">${emblem(m)}${m.name}</li>`).join('')}</ul></section>
      <section><h3>${tr('Guerra total')}</h3><p>${tr('Se guarda solo en este navegador')}</p><div class="pf-rank"><b>${warRank.name}</b></div>
        ${warRank.next ? climb(warRank.next.k, warRank.next.left === 1 ? tr('Falta 1 punto para {0}', warRank.next.name) : tr('Faltan {0} puntos para {1}', warRank.next.left, warRank.next.name)) : ''}
        <p class="pf-facts">${tr('{0} victorias y {1} derrotas. Sectores ganados: {2} de {3}.', n(war.wins), n(w.stats.losses), w.sectors.filter(s => s.owner === 'player').length, w.sectors.length)} ${tr('Has visitado {0} proyectos y descubierto {1} nodos.', n(w.visited?.length ?? 0), n(w.discovered.length))}</p></section>
      <section><h3>${tr('Objetos')}</h3><div class="pf-chips">${items.map(([id, k]) => `<span>${esc(itemDef(id).name)} ×${k}${w.skin === id ? ` · ${tr('equipado')}` : ''}</span>`).join('') || `<span class="none">${tr('Todavía no tienes objetos')}</span>`}<button data-inv>${tr('Abrir inventario')}</button></div></section></div>`;
  }

  function table(): string {
    const map = o.map();
    if (failed) return `<p class="pf-empty">${tr('No se pudo leer la clasificación en Stellar')}</p>`;
    if (!rows || !map) return `<p class="pf-empty">${tr('Leyendo jugadores en Stellar…')}</p>`;
    if (!rows.length)
      return `<p class="pf-empty">${tr('Nadie ha conquistado todavía. El primer puesto está libre.')}</p>`;
    const own = loadProfile().name,
      name = (r: Row) => esc(r.id === me ? own || tr('Tú') : (shared?.get(r.id)?.name ?? short(r.id)));
    const sides = FACTIONS.map((f, i) => ({
      f,
      wins: rows!.filter(r => r.faction === i).reduce((a, r) => a + r.wins, 0),
    }));
    const row = (r: Row) => {
      const f = FACTIONS[r.faction] ?? FACTIONS[0];
      return `<li class="${r.id === me ? 'me' : ''}${r.place <= 3 ? ` top p${r.place}` : ''}" style="--f:${f.color}"><b class="pf-place">${r.place}</b><img src="${COMMANDERS[f.id].img}" alt=""><span><a href="${account(r.id)}" target="_blank" rel="noopener">${name(r)}</a><small>${rankOf(r.wins).name} · ${f.name}${name(r) === short(r.id) ? '' : ` · ${short(r.id)}`}</small>${shared?.get(r.id)?.bio ? `<q>${esc(shared.get(r.id)!.bio)}</q>` : ''}</span><em><b>${n(r.wins)}</b>${r.wins === 1 ? tr('victoria') : tr('victorias')}</em><em><b>${n(r.planets)}</b>${r.planets === 1 ? tr('planeta') : tr('planetas')}</em></li>`;
    };
    const mine = rows.findIndex(r => r.id === me);
    return `<div class="pf-sides">${sides.map(x => `<div style="--f:${x.f.color}"><b>${n(x.wins)}</b><span>${tr('Victorias de {0}', x.f.name)}</span></div>`).join('')}</div>
      <ol class="pf-list">${rows.slice(0, SHOWN).map(row).join('')}${mine >= SHOWN ? row(rows[mine]) : ''}</ol>
      <p class="u-note">${tr('Son las victorias que el contrato Galaxy comprobó en Stellar. Salen los jugadores que tienen algún planeta ahora mismo, y tú. Cada quien elige su nombre: lo que identifica a un jugador es su dirección. Es la red de pruebas: varias wallets son nuestras.')}</p>`;
  }

  function wireData() {
    root.querySelector('[data-wallet]')?.addEventListener('click', () => o.onWallet());
    root.querySelector('[data-inv]')?.addEventListener('click', () => o.onInventory());
    root
      .querySelectorAll<HTMLElement>('[data-planet]')
      .forEach(b => b.addEventListener('click', () => o.onPlanet(b.dataset.planet!)));
  }
  function draw() {
    root.innerHTML = `<div class="pf-tabs" role="tablist">${(
      [
        ['perfil', tr('Perfil')],
        ['tabla', tr('Clasificación')],
      ] as const
    )
      .map(([id, text]) => `<button role="tab" aria-selected="${tab === id}" data-tab="${id}">${text}</button>`)
      .join('')}</div>${tab === 'perfil' ? head() + data() : table()}`;
    root.querySelectorAll<HTMLElement>('[data-tab]').forEach(b =>
      b.addEventListener('click', () => {
        tab = b.dataset.tab as ProfileTab;
        note = '';
        draw();
      }),
    );
    root.querySelector('[data-edit]')?.addEventListener('click', () => {
      edit = true;
      note = '';
      draw();
      root.querySelector<HTMLInputElement>('input')!.focus();
    });
    root.querySelector('[data-cancel]')?.addEventListener('click', () => {
      edit = false;
      draw();
    });
    root.querySelector('[data-publish]')?.addEventListener('click', () => void share(true));
    root.querySelector('[data-clear]')?.addEventListener('click', () => void share(false));
    const form = root.querySelector('form');
    form?.addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(form),
        ok = saveProfile(String(f.get('name')), String(f.get('bio')));
      bad = !ok;
      note = ok ? tr('Perfil guardado') : tr('Este navegador no deja guardar datos');
      if (ok) edit = false;
      draw();
    });
    // el universo vuela con WASD y abre paneles con letras: aquí se está escribiendo
    form?.addEventListener('keydown', e => {
      if (e.key !== 'Escape') e.stopPropagation();
    });
    wireData();
  }
  draw();
  void load();
  const poll = setInterval(() => {
    if (!rows && !failed) void load();
  }, 1500);
  return () => {
    alive = false;
    clearInterval(poll);
  };
}

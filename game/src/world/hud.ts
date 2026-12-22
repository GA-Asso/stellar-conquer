// Interfaz del Universo Stellar: wallet, panel del nodo cercano (descubrimiento, DEX, mercado, puerto
// comercial y Frontera), inventario con la carga de partida y registro de operaciones.
import { canPlayOnChain, loadWallet, short } from '../chain/session';
import { walletPanel } from './walletPanel';
import { notice } from '../ui/notice';
import { biomeOf } from './planets';
import deployment from '../chain/deployment.testnet.json';
import type { ChainPlanet } from '../chain/galaxy';
import { chooseFaction, factionOf, FACTIONS, SIEGE_STAR, type Control, type FactionId, type SiegeLevel } from './factions';
import {
  ASSETS, ASSET_INFO, ITEMS, MAX_LOADOUT, ROYALTY, addToLoadout, bestRoute, buyFromShop, buyListing, cancelListing,
  discover, equipSkin, fmt, fulfillOrder, itemDef, listItem, quoteReceive, removeFromLoadout, spotPrice, swap,
  visitProject, VISIT_XLM, type Asset, type Result, type Sector, type WorldState,
} from './economy';
import { DISCOVERABLE, galaxyOf, nodeSlug, type Galaxy, type WorldNode } from './ecosystem';
import { STATUS_INFO, galaxyForProject, galaxyStats, projectUrl, usd, type RavenProject, type RavenSnapshot, type Star } from './atlas';
import { observatoryHtml, wireObservatory } from './observatory';
import { searchTargets, type SearchTarget } from './search';

const KIND_ES: Record<SearchTarget['kind'], string> = { galaxy: 'Galaxia', node: 'Nodo', project: 'Proyecto', partner: 'Socio' };

const TYPE_ES: Record<string, string> = {
  Wallet: 'Wallet', DEX: 'DEX', Lending: 'Préstamos', Bridge: 'Puente', Infrastructure: 'Infraestructura', Payments: 'Pagos',
  Anchor: 'Ancla', SDK: 'SDK', Indexer: 'Indexador', Explorer: 'Explorador', Analytics: 'Analítica', AI: 'IA', Gaming: 'Juegos',
  Education: 'Educación', Security: 'Seguridad', NFT: 'NFT', RWA: 'Activos reales', Stablecoin: 'Stablecoin',
  'Social Impact': 'Impacto social', RPC: 'RPC', Faucet: 'Faucet', 'Card Issuing': 'Tarjetas', Exchange: 'Exchange',
  Oracle: 'Oráculo', Yield: 'Rendimiento', Derivatives: 'Derivados',
};
const PARTNER_ES: Record<string, string> = {
  anchor: 'Ancla', 'on-off-ramp': 'Rampa de entrada y salida', infrastructure: 'Infraestructura', tooling: 'Herramientas',
  protocol: 'Protocolo', wallet: 'Wallet', 'audit-firm': 'Firma de auditoría', legal: 'Legal', agency: 'Agencia',
  'asset-issuer': 'Emisor de activos', other: 'Otros',
};

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const KIND_LABEL: Record<WorldNode['kind'], string> = {
  info: 'Nodo', dex: 'Exchange', market: 'Mercado', trade: 'Puerto', frontier: 'Sector', atlas: 'Datos',
};
const day = (iso: string) => new Date(iso).toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' });
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

/** cabecera de ficha: ruta galaxia / tipo, título y una línea de acento del color de la galaxia */
function cardHead(g: Galaxy, title: string, kind: string, code?: string): string {
  return `<header class="u-ph" style="--g:${g.color}"><div class="u-crumb"><i></i>${esc(g.name)}<span>/ ${esc(kind)}</span>${code ? `<em>${esc(code)}</em>` : ''}</div><h2>${esc(title)}</h2></header>`;
}

/** hoja de datos: etiqueta a la izquierda, valor monoespaciado a la derecha */
function spec(rows: [string, string, string?][]): string {
  return `<dl class="u-spec">${rows.map(([k, v, cls]) => `<div><dt>${esc(k)}</dt><dd${cls ? ` class="${cls}"` : ''}>${v}</dd></div>`).join('')}</dl>`;
}

interface Source { label: string; url?: string | null; note?: string; state?: 'ok' | 'down' | 'ref' }
/** lista de fuentes con su estado: la web oficial primero, el directorio al final */
function sources(list: Source[], foot?: string): string {
  const rows = list.filter(x => x.url).map(x => x.state === 'down'
    ? `<div class="u-srcl down" title="La web no respondió al comprobarla"><i></i><span>${esc(x.label)}</span><small>${esc(x.note ?? 'sin respuesta')}</small></div>`
    : `<a class="u-srcl ${x.state ?? 'ref'}" href="${esc(x.url!)}" target="_blank" rel="noopener"><i></i><span>${esc(x.label)}</span><small>${esc(x.note ?? host(x.url!))}</small><b>↗</b></a>`);
  if (!rows.length) return '';
  return `<section class="u-src"><h5>Fuentes</h5>${rows.join('')}${foot ? `<p>${foot}</p>` : ''}</section>`;
}

const DIFF_LABEL = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' } as const;
const DIFF_MULT = { facil: 1, normal: 2, dificil: 3 } as const;

export interface WorldHudEvents {
  onChange(): void;
  onLaunch(sector: Sector): void;
  /** pone rumbo al planeta ajeno más cercano */
  onNextTarget(): void;
  /** quién controla un proyecto y cuánto se defiende (null si no es un proyecto) */
  /** pone rumbo a la Frontera, donde se juega la guerra total */
  onWar(): void;
  siege(s: Star): { slug: string; owner: FactionId | null; level: SiegeLevel } | null;
  control(galaxy?: string): Control;
  onConquer(s: Star, practice: boolean): void;
  /** la wallet cambió: puede venir con bando propio */
  onWallet(): void;
  setFrozen(f: boolean): void;
  onFlyToStar(kind: Star['kind'], index: number): void;
  /** índice del buscador (lo aporta el Universo, que conoce las posiciones) */
  searchTargets(): SearchTarget[];
  onNavigate(t: SearchTarget): void;
}

const COIN = Object.fromEntries(ASSETS.map(a => [a, ASSET_INFO[a].color]));

export class WorldHud {
  private root = document.createElement('div');
  private panel: HTMLDivElement;
  private toasts: HTMLDivElement;
  private node: WorldNode | null = null;
  private star: Star | null = null;
  private tab = '';
  private lastTop = '';

  constructor(host: HTMLElement, private w: WorldState, private ev: WorldHudEvents, private atlas: RavenSnapshot | null = null) {
    this.root.className = 'u-hud';
    this.root.innerHTML = `
      <div class="topbar u-top">
        <div class="brand"><span class="logo"></span>STELLAR<b>UNIVERSO</b></div>
        <div class="u-wallet" id="u-wallet"></div>
        <div class="u-progress" id="u-progress"></div>
        <a class="u-mode" id="u-net" href="https://stellar.expert/explorer/testnet/contract/${deployment.contracts.galaxy}" target="_blank" rel="noopener" title="Quién controla cada planeta vive en este contrato de Stellar (red de pruebas). El mercado, el DEX y los recursos siguen siendo una simulación en tu navegador.">Conectando con Stellar…</a>
        <button class="u-btn u-wal" id="u-wal"></button>
        <button class="u-btn" id="u-obs">Observatorio <kbd>O</kbd></button>
        <button class="u-btn" id="u-inv">Inventario <kbd>I</kbd></button>
        <button class="u-btn" id="u-help">Ayuda <kbd>H</kbd></button>
      </div>
      <div class="u-search" id="u-search">
        <label><i class="u-search-ic"></i><input id="u-q" type="search" placeholder="Buscar proyecto, galaxia o nodo" autocomplete="off" spellcheck="false" aria-label="Buscar en el universo"><kbd>/</kbd></label>
        <div class="u-results" id="u-results" role="listbox"></div>
      </div>
      <div class="u-route" id="u-route"></div>
      <div class="u-galaxy" id="u-galaxy"></div>
      <div class="u-panel" id="u-panel"></div>
      <div class="u-goals"><button class="u-cta" id="u-next">Siguiente objetivo</button><button class="u-btn" id="u-war" title="Partida larga: levanta una base y destruye el Núcleo rival">Guerra total</button></div>
      <div class="u-legend" id="u-legend"></div>
      <div class="toasts"></div>
      <div class="u-modal" id="u-modal"></div>`;
    host.appendChild(this.root);
    this.panel = this.$('#u-panel') as HTMLDivElement;
    this.toasts = this.$('.toasts') as HTMLDivElement;
    this.$('#u-inv').addEventListener('click', () => this.toggleInventory());
    this.$('#u-obs').addEventListener('click', () => this.toggleObservatory());
    if (atlas) {
      this.$('#u-legend').innerHTML = `<b>Cada planeta es un proyecto. El halo dice quién lo controla</b>${FACTIONS.map(f => `<span><i style="background:${f.color}"></i>${f.name}</span>`).join('')}<span><i style="background:#5d6275"></i>libre</span><span><i class="ring"></i>con auditoría</span><span><i class="dia"></i>socio</span><span class="u-legend-size">más grande = más financiación</span>`;
    } else this.$('#u-obs').style.display = 'none';
    this.$('#u-help').addEventListener('click', () => this.toggleHelp());
    this.$('#u-wal').addEventListener('click', () => this.openWallet());
    this.showWallet();
    this.$('#u-war').addEventListener('click', () => this.ev.onWar());
    this.$('#u-next').addEventListener('click', () => this.ev.onNextTarget());
    this.wireSearch();
    this.keyHandler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT') return;
      if (e.key === '/' || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); (this.$('#u-q') as HTMLInputElement).focus(); return; }
      if (e.key === 'i' || e.key === 'I') this.toggleInventory();
      if (e.key === 'h' || e.key === 'H') this.toggleHelp();
      if (e.key === 'o' || e.key === 'O') this.toggleObservatory();
      if (e.key === 'Escape') this.closeModal();
    };
    window.addEventListener('keydown', this.keyHandler);
    this.panel.addEventListener('pointerdown', e => e.stopPropagation());
    this.update();
    if (atlas && !w.faction) this.chooseSide(); else if (!w.discovered.length && !w.log.length) this.toggleHelp();
  }
  private keyHandler: (e: KeyboardEvent) => void;

  private $(sel: string) { return this.root.querySelector(sel)! as HTMLElement; }

  toast(msg: string, kind: 'good' | 'bad' | 'info' = 'info') { notice(this.toasts, msg, kind, COIN); }

  private act(r: Result) {
    this.toast(r.msg, r.ok ? 'good' : 'bad');
    if (r.ok) this.ev.onChange();
    this.renderPanel();
    this.update();
    return r.ok;
  }

  /** barra superior y registro; barato, se llama cada frame */
  update() {
    const top = ASSETS.map(a => `<span class="u-chip" title="${esc(ASSET_INFO[a].name)}: ${esc(ASSET_INFO[a].note)}"><i style="background:${ASSET_INFO[a].color}"></i>${fmt(this.w.wallet[a])} <b>${a}</b></span>`).join('');
    const side = factionOf(this.w.faction);
    const projects = side ? `<i style="background:${side.color}"></i>${side.name} · Conquistados <b>${Object.keys(this.w.owners ?? {}).length}</b> · ` : '';
    const progress = `${projects}Nodos <b>${this.w.discovered.length}/${DISCOVERABLE.length}</b> `;
    if (top + progress !== this.lastTop) {
      this.$('#u-wallet').innerHTML = top;
      this.$('#u-progress').innerHTML = progress;
      this.lastTop = top + progress;
    }
  }

  private galaxy: Galaxy | null = null;
  setGalaxy(g: Galaxy | null) {
    this.galaxy = g;
    const el = this.$('#u-galaxy');
    if (!g) { el.classList.remove('on'); return; }
    let stats = '';
    if (this.atlas && g.id !== 'frontera') {
      const st = galaxyStats(this.atlas, g.id);
      stats = g.id === 'socios'
        ? `<em>${st.partners} socios del ecosistema</em>`
        : `<em>${biomeOf(g.id).label} · ${st.projects} proyectos · ${st.live} en producción · SCF ${usd(st.scf)}${st.tvl ? ` · TVL ${usd(st.tvl)}` : ''} · ${st.audited} auditados</em>`;
    }
    el.innerHTML = `<b style="color:${g.color}">${esc(g.name)}</b><span>${esc(g.blurb)}</span>${stats}${g.id === 'frontera' || g.id === 'socios' || !this.atlas ? '' : this.controlBar(g.id)}`;
    el.classList.add('on');
  }

  /** mapa compartido leído de Stellar; undefined = cargando, null = sin conexión */
  private map: Map<string, ChainPlanet> | null | undefined;
  setMap(map: Map<string, ChainPlanet> | null) {
    this.map = map;
    this.setGalaxy(this.galaxy);
    const el = this.$('#u-net');
    el.classList.toggle('off', !map);
    el.textContent = map ? `En Stellar · ${map.size} ${map.size === 1 ? 'conquista' : 'conquistas'}` : 'Sin conexión con Stellar';
    const box = this.panel.querySelector('.u-siege');
    if (box && this.star) { box.outerHTML = this.siegeBox(this.star); this.wireSiege(this.star); }
  }
  private wireSiege(s: Star) {
    this.panel.querySelector('#u-siege')?.addEventListener('click', () => { if (!this.w.faction) this.chooseSide(); else if (canPlayOnChain(loadWallet())) this.ev.onConquer(s, false); else this.openWallet(s); });
  }

  /** quién manda en la galaxia: una barra con la parte de cada bando y la que sigue libre */
  private controlBar(galaxy: string): string {
    const c = this.ev.control(galaxy);
    return `<div class="u-control" role="img" aria-label="${FACTIONS.map(f => `${f.name} ${c[f.id]}`).join(', ')}, libres ${c.libre}">
      <div>${FACTIONS.map(f => `<i style="flex:${c[f.id]};background:${f.color}"></i>`).join('')}<i style="flex:${c.libre};background:#4a5068"></i></div>
      <p>${FACTIONS.map(f => `<em style="color:${f.color}">${f.name} ${c[f.id]}</em>`).join('')}<em>libres ${c.libre}</em></p></div>`;
  }

  private searchIndex: SearchTarget[] | null = null;
  private results: SearchTarget[] = [];
  private active = 0;

  private wireSearch() {
    const input = this.$('#u-q') as HTMLInputElement;
    const box = this.$('#u-results') as HTMLDivElement;
    const render = () => {
      this.searchIndex ??= this.ev.searchTargets();
      this.results = searchTargets(this.searchIndex, input.value, 8);
      this.active = Math.min(this.active, Math.max(0, this.results.length - 1));
      if (!input.value.trim()) { box.innerHTML = ''; box.classList.remove('on'); return; }
      box.innerHTML = this.results.length ? this.results.map((t, i) => `<button role="option" class="${i === this.active ? 'on' : ''}" data-r="${i}">
          <i style="background:${t.color ?? 'var(--stellar)'}"></i><span><b>${esc(t.label)}</b><small>${esc(t.sub)}</small></span><em>${KIND_ES[t.kind]}</em></button>`).join('')
        : `<p>Sin resultados para «${esc(input.value.trim())}».</p>`;
      box.classList.add('on');
    };
    const go = (i: number) => {
      const t = this.results[i];
      if (!t) return;
      this.ev.onNavigate(t);
      input.value = '';
      input.blur();
      render();
    };
    input.addEventListener('input', () => { this.active = 0; render(); });
    input.addEventListener('focus', render);
    input.addEventListener('blur', () => setTimeout(() => box.classList.remove('on'), 150));
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        this.active = (this.active + (e.key === 'ArrowDown' ? 1 : -1) + this.results.length) % Math.max(1, this.results.length);
        render();
      } else if (e.key === 'Enter') { e.preventDefault(); go(this.active); }
      else if (e.key === 'Escape') { input.value = ''; input.blur(); render(); }
      e.stopPropagation();
    });
    // mousedown y no click: el blur del input cerraría la lista antes del click
    box.addEventListener('mousedown', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-r]');
      if (b) { e.preventDefault(); go(Number(b.dataset.r)); }
    });
  }

  /** chip de rumbo: a dónde vamos y cuánto falta */
  setRoute(r: { label: string; dist: number; eta: number; color: string } | null) {
    const el = this.$('#u-route');
    const html = r ? `<i style="background:${r.color}"></i><span>Rumbo a <b>${esc(r.label)}</b></span><em>${Math.round(r.dist).toLocaleString('es')} u · ${r.eta < 1 ? 'llegando' : Math.ceil(r.eta) + ' s'}</em>` : '';
    if (el.innerHTML !== html) el.innerHTML = html;
    el.classList.toggle('on', !!r);
  }

  setStar(s: Star | null) {
    if (s === this.star) return;
    this.star = s;
    if (s && s.kind === 'project' && this.atlas) {
      const p = this.atlas.projects[s.index];
      if (visitProject(this.w, p.s)) { this.toast(`Visitaste ${p.n}: +${VISIT_XLM} XLM`, 'good'); this.ev.onChange(); }
    }
    if (!this.node) this.renderPanel();
  }

  setNode(n: WorldNode | null) {
    if (n?.id === this.node?.id) return;
    this.node = n;
    const slug = n && nodeSlug(n.id);
    const p = slug && this.atlas?.projects.find(x => x.s === slug);
    if (p && visitProject(this.w, p.s)) { this.toast(`Visitaste ${p.n}: +${VISIT_XLM} XLM`, 'good'); this.ev.onChange(); }
    this.tab = '';
    this.renderPanel();
  }

  /** se llama en cada ledger: refresca listas que cambian solas (mercado, encargos) sin tocar formularios */
  onLedger() {
    if (this.node && (this.node.kind === 'market' && this.tab !== 'vender' || this.node.kind === 'trade')) this.renderPanel();
  }

  private renderPanel() {
    const n = this.node;
    if (!n && this.star && this.atlas) { this.renderStar(this.star); return; }
    if (!n) { this.panel.classList.remove('on'); this.panel.innerHTML = ''; return; }
    const g = galaxyOf(n.galaxy);
    const head = cardHead(g, n.name, KIND_LABEL[n.kind]) + `<p class="u-desc">${esc(n.desc)}</p>`;
    const slug = nodeSlug(n.id);
    const proj = slug ? this.atlas?.projects.find(x => x.s === slug) : undefined;
    // los nodos que son proyectos del directorio listan sus fuentes en projectFacts; el resto, su enlace propio
    const link = !proj && n.url ? sources([{ label: n.url.includes('developers.stellar.org') ? 'Documentación de Stellar' : 'Web oficial', url: n.url, state: 'ok' }]) : '';
    let body = '';
    if (n.kind === 'info') body = this.projectFacts(n) + this.infoBody(n);
    if (n.kind === 'dex') body = this.infoBody(n) + this.dexBody();
    if (n.kind === 'market') body = this.marketBody();
    if (n.kind === 'trade') body = this.tradeBody();
    if (n.kind === 'frontier') body = this.frontierBody(n);
    if (n.kind === 'atlas') body = this.atlasBody();
    this.panel.innerHTML = head + link + body;
    this.panel.classList.add('on');
    this.wire(n);
  }

  private infoBody(n: WorldNode): string {
    if (!n.quiz) return '';
    if (this.w.discovered.includes(n.id)) return `<div class="u-done">✓ Nodo descubierto</div>`;
    return `<div class="u-quiz"><b>Descúbrelo: ${esc(n.quiz.q)}</b>
      ${n.quiz.options.map((o, i) => `<button class="u-opt" data-quiz="${i}">${esc(o)}</button>`).join('')}
      <small>Recompensa: ${n.reward!.amount} ${n.reward!.asset}</small></div>`;
  }

  private dexBody(): string {
    const tabs = this.tabs(['swap', 'pools'], ['Cambiar', 'Pools']);
    if (this.tab === 'pools') {
      return tabs + `<table class="u-table"><tr><th>Pool</th><th>Reservas</th><th>Precio</th></tr>${this.w.pools.map(p =>
        `<tr><td>${p.a}/${p.b}</td><td>${fmt(p.ra)} / ${fmt(p.rb)}</td><td>1 ${p.a} = ${fmt(p.rb / p.ra)} ${p.b}</td></tr>`).join('')}</table>
        <p class="u-note">Pools de producto constante (x·y=k) con la comisión de 0,30 % de los pools nativos de Stellar.</p>`;
    }
    const opt = (sel: Asset) => ASSETS.map(a => `<option ${a === sel ? 'selected' : ''}>${a}</option>`).join('');
    return tabs + `<div class="u-form">
      <label>Das <select id="dx-from">${opt('XLM')}</select><input id="dx-amt" type="number" min="0" step="any" value="10"></label>
      <label>Recibes <select id="dx-to">${opt('STAR')}</select></label>
      <div class="u-quote" id="dx-quote"></div>
      <button class="u-cta" id="dx-go">Cambiar (tolerancia 1 %)</button></div>`;
  }

  private marketBody(): string {
    const tabs = this.tabs(['tienda', 'mercado', 'vender'], ['Tienda', 'Mercado', 'Vender']);
    if (this.tab === 'mercado') {
      const ls = this.w.listings;
      return tabs + (ls.length ? ls.map(l => {
        const d = itemDef(l.item);
        return `<div class="u-row"><div><b>${esc(d.name)}</b><small>${esc(l.seller)} · ${d.category}</small></div>
          <span class="u-price">${fmt(l.price)} STAR</span>
          ${l.mine ? `<button data-cancel="${l.id}">Retirar</button>` : `<button data-buyl="${l.id}">Comprar</button>`}</div>`;
      }).join('') : '<p class="u-note">No hay ofertas ahora mismo.</p>') +
        `<p class="u-note">Cada venta paga un ${ROYALTY * 100} % de regalía al tesoro. Los ítems a la venta quedan en custodia del contrato.</p>`;
    }
    if (this.tab === 'vender') {
      const owned = Object.entries(this.w.inventory).filter(([, n]) => n > 0);
      return tabs + (owned.length ? owned.map(([id, n]) => `<div class="u-row"><div><b>${esc(itemDef(id).name)}</b><small>tienes ${n} · tienda ${itemDef(id).price} STAR</small></div>
        <input type="number" min="0.1" step="0.1" value="${itemDef(id).price}" data-price="${id}"><button data-list="${id}">Publicar</button></div>`).join('')
        : '<p class="u-note">No tienes ítems. Cómpralos en la tienda o en el mercado.</p>');
    }
    return tabs + ITEMS.map(d => `<div class="u-row"><div><b>${d.color ? `<i class="u-sw" style="background:${d.color}"></i>` : ''}${esc(d.name)}</b><small>${esc(d.desc)}</small></div>
      <span class="u-price">${d.price} STAR</span><button data-shop="${d.id}">Comprar</button></div>`).join('') +
      `<p class="u-note">La mitad de cada compra en la tienda se quema: el suministro de STAR baja con el uso. Quemados hasta ahora: ${fmt(this.w.stats.burned)} STAR.</p>`;
  }

  private tradeBody(): string {
    if (!this.w.orders.length) return '<p class="u-note">No hay encargos ahora. Vuelve en unos ledgers.</p>';
    return this.w.orders.map(o => {
      const have = this.w.wallet[o.want];
      const left = o.expires - this.w.ledger;
      return `<div class="u-order"><div><b>${esc(o.station)}</b> pide <b>${o.amount} ${o.want}</b><small>paga ${fmt(o.reward)} ${o.pay} · caduca en ${left} ledgers · tienes ${fmt(have)}</small></div>
        <div class="u-btns">${have >= o.amount ? `<button class="u-cta" data-fill="${o.id}">Entregar</button>` : `<button data-source="${o.id}">Conseguir en el DEX</button>`}</div></div>`;
    }).join('') + `<p class="u-note">"Conseguir en el DEX" hace un path payment: paga con el activo que más te sobra y la red busca la ruta.</p>`;
  }

  private frontierBody(n: WorldNode): string {
    const s = this.w.sectors.find(x => x.id === n.sector)!;
    const load = this.w.loadout.length ? this.w.loadout.map(id => esc(itemDef(id).name)).join(', ') : 'nada (cárgala en el inventario)';
    return `<div class="u-kv"><span>Rival</span><b>${DIFF_LABEL[s.difficulty]}</b><span>Control</span><b class="${s.owner === 'player' ? 'ok' : 'bad'}">${s.owner === 'player' ? 'Tuyo' : 'Rival'}</b>
      <span>Recompensa</span><b>${10 * DIFF_MULT[s.difficulty]} STAR + sobrante en LMN/MTL/NRG</b><span>Carga</span><b>${load}</b></div>
      <button class="u-cta big" id="u-launch">${s.owner === 'player' ? 'Defender de nuevo' : 'Empezar la guerra total'}</button>
      <p class="u-note">La partida es la simulación determinista del juego: seed + comandos. Al terminar se liquida como en el contrato Vault (sobrante con tope de 500 por recurso).</p>`;
  }

  /** datos de Raven para un nodo curado que es un proyecto del directorio */
  private projectFacts(n: WorldNode): string {
    const slug = nodeSlug(n.id);
    const p = slug && this.atlas?.projects.find(x => x.s === slug);
    if (!p) return '';
    return this.chips(p) + this.projectSpec(p) + this.projectSources(p, n.url);
  }

  private chips(p: RavenProject): string {
    const st = STATUS_INFO[p.st];
    return `<div class="u-chips"><span class="u-status"><i style="background:${st.color}"></i>${st.label}</span>${p.t.map(t => `<span>${esc(TYPE_ES[t] ?? t)}</span>`).join('')}</div>`;
  }

  private projectSpec(p: RavenProject): string {
    return spec([
      ['Financiación SCF', p.scf ? usd(p.scf) : 'sin registro', p.scf ? '' : 'dim'],
      ['TVL', p.tvl ? usd(p.tvl) : '—', p.tvl ? '' : 'dim'],
      ['Auditorías', p.au ? `${p.au.n} · ${esc(p.au.by.join(', '))}` : 'sin registro', p.au ? '' : 'dim'],
      ['Repositorios', p.r ? String(p.r) : '—', p.r ? '' : 'dim'],
      ...(p.by ? [['Equipo', esc(p.by)] as [string, string]] : []),
      ...(p.act ? [['Última actividad', day(p.act)] as [string, string]] : []),
    ]);
  }

  /** fuentes de un proyecto: su web (si responde), su código, su cuenta de X, el SCF y por último el directorio */
  private projectSources(p: RavenProject, curatedUrl?: string): string {
    const web = p.web ?? curatedUrl ?? null;
    const checked = this.atlas?.sitesCheckedAt;
    return sources([
      { label: 'Web oficial', url: web, state: p.down ? 'down' : 'ok', note: p.down ? `sin respuesta${checked ? ' · ' + day(checked) : ''}` : undefined },
      { label: 'Código en GitHub', url: p.gh },
      { label: 'Cuenta en X', url: p.x },
      { label: 'Stellar Community Fund', url: p.scfUrl },
      { label: 'Directorio Stellar Light', url: projectUrl(p.s), note: 'datos agregados' },
    ], p.down ? 'La web oficial no respondió al generar los datos. Puede ser temporal; el código y las redes suelen seguir activos.' : undefined);
  }

  private atlasBody(): string {
    if (!this.atlas) return '<p class="u-note">No hay instantánea de datos. Genera una con <code>pnpm snapshot</code>.</p>';
    const t = this.atlas.totals;
    const a = this.atlas;
    return `<div class="u-metrics">
        <div><span>Proyectos</span><b>${t.projects.toLocaleString('es')}</b></div>
        <div><span>SCF repartido</span><b>${usd(t.scfUSD)}</b></div>
        <div><span>TVL</span><b>${usd(t.tvlUSD)}</b></div>
        <div><span>Stablecoins</span><b>${t.stablecoins}</b></div>
      </div>
      ${a.sitesDown != null ? spec([['Webs comprobadas', a.sitesCheckedAt ? day(a.sitesCheckedAt) : '—'], ['Sin respuesta', `${a.sitesDown} de ${a.projects.filter(p => p.web).length}`, a.sitesDown ? 'warn' : '']]) : ''}
      <button class="u-cta big" id="u-open-obs"><span>Abrir el Observatorio</span><kbd>O</kbd></button>
      <p class="u-meta">Instantánea del ${day(a.generatedAt)} · ${esc(a.source.name)} · licencia ${esc(a.source.license)}</p>`;
  }

  /** ficha de un astro del atlas: proyecto (datos de Raven) o socio */
  private renderStar(s: Star) {
    const a = this.atlas!;
    const g = galaxyOf(s.galaxy);
    let html: string;
    if (s.kind === 'partner') {
      const p = a.partners[s.index];
      html = `${cardHead(g, p.n, 'Socio')}
        <div class="u-chips"><span>${esc(PARTNER_ES[p.type] ?? p.type)}</span>${p.ramps.map(r => `<span>${esc(r)}</span>`).join('')}</div>
        <p class="u-desc">${esc(p.tag)}</p>
        ${p.regions.length ? spec([['Regiones', esc(p.regions.join(', '))]]) : ''}
        ${sources([{ label: 'Web oficial', url: p.url, state: 'ok' }])}`;
    } else {
      const p = a.projects[s.index];
      const similar = a.projects
        .map((q, i) => ({ q, i }))
        .filter(({ q }) => q.s !== p.s && galaxyForProject(q) === s.galaxy && q.t.some(t => p.t.includes(t)))
        .sort((x, y) => ((y.q.scf ?? 0) + (y.q.tvl ?? 0)) - ((x.q.scf ?? 0) + (x.q.tvl ?? 0)))
        .slice(0, 4);
      html = `${cardHead(g, p.n, 'Proyecto')}
        ${this.siegeBox(s)}
        ${this.chips(p)}${p.down ? '<div class="u-alert"><i></i>Señal perdida: la web oficial no responde</div>' : ''}
        <p class="u-desc">${esc(p.d || 'Sin descripción en el directorio.')}</p>
        ${this.projectSpec(p)}
        ${this.projectSources(p)}
        ${similar.length ? `<h4 class="u-h4">Parecidos en esta galaxia</h4><div class="u-similar">${similar.map(({ q, i }) => `<button class="u-opt" data-star="${i}"><span>${esc(q.n)}</span><small>${q.scf ? 'SCF ' + usd(q.scf) : STATUS_INFO[q.st].label}</small></button>`).join('')}</div>` : ''}
        <p class="u-meta">"Sin registro" significa que la fuente no tiene el dato, no que no exista. Datos del ${day(a.generatedAt)}.</p>`;
    }
    this.panel.innerHTML = html;
    this.panel.classList.add('on');
    this.wireSiege(s);
    this.panel.querySelectorAll<HTMLButtonElement>('[data-star]').forEach(b => b.addEventListener('click', () => this.ev.onFlyToStar('project', Number(b.dataset.star))));
  }

  /** quién tiene el planeta y el botón para conquistarlo */
  private siegeBox(s: Star): string {
    const k = this.ev.siege(s);
    if (!k) return '';
    const own = factionOf(k.owner), mine = !!own && own.id === this.w.faction;
    const who = `<div class="u-owner" style="--f:${own?.color ?? '#8b93ab'}"><i></i><span>${mine ? 'Es de tu bando' : own ? 'Lo controla' : 'Planeta'} <b>${mine ? own!.name : own?.name ?? 'libre'}</b></span>${mine ? '' : `<em>Defensa ${{ facil: 'baja', normal: 'media', dificil: 'alta' }[k.level]}</em>`}</div>`;
    const last = this.map?.get(k.slug);
    const story = last ? `<p class="u-last">Lo conquistó <a href="https://stellar.expert/explorer/testnet/${last.player.startsWith('C') ? 'contract' : 'account'}/${esc(last.player)}" target="_blank" rel="noopener">${esc(last.player.slice(0, 4))}…${esc(last.player.slice(-4))}</a> el ${new Date(last.since * 1000).toLocaleDateString('es', { day: 'numeric', month: 'long' })}${last.conquests > 1 ? ` · ha cambiado de manos ${last.conquests} veces` : ''}</p>` : '';
    return `<div class="u-siege">${who}${story}${mine ? '' : `<button class="u-cta big" id="u-siege"><span>Conquistar este planeta</span><small>+${SIEGE_STAR[k.level]} STAR</small></button>`}</div>`;
  }

  /** elegir bando: lo primero que se hace en el Universo */
  /** botón de la barra: la wallet del jugador o la invitación a crearla */
  private showWallet() {
    const w = loadWallet(), b = this.$('#u-wal');
    b.textContent = w ? short(w.id) : 'Crear wallet';
    b.classList.toggle('ready', canPlayOnChain(w));
    b.title = !w ? 'Crea tu wallet con passkey' : canPlayOnChain(w) ? 'Tu wallet, con la sesión de juego abierta' : 'Termina de preparar tu wallet';
  }
  /** wallet con passkey; si viene de un planeta, al terminar empieza esa batalla */
  openWallet(target: Star | null = null) {
    const card = this.openModal('<div class="w-panel"></div>');
    walletPanel(card.querySelector<HTMLElement>('.w-panel')!, {
      pilot: `Piloto de ${factionOf(this.w.faction)?.name ?? 'Stellar'}`,
      battle: target ? this.atlas?.projects[target.index]?.n ?? null : null,
      onChange: () => { this.showWallet(); this.ev.onWallet(); },
      onPlay: () => { this.closeModal(); if (target) this.ev.onConquer(target, false); },
      onPractice: () => { this.closeModal(); if (target) this.ev.onConquer(target, true); },
    });
  }

  private chooseSide() {
    const m = this.openModal(`<h2>Elige tu bando</h2>
      <p class="u-lead">Cada planeta es un proyecto real de Stellar. Vuela hasta uno, gana la batalla y será de tu bando.</p>
      <div class="u-sides">${FACTIONS.map(f => `<button data-side="${f.id}" style="--f:${f.color}"><i></i><b>${f.name}</b><span>${f.motto}</span></button>`).join('')}</div>
      <p class="u-note">El mapa es el mismo para todos y vive en Stellar (testnet, la red de pruebas: no usa dinero real). El reparto inicial de planetas es simulado.</p>`);
    m.querySelectorAll<HTMLButtonElement>('[data-side]').forEach(b => b.addEventListener('click', () => {
      const first = !this.w.faction, mine = loadWallet()?.faction;
      if (mine !== undefined && FACTIONS[mine].id !== b.dataset.side) { this.toast(`Tu wallet ya juega con ${FACTIONS[mine].name} en Stellar`, 'bad'); return; }
      this.act(chooseFaction(this.w, b.dataset.side as FactionId));
      this.closeModal();
      this.setGalaxy(this.galaxy);
      if (first) this.toast('Pulsa «Siguiente objetivo» o cualquier planeta para volar hacia él.', 'info');
    }));
  }

  private toggleObservatory() {
    if (!this.atlas) return;
    const m = this.$('#u-modal');
    if (m.classList.contains('on')) { this.closeModal(); return; }
    const root = this.openModal(observatoryHtml(this.atlas, this.w.visited?.length ?? 0));
    const card = root.querySelector<HTMLElement>('.u-card')!;
    card.classList.add('wide');
    wireObservatory(card, (kind, index) => { this.closeModal(); this.ev.onFlyToStar(kind, index); });
  }

  private tabs(ids: string[], labels: string[]): string {
    if (!ids.includes(this.tab)) this.tab = ids[0];
    return `<div class="u-tabs">${ids.map((id, i) => `<button data-tab="${id}" class="${id === this.tab ? 'on' : ''}">${labels[i]}</button>`).join('')}</div>`;
  }

  private wire(n: WorldNode) {
    const p = this.panel;
    p.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b => b.addEventListener('click', () => { this.tab = b.dataset.tab!; this.renderPanel(); }));
    p.querySelectorAll<HTMLButtonElement>('[data-quiz]').forEach(b => b.addEventListener('click', () => {
      if (Number(b.dataset.quiz) === n.quiz!.answer) this.act(discover(this.w, n.id, n.reward!));
      else { b.classList.add('wrong'); this.toast('No es esa. Vuelve a leer la descripción.', 'bad'); }
    }));
    const from = p.querySelector<HTMLSelectElement>('#dx-from');
    if (from) {
      const to = p.querySelector<HTMLSelectElement>('#dx-to')!, amt = p.querySelector<HTMLInputElement>('#dx-amt')!;
      const quote = p.querySelector<HTMLDivElement>('#dx-quote')!;
      const refresh = () => {
        const a = from.value as Asset, b = to.value as Asset, x = Number(amt.value);
        const r = bestRoute(this.w, a, b, x);
        if (!r) { quote.innerHTML = a === b ? 'Elige dos activos distintos.' : 'Sin ruta.'; return; }
        const spot = spotPrice(this.w, a, b) * x;
        const impact = spot > 0 ? (1 - r.out / spot) * 100 : 0;
        quote.innerHTML = `Recibes ≈ <b>${fmt(r.out)} ${b}</b><br><small>Ruta: ${r.path.join(' › ')} · impacto ${impact.toFixed(2)} % · tienes ${fmt(this.w.wallet[a])} ${a}</small>`;
      };
      [from, to, amt].forEach(e => e.addEventListener('input', refresh));
      refresh();
      p.querySelector('#dx-go')!.addEventListener('click', () => {
        const a = from.value as Asset, b = to.value as Asset, x = Number(amt.value);
        const r = bestRoute(this.w, a, b, x);
        const keep = { from: a, to: b, amt: amt.value };
        this.act(swap(this.w, a, b, x, r ? r.out * 0.99 : 0));
        // conserva el formulario tras redibujar
        const f2 = p.querySelector<HTMLSelectElement>('#dx-from');
        if (f2) {
          f2.value = keep.from; p.querySelector<HTMLSelectElement>('#dx-to')!.value = keep.to;
          const a2 = p.querySelector<HTMLInputElement>('#dx-amt')!; a2.value = keep.amt; a2.dispatchEvent(new Event('input'));
        }
      });
    }
    p.querySelectorAll<HTMLButtonElement>('[data-shop]').forEach(b => b.addEventListener('click', () => this.act(buyFromShop(this.w, b.dataset.shop!))));
    p.querySelectorAll<HTMLButtonElement>('[data-buyl]').forEach(b => b.addEventListener('click', () => this.act(buyListing(this.w, Number(b.dataset.buyl)))));
    p.querySelectorAll<HTMLButtonElement>('[data-cancel]').forEach(b => b.addEventListener('click', () => this.act(cancelListing(this.w, Number(b.dataset.cancel)))));
    p.querySelectorAll<HTMLButtonElement>('[data-list]').forEach(b => b.addEventListener('click', () => {
      const price = Number(p.querySelector<HTMLInputElement>(`[data-price="${b.dataset.list}"]`)!.value);
      this.act(listItem(this.w, b.dataset.list!, price));
    }));
    p.querySelectorAll<HTMLButtonElement>('[data-fill]').forEach(b => b.addEventListener('click', () => this.act(fulfillOrder(this.w, Number(b.dataset.fill)))));
    p.querySelectorAll<HTMLButtonElement>('[data-source]').forEach(b => b.addEventListener('click', () => this.sourceOrder(Number(b.dataset.source))));
    p.querySelector('#u-launch')?.addEventListener('click', () => this.ev.onLaunch(this.w.sectors.find(x => x.id === n.sector)!));
    p.querySelector('#u-open-obs')?.addEventListener('click', () => this.toggleObservatory());
  }

  /** compra lo que falta para un encargo con un path payment desde el activo con el que salga más barato */
  private sourceOrder(id: number) {
    const o = this.w.orders.find(x => x.id === id);
    if (!o) return;
    const need = o.amount - this.w.wallet[o.want];
    let best: { from: Asset; in: number } | null = null;
    for (const a of ['XLM', 'USDC', 'STAR', 'LMN', 'MTL', 'NRG'] as Asset[]) {
      if (a === o.want) continue;
      const q = quoteReceive(this.w, a, o.want, need * 1.002);
      if (!q || q.in > this.w.wallet[a]) continue;
      const cost = q.in * spotPrice(this.w, a, 'USDC');
      if (!best || cost < best.in * spotPrice(this.w, best.from, 'USDC')) best = { from: a, in: q.in };
    }
    if (!best) { this.toast(`No te alcanza para comprar ${fmt(need)} ${o.want}. Gana recursos en la Frontera.`, 'bad'); return; }
    this.act(swap(this.w, best.from, o.want, best.in));
  }

  // ---------- modales ----------

  private closeModal() {
    const m = this.$('#u-modal');
    m.classList.remove('on');
    m.innerHTML = '';
    this.ev.setFrozen(false);
  }

  private openModal(html: string) {
    const m = this.$('#u-modal');
    m.innerHTML = `<div class="u-card"><button class="u-x" aria-label="Cerrar">×</button>${html}</div>`;
    m.classList.add('on');
    m.querySelector('.u-x')!.addEventListener('click', () => this.closeModal());
    m.addEventListener('pointerdown', e => { if (e.target === m) this.closeModal(); }, { once: true });
    this.ev.setFrozen(true);
    return m;
  }

  private toggleInventory() {
    if (this.$('#u-modal').classList.contains('on')) { this.closeModal(); return; }
    this.renderInventory();
  }

  private renderInventory() {
    const owned = Object.entries(this.w.inventory).filter(([, n]) => n > 0);
    const slots = Array.from({ length: MAX_LOADOUT }, (_, i) => {
      const id = this.w.loadout[i];
      return `<div class="u-slot ${id ? 'full' : ''}">${id ? `${esc(itemDef(id).name)}<button data-unload="${i}">×</button>` : 'vacío'}</div>`;
    }).join('');
    const m = this.openModal(`<h2>Inventario</h2>
      <h4>Carga de la próxima partida <small>(se quema al despegar, como Vault.open)</small></h4><div class="u-slots">${slots}</div>
      <h4>Tus ítems</h4>${owned.length ? owned.map(([id, n]) => {
        const d = itemDef(id);
        const action = d.category === 'skin'
          ? `<button data-equip="${id}">${this.w.skin === id ? 'Quitar' : 'Equipar'}</button>`
          : `<button data-load="${id}">Cargar</button>`;
        return `<div class="u-row"><div><b>${d.color ? `<i class="u-sw" style="background:${d.color}"></i>` : ''}${esc(d.name)} ×${n}</b><small>${esc(d.desc)}</small></div>${action}</div>`;
      }).join('') : '<p class="u-note">Aún no tienes ítems. Vuela a la Forja Soroban y visita el Mercado de la Armería.</p>'}
      <h4>Economía</h4><p class="u-note">Swaps: ${this.w.stats.swaps} · Encargos: ${this.w.stats.orders} · Victorias: ${this.w.stats.wins} · Derrotas: ${this.w.stats.losses} · STAR quemados: ${fmt(this.w.stats.burned)}</p>`);
    const rerender = (r: Result) => { this.toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok) this.ev.onChange(); this.update(); this.renderInventory(); };
    m.querySelectorAll<HTMLButtonElement>('[data-equip]').forEach(b => b.addEventListener('click', () => rerender(equipSkin(this.w, this.w.skin === b.dataset.equip ? null : b.dataset.equip!))));
    m.querySelectorAll<HTMLButtonElement>('[data-load]').forEach(b => b.addEventListener('click', () => rerender(addToLoadout(this.w, b.dataset.load!))));
    m.querySelectorAll<HTMLButtonElement>('[data-unload]').forEach(b => b.addEventListener('click', () => rerender(removeFromLoadout(this.w, Number(b.dataset.unload)))));
  }

  private toggleHelp() {
    if (this.$('#u-modal').classList.contains('on')) { this.closeModal(); return; }
    const m = this.openModal(`<h2>Cómo se juega</h2>
      <div class="u-help">
        <div><b>Vuela</b><p>Pulsa un planeta y la nave va sola. También puedes pilotar con WASD, girar arrastrando y acercarte con la rueda.</p></div>
        <div><b>Conquista</b><p>En la ficha del planeta pulsa «Conquistar este planeta». La batalla dura de 3 a 5 minutos; si ganas, pasa a tu bando.</p></div>
        <div><b>Descubre</b><p>Las estaciones explican cómo funciona Stellar. Responde su pregunta y cobra la recompensa.</p></div>
        <div><b>Comercia</b><p>El DEX está en la Galaxia DeFi, los encargos en el Cúmulo de Pagos y el mercado de ítems en la Forja Soroban.</p></div>
      </div>
      <p class="u-note">Las conquistas se firman con tu wallet y viven en Stellar testnet. Las monedas, los ítems y la Guerra total siguen siendo una simulación en este navegador. Nada tiene valor real.</p>
      <div class="u-foot"><button class="u-cta" id="u-go">A volar</button><button class="u-btn" id="u-side">Cambiar de bando</button></div>`);
    m.querySelector('#u-go')!.addEventListener('click', () => this.closeModal());
    m.querySelector('#u-side')!.addEventListener('click', () => this.chooseSide());
  }

  destroy() {
    window.removeEventListener('keydown', this.keyHandler);
    this.root.remove();
  }
}

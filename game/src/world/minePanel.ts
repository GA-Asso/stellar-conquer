// Mis planetas: lo que produce cada planeta que conquistaste, para extraerlo y mejorarlo. El contador avanza solo con la
// tarifa del contrato; el número que manda es el de la red, que se vuelve a leer tras cada acción.
import { esc } from '../ui/esc';
import type { Craft, Site } from '../chain/mine';
import { loadWallet } from '../chain/session';
import { LOCALE, tr } from '../i18n';
import { CRAFT_ICON, gem, LOOT, needs, RESOURCES } from './resources';

export interface MinePanelOptions {
  /** planetas cuyo dueño en Galaxy es esta wallet; null si aún no se leyó el mapa */
  mine(): string[] | null;
  planet(slug: string): string;
  onWallet(): void;
}
const n = (v: number, digits = 2) => v.toLocaleString(LOCALE, { maximumFractionDigits: digits });
const CRAFTS: { id: Craft; name: string; text: string; have: string }[] = [
  { id: 'robot', name: tr('Robot minero'), text: tr('Duplica la producción'), have: tr('Robot minero trabajando') },
  { id: 'satellite', name: tr('Satélite'), text: tr('Triplica el almacén'), have: tr('Satélite en órbita') },
];

/** devuelve la función que la apaga */
export function minePanel(root: HTMLElement, o: MinePanelOptions): () => void {
  const chain = import('../chain/mine');
  chain.catch(() => {
    /* se avisa al leer */
  });
  let sites: Site[] | null = null,
    have = [0, 0, 0, 0],
    at = 0,
    failed = false,
    busy = '',
    note = '',
    good = false,
    alive = true;
  const now = (s: Site) =>
    s.ready >= s.cap ? s.ready : Math.min(Math.max(s.cap, s.ready), s.ready + (s.perHour * (Date.now() - at)) / 3.6e6);

  const load = async () => {
    const w = loadWallet(),
      slugs = o.mine();
    if (!w || !slugs) {
      if (alive) draw();
      return;
    }
    try {
      const c = await chain,
        [list, money] = await Promise.all([slugs.length ? c.readSites(slugs) : [], c.readBalances(w.id)]);
      sites = list.sort((a, b) => a.slug.localeCompare(b.slug));
      have = money.resources;
      at = Date.now();
      failed = false;
    } catch (e) {
      console.warn('Mine:', e);
      failed = true;
    }
    if (alive) draw();
  };
  const run = async (id: string, f: () => Promise<string>) => {
    if (busy) return;
    busy = id;
    note = '';
    draw();
    try {
      note = await f();
      good = true;
    } catch (e) {
      note = e instanceof Error ? esc(e.message) : tr('No se pudo completar');
      good = false;
    }
    busy = '';
    await load();
  };

  function row(s: Site): string {
    const r = RESOURCES[s.kind],
      full = now(s) >= s.cap;
    const crafts = CRAFTS.map(c => {
      if (s[c.id]) return `<div class="r-craft on">${CRAFT_ICON[c.id]}<span><b>${c.have}</b></span></div>`;
      const cost = needs(c.id, s.kind),
        id = `${s.slug}:${c.id}`;
      // al construir se cobra antes lo pendiente, así que también cuenta
      const ok = cost.every(x => have[x.kind] + (x.kind === s.kind ? now(s) : 0) >= x.amount);
      return `<button class="r-craft" data-craft="${id}" ${busy || !ok ? 'disabled' : ''}>${busy === id ? '<em class="w-spin"></em>' : CRAFT_ICON[c.id]}<span><b>${c.name}</b><small>${c.text}</small><small class="r-cost">${cost.map(x => `${gem(x.kind, 13)}${x.amount}`).join(' ')}</small></span></button>`;
    }).join('');
    return `<li style="--r:${r.color}"><div class="r-head">${gem(s.kind, 34)}<div><strong>${o.planet(s.slug)}</strong><span>${tr('{0} por hora de {1}', n(s.perHour), r.name)}</span></div>
      <button class="u-cta" data-mine="${s.slug}" ${busy || now(s) < 0.01 ? 'disabled' : ''}>${busy === s.slug ? '<em class="w-spin"></em>' : `${tr('Extraer')} <b data-live="${s.slug}">${n(now(s))}</b>`}</button></div>
      <div class="r-bar" title="${tr('Almacén')}"><i data-bar="${s.slug}" style="width:${Math.min(100, (now(s) / s.cap) * 100)}%"></i></div>${full ? `<small class="r-full">${tr('Almacén lleno: extrae para que siga produciendo')}</small>` : ''}
      <div class="r-crafts">${crafts}</div></li>`;
  }

  function draw() {
    const w = loadWallet(),
      slugs = o.mine();
    let body: string;
    if (!w)
      body = `<div class="d-empty"><p>${tr('Necesitas una wallet para tener planetas.')}</p><button class="u-cta" id="r-wallet">${tr('Crear wallet')}</button></div>`;
    else if (failed) body = `<p class="d-empty">${tr('No se pudo leer la producción en Stellar')}</p>`;
    else if (!slugs || !sites) body = `<p class="d-empty">${tr('Leyendo tus planetas en Stellar…')}</p>`;
    else if (!sites.length)
      body = `<p class="d-empty">${tr('Todavía no tienes planetas. Conquista uno y te dará {0} de su recurso, y más cada hora.', LOOT)}</p>`;
    else body = `<ul class="r-list">${sites.map(row).join('')}</ul>`;
    root.innerHTML = `<h2>${tr('Mis planetas')}</h2>
      <p class="u-lead">${tr('Cada planeta que conquistas produce un recurso. Quémalos para construir robots y satélites. Si te quitan el planeta, pierdes también lo construido.')}</p>
      <div class="r-have">${RESOURCES.map((r, i) => `<span>${gem(i, 20)}<b>${n(have[i])}</b> ${r.name}</span>`).join('')}</div>
      ${note ? `<p class="${good ? 'd-ok' : 'w-error'}" role="status">${note}</p>` : ''}${body}
      <p class="u-note">${tr('Los recursos son activos de Stellar en la red de pruebas y solo los emite el contrato Mine. Son del juego: no representan litio ni satélites reales y no tienen valor.')}</p>`;
    root.querySelector('#r-wallet')?.addEventListener('click', () => o.onWallet());
    root.querySelectorAll<HTMLElement>('[data-mine]').forEach(b =>
      b.addEventListener('click', () => {
        const s = sites!.find(x => x.slug === b.dataset.mine)!;
        void run(s.slug, async () =>
          tr('Extrajiste {0} de {1}', n(await (await chain).extract(s.slug)), RESOURCES[s.kind].name),
        );
      }),
    );
    root.querySelectorAll<HTMLElement>('[data-craft]').forEach(b =>
      b.addEventListener('click', () => {
        const [slug, craft] = b.dataset.craft!.split(':') as [string, Craft];
        void run(b.dataset.craft!, async () => {
          await (await chain).build(slug, craft);
          return craft === 'robot'
            ? tr('Robot minero construido en {0}', o.planet(slug))
            : tr('Satélite construido en {0}', o.planet(slug));
        });
      }),
    );
  }
  draw();
  void load();
  const wait = setInterval(() => {
    if (!sites && !failed && o.mine()) void load();
  }, 1500);
  const tick = setInterval(
    () =>
      sites?.forEach(s => {
        const live = root.querySelector(`[data-live="${s.slug}"]`),
          bar = root.querySelector<HTMLElement>(`[data-bar="${s.slug}"]`);
        if (live) {
          live.textContent = n(now(s));
          if (!busy && now(s) >= 0.01) live.closest('button')!.disabled = false;
        }
        if (bar) bar.style.width = `${Math.min(100, (now(s) / s.cap) * 100)}%`;
      }),
    1000,
  );
  return () => {
    alive = false;
    clearInterval(wait);
    clearInterval(tick);
  };
}

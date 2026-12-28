// Cuántas monedas del juego hay, quién las tiene y cuánto guardan los mercados. Todo se lee de Stellar al abrirlo.
import { LOCALE, tr } from '../i18n';
import type { Holder, Supply } from '../chain/supply';
import { coin } from './coinsPanel';
import type { Asset } from './economy';

const EXPERT = 'https://stellar.expert/explorer/testnet';
const HOLDERS: Record<Holder, [string, string]> = {
  treasury: [tr('Tesorería'), tr('La guarda el equipo con una sola llave, sin calendario de entrega')],
  conquest: [tr('Fondo de temporadas'), tr('Contrato Conquest; el juego todavía no lo usa')],
  rewards: [tr('Premios'), tr('Contrato Rewards: solo sale jugando')],
  anchor: [tr('Reserva del precio'), tr('Contrato Anchor: solo sale en los mercados')],
  pool: [tr('Mercado en Soroswap'), tr('Lo que se puede comprar ahora mismo')],
  players: [tr('Jugadores'), tr('Todas las demás wallets')],
};
const n = (x: number) => x.toLocaleString(LOCALE, { maximumFractionDigits: 0, useGrouping: true });
const share = (x: number, of: number) =>
  x > 0 && x / of < 0.0001
    ? tr('menos de {0} %', (0.01).toLocaleString(LOCALE))
    : `${((100 * x) / of).toLocaleString(LOCALE, { maximumFractionDigits: 2 })} %`;

export function supplyBox(root: HTMLElement) {
  let all: Supply[] = [],
    pick: Asset = 'STAR';
  const load = async () => {
    root.innerHTML = `<p class="u-note">${tr('Leyendo los saldos en Stellar…')}</p>`;
    const chain = await import('../chain/supply');
    try {
      all = await chain.readSupply();
    } catch (e) {
      console.warn('Sin leer la oferta:', e);
    }
    if (!root.isConnected) return;
    if (!all.length) {
      root.innerHTML = `<div class="c-gate"><p>${tr('No se pudieron leer los saldos. Revisa tu conexión.')}</p><button class="u-btn">${tr('Reintentar')}</button></div>`;
      root.querySelector('button')!.addEventListener('click', () => void load());
      return;
    }
    draw(chain);
  };
  const draw = (chain: typeof import('../chain/supply')) => {
    const s = all.find(x => x.asset === pick)!,
      burned = Math.max(0, chain.STAR_MINTED - s.total);
    const rows = (Object.keys(HOLDERS) as Holder[]).filter(h => s.held[h] > 0).sort((a, b) => s.held[b] - s.held[a]);
    root.innerHTML = `<div class="sp-pick" role="group" aria-label="${tr('Moneda')}">${all.map(x => `<button data-a="${x.asset}" aria-pressed="${x.asset === pick}">${coin(x.asset, 26)}${x.asset}</button>`).join('')}</div>
      <p class="sp-total"><b>${n(s.total)}</b> ${tr('{0} existen hoy', pick)}</p>
      <p class="u-lead">${
        pick === 'STAR'
          ? tr(
              'Se crearon 100 millones y nadie puede crear más: la cuenta emisora está bloqueada. Cada compra en la tienda pagada desde la wallet quema la mitad; ya se quemaron {0}.',
              n(burned),
            )
          : tr(
              'No tiene un máximo fijo: solo el contrato Vault puede crear más, con un tope de {0} al día. El juego todavía no lo usa.',
              n(50_000),
            )
      }</p>
      <table class="c-table sp-table"><thead><tr><th>${tr('Quién lo tiene')}</th><th>${tr('Cantidad')}</th><th>${tr('Parte')}</th></tr></thead><tbody>${rows
        .map(h => {
          const id = chain.holderId(h, pick),
            name = HOLDERS[h][0];
          return `<tr><td><div><b>${id ? `<a href="${EXPERT}/${id[0] === 'G' ? 'account' : 'contract'}/${id}" target="_blank" rel="noopener">${name} ↗</a>` : name}</b><small>${HOLDERS[h][1]}</small></div></td><td>${n(s.held[h])}</td><td>${share(s.held[h], s.total)}</td></tr>`;
        })
        .join('')}</tbody></table>
      <h4>${tr('Lo que guarda cada mercado')}</h4>
      <table class="c-table sp-table"><thead><tr><th>${tr('Mercado')}</th><th>${tr('Moneda')}</th><th>XLM</th></tr></thead><tbody>${all.map(x => `<tr><td><b>${x.asset} / XLM</b></td><td>${n(x.held.pool)}</td><td>${n(x.poolXlm)}</td></tr>`).join('')}</tbody></table>
      <p class="u-note">${tr('Son monedas de prueba, sin valor real. Casi todo está en manos del proyecto; antes de usar dinero real, la tesorería tendría que repartirse con reglas públicas.')}</p>`;
    root.querySelectorAll<HTMLElement>('[data-a]').forEach(b =>
      b.addEventListener('click', () => {
        pick = b.dataset.a as Asset;
        draw(chain);
      }),
    );
  };
  void load();
}

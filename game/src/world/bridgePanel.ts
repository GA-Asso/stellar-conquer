// Agregar USDC desde otra red. La firma en la red de origen es de la wallet que ya usa el jugador (MetaMask, Rabby…); lo
// que llega es USDC nativo en su wallet de Stellar.
import type { EvmWallet, Pending, Step } from '../chain/bridge';
import { CHAINS, units, type Chain } from '../chain/cctp';
import { loadWallet, short } from '../chain/session';
import { LOCALE, tr } from '../i18n';

const STEPS: { id: Step; text: string }[] = [
  { id: 'approve', text: tr('Permitir que CCTP use ese USDC') }, { id: 'burn', text: tr('Quemar el USDC en la red de origen') },
  { id: 'attest', text: tr('Esperar la firma de Circle') }, { id: 'mint', text: tr('Emitir el USDC en Stellar') },
];
const usd = (n: bigint) => (Number(n) / 1e6).toLocaleString(LOCALE, { maximumFractionDigits: 2 });
const safe = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

export function bridgePanel(root: HTMLElement, o: { onBack(): void; onDone(): void; /** ya con USDC: comprar STAR por ese monto */ onBuy(usdc: number): void }): () => void {
  const bridge = import('../chain/bridge');
  let chain: Chain = CHAINS[0], amount = '5', wallets: EvmWallet[] | null = null, step: Step | null = null, error = '', done = '', got = 0, from = '', funds: bigint | null = null, pending: Pending | null = null, alive = true;
  let used: EvmWallet | null = null;
  void bridge.then(async b => { pending = b.loadPending(); wallets = await b.evmWallets(); if (alive) draw(); if (pending) void finish(pending); }, () => { error = tr('No se pudo completar. Inténtalo de nuevo'); draw(); });
  const go = (s: Step) => { step = s; if (alive) draw(); };

  async function finish(t: Pending) {
    const b = await bridge;
    error = ''; pending = t; chain = CHAINS.find(c => c.domain === t.domain) ?? chain;
    try {
      const hash = await b.receive(t, go, () => alive);
      done = `${tr('Llegaron {0} USDC a tu wallet de Stellar.', usd(BigInt(t.amount)))}${hash ? ` <a href="https://stellar.expert/explorer/testnet/tx/${hash}" target="_blank" rel="noopener">${tr('Ver la transacción')}</a>` : ''}`;
      got = Number(t.amount) / 1e6; pending = null;
      o.onDone();
    } catch (e) { error = b.why(e, chain); }
    step = null; if (alive) draw();
  }
  async function link(w: EvmWallet) {
    const b = await bridge;
    error = '';
    try { from = await b.connect(w.provider, chain); used = w; funds = await b.usdcOf(w.provider, chain, from); } catch (e) { error = b.why(e, chain); }
    if (alive) draw();
  }
  async function start() {
    const to = loadWallet()?.id, n = units(amount);
    if (!to || !used || step) return;
    if (!n) { error = tr('Escribe un monto válido, por ejemplo 5'); draw(); return; }
    const b = await bridge;
    error = ''; done = ''; go('approve');
    let t: Pending;
    try {
      from = await b.connect(used.provider, chain);
      t = await b.sendUsdc(used.provider, chain, from, n, to, go);
    } catch (e) { error = b.why(e, chain); step = null; pending = b.loadPending(); if (alive) draw(); return; }
    await finish(t);
  }

  function draw() {
    const w = loadWallet(), at = STEPS.findIndex(s => s.id === step), first = pending ? 2 : 0;
    root.innerHTML = `<h2>${tr('Agregar USDC')}</h2>
      <p class="u-lead">${tr('Tráelo desde Polygon y otras redes con la wallet que ya usas. Llega a tu wallet {0} como USDC nativo.', w ? `<b>${short(w.id)}</b>` : '')}</p>
      ${done ? `<p class="d-ok" role="status">${done}</p><button class="u-cta big" id="b-buy">${tr('Comprar STAR con este USDC')}</button>` : ''}
      ${step || pending ? `<ol class="w-steps b-steps">${STEPS.map((s, i) => { const past = i < at || (at < 0 && i < first), cur = i === at; return `<li class="${past ? 'done' : cur ? 'now' : ''}"><i>${past ? '✓' : i + 1}</i><div><strong>${s.text}</strong>${cur && s.id === 'attest' ? `<span>${tr('Tarda de segundos a unos minutos, según la red. Si cierras, se termina al volver.')}</span>` : ''}</div>${cur ? '<em class="b-spin"></em>' : ''}</li>`; }).join('')}</ol>`
      : `<div class="b-form"><label>${tr('Red de origen')}<select id="b-chain">${CHAINS.map(c => `<option value="${c.id}" ${c === chain ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
        <label>${tr('Monto en USDC')}<input id="b-amount" inputmode="decimal" autocomplete="off" value="${safe(amount)}"></label></div>
        ${used ? `<p class="b-from">${tr('Desde')} <b>${safe(from.slice(0, 6))}…${safe(from.slice(-4))}</b>${funds !== null ? ` · ${tr('Tienes {0}', `${usd(funds)} USDC`)}` : ''}</p>`
          : wallets?.length ? `<div class="b-wallets">${wallets.map((x, i) => `<button class="u-btn" data-w="${i}">${x.icon ? `<img src="${safe(x.icon)}" width="22" height="22" alt="">` : ''}${tr('Conectar {0}', safe(x.name))}</button>`).join('')}</div>`
          : `<p class="b-from">${wallets ? tr('No encontramos una wallet de esas redes. Instala una como MetaMask o Rabby; en el teléfono, abre el juego dentro del navegador de tu wallet.') : tr('Buscando tu wallet…')}</p>`}`}
      ${error ? `<p class="w-error" role="alert">${error}</p>` : ''}
      <div class="u-foot">${step ? '' : pending ? `<button class="u-cta" id="b-retry">${tr('Terminar la transferencia')}</button>` : used ? `<button class="u-cta" id="b-go">${tr('Traer USDC a Stellar')}</button>` : ''}<button class="u-btn" id="b-back">${tr('Volver a mi wallet')}</button></div>
      <p class="u-note">${tr('Redes de prueba, sin dinero real.')} <a href="https://faucet.circle.com" target="_blank" rel="noopener">${tr('Pide USDC de prueba')}</a>. ${tr('Necesitas también {0} de prueba para la comisión en {1}. CCTP, el protocolo de Circle, mueve USDC; no admite USDT.', chain.gas, chain.name)}</p>`;
    const on = (id: string, ev: string, f: (e: Event) => void) => root.querySelector(id)?.addEventListener(ev, f);
    on('#b-chain', 'change', e => { chain = CHAINS.find(c => c.id === Number((e.target as HTMLSelectElement).value))!; funds = null; error = ''; done = ''; draw(); if (used) void link(used); });
    on('#b-amount', 'input', e => { amount = (e.target as HTMLInputElement).value; });
    on('#b-go', 'click', () => void start());
    on('#b-retry', 'click', () => { if (pending) void finish(pending); });
    on('#b-buy', 'click', () => o.onBuy(got));
    on('#b-back', 'click', () => o.onBack());
    root.querySelectorAll<HTMLElement>('[data-w]').forEach(b => b.addEventListener('click', () => void link(wallets![Number(b.dataset.w)])));
  }
  draw();
  return () => { alive = false; };
}

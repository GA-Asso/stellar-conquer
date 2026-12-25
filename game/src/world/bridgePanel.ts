// Agregar USDC desde otra red. La firma en la red de origen es de la wallet que ya usa el jugador (MetaMask, Rabby…); lo
// que llega es USDC nativo en su wallet de Stellar.
import type { EvmWallet, Pending, Step } from '../chain/bridge';
import { CHAINS, units, type Chain } from '../chain/cctp';
import { loadWallet } from '../chain/session';
import { LOCALE, tr } from '../i18n';

const steps = (red: string): { id: Step; text: string }[] => [
  { id: 'approve', text: tr('Das permiso desde tu wallet de {0}', red) }, { id: 'burn', text: tr('El USDC sale de {0}', red) },
  { id: 'attest', text: tr('Circle, quien emite USDC, lo confirma') }, { id: 'mint', text: tr('Llega a tu wallet de Stellar') },
];
const usd = (n: bigint) => (Number(n) / 1e6).toLocaleString(LOCALE, { maximumFractionDigits: 2 });
const safe = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

export function bridgePanel(root: HTMLElement, o: { onBack(): void; onDone(): void; /** ya con USDC: comprar STAR por ese monto */ onBuy(usdc: number): void; /** conseguirlo aquí mismo, cambiando XLM */ onSwap(): void }): () => void {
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
    const asked = chain;
    const b = await bridge;
    error = '';
    try { from = await b.connect(w.provider, asked); used = w; const have = await b.usdcOf(w.provider, asked, from); if (asked === chain) funds = have; } catch (e) { error = b.why(e, chain); }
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
    const at = steps('').findIndex(s => s.id === step), first = pending ? 2 : 0;
    const near = chain.name.replace(/ (Sepolia|Amoy|Fuji|Testnet)$/, ''), list = steps(near);
    const form = () => `<ol class="b-ask">
        <li><h4 id="b-l1">${tr('¿En qué red está tu USDC?')}</h4><div class="b-nets" role="group" aria-labelledby="b-l1">${CHAINS.map(c => `<button data-net="${c.id}" class="${c === chain ? 'on' : ''}" aria-pressed="${c === chain}">${c.name.replace(/ (Sepolia|Amoy|Fuji|Testnet)$/, '')}</button>`).join('')}</div></li>
        <li><h4><label for="b-amount">${tr('¿Cuánto quieres traer?')}</label></h4><div class="b-much"><input id="b-amount" inputmode="decimal" autocomplete="off" value="${safe(amount)}"><span>USDC</span>${[5, 10, 25].map(n => `<button class="u-btn" data-n="${n}">${n}</button>`).join('')}</div></li>
        <li><h4>${tr('Conecta la wallet donde lo tienes')}</h4>${used ? `<p class="b-from"><b>${safe(used.name)}</b> ${safe(from.slice(0, 6))}…${safe(from.slice(-4))}${funds !== null ? ` · ${tr('Tienes {0}', `${usd(funds)} USDC`)}` : ''}</p>`
          : wallets?.length ? `<div class="b-wallets">${wallets.map((x, i) => `<button class="u-btn" data-w="${i}">${x.icon ? `<img src="${safe(x.icon)}" width="22" height="22" alt="">` : ''}${tr('Conectar {0}', safe(x.name))}</button>`).join('')}</div>`
          : wallets ? `<p class="b-from">${tr('No encontramos ninguna en este navegador. Instala MetaMask o Rabby; en el teléfono, abre el juego dentro del navegador de tu wallet.')}</p><button class="u-btn" id="b-look">${tr('Ya la instalé, buscar otra vez')}</button>` : `<p class="b-from">${tr('Buscando tu wallet…')}</p>`}</li></ol>`;
    root.innerHTML = `<h2>${tr('Agregar USDC')}</h2>
      ${done ? `<p class="d-ok" role="status">${done}</p><button class="u-cta w-main" id="b-buy">${tr('Comprar STAR con este USDC')}</button>`
        : step || pending ? `<p class="u-lead">${step === 'approve' || step === 'burn' ? tr('Tu wallet te pide confirmar. Después, todo avanza solo.') : tr('Ya puedes soltar el control: esto avanza solo. Si cierras, se termina al volver.')}</p><ol class="w-steps b-steps">${list.map((s, i) => { const past = i < at || (at < 0 && i < first), cur = i === at; return `<li class="${past ? 'done' : cur ? 'now' : ''}"><i>${past ? '✓' : i + 1}</i><div><strong>${s.text}</strong>${cur && s.id === 'attest' ? `<span>${tr('Tarda de segundos a unos minutos, según la red.')}</span>` : cur && (s.id === 'approve' || s.id === 'burn') ? `<span>${tr('Confírmalo en la ventana de tu wallet.')}</span>` : ''}</div>${cur ? '<em class="b-spin"></em>' : ''}</li>`; }).join('')}</ol>`
        : `<div class="b-easy"><div><b>${tr('Lo más fácil: cambia tus XLM de prueba')}</b><span>${tr('Sin instalar nada. Tarda unos segundos.')}</span></div><button class="u-cta" id="b-swap">${tr('Cambiar XLM por USDC')}</button></div>
          <h3 class="b-or">${tr('O tráelo desde otra red')}</h3>${form()}`}
      ${error ? `<p class="w-error" role="alert">${error}</p>` : ''}
      <div class="u-foot">${step || done ? '' : pending ? `<button class="u-cta" id="b-retry">${tr('Terminar la transferencia')}</button>` : used ? `<button class="u-cta" id="b-go">${tr('Traer {0} USDC a Stellar', safe(amount))}</button>` : ''}<button class="u-btn" id="b-back">${tr('Volver a mi wallet')}</button></div>
      ${step || done ? '' : `<details class="c-how"><summary>${tr('¿Qué necesito y cómo funciona?')}</summary><p>${tr('Son redes de prueba, sin dinero real.')} <a href="https://faucet.circle.com" target="_blank" rel="noopener">${tr('Pide USDC de prueba')}</a>. ${tr('Necesitas también un poco de {0} de prueba en {1} para pagar la comisión.', chain.gas, chain.name)}</p><p>${tr('Lo mueve CCTP, el protocolo de Circle: el USDC se destruye en una red y se crea en la otra, sin que nadie lo guarde en medio. No admite USDT.')}</p></details>`}`;
    const on = (id: string, ev: string, f: (e: Event) => void) => root.querySelector(id)?.addEventListener(ev, f);
    root.querySelectorAll<HTMLElement>('[data-net]').forEach(b => b.addEventListener('click', () => { chain = CHAINS.find(c => c.id === Number(b.dataset.net))!; funds = null; error = ''; draw(); if (used) void link(used); }));
    root.querySelectorAll<HTMLElement>('[data-n]').forEach(b => b.addEventListener('click', () => { amount = b.dataset.n!; draw(); }));
    on('#b-swap', 'click', () => o.onSwap());
    on('#b-look', 'click', () => { wallets = null; draw(); void bridge.then(b => b.evmWallets()).then(l => { wallets = l; if (alive) draw(); }); });
    on('#b-amount', 'input', e => { amount = (e.target as HTMLInputElement).value; const go = root.querySelector('#b-go'); if (go) go.textContent = tr('Traer {0} USDC a Stellar', amount); });
    on('#b-go', 'click', () => void start());
    on('#b-retry', 'click', () => { if (pending) void finish(pending); });
    on('#b-buy', 'click', () => o.onBuy(got));
    on('#b-back', 'click', () => o.onBack());
    root.querySelectorAll<HTMLElement>('[data-w]').forEach(b => b.addEventListener('click', () => void link(wallets![Number(b.dataset.w)])));
  }
  draw();
  return () => { alive = false; };
}

// Agregar USDC desde otra red, de dos formas: conectando la wallet que ya usa el jugador (MetaMask, Rabby…) o mandándolo a
// una dirección de depósito, sin conectar nada. Lo que llega es USDC nativo en su wallet de Stellar.
import type { EvmWallet, Pending, Step } from '../chain/bridge';
import { CHAINS, units, type Chain } from '../chain/cctp';
import type { Box } from '../chain/deposit';
import { loadWallet } from '../chain/session';
import { LOCALE, tr } from '../i18n';
import { qrSvg } from '../ui/qr';

const steps = (red: string): { id: Step; text: string }[] => [
  { id: 'approve', text: tr('Das permiso desde tu wallet de {0}', red) },
  { id: 'burn', text: tr('El USDC sale de {0}', red) },
  { id: 'attest', text: tr('Circle, quien emite USDC, lo confirma') },
  { id: 'mint', text: tr('Llega a tu wallet de Stellar') },
];
/** faucet oficial de Circle: da 20 USDC de prueba cada 2 horas en cualquiera de estas redes */
const FAUCET = 'https://faucet.circle.com';
/** dónde pedir la moneda con la que cada red cobra la comisión; en Arc es el propio USDC */
export const GAS_FAUCETS: Record<number, string> = {
  80002: 'https://faucet.polygon.technology',
  84532: 'https://portal.cdp.coinbase.com/products/faucet',
  11155111: 'https://cloud.google.com/application/web3/faucet/ethereum/sepolia',
  421614: 'https://www.alchemy.com/faucets/arbitrum-sepolia',
  11155420: 'https://console.optimism.io/faucet',
  43113: 'https://build.avax.network/console/primary-network/faucet',
};
/** primero Arc: ahí basta con USDC, sin pedir otra moneda */
const NETS = [...CHAINS].sort((a, b) => Number(b.gas === 'USDC') - Number(a.gas === 'USDC'));
const circleName = (c: Chain) => (c.id === 80002 ? 'Polygon PoS Amoy' : c.name);
const short = (c: Chain) => c.name.replace(/ (Sepolia|Amoy|Fuji|Testnet)$/, '');
/** comisión en USDC, redondeada hacia arriba al centavo */
const cents = (n: bigint) =>
  (Math.ceil(Number(n) / 1e4) / 100).toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd = (n: bigint) => (Number(n) / 1e6).toLocaleString(LOCALE, { maximumFractionDigits: 2 });
const safe = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

export function bridgePanel(
  root: HTMLElement,
  o: {
    onBack(): void;
    onDone(): void;
    /** ya con USDC: comprar STAR por ese monto */ onBuy(usdc: number): void;
    /** conseguirlo aquí mismo, cambiando XLM */ onSwap(): void;
  },
): () => void {
  const bridge = import('../chain/bridge');
  let chain: Chain = NETS[0],
    amount = '5',
    wallets: EvmWallet[] | null = null,
    step: Step | null = null,
    error = '',
    done = '',
    got = 0,
    from = '',
    funds: bigint | null = null,
    pending: Pending | null = null,
    alive = true;
  let used: EvmWallet | null = null;
  // depósito por dirección: mientras está abierto se mira cada pocos segundos si ya llegó
  const deposits = import('../chain/deposit'),
    me = loadWallet()?.id;
  let way: 'link' | 'address' = 'link',
    picked = false,
    watching = 0,
    copied = false,
    asking = false,
    blocked = false;
  // `address` es pública y se recuerda; `box` puede firmar, sale de la huella y se olvida al cerrar la ventana
  let address = '',
    box: Box | null = null,
    seen: bigint | null = null,
    fee: bigint | null = null;
  void bridge.then(
    async b => {
      pending = b.loadPending();
      wallets = await b.evmWallets();
      if (pending) {
        if (alive) draw();
        void finish(pending);
        return;
      }
      const known = me ? (await deposits).knownBox(me) : undefined,
        back = CHAINS.find(c => c.id === known?.chain);
      if (back) {
        chain = back;
        picked = true;
        await toAddress();
      } else if (!wallets.length) await toAddress();
      else if (alive) draw();
    },
    () => {
      error = tr('No se pudo completar. Inténtalo de nuevo');
      draw();
    },
  );
  const go = (s: Step) => {
    step = s;
    if (alive) draw();
  };

  async function finish(t: Pending) {
    const b = await bridge;
    error = '';
    pending = t;
    chain = CHAINS.find(c => c.domain === t.domain) ?? chain;
    try {
      const hash = await b.receive(t, go, () => alive);
      done = `${tr('Llegaron {0} USDC a tu wallet de Stellar.', usd(BigInt(t.amount)))}${hash ? ` <a href="https://stellar.expert/explorer/testnet/tx/${hash}" target="_blank" rel="noopener">${tr('Ver la transacción')}</a>` : ''}`;
      got = Number(t.amount) / 1e6;
      pending = null;
      o.onDone();
    } catch (e) {
      error = b.why(e, chain);
    }
    step = null;
    if (alive) draw();
  }
  /** muestra la dirección de depósito y espera a que llegue el USDC a la red elegida */
  async function toAddress() {
    const d = await deposits;
    if (!me) return;
    // sin una red elegida se propone la más directa: su moneda es el propio USDC
    if (!picked) chain = CHAINS.find(d.usdcGas) ?? chain;
    way = 'address';
    seen = null;
    fee = null;
    copied = false;
    error = '';
    blocked = !d.canBox(chain);
    address = blocked ? '' : (box?.address ?? d.knownBox(me)?.address ?? '');
    // desde que se enseña puede llegar USDC aunque se cierre la ventana: al volver se sigue esperando en esta red
    if (address) d.waitOn(me, address, chain.id);
    if (alive) draw();
    watching++;
    if (!blocked) void watch(watching);
  }
  /** la huella abre la dirección: la primera vez la crea y después permite mover lo que llegó */
  async function open(): Promise<boolean> {
    const d = await deposits,
      w = loadWallet();
    if (!w || asking) return false;
    asking = true;
    error = '';
    draw();
    try {
      box = await d.openBox(w);
      address = box.address;
      d.waitOn(w.id, address, chain.id);
    } catch (e) {
      error = (await bridge).why(e, chain);
    }
    asking = false;
    if (alive) draw();
    return !!box;
  }
  async function watch(turn: number) {
    const d = await deposits,
      here = chain;
    for (let last = 0n; alive && turn === watching; await new Promise(ok => setTimeout(ok, 4000))) {
      const [now, cost] = await Promise.all([
        address ? d.usdcAt(here, address).catch(() => null) : null,
        fee ?? d.feeOn(here).catch(() => null),
      ]);
      if (turn !== watching || !alive) return;
      const news = (now !== null && now !== seen) || cost !== fee;
      seen = now ?? seen;
      fee = cost;
      if (news && !asking) draw();
      // dos lecturas iguales: ya terminó de llegar
      if (now && fee !== null && now > fee && now === last && box) {
        void carry();
        return;
      }
      last = now ?? last;
    }
  }
  /** trae todo lo que hay en la dirección, menos la comisión */
  async function carry() {
    const b = await bridge,
      d = await deposits,
      from = chain;
    if (!me || step || (!box && !(await open())) || !box) return;
    const at = box;
    watching++;
    error = '';
    go('approve');
    let t: Pending;
    try {
      const [have, cost] = await Promise.all([d.usdcAt(from, at.address), d.feeOn(from)]);
      if (have <= cost) {
        step = null;
        void toAddress();
        return;
      }
      t = await b.sendUsdc(at.on(from), from, at.address, have - cost, me, go);
    } catch (e) {
      error = b.why(e, from);
      step = null;
      pending = b.loadPending();
      if (alive) draw();
      return;
    }
    d.waitOn(me, at.address, undefined);
    await finish(t);
  }
  async function link(w: EvmWallet) {
    const asked = chain;
    const b = await bridge;
    error = '';
    try {
      from = await b.connect(w.provider, asked);
      used = w;
      const have = await b.usdcOf(w.provider, asked, from);
      if (asked === chain) funds = have;
    } catch (e) {
      error = b.why(e, chain);
    }
    if (alive) draw();
  }
  async function start() {
    const to = loadWallet()?.id,
      n = units(amount);
    if (!to || !used || step) return;
    if (!n) {
      error = tr('Escribe un monto válido, por ejemplo 5');
      draw();
      return;
    }
    const b = await bridge;
    error = '';
    done = '';
    go('approve');
    let t: Pending;
    try {
      from = await b.connect(used.provider, chain);
      t = await b.sendUsdc(used.provider, chain, from, n, to, go);
    } catch (e) {
      error = b.why(e, chain);
      step = null;
      pending = b.loadPending();
      if (alive) draw();
      return;
    }
    await finish(t);
  }

  function draw() {
    const at = steps('').findIndex(s => s.id === step),
      first = pending ? 2 : 0;
    const near = short(chain),
      list =
        way === 'address'
          ? steps(near).map((s, i) => (i ? s : { ...s, text: tr('Preparamos el envío en {0}', near) }))
          : steps(near);
    const mark = (ok: boolean, text: string) =>
      `<li class="${ok ? 'done' : 'now'}"><i>${ok ? '✓' : ''}</i><span>${text}</span></li>`;
    const cost = fee === null ? '' : tr('La comisión se descuenta de lo que mandes: hasta {0} USDC.', cents(fee));
    const deposit = () =>
      blocked
        ? `<div class="b-lock"><p>${tr('{0} todavía no permite recibir así. Conecta tu wallet, o manda el USDC por otra red.', short(chain))}</p></div>`
        : !address
          ? `<div class="b-lock"><p>${tr('Tu huella crea una dirección solo tuya. No se guarda ninguna llave: con la misma huella vuelve a salir.')} ${tr('Después te decimos dónde pedir USDC de prueba gratis.')}</p><button class="u-cta" id="b-open" ${asking ? 'disabled' : ''}>${asking ? tr('Esperando tu huella…') : tr('Crear mi dirección')}</button></div>`
          : `<div class="b-box"><div class="b-qr">${qrSvg(address, tr('Código QR de tu dirección de depósito'))}</div><div>
          <p class="b-warn">${tr('Manda solo USDC, y solo por la red {0}.', `<b>${chain.name}</b>`)}</p>
          <label for="b-addr">${tr('Tu dirección de depósito')}</label><div class="b-copy"><input id="b-addr" readonly value="${address}"><button class="u-btn" id="b-copy">${copied ? tr('Copiada') : tr('Copiar')}</button></div>
          ${seen ? '' : `<div class="b-faucet"><b>${tr('¿No tienes USDC de prueba?')}</b><p>${tr('Circle regala 20. Elige {0}, pega tu dirección y pulsa «Send 20 USDC».', `<b>${circleName(chain)}</b>`)}</p><a class="u-btn" id="b-free" href="${FAUCET}" target="_blank" rel="noopener">${tr('Copiar mi dirección y abrir Circle')} ↗</a></div>`}
          <ul class="b-wait" role="status">${mark(!!seen && fee !== null && seen > fee, !seen ? tr('Esperando tu USDC…') : fee !== null && seen <= fee ? tr('Llegaron {0} USDC, pero no alcanzan para la comisión. Manda un poco más.', usd(seen)) : tr('Llegaron {0} USDC', usd(seen)))}</ul>
          ${seen && fee !== null && seen > fee && !box ? `<button class="u-cta" id="b-carry" ${asking ? 'disabled' : ''}>${asking ? tr('Esperando tu huella…') : tr('Traerlo a Stellar con mi huella')}</button>` : ''}
          <p class="b-from">${cost} ${tr('No necesitas otra moneda.')}</p></div></div>`;
    const form = () => `<ol class="b-ask">
        <li><h4 id="b-l1">${tr('¿En qué red está tu USDC?')}</h4><div class="b-nets" role="group" aria-labelledby="b-l1">${NETS.map(c => `<button data-net="${c.id}" class="${c === chain ? 'on' : ''}" aria-pressed="${c === chain}">${short(c)}${c.gas === 'USDC' ? `<small>${tr('la más fácil')}</small>` : ''}</button>`).join('')}</div></li>
        <li><h4 id="b-l2">${tr('¿Cómo lo quieres mandar?')}</h4><div class="b-way" role="group" aria-labelledby="b-l2">${(
          [
            ['link', tr('Conectar mi wallet'), tr('MetaMask, Rabby u otra')],
            ['address', tr('Mandarlo a una dirección'), tr('Sin conectar nada')],
          ] as const
        )
          .map(
            ([id, t, sub]) =>
              `<button data-way="${id}" class="${id === way ? 'on' : ''}" aria-pressed="${id === way}"><b>${t}</b><span>${sub}</span></button>`,
          )
          .join('')}</div>${way === 'address' ? deposit() : ''}</li>
        ${
          way === 'address'
            ? ''
            : `<li><h4>${tr('¿No tienes USDC de prueba?')}</h4><div class="b-faucet"><p>${tr('Circle regala 20. Elige {0}, pega la dirección de tu wallet y pulsa «Send 20 USDC».', `<b>${circleName(chain)}</b>`)}</p><a class="u-btn" href="${FAUCET}" target="_blank" rel="noopener">${tr('Pedir 20 USDC a Circle')} ↗</a>${GAS_FAUCETS[chain.id] ? ` <a class="u-btn" href="${GAS_FAUCETS[chain.id]}" target="_blank" rel="noopener">${tr('Pedir {0} para la comisión', chain.gas)} ↗</a>` : ''}</div></li>
        <li><h4><label for="b-amount">${tr('¿Cuánto quieres traer?')}</label></h4><div class="b-much"><input id="b-amount" inputmode="decimal" autocomplete="off" value="${safe(amount)}"><span>USDC</span>${[5, 10, 25].map(n => `<button class="u-btn" data-n="${n}">${n}</button>`).join('')}</div></li>
        <li><h4>${tr('Conecta la wallet donde lo tienes')}</h4>${
          used
            ? `<p class="b-from"><b>${safe(used.name)}</b> ${safe(from.slice(0, 6))}…${safe(from.slice(-4))}${funds !== null ? ` · ${tr('Tienes {0}', `${usd(funds)} USDC`)}` : ''}</p>`
            : wallets?.length
              ? `<div class="b-wallets">${wallets.map((x, i) => `<button class="u-btn" data-w="${i}">${x.icon ? `<img src="${safe(x.icon)}" width="22" height="22" alt="">` : ''}${tr('Conectar {0}', safe(x.name))}</button>`).join('')}</div>`
              : wallets
                ? `<p class="b-from">${tr('No encontramos ninguna en este navegador. Instala MetaMask o Rabby; en el teléfono, abre el juego dentro del navegador de tu wallet.')}</p><button class="u-btn" id="b-look">${tr('Ya la instalé, buscar otra vez')}</button>`
                : `<p class="b-from">${tr('Buscando tu wallet…')}</p>`
        }</li>`
        }</ol>`;
    root.innerHTML = `<h2>${tr('Agregar USDC')}</h2>
      ${
        done
          ? `<p class="d-ok" role="status">${done}</p><button class="u-cta w-main" id="b-buy">${tr('Comprar STAR con este USDC')}</button>`
          : step || pending
            ? `<p class="u-lead">${way === 'link' && (step === 'approve' || step === 'burn') ? tr('Tu wallet te pide confirmar. Después, todo avanza solo.') : tr('Ya puedes soltar el control: esto avanza solo. Si cierras, se termina al volver.')}</p><ol class="w-steps b-steps">${list
                .map((s, i) => {
                  const past = i < at || (at < 0 && i < first),
                    cur = i === at;
                  return `<li class="${past ? 'done' : cur ? 'now' : ''}"><i>${past ? '✓' : i + 1}</i><div><strong>${s.text}</strong>${cur && s.id === 'attest' ? `<span>${tr('Tarda de segundos a unos minutos, según la red.')}</span>` : cur && way === 'link' && (s.id === 'approve' || s.id === 'burn') ? `<span>${tr('Confírmalo en la ventana de tu wallet.')}</span>` : ''}</div>${cur ? '<em class="b-spin"></em>' : ''}</li>`;
                })
                .join('')}</ol>`
            : `<div class="b-easy"><div><b>${tr('Lo más fácil: cambia tus XLM de prueba')}</b><span>${tr('Sin instalar nada. Tarda unos segundos.')}</span></div><button class="u-cta" id="b-swap">${tr('Cambiar XLM por USDC')}</button></div>
          <h3 class="b-or">${tr('O tráelo desde otra red')}</h3>${form()}`
      }
      ${error ? `<p class="w-error" role="alert">${error}</p>` : ''}
      <div class="u-foot">${step || done ? '' : pending ? `<button class="u-cta" id="b-retry">${tr('Terminar la transferencia')}</button>` : way === 'address' ? (error && address ? `<button class="u-cta" id="b-again">${tr('Reintentar')}</button>` : '') : used ? `<button class="u-cta" id="b-go">${tr('Traer {0} USDC a Stellar', safe(amount))}</button>` : ''}<button class="u-btn" id="b-back">${tr('Volver a mi wallet')}</button></div>
      ${step || done ? '' : `<details class="c-how"><summary>${tr('¿Qué necesito y cómo funciona?')}</summary><p>${tr('Son redes de prueba, sin dinero real.')} ${way === 'address' || !GAS_FAUCETS[chain.id] ? '' : tr('Necesitas también un poco de {0} de prueba en {1} para pagar la comisión.', chain.gas, chain.name)}</p>${way === 'address' ? `<p>${tr('La dirección sale de tu passkey, así que puedes abrirla en cualquier dispositivo que la tenga. Lo que llegue solo va a tu wallet de Stellar.')}</p>` : ''}<p>${tr('Lo mueve CCTP, el protocolo de Circle: el USDC se destruye en una red y se crea en la otra, sin que nadie lo guarde en medio. No admite USDT.')}</p></details>`}`;
    const on = (id: string, ev: string, f: (e: Event) => void) => root.querySelector(id)?.addEventListener(ev, f);
    root.querySelectorAll<HTMLElement>('[data-net]').forEach(b =>
      b.addEventListener('click', () => {
        chain = CHAINS.find(c => c.id === Number(b.dataset.net))!;
        funds = null;
        error = '';
        picked = true;
        if (way === 'address') {
          void toAddress();
          return;
        }
        draw();
        if (used) void link(used);
      }),
    );
    root.querySelectorAll<HTMLElement>('[data-way]').forEach(b =>
      b.addEventListener('click', () => {
        if (b.dataset.way === way) return;
        if (b.dataset.way === 'address') {
          void toAddress();
          return;
        }
        watching++;
        way = 'link';
        error = '';
        if (me && address) void deposits.then(d => d.waitOn(me, address, undefined));
        draw();
      }),
    );
    root.querySelectorAll<HTMLElement>('[data-n]').forEach(b =>
      b.addEventListener('click', () => {
        amount = b.dataset.n!;
        draw();
      }),
    );
    on('#b-swap', 'click', () => o.onSwap());
    on('#b-look', 'click', () => {
      wallets = null;
      draw();
      void bridge
        .then(b => b.evmWallets())
        .then(l => {
          wallets = l;
          if (alive) draw();
        });
    });
    on('#b-amount', 'input', e => {
      amount = (e.target as HTMLInputElement).value;
      const go = root.querySelector('#b-go');
      if (go) go.textContent = tr('Traer {0} USDC a Stellar', amount);
    });
    on('#b-again', 'click', () => void toAddress());
    on('#b-open', 'click', () => void open());
    on('#b-carry', 'click', () => void carry());
    on('#b-addr', 'focus', e => (e.target as HTMLInputElement).select());
    on('#b-free', 'click', () => {
      void navigator.clipboard.writeText(address).then(
        () => {
          copied = true;
          draw();
        },
        () => {
          /* la dirección sigue a la vista para copiarla a mano */
        },
      );
    });
    on('#b-copy', 'click', () => {
      void navigator.clipboard.writeText(address).then(
        () => {
          copied = true;
          draw();
        },
        () => root.querySelector<HTMLInputElement>('#b-addr')?.select(),
      );
    });
    on('#b-go', 'click', () => void start());
    on('#b-retry', 'click', () => {
      if (pending) void finish(pending);
    });
    on('#b-buy', 'click', () => o.onBuy(got));
    on('#b-back', 'click', () => o.onBack());
    root
      .querySelectorAll<HTMLElement>('[data-w]')
      .forEach(b => b.addEventListener('click', () => void link(wallets![Number(b.dataset.w)])));
  }
  draw();
  return () => {
    alive = false;
  };
}

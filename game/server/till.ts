// La caja: cobra con x402 (HTTP 402) sin tener ninguna llave. El agente firma un permiso por la cantidad exacta y hacia esta
// cuenta; el intermediario público (facilitator) lo comprueba y lo liquida en Stellar. Cada permiso vale una sola vez: la red
// guarda su número y rechaza el segundo.
import {
  HTTPFacilitatorClient,
  x402HTTPResourceServer,
  x402ResourceServer,
  type HTTPRequestContext,
  type HTTPResponseInstructions,
} from '@x402/core/server';
import { ExactStellarScheme } from '@x402/stellar/exact/server';
import { USDC, XLM } from './chain.js';
import { once } from './guard.js';
import { Refusal } from './rules.js';

export const NETWORK = 'stellar:testnet';
export const FACILITATOR = 'https://x402.org/facilitator';
/** solo recibe. Su llave no está en el servidor ni en el repositorio */
export const PAY_TO = 'GA5QL4EVEXBN3ZFKLY7RDK5GVYAQN32WAL76636ZGO35CG3H3PMQDDZX';
/** en unidades mínimas (7 decimales): 0.01 USDC o 0.05 XLM */
export const PRICES = [
  { coin: 'USDC', asset: USDC, amount: '100000', shown: '0.01' },
  { coin: 'XLM', asset: XLM, amount: '500000', shown: '0.05' },
] as const;

export type Ticket =
  | { paid: false; response: HTTPResponseInstructions }
  | {
      paid: true;
      /** cobra. Hasta que no devuelve las cabeceras del recibo, el agente no recibe nada */
      settle: () => Promise<
        { ok: true; headers: Record<string, string> } | { ok: false; response: HTTPResponseInstructions }
      >;
    };
export interface Till {
  check(request: Request, path: string, description: string, url: string): Promise<Ticket>;
}

const down = () =>
  new Refusal(
    503,
    'payments_unavailable',
    'The payment service is not answering. You were not charged; try again soon',
  );

/** ¿el pago falló porque no se pudo preguntar? Un corte no es un «no»: el agente no debe volver a pagar por él */
export const cutOff = (reason: unknown) =>
  typeof reason === 'string' && /fetch failed|time[d-]? ?out|abort|socket|econn|facilitator|\b50\d\b/i.test(reason);
const unclear = () =>
  new Refusal(502, 'payment_unclear', 'The payment could not be confirmed. Check your account before you pay again');

export function x402Till(): Till {
  // el mismo pago mandado dos veces a la vez se liquida una sola, pero el intermediario contesta «cobrado» a las dos. Se mira la
  // transacción y no lo que mandó el agente, que se puede retocar sin romper la firma
  const first = once();
  let ready: Promise<x402ResourceServer> | null = null;
  const start = () =>
    (ready ??= (async () => {
      const s = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITATOR, timeoutMs: 15_000 })).register(
        NETWORK,
        new ExactStellarScheme(),
      );
      await s.initialize();
      return s;
    })().catch(() => {
      ready = null; // la próxima petición lo vuelve a intentar
      throw down();
    }));
  return {
    async check(request, path, description, url) {
      const server = new x402HTTPResourceServer(await start(), {
        accepts: PRICES.map(p => ({
          scheme: 'exact',
          network: NETWORK,
          payTo: PAY_TO,
          price: { asset: p.asset, amount: p.amount },
          maxTimeoutSeconds: 60,
        })),
        resource: url,
        description,
        mimeType: 'application/json',
        unpaidResponseBody: () => ({
          contentType: 'application/json',
          body: {
            error: {
              code: 'payment_required',
              message: `Pay ${PRICES.map(p => `${p.shown} ${p.coin}`).join(' or ')} on Stellar testnet with any x402 v2 client`,
            },
          },
        }),
      });
      const context: HTTPRequestContext = {
        path,
        method: request.method,
        paymentHeader: request.headers.get('payment-signature') ?? undefined,
        adapter: {
          getHeader: n => request.headers.get(n) ?? undefined,
          getMethod: () => request.method,
          getPath: () => path,
          getUrl: () => url,
          getAcceptHeader: () => 'application/json', // aquí no hay página de pago para personas
          getUserAgent: () => '',
        },
      };
      const r = await server.processHTTPRequest(context).catch(() => {
        throw down();
      });
      if (r.type === 'payment-error' && cutOff((r.response.body as { error?: unknown } | undefined)?.error))
        throw down();
      if (r.type === 'payment-error') return { paid: false, response: r.response };
      // sin cobro no hay respuesta: una ruta mal configurada se cierra, no se regala
      if (r.type !== 'payment-verified') throw down();
      return {
        paid: true,
        async settle() {
          const done = await server
            .processSettlement(r.paymentPayload, r.paymentRequirements, r.declaredExtensions, { request: context })
            .catch(() => {
              throw unclear();
            });
          if (!done.success && (cutOff(done.errorReason) || cutOff(done.errorMessage))) throw unclear();
          if (!done.success) return { ok: false, response: done.response };
          if (done.network !== NETWORK || !done.transaction || !first(done.transaction))
            throw new Refusal(402, 'payment_used', 'This payment was already used. Sign a new one');
          return { ok: true, headers: done.headers };
        },
      };
    },
  };
}

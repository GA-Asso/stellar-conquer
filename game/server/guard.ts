// Protección de la puerta: cuántas peticiones acepta de cada quién, cuánto lee y cuánto espera.
import { bad, MAX_BODY, Refusal } from './rules.js';

/**
 * Cubo de fichas por visitante. Vive en la memoria de cada copia del servidor: frena a quien insiste, no a un ataque repartido;
 * eso le toca al cortafuegos de Vercel. No crece sin fin aunque lleguen millones de direcciones.
 */
export function limiter(perMinute: number, max = 5_000, now: () => number = Date.now) {
  const seen = new Map<string, { left: number; at: number }>();
  return (who: string): number => {
    const t = now(),
      old = seen.get(who),
      left = old ? Math.min(perMinute, old.left + ((t - old.at) * perMinute) / 60_000) : perMinute;
    seen.delete(who); // al volver a entrar queda el último: el más viejo es siempre el primero
    if (seen.size >= max) seen.delete(seen.keys().next().value!);
    const ok = left >= 1;
    seen.set(who, { left: ok ? left - 1 : left, at: t });
    return ok ? 0 : Math.ceil(((1 - left) * 60) / perMinute);
  };
}

/** la dirección que ve Vercel: la escribe él, y no vale la que mande el visitante */
export const visitor = (r: Request) =>
  r.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim().slice(0, 64) || 'local';

/** lee un JSON sin pasarse de tamaño, aunque la petición mienta en `content-length` */
export async function body(r: Request): Promise<unknown> {
  if (!/^application\/json\b/i.test(r.headers.get('content-type') ?? ''))
    throw new Refusal(415, 'bad_type', 'Send content-type: application/json');
  const parts: Uint8Array[] = [];
  let size = 0;
  if (r.body)
    for (const reader = r.body.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BODY) {
        await reader.cancel();
        throw new Refusal(413, 'too_large', `The body can have up to ${MAX_BODY} bytes`);
      }
      parts.push(value);
    }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(all));
  } catch {
    throw bad('bad_json', 'The body is not valid JSON');
  }
}

export async function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, no) => {
        timer = setTimeout(
          () => no(new Refusal(504, 'timeout', 'Stellar testnet took too long. You were not charged')),
          ms,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** una lectura que se comparte unos segundos: mil visitantes son una sola consulta a la red. Los fallos no se guardan */
export function fresh<T>(ms: number, load: (key: string) => Promise<T>, max = 200) {
  const kept = new Map<string, { at: number; value: Promise<T> }>();
  return (key: string): Promise<T> => {
    const old = kept.get(key);
    if (old && Date.now() - old.at < ms) return old.value;
    kept.delete(key);
    if (kept.size >= max) kept.delete(kept.keys().next().value!);
    const value = load(key);
    kept.set(key, { at: Date.now(), value });
    value.catch(() => kept.get(key)?.value === value && kept.delete(key));
    return value;
  };
}

/** cierto solo la primera vez que ve algo; recuerda los últimos `max` */
export function once(max = 10_000) {
  const seen = new Set<string>();
  return (id: string): boolean => {
    if (seen.has(id)) return false;
    if (seen.size >= max) seen.delete(seen.values().next().value!);
    seen.add(id);
    return true;
  };
}

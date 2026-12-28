// Versión nueva con la pestaña abierta: al publicar, los archivos de la versión anterior desaparecen del servidor y
// una pestaña vieja ya no puede bajar las partes que carga bajo demanda. Aquí se detecta y se recarga la página.
const script = (doc: Document) =>
  doc.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') ?? null;

/** si el servidor ya sirve otra versión; sin conexión o sin saberlo, false: recargar no ayudaría */
export async function isStale(mine = script(document), get: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await get('/', { cache: 'no-store' });
    if (!r.ok || !mine) return false;
    const now = /<script[^>]*type="module"[^>]*\ssrc="([^"]+)"/.exec(await r.text())?.[1];
    return !!now && now !== mine;
  } catch {
    return false;
  }
}

/** lo que hace el juego antes de recargar (guardar y avisar); devuelve false si ahora no se puede */
let prepare: () => boolean = () => true;
export function beforeRefresh(fn: () => boolean) {
  prepare = fn;
}

let checking = false;
export function watchVersion(reload = () => location.reload()) {
  addEventListener('vite:preloadError', async () => {
    if (checking) return;
    checking = true;
    if ((await isStale()) && prepare()) reload();
    else checking = false;
  });
}

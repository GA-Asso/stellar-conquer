// La película de la portada: siete tramos de video partidos en cuadros que el scroll recorre hacia adelante y hacia
// atrás. Se usan cuadros y no `video.currentTime` porque Safari salta al buscar en un video. En memoria solo viven
// decodificados los cuadros cercanos al actual; el resto espera comprimido.
import index from './frames/frames.json';

const URLS = import.meta.glob<string>('./frames/*.{bin,webp}', { query: '?url', import: 'default', eager: true });
type SetId = keyof typeof index;
const AHEAD = 9,
  BEHIND = 5,
  DECODERS = 3;
/** tan cerca del final de un tramo (en tramos) empieza a verse su imagen original, mucho más nítida que el video */
const SHARPEN = 0.06;

export class Film {
  readonly acts: number;
  private readonly per: number;
  private readonly total: number;
  private readonly packed: (Blob | undefined)[];
  private readonly stills: (Blob | undefined)[] = [];
  private readonly sharp = new Map<number, ImageBitmap | null>();
  private readonly ready = new Map<number, ImageBitmap>();
  private readonly busy = new Set<number>();
  private readonly ctx: CanvasRenderingContext2D;
  private readonly abort = new AbortController();
  private pos = 0;
  private dir = 1;
  private queue: number[];

  constructor(
    private canvas: HTMLCanvasElement,
    private set: SetId,
    private changed: () => void,
  ) {
    this.acts = index[set].length;
    this.per = index[set][0].length;
    this.total = this.acts * this.per;
    this.packed = new Array(this.total);
    this.queue = Array.from({ length: this.acts }, (_, k) => k);
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    void this.download();
    void this.download();
  }

  /** baja los tramos de uno en uno, empezando por el que se está viendo */
  private async download() {
    while (this.queue.length && !this.abort.signal.aborted) {
      const now = Math.min(this.acts - 1, Math.floor(this.pos));
      const next = this.queue.find(a => a >= now) ?? this.queue[this.queue.length - 1];
      this.queue.splice(this.queue.indexOf(next), 1);
      try {
        await Promise.all([this.act(next), this.still(next)]);
      } catch (e) {
        if (!this.abort.signal.aborted) console.warn('Tramo sin cargar:', next, e);
      }
    }
  }

  private async still(a: number) {
    const res = await fetch(URLS[`./frames/${this.set}${a + 1}.webp`], { signal: this.abort.signal });
    if (!res.ok) throw new Error(String(res.status));
    this.stills[a] = await res.blob();
    this.changed();
  }

  /** decodifica la imagen en la que termina el tramo `a` y suelta las demás */
  private sharpen(a: number) {
    for (const [k, img] of this.sharp)
      if (Math.abs(k - a) > 1) {
        img?.close();
        this.sharp.delete(k);
      }
    const blob = this.stills[a];
    if (!blob || this.sharp.has(a)) return;
    this.sharp.set(a, null);
    void createImageBitmap(blob).then(
      img => {
        if (this.abort.signal.aborted || !this.sharp.has(a)) {
          img.close();
          return;
        }
        this.sharp.set(a, img);
        this.changed();
      },
      () => {
        this.stills[a] = undefined;
      },
    );
  }

  private async act(a: number) {
    const res = await fetch(URLS[`./frames/${this.set}${a + 1}.bin`], { signal: this.abort.signal });
    if (!res.ok || !res.body) throw new Error(String(res.status));
    const sizes = index[this.set][a],
      bytes = new Uint8Array(sizes.reduce((s, n) => s + n, 0));
    const reader = res.body.getReader();
    let got = 0,
      n = 0,
      start = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes.set(value, got);
      got += value.length;
      // cada cuadro se puede usar en cuanto llega completo
      while (n < sizes.length && got >= start + sizes[n]) {
        this.packed[a * this.per + n] = new Blob([bytes.slice(start, start + sizes[n])], { type: 'image/webp' });
        start += sizes[n++];
      }
      this.decode();
    }
  }

  private wanted(): number[] {
    const at = this.frame(this.pos),
      out = [Math.floor(at), Math.floor(at) + 1];
    for (let d = 1; d <= AHEAD; d++) {
      out.push(Math.round(at) + d * this.dir);
      if (d <= BEHIND) out.push(Math.round(at) - d * this.dir);
    }
    return [...new Set(out)].filter(k => k >= 0 && k < this.total);
  }

  private decode() {
    if (this.abort.signal.aborted) return;
    for (const k of this.wanted()) {
      if (this.busy.size >= DECODERS) return;
      const blob = this.packed[k];
      if (!blob || this.ready.has(k) || this.busy.has(k)) continue;
      this.busy.add(k);
      void createImageBitmap(blob)
        .then(
          img => {
            if (this.abort.signal.aborted) {
              img.close();
              return;
            }
            this.ready.set(k, img);
            // solo avisa si este cuadro mejora lo que se ve
            if (Math.abs(k - this.frame(this.pos)) < 3 || this.ready.size === 1) this.changed();
          },
          () => {
            this.packed[k] = undefined;
          },
        )
        .finally(() => {
          this.busy.delete(k);
          this.trim();
          this.decode();
        });
    }
  }

  /** suelta los cuadros lejanos: decodificados ocupan 8 MB cada uno */
  private trim() {
    if (this.ready.size < 24) return;
    const at = this.frame(this.pos);
    for (const [k] of [...this.ready]
      .sort((a, b) => Math.abs(b[0] - at) - Math.abs(a[0] - at))
      .slice(0, this.ready.size - 19)) {
      this.ready.get(k)!.close();
      this.ready.delete(k);
    }
  }

  /** posición en cuadros: cada tramo termina en el mismo punto en que empieza el siguiente */
  private frame(pos: number) {
    const a = Math.min(this.acts - 1, Math.floor(pos));
    return a * this.per + (pos - a) * (this.per - 1);
  }

  private nearest(k: number): ImageBitmap | null {
    let best: ImageBitmap | null = null,
      far = Infinity;
    for (const [n, img] of this.ready)
      if (Math.abs(n - k) < far) {
        far = Math.abs(n - k);
        best = img;
      }
    return best;
  }

  /** pinta la posición `pos` (tramo.avance) cubriendo el lienzo */
  draw(pos: number) {
    if (pos !== this.pos) this.dir = pos > this.pos ? 1 : -1;
    this.pos = pos;
    this.decode();
    const at = this.frame(pos),
      k = Math.floor(at),
      base = this.ready.get(k) ?? this.nearest(k);
    if (!base) return;
    this.paint(base, 1);
    // mezcla con el cuadro siguiente: el movimiento lento no se ve a saltos
    const next = this.ready.get(k + 1);
    if (next && base === this.ready.get(k) && at - k > 0.03 && (k + 1) % this.per) this.paint(next, at - k);
    // el final de un tramo y el principio del siguiente son la misma imagen
    const end = Math.max(1, Math.round(pos)),
      near = 1 - Math.abs(pos - end) / SHARPEN;
    if (Math.abs(pos - end) < 0.4) this.sharpen(end - 1);
    const still = this.sharp.get(end - 1);
    if (still && near > 0) this.paint(still, Math.min(1, near * 1.2));
    this.canvas.dataset.on = '1';
  }

  private paint(img: ImageBitmap, alpha: number) {
    const { width: W, height: H } = this.canvas,
      s = Math.max(W / img.width, H / img.height),
      w = img.width * s,
      h = img.height * s;
    this.ctx.imageSmoothingQuality = 'high';
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(img, (W - w) / 2, (H - h) * 0.4, w, h);
  }

  destroy() {
    this.abort.abort();
    for (const img of this.ready.values()) img.close();
    this.ready.clear();
    for (const img of this.sharp.values()) img?.close();
    this.sharp.clear();
  }
}

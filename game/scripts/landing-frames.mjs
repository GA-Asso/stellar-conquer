// Convierte los videos de la portada en cuadros para el scroll.
//
//   node scripts/landing-frames.mjs <carpeta con 1.mp4 … 7.mp4> <carpeta con 1.png … 7.png>
//
// Cada tramo sale en dos paquetes: `d` (horizontal) y `m` (vertical, para celular). Un paquete es la suma de sus
// WebP uno tras otro; `frames.json` guarda cuánto mide cada uno. Así el navegador pide un archivo por tramo y no
// cientos, y puede pintar los primeros cuadros antes de que termine la descarga. Las imágenes son el último cuadro
// de cada tramo en su resolución original: la portada las muestra cuando la cámara se detiene. Necesita ffmpeg y cwebp.
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const [, , from, stills] = process.argv;
if (!from || !stills) {
  console.error('Uso: node scripts/landing-frames.mjs <carpeta de videos> <carpeta de imágenes>');
  process.exit(1);
}
const out = new URL('../src/landing/frames/', import.meta.url).pathname;

// en vertical se recorta una franja 3:4; el centro viaja de un punto a otro del ancho durante el tramo
const FOCUS = [
  [0.5, 0.5],
  [0.5, 0.56],
  [0.56, 0.62],
  [0.62, 0.5],
  [0.5, 0.5],
  [0.5, 0.5],
  [0.5, 0.5],
];
const SETS = {
  d: { count: 44, quality: 76, still: 84, crop: () => 'null', cut: () => 'scale=2560:-2:flags=lanczos' },
  m: {
    count: 26,
    quality: 72,
    still: 82,
    crop: ([a, b], s) => `crop=810:1080:clip((${a}+${b - a}*t/${s})*iw-405\\,0\\,iw-810):0`,
    cut: b => `crop=1152:1536:clip(${b}*iw-576\\,0\\,iw-1152):0`,
  },
};

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const index = {};
for (const [set, o] of Object.entries(SETS)) {
  index[set] = await Promise.all(
    FOCUS.map(async (focus, k) => {
      const video = join(from, `${k + 1}.mp4`),
        tmp = mkdtempSync(join(tmpdir(), 'cuadros-'));
      const { stdout } = await run('ffprobe', [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=duration',
        '-of',
        'csv=p=0',
        video,
      ]);
      const seconds = Number(stdout);
      // reparte los cuadros de punta a punta: el último es el que empalma con el tramo siguiente
      await run('ffmpeg', [
        '-v',
        'error',
        '-threads',
        '2',
        '-i',
        video,
        '-vf',
        `${o.crop(focus, seconds)},cas=0.35,fps=${o.count / seconds}`,
        '-frames:v',
        String(o.count),
        join(tmp, '%03d.png'),
      ]);
      const names = readdirSync(tmp).sort();
      if (names.length !== o.count)
        throw new Error(`Tramo ${k + 1}: salieron ${names.length} cuadros y se esperaban ${o.count}`);
      const parts = [];
      for (const n of names) {
        const webp = join(tmp, `${n}.webp`);
        await run('cwebp', ['-quiet', '-m', '6', '-sharp_yuv', '-q', String(o.quality), join(tmp, n), '-o', webp]);
        parts.push(readFileSync(webp));
      }
      writeFileSync(join(out, `${set}${k + 1}.bin`), Buffer.concat(parts));
      rmSync(tmp, { recursive: true });
      const cut = join(tmpdir(), `imagen-${set}${k + 1}.png`);
      await run('ffmpeg', [
        '-v',
        'error',
        '-y',
        '-i',
        join(stills, `${k + 1}.png`),
        '-vf',
        o.cut(focus[1]),
        '-frames:v',
        '1',
        cut,
      ]);
      await run('cwebp', [
        '-quiet',
        '-m',
        '6',
        '-sharp_yuv',
        '-q',
        String(o.still),
        cut,
        '-o',
        join(out, `${set}${k + 1}.webp`),
      ]);
      rmSync(cut);
      return parts.map(p => p.length);
    }),
  );
}
writeFileSync(join(out, 'frames.json'), JSON.stringify(index));
for (const f of readdirSync(out)) console.log(f, `${Math.round(statSync(join(out, f)).size / 1024)} KB`);

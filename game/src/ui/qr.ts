// Código QR para una dirección (hasta 53 letras): versión 3, corrección L, un solo bloque. Es todo lo que el juego
// necesita y evita sumar una librería.
const SIZE = 29,
  DATA = 55,
  ECC = 15;

const EXP = new Uint8Array(255),
  LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = (x * 2) ^ (x > 127 ? 0x11d : 0);
}
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

/** resto de Reed-Solomon */
function parity(data: number[]): number[] {
  let gen = [1];
  for (let i = 0; i < ECC; i++) {
    const next = new Array<number>(gen.length + 1).fill(0);
    gen.forEach((g, j) => {
      next[j] ^= g;
      next[j + 1] ^= mul(g, EXP[i]);
    });
    gen = next;
  }
  const out = [...data, ...new Array<number>(ECC).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const k = out[i];
    if (k)
      gen.forEach((g, j) => {
        out[i + j] ^= mul(g, k);
      });
  }
  return out.slice(data.length);
}

/** cuadrícula del código: `true` es oscuro */
export function qr(text: string): boolean[][] {
  const raw = [...new TextEncoder().encode(text)];
  if (raw.length > DATA - 2) throw new Error('texto demasiado largo para el código QR');
  const bits = [
    0,
    1,
    0,
    0,
    ...[raw.length, ...raw].flatMap(b => Array.from({ length: 8 }, (_, i) => (b >> (7 - i)) & 1)),
    0,
    0,
    0,
    0,
  ];
  const data = Array.from({ length: bits.length / 8 }, (_, i) =>
    bits.slice(i * 8, i * 8 + 8).reduce((s, b) => s * 2 + b, 0),
  );
  for (let i = 0; data.length < DATA; i++) data.push(i % 2 ? 0x11 : 0xec);
  const stream = [...data, ...parity(data)].flatMap(b => Array.from({ length: 8 }, (_, i) => (b >> (7 - i)) & 1));

  const grid = Array.from({ length: SIZE }, () => new Array<boolean | null>(SIZE).fill(null));
  const set = (x: number, y: number, on: boolean) => {
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) grid[y][x] = on;
  };
  // esquinas, alineación y líneas de sincronía
  for (const [cx, cy] of [
    [3, 3],
    [SIZE - 4, 3],
    [3, SIZE - 4],
  ])
    for (let y = -4; y <= 4; y++)
      for (let x = -4; x <= 4; x++) {
        const r = Math.max(Math.abs(x), Math.abs(y));
        set(cx + x, cy + y, r !== 2 && r !== 4);
      }
  for (let y = -2; y <= 2; y++)
    for (let x = -2; x <= 2; x++) set(22 + x, 22 + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  for (let i = 8; i < SIZE - 8; i++) {
    set(i, 6, i % 2 === 0);
    set(6, i, i % 2 === 0);
  }
  // formato: corrección L y máscara 0, dos copias
  const format = 0b111011111000100,
    f = (i: number) => ((format >> i) & 1) === 1;
  for (let i = 0; i < 15; i++) {
    if (i < 6) set(8, i, f(i));
    else if (i < 8) set(8, i + 1, f(i));
    else if (i === 8) set(7, 8, f(i));
    else set(14 - i, 8, f(i));
    if (i < 8) set(SIZE - 1 - i, 8, f(i));
    else set(8, SIZE - 15 + i, f(i));
  }
  set(8, SIZE - 8, true);
  // datos: columnas de dos en dos, subiendo y bajando
  let k = 0;
  for (let right = SIZE - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < SIZE; i++)
      for (const x of [right, right - 1]) {
        const y = up ? SIZE - 1 - i : i;
        if (grid[y][x] === null) grid[y][x] = ((stream[k++] ?? 0) === 1) !== ((x + y) % 2 === 0);
      }
  }
  return grid as boolean[][];
}

export function qrSvg(text: string, label: string): string {
  const path = qr(text)
    .flatMap((row, y) => row.map((on, x) => (on ? `M${x + 3} ${y + 3}h1v1h-1z` : '')))
    .join('');
  return `<svg viewBox="0 0 ${SIZE + 6} ${SIZE + 6}" role="img" aria-label="${label}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${SIZE + 6}v${SIZE + 6}H0z"/><path fill="#05070f" d="${path}"/></svg>`;
}

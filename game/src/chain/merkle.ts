// Catálogo de planetas del contrato: una raíz de Merkle sobre (defensa, dueño inicial, slug). El navegador guarda
// la lista y manda la prueba del planeta que ataca. Mismo formato que `in_catalog` en contracts/galaxy.
/** slug, defensa (0–2) y dueño inicial (0–2, 3 = libre) */
export type CatalogEntry = [slug: string, level: number, initial: number];

const sha = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource));
const leaf = ([slug, level, initial]: CatalogEntry) =>
  sha(new Uint8Array([0, level, initial, ...new TextEncoder().encode(slug)]));
function less(a: Uint8Array, b: Uint8Array) {
  for (let i = 0; i < 32; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return true;
}
const node = (a: Uint8Array, b: Uint8Array) => sha(new Uint8Array(less(a, b) ? [1, ...a, ...b] : [1, ...b, ...a]));

/** raíz del catálogo y, si se pide un índice, los hermanos que prueban que esa entrada está dentro */
export async function merkle(entries: CatalogEntry[], index = -1): Promise<{ root: Uint8Array; proof: Uint8Array[] }> {
  let row: Uint8Array[] = await Promise.all(entries.map(leaf)),
    i = index;
  const proof: Uint8Array[] = [];
  while (row.length > 1) {
    if (i >= 0 && (i ^ 1) < row.length) proof.push(row[i ^ 1]);
    const next: Promise<Uint8Array>[] = [];
    for (let k = 0; k < row.length; k += 2)
      next.push(k + 1 < row.length ? node(row[k], row[k + 1]) : Promise.resolve(row[k]));
    row = await Promise.all(next);
    i >>= 1;
    if (index < 0) i = -1;
  }
  return { root: row[0], proof };
}
export const hex = (b: Uint8Array) => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');

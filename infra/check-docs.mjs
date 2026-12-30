// Comprueba que la documentación no promete algo que no está: cada enlace a un archivo o sección del repositorio existe,
// y cada prueba de contrato citada por su nombre existe en Rust.   node infra/check-docs.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url)),
  list = (...globs) =>
    execFileSync(
      "git",
      ["ls-files", "--cached", "--others", "--exclude-standard", ...globs],
      { cwd: root, encoding: "utf8" },
    )
      .split("\n")
      .filter((f) => f && existsSync(join(root, f)));
const read = (f) => readFileSync(join(root, f), "utf8");

/** los nombres de sección tal como los escribe GitHub */
const anchors = (text) => {
  const seen = new Map();
  return new Set(
    [...text.replace(/```[\s\S]*?```/g, "").matchAll(/^#{1,6}\s+(.+)$/gm)].map(
      ([, title]) => {
        const slug = title
            .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
            .trim()
            .toLowerCase()
            .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
            .replace(/\s/g, "-"),
          n = seen.get(slug) ?? 0;
        seen.set(slug, n + 1);
        return n ? `${slug}-${n}` : slug;
      },
    ),
  );
};

/** documentos donde todo nombre_con_guiones es una prueba */
const cites = /EVIDENC|THREAT-MODEL|MODELO-DE-AMENAZAS/;
const bad = [];
let links = 0,
  cited = 0;
const docs = list("*.md"),
  tests = new Set(
    list("contracts/*.rs").flatMap((f) =>
      [...read(f).matchAll(/#\[test\]\s*(?:#\[[^\]]*\]\s*)*fn\s+(\w+)/g)].map(
        (m) => m[1],
      ),
    ),
  );
for (const doc of docs) {
  const text = read(doc).replace(/```[\s\S]*?```/g, "");
  const targets = [
    ...text.matchAll(/\]\(([^)\s]+)\)/g),
    ...text.matchAll(/(?:src|href)="([^"]+)"/g),
  ].map((m) => m[1]);
  for (const target of targets) {
    if (/^(https?|mailto):/.test(target)) continue;
    links++;
    const [path, section] = target.split("#"),
      file = path
        ? relative(root, join(root, dirname(doc), decodeURI(path)))
        : doc;
    if (!existsSync(join(root, file)))
      bad.push(`${doc}: ${target} doesn't exist`);
    else if (
      section &&
      file.endsWith(".md") &&
      !anchors(read(file)).has(decodeURI(section))
    )
      bad.push(`${doc}: ${target} points to a missing section`);
  }
  // una prueba citada: nombre_con_guiones entre acentos graves, en una fila que habla de contratos
  for (const line of text
    .split("\n")
    .filter((l) => cites.test(doc) || l.includes("contracts/")))
    for (const [, name] of line.matchAll(/`([a-z]+(?:_[a-z0-9]+){2,})`/g)) {
      cited++;
      if (!tests.has(name)) bad.push(`${doc}: test ${name} doesn't exist`);
    }
}
for (const b of bad) console.log(`✗ ${b}`);
console.log(
  `${docs.length} documents, ${links} local links, ${cited} cited contract tests: ${bad.length ? `${bad.length} wrong` : "all good"}`,
);
process.exitCode = bad.length ? 1 : 0;

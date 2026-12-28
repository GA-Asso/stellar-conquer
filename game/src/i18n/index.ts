// Idioma del juego. El texto en español vive en el código, envuelto en `tr`, y su inglés en en.json con el español como
// clave. Se decide una vez al cargar: cambiarlo recarga la página, porque muchos textos son constantes de módulo.
import en from './en.json';

export type Lang = 'es' | 'en';
const KEY = 'stellar-conquer.lang';
const EN = en as Record<string, string>;

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {
    /* sin almacenamiento */
  }
  // las pruebas y los scripts corren sin navegador y comparan el texto original
  if (typeof document === 'undefined') return 'es';
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}
export const lang: Lang = detect();
export const LOCALE = lang === 'es' ? 'es' : 'en-US';
if (typeof document !== 'undefined') document.documentElement.lang = lang;

/** texto en el idioma activo; {0}, {1}… se cambian por los valores */
export function tr(text: string, ...values: unknown[]): string {
  const s = lang === 'en' ? (EN[text] ?? text) : text;
  return values.length ? s.replace(/\{(\d+)\}/g, (_, i: string) => String(values[Number(i)])) : s;
}
export function setLang(next: Lang) {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* sin almacenamiento */
  }
  location.reload();
}
export const langButton = (cls: string) =>
  `<button class="${cls}" data-lang="${lang === 'es' ? 'en' : 'es'}" lang="${lang === 'es' ? 'en' : 'es'}">${lang === 'es' ? 'English' : 'Español'}</button>`;
export function wireLang(root: ParentNode) {
  root
    .querySelectorAll<HTMLElement>('[data-lang]')
    .forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang as Lang)));
}

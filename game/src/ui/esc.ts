const CODES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** texto que viene de fuera (la red, otros jugadores, un error): se muestra tal cual y nunca como HTML */
export const esc = (s: string) => String(s).replace(/[&<>"']/g, c => CODES[c]);

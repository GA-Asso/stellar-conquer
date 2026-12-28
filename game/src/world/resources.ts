// Los cuatro recursos espaciales y qué planeta da cada uno. Son activos de Stellar testnet emitidos por el contrato
// Mine; pertenecen al juego y no representan materiales reales. El orden es el del contrato.
import { tr } from '../i18n';

export interface Resource {
  code: string;
  name: string;
  color: string;
}
export const RESOURCES: Resource[] = [
  { code: 'LITHIUM', name: tr('Litio'), color: '#ff9ec4' },
  { code: 'HELIUM3', name: tr('Helio-3'), color: '#b79bff' },
  { code: 'TITANIUM', name: tr('Titanio'), color: '#b8c4d9' },
  { code: 'ICE', name: tr('Hielo'), color: '#6fd6ff' },
];
/** lo que se quema para construir: del recurso del planeta y del siguiente. Igual que `cost` en el contrato */
const COST = { robot: [20], satellite: [40, 20] };
export const needs = (craft: keyof typeof COST, kind: number) =>
  COST[craft].map((amount, i) => ({ amount, kind: (kind + i) % RESOURCES.length }));
/** botín de cada conquista, igual que `LOOT` */
export const LOOT = 25;

/** el recurso de un planeta sale de su nombre, igual que `kind_of` en el contrato */
export async function kindOf(slug: string): Promise<number> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(slug)))[0] % RESOURCES.length;
}

/** cristal facetado del color del recurso */
export const gem = (kind: number, size = 22) =>
  `<svg class="r-gem" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="color:${RESOURCES[kind].color}"><path fill="currentColor" d="M12 1 20 8 12 23 4 8z"/><path fill="#fff" opacity=".45" d="M12 1 4 8h5.4z"/><path fill="#000" opacity=".22" d="M20 8h-5.4L12 23z"/><path fill="#fff" opacity=".18" d="M9.4 8h5.2L12 23z"/></svg>`;
export const CRAFT_ICON = {
  robot:
    '<svg width="30" height="30" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M8 13h16l3 7H5z"/><path d="M12 13V8h8v5M16 8V4"/><circle cx="16" cy="3.5" r="1.5"/><circle cx="9" cy="24.5" r="3.5"/><circle cx="16" cy="24.5" r="3.5"/><circle cx="23" cy="24.5" r="3.5"/></svg>',
  satellite:
    '<svg width="30" height="30" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 12h8v8h-8zM1.5 12.5H9v7H1.5zM23 12.5h7.5v7H23zM9 16h3M20 16h3M5.2 12.5v7M26.8 12.5v7M16 20v4M11 28a6 6 0 0 1 10 0z"/></svg>',
};

// Con qué funciona el juego: solo lo que de verdad usa. Los logos son marcas de sus dueños y van tal como los publican,
// sobre blanco; lo que aún no tiene archivo sale con su nombre.
import { tr } from '../i18n';

const LOGOS = import.meta.glob<string>(['../surface/logos/*.webp', './tech/*.svg'], {
  query: '?url',
  import: 'default',
  eager: true,
});
const fileOf = (id: string) => LOGOS[`../surface/logos/${id}.webp`] ?? LOGOS[`./tech/${id}.svg`];

/** nombre, archivo del logo y qué hace en el juego. `wide`: el logo ya trae el nombre escrito */
const TECH: [name: string, id: string, job: string, wide?: true][] = [
  ['Stellar', 'stellar', tr('La red donde vive todo')],
  ['Soroban', 'stellar', tr('Los contratos del juego')],
  ['USDC', 'usdc', tr('Dólares digitales de Circle')],
  ['Circle CCTP', 'circle', tr('Puente de USDC desde otras redes')],
  ['Soroswap', 'soroswap', tr('Cambio de monedas'), true],
  ['Blend', 'blend', tr('Préstamos e intereses')],
  ['Aquarius', 'aquarius', tr('Liquidez y premios'), true],
  ['DeFindex', 'defindex', tr('Bóvedas de ahorro'), true],
  ['Reflector', 'reflector', tr('Precios del mundo real')],
  ['Etherfuse', 'etherfuse', tr('Bonos en la red'), true],
  ['Passkeys', 'webauthn', tr('Entrar con tu huella')],
  ['OpenZeppelin', 'openzeppelin', tr('La wallet por contrato')],
  ['Stellar Raven', 'raven', tr('Los datos del ecosistema')],
  ['Three.js', 'threedotjs', tr('El universo en 3D')],
  ['Rust', 'rust', tr('El código de los contratos')],
  ['TypeScript', 'typescript', tr('El código del juego')],
];

export function techTicker() {
  const items = TECH.map(([name, id, job, wide]) => {
    const file = fileOf(id);
    return `<li>${file ? `<img src="${file}" alt="${wide ? name : ''}" class="${wide ? 'wide' : ''} ${file.includes('.svg') ? 'mark' : ''}" loading="lazy" decoding="async">` : ''}<div>${wide ? '' : `<b>${name}</b>`}<span>${job}</span></div></li>`;
  }).join('');
  // la segunda copia es la que hace continua la cinta
  return `<section class="lp-tech"><h2>${tr('Construido con')}</h2><div class="lp-belt"><ul>${items}</ul><ul aria-hidden="true">${items}</ul></div></section>`;
}

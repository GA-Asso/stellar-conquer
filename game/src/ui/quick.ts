// Guerra total con el dedo: lo que en un ordenador hacen las teclas, el clic derecho y arrastrar, aquí son botones.
import { tr } from '../i18n';
import type { SimState } from '../sim/types';
import type { Input } from './input';

/** pantallas donde la interfaz se pliega; la misma condición está en war-touch.css */
export const COMPACT = matchMedia('(max-width: 900px), (pointer: coarse) and (max-height: 500px)');
/** se juega con el dedo, sea cual sea el tamaño */
export const FINGER = matchMedia('(pointer: coarse)');

const line = (d: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  army: line('M12 3l4 8-4-2-4 2zM5 13l3 6-3-1.500L2 19zM19 13l3 6-3-1.500-3 1.500z'),
  area: line('M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 12h6M12 9v6'),
  home: line('M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 9v6M9 12h6'),
  strike: line('M12 3v4M12 17v4M3 12h4M17 12h4M12 8.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7z'),
  drop: line('M6 6l12 12M18 6 6 18'),
};
type Act = keyof typeof ICON;

export class QuickBar {
  private el = document.createElement('div');
  private at: Record<Act, HTMLButtonElement>;
  constructor(
    host: HTMLElement,
    private input: Input,
  ) {
    this.el.className = 'wb-quick';
    const label: Record<Act, string> = {
      army: tr('Ejército'),
      area: tr('Área'),
      home: tr('Base'),
      strike: tr('Atacar'),
      drop: tr('Soltar'),
    };
    const help: Record<Act, string> = {
      army: tr('Elegir todo tu ejército; otra vez: ir a donde está'),
      area: tr('Arrastra un recuadro para elegir varias unidades'),
      home: tr('Volver a tu Núcleo'),
      strike: tr('El próximo toque avanza atacando lo que encuentre'),
      drop: tr('Soltar la selección'),
    };
    this.el.innerHTML = (['army', 'area', 'home', 'strike', 'drop'] as Act[])
      .map(a => `<button data-act="${a}" aria-label="${help[a]}">${ICON[a]}<span>${label[a]}</span></button>`)
      .join('');
    host.appendChild(this.el);
    this.at = Object.fromEntries([...this.el.querySelectorAll('button')].map(b => [b.dataset.act, b])) as Record<
      Act,
      HTMLButtonElement
    >;
    this.el.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest('button'),
        ui = input.ui;
      if (!b) return;
      switch (b.dataset.act as Act) {
        case 'army':
          input.selectArmy();
          break;
        case 'area':
          ui.touch = ui.touch === 'area' ? null : 'area';
          break;
        case 'home':
          input.goHome();
          break;
        case 'strike':
          ui.touch = ui.touch === 'strike' ? null : 'strike';
          break;
        case 'drop':
          input.drop();
          break;
      }
      b.blur();
    });
  }
  update(_s: SimState) {
    const { ui } = this.input,
      army = this.input.selectedUnits().some(u => u.type !== 'drone');
    if (ui.touch === 'strike' && !army) ui.touch = null;
    this.at.strike.hidden = !army;
    this.at.drop.hidden = !ui.selected.size;
    this.at.area.classList.toggle('on', ui.touch === 'area');
    this.at.strike.classList.toggle('on', ui.touch === 'strike');
  }
}

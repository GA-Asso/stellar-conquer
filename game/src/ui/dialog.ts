// Pregunta con botones. Usa <dialog>: el navegador se ocupa del foco y de la tecla Escape (que equivale a seguir igual).
import './dialog.css';

export interface Choice {
  id: string;
  label: string;
  note?: string;
  kind?: 'main' | 'danger';
}

/** muestra la pregunta y devuelve el botón elegido; null si se cierra sin elegir */
export function ask(host: HTMLElement, title: string, text: string, choices: Choice[]): Promise<string | null> {
  const d = document.createElement('dialog');
  d.className = 'ask';
  d.innerHTML = `<h2></h2><p></p><div></div>`;
  d.querySelector('h2')!.textContent = title;
  d.querySelector('p')!.textContent = text;
  for (const c of choices) {
    const b = document.createElement('button');
    b.className = c.kind ?? '';
    b.dataset.id = c.id;
    b.append(Object.assign(document.createElement('b'), { textContent: c.label }));
    if (c.note) b.append(Object.assign(document.createElement('span'), { textContent: c.note }));
    b.addEventListener('click', () => d.close(c.id));
    d.querySelector('div')!.append(b);
  }
  // mientras se decide, el teclado no llega al juego
  for (const type of ['keydown', 'keyup'] as const) d.addEventListener(type, e => e.stopPropagation());
  host.append(d);
  d.showModal();
  return new Promise(ok =>
    d.addEventListener('close', () => {
      d.remove();
      ok(d.returnValue || null);
    }),
  );
}

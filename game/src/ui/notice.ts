// Avisos del juego. Si el texto termina en una ganancia («Visitaste X: +0,2 XLM») la cifra va primero y en grande.
const ICON = {
  good: '<path d="M4 12.5l5 5L20 6.5"/>',
  bad: '<path d="M12 4v10M12 18.5v.5"/>',
  info: '<path d="M12 3l2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6z"/>',
};
const GAIN = /^(.*?): \+([\d.,]+) ([A-Z]{3,5})$/;
const MAX = 3,
  LIFE = 4200;

export function notice(
  host: HTMLElement,
  text: string,
  kind: 'good' | 'bad' | 'info' = 'info',
  colors: Record<string, string> = {},
) {
  for (const n of [...host.children]) if ((n as HTMLElement).dataset.text === text) n.remove();
  while (host.children.length >= MAX) host.firstElementChild!.remove();
  const el = document.createElement('div'),
    gain = GAIN.exec(text),
    label = document.createElement('p');
  el.className = 'nt ' + kind;
  el.dataset.text = text;
  el.innerHTML = gain ? '<i class="nt-coin"></i>' : `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[kind]}</svg>`;
  label.textContent = gain ? gain[1] : text;
  if (gain) {
    el.style.setProperty('--coin', colors[gain[3]] ?? '#fdda24');
    const sum = document.createElement('b');
    sum.textContent = `+${gain[2]} ${gain[3]}`;
    label.prepend(sum);
  }
  el.appendChild(label);
  host.appendChild(el);
  setTimeout(() => el.classList.add('out'), LIFE);
  setTimeout(() => el.remove(), LIFE + 400);
}

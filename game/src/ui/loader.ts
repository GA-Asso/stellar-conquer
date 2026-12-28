// Pantalla de espera: el logo despierta (ojos que barren, dos astros en órbita) y, si la espera tiene pasos,
// se marca el que va en curso. Los pasos los avisa quien hace el trabajo: no hay barra de progreso inventada.
import logo from '../assets/logo.svg?raw';

export function showLoader(host: HTMLElement, title: string, note = '', steps: string[] = []) {
  const el = document.createElement('div');
  el.className = 'ld';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="ld-mark"><i class="ld-orbit"></i><i class="ld-orbit two"></i>${logo}</div>
    <strong>${title}</strong>${note ? `<p>${note}</p>` : ''}${steps.length ? `<ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol>` : ''}`;
  host.appendChild(el);
  const items = [...el.querySelectorAll('li')];
  const step = (n: number) =>
    items.forEach((li, i) => {
      li.className = i < n ? 'done' : i === n ? 'now' : '';
    });
  step(0);
  return { step, remove: () => el.remove() };
}

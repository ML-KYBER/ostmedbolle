import { cheeses } from '../cheese/words.js';
import { finePointer, reducedMotion } from '../front/config.js';
import { hintEl, query } from '../front/dom.js';
import { make } from '../core/elements.js';
import { townSymbol } from '../town/figures.js';

export function createHud() {
  const box = make('div', 'flugt-ost');
  const icon = townSymbol('ostskive', { viewBox: '0 0 48 48' });
  const number = make('span', 'flugt-tal', '0');
  box.hidden = true;
  box.setAttribute('role', 'status');
  box.append(icon, number);
  query('.hud .side').prepend(box);
  let count = 0;
  let hint = '';
  let target = { x: 0, y: 0 };

  const label = () => box.setAttribute('aria-label', cheeses(count));

  return {
    show(on) {
      box.hidden = !on;
    },
    reset() {
      count = 0;
      number.textContent = '0';
      label();
    },
    add(amount) {
      count += amount;
      number.textContent = String(count);
      label();
      if (reducedMotion) return;
      box.classList.remove('pop');
      void box.offsetWidth;
      box.classList.add('pop');
    },
    measure() {
      const rect = icon.getBoundingClientRect();
      target = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      return query('.hud').getBoundingClientRect().bottom;
    },
    get target() {
      return target;
    },
    hint(kind) {
      hint = kind;
      if (!kind) {
        hintEl.classList.add('flugt-vaek');
        return;
      }
      if (kind === 'fly')
        hintEl.textContent = finePointer ? 'Mellemrum for at flyve.' : 'Tryk for at flyve.';
      hintEl.classList.remove('flugt-vaek');
      hintEl.hidden = false;
    },
    get hinting() {
      return hint;
    },
  };
}

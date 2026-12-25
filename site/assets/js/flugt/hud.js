import { hintEl, query } from '../core/dom.js';
import { finePointer, reducedMotion } from '../core/config.js';

const SVG = 'http://www.w3.org/2000/svg';

const spriteSheet = () => {
  const known = document.querySelector('use[href*="gade.svg"]')?.getAttribute('href');
  return known ? known.split('#')[0] : 'assets/gade.svg?v=2';
};

export function createHud() {
  const box = document.createElement('div'),
    icon = document.createElementNS(SVG, 'svg'),
    use = document.createElementNS(SVG, 'use'),
    number = document.createElement('span');
  box.className = 'flugt-ost';
  box.hidden = true;
  box.setAttribute('role', 'status');
  icon.setAttribute('viewBox', '0 0 48 48');
  icon.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `${spriteSheet()}#ostskive`);
  icon.append(use);
  number.className = 'flugt-tal';
  number.textContent = '0';
  box.append(icon, number);
  query('.hud .side').prepend(box);
  let count = 0,
    hint = '',
    target = { x: 0, y: 0 };

  const label = () => box.setAttribute('aria-label', `${count} ${count === 1 ? 'ost' : 'oste'}`);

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
    get count() {
      return count;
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

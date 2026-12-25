import { createElement } from '../kort/js/core/helpers.js';
import { bunBadge } from './horoskop-bun.js';
import { SIGNS } from './horoskop-data.js';

// On a narrow screen the signs scroll sideways, with a dot for each page.
const addPageDots = picker => {
  const dots = createElement('div', 'tegn-prikker');
  dots.setAttribute('aria-hidden', 'true');
  picker.after(dots);

  const showPage = () => {
    const max = picker.scrollWidth - picker.clientWidth;
    const page = max > 0 ? Math.round((picker.scrollLeft / max) * (dots.children.length - 1)) : 0;
    [...dots.children].forEach((dot, index) => dot.classList.toggle('aktiv', index === page));
  };
  const countPages = () => {
    const pages =
      picker.scrollWidth - picker.clientWidth > 1
        ? Math.ceil(picker.scrollWidth / picker.clientWidth)
        : 0;
    if (dots.children.length !== pages)
      dots.replaceChildren(...Array.from({ length: pages }, () => createElement('i')));
    showPage();
  };

  picker.addEventListener('scroll', showPage, { passive: true });
  new ResizeObserver(countPages).observe(picker);
};

export const createPicker = (picker, onPick) => {
  const buttons = new Map();
  for (const sign of SIGNS) {
    const button = createElement('button', 'tegn-knap');
    button.type = 'button';
    button.dataset.tegn = sign.id;
    button.setAttribute('aria-pressed', 'false');
    button.append(bunBadge(sign.id), createElement('span', 'tegn-navn', sign.name));
    button.addEventListener('click', () => onPick(sign.id));
    buttons.set(sign.id, button);
    picker.append(button);
  }
  addPageDots(picker);

  const press = signId => {
    for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(id === signId));
  };
  const reveal = signId =>
    buttons.get(signId).scrollIntoView({ block: 'nearest', inline: 'center' });
  const centre = signId => {
    const button = buttons.get(signId);
    picker.scrollLeft = button.offsetLeft - (picker.clientWidth - button.offsetWidth) / 2;
  };

  return { press, reveal, centre };
};

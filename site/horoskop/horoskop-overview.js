import { createElement } from '../kort/js/core/helpers.js';
import { bunBadge } from './horoskop-bun.js';
import { SIGNS } from './horoskop-data.js';

const createSummary = (sign, reading, onPick) => {
  const item = createElement('li');
  const button = createElement('button', 'alle-kort');
  button.type = 'button';
  button.dataset.tegn = sign.id;
  const badge = createElement('span', 'alle-bun');
  badge.append(bunBadge(sign.id));
  const body = createElement('span', 'alle-tekst');
  body.append(
    createElement('b', null, sign.name),
    createElement('span', null, reading.place.navn),
    createElement('span', null, `Under ${reading.limit} kr.`),
    createElement('span', null, `Tal ${reading.number}`),
  );
  button.append(badge, body);
  button.addEventListener('click', () => onPick(sign.id));
  item.append(button);
  return item;
};

// All twelve signs at once, built each time they are opened.
export const createOverview = ({ section, list, toggle }, readingFor, onPick) => {
  const show = open => {
    section.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Skjul alle tegn' : 'Alle tegn';
    if (open)
      list.replaceChildren(...SIGNS.map(sign => createSummary(sign, readingFor(sign.id), onPick)));
  };
  toggle.addEventListener('click', () => show(section.hidden));
  return { close: () => show(false) };
};

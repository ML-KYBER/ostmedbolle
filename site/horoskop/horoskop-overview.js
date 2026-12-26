import { make } from '../assets/js/core/elements.js';
import { bunBadge } from './horoskop-bun.js';
import { SIGNS } from './horoskop-data.js';

const createSummary = (sign, reading, onPick) => {
  const item = make('li');
  const button = make('button', 'alle-kort');
  button.type = 'button';
  button.dataset.tegn = sign.id;
  const badge = make('span', 'alle-bun');
  badge.append(bunBadge(sign.id));
  const body = make('span', 'alle-tekst');
  body.append(
    make('b', null, sign.name),
    make('span', null, reading.place.navn),
    make('span', null, `Under ${reading.limit} kr.`),
    make('span', null, `Tal ${reading.number}`),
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

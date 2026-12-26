import { createElement } from '../kort/js/core/helpers.js';
import { tieLastWord } from '../assets/js/core/text.js';
import { bunBadge } from './horoskop-bun.js';
import { dayLabel, signById } from './horoskop-logic.js';

const PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

// Keeps the last two words on one line.

const die = number => {
  const face = createElement('span', 'terning');
  face.setAttribute('role', 'img');
  face.setAttribute('aria-label', `Terning: ${number}`);
  for (let i = 0; i < 9; i++)
    face.append(createElement('i', PIPS[number].includes(i) ? 'pip' : ''));
  return face;
};

const fact = (label, ...content) => {
  const row = createElement('li', 'fakta');
  row.append(createElement('small', null, label), ...content);
  return row;
};

const createHead = (sign, day) => {
  const head = createElement('div', 'horo-top');
  const badge = createElement('span', 'horo-bun');
  badge.append(bunBadge(sign.id));
  const title = createElement('div');
  title.append(
    createElement('p', 'horo-dag', dayLabel(day)),
    createElement('h2', 'horo-navn', sign.name),
    createElement('p', 'horo-motto', tieLastWord(sign.motto)),
  );
  head.append(badge, title);
  return head;
};

const createPlaceLine = reading => {
  const line = createElement('p', 'horo-linje');
  if (!reading.place) return line;
  const place = createElement('a', 'horo-sted', reading.place.navn);
  place.href = `/kort/#${reading.place.slug}`;
  line.append(`${reading.intro} `, place, `,\u00a0${reading.place.by.replace(/ /g, '\u00a0')}.`);
  return line;
};

export const renderCard = (card, reading) => {
  const head = createHead(signById(reading.signId), reading.day);
  const placeLine = createPlaceLine(reading);
  const facts = createElement('ul', 'fakta-liste');
  facts.append(
    fact('Pris', createElement('span', null, tieLastWord(reading.price))),
    fact('Ost', createElement('span', null, tieLastWord(reading.cheese))),
    fact('Heldig bydel', createElement('b', null, reading.district)),
    fact('Heldigt tal', die(reading.number)),
  );
  card.replaceChildren(
    head,
    createElement('p', 'horo-humoer', tieLastWord(reading.mood)),
    placeLine,
    facts,
  );
  card.dataset.tegn = reading.signId;
};

import { BOTTLE } from '../game/lines.js';
import { openCard } from './card.js';
import { button, drawing, el } from './dom.js';

const day = iso =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('da-DK', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

const grade = value =>
  typeof value === 'number'
    ? value.toLocaleString('da-DK', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
    : '';

export function openBottle(visit) {
  return openCard({
    title: BOTTLE.title,
    className: 'blad-smal blad-flaske',
    build: (body, close) => {
      const grades = Object.entries(BOTTLE.grades)
        .filter(([key]) => typeof visit[key] === 'number')
        .map(([key, label]) => el('div', {}, el('dt', {}, label), el('dd', {}, grade(visit[key]))));
      body.append(
        drawing('ting', 'flaske', 'flaske-billede'),
        el(
          'div',
          { class: 'flaske-brev' },
          el(
            'p',
            { class: 'flaske-tekst' },
            BOTTLE.text({ navn: visit.navn, by: visit.by, dato: day(visit.dato) }),
          ),
          el('dl', {}, ...grades),
          el('a', { class: 'flaske-link', href: `/kort/#${visit.slug}` }, BOTTLE.link),
        ),
        el(
          'div',
          { class: 'raekke' },
          button(BOTTLE.close, () => close(), 'kn-ost'),
        ),
      );
    },
  });
}

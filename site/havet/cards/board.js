import { BOTTLES, dayKey, freightFor } from '../game/daily.js';
import { BOARD, BOTTLE, CHART, MISSION_TITLES } from '../game/lines.js';
import { GRADES, MISSIONS, PLACES, SIXES, placeOf } from '../game/places.js';
import { bottlesTaken, freightStep, isDone, sea, sixes as mySixes } from '../game/state.js';
import { openCard } from './card.js';
import { button, drawing, el } from './dom.js';

const PERCH = { ost: 'seks-ost', smoer: 'seks-smor', hvede: 'seks-bolle' };

const note = id => {
  const entry = sea().done[id],
    status = entry ? (entry.perfect ? BOARD.well : BOARD.done) : BOARD.open;
  return el(
    'li',
    { class: `seddel${entry ? ' er-klaret' : ''}${entry?.perfect ? ' er-flot' : ''}` },
    el('span', { class: 'seddel-navn' }, MISSION_TITLES[id]),
    el('span', { class: 'seddel-stand' }, status),
  );
};

export function openBoard({ day = dayKey(), sixes, freight, bottles, onBook, onChart } = {}) {
  const earned = sixes ?? mySixes(),
    to =
      typeof freight === 'string'
        ? placeOf(freight)
        : (freight?.x !== undefined && freight) || freightFor(day),
    taken = Array.isArray(bottles) ? bottles.length : (bottles ?? bottlesTaken(day).length),
    step = freightStep(day);

  return openCard({
    title: BOARD.title,
    className: 'blad-tavle',
    build: (body, close) => {
      const golden = el(
        'ul',
        { class: 'tavle-seks' },
        ...SIXES.map(id => {
          const got = earned.includes(id);
          return el(
            'li',
            { class: got ? 'er-klaret' : '' },
            drawing('ting', got ? PERCH[id] : 'seks-tom'),
            el('span', {}, BOTTLE.grades[GRADES[id]]),
            el('span', { class: 'kun-oplaeser' }, got ? BOARD.done : BOARD.open),
          );
        }),
      );
      const delivery =
        step === 'leveret'
          ? BOARD.freightDone
          : step === 'om-bord'
            ? BOARD.freightOn(to.name)
            : isDone('hvede')
              ? BOARD.freightNone
              : null;
      const parts = [
        el('h3', {}, BOARD.missions),
        el('ul', { class: 'tavle-sedler' }, ...MISSIONS.map(note)),
        el('h3', {}, BOARD.sixes),
        golden,
        isDone('sael')
          ? el(
              'figure',
              { class: 'tavle-foto' },
              drawing('ting', 'foto-saeler'),
              el('figcaption', {}, BOARD.photo),
            )
          : null,
        el('h3', {}, BOARD.today),
        el(
          'ul',
          { class: 'punkter' },
          delivery ? el('li', {}, delivery) : null,
          el('li', {}, BOARD.bottles(taken, BOTTLES)),
          el('li', {}, `${BOARD.places}: ${sea().found.length} af ${PLACES.length}`),
        ),
        el(
          'div',
          { class: 'raekke' },
          button(
            CHART.title,
            () => {
              close(true);
              onChart?.();
            },
            'kn-ost',
          ),
          button(BOARD.book, () => {
            close(true);
            onBook?.();
          }),
        ),
      ];
      body.append(...parts.filter(Boolean));
    },
  });
}

import { counter } from '../counters.js';
import {
  animateIn,
  animated,
  barColumn,
  bunImage,
  createElement,
  createSvg,
  sentence,
} from '../elements.js';
import { longDate, oneDecimal, wholeNumber } from '../text.js';

const winners = best => {
  const list = animateIn(createElement('div', 'vindere'), 3);
  for (const visit of best) {
    const row = createElement('div');
    const words = createElement('span');
    words.append(createElement('b', null, visit.navn), `${visit.by}, ${longDate(visit.dato)}`);
    row.append(bunImage(visit.bun), words);
    list.append(row);
  }
  return list;
};

const bestBun = ({ best, top }) => {
  const crown = createSvg('svg', { viewBox: '0 0 64 44', class: 'krone', 'aria-hidden': 'true' });
  crown.append(createSvg('path', { d: 'M4 14l14 12L32 4l14 22 14-12-6 28H10z' }));
  const list = winners(best);
  return [
    animated('p', 'lille', 'Den bedste bolle', 0),
    animateIn(crown, 1, -10),
    animated('p', 'stor', oneDecimal(top), 1.2, -2),
    ...(best.length > 1 ? [animated('p', 'tekst', 'Delt førsteplads!', 2)] : []),
    list,
  ];
};

const worstBun = ({ worst, bottom }) => [
  animated('p', 'lille', 'Og den værste', 0),
  animateIn(bunImage(worst.bun, 'trist'), 1),
  animated('p', 'stor', oneDecimal(bottom), 2, 3),
  sentence(3, [worst.navn], `, ${worst.by}.`),
  animated('p', 'note', 'Vi taler ikke mere om det.', 4),
];

const seesaw = (cheapest, dearest) => {
  const toy = animateIn(createElement('div', 'vippe'), 2);
  const plank = createElement('div', 'planke');
  for (const [visit, bun] of [
    [cheapest, 6],
    [dearest, 2],
  ]) {
    const end = createElement('div');
    end.append(
      bunImage(bun),
      createElement('b', null, `${wholeNumber(visit.pris)} kr.`),
      createElement('small', null, `${visit.navn}, ${visit.by}`),
    );
    plank.append(end);
  }
  toy.append(plank, createElement('i', 'fod'));
  return toy;
};

const prices = ({ cheapest, dearest }) => {
  const toy = seesaw(cheapest, dearest);
  return [
    animated('p', 'lille', 'Billigst og dyrest', 0),
    animated(
      'p',
      'titel',
      `Fra ${wholeNumber(cheapest.pris)} til ${wholeNumber(dearest.pris)} kr.`,
      1,
      -2,
    ),
    toy,
    animated(
      'p',
      'note',
      `Den dyreste kostede ${oneDecimal(dearest.pris / cheapest.pris)} gange så meget som den billigste.`,
      3,
    ),
  ];
};

const route = town => {
  const drawing = createSvg('svg', {
    viewBox: '0 0 300 120',
    class: 'bue',
    'aria-hidden': 'true',
  });
  const arc = 'M30 100Q150-30 270 100';
  drawing.append(
    createSvg('path', { d: arc, class: 'linje' }),
    createSvg('path', { d: arc, class: 'sti', pathLength: 100 }),
    createSvg('circle', { cx: 30, cy: 100, r: 6 }),
    createSvg('circle', { cx: 270, cy: 100, r: 6 }),
    createSvg('text', { x: 30, y: 120, 'text-anchor': 'middle' }, 'KBH'),
    createSvg('text', { x: 270, y: 120, 'text-anchor': 'middle' }, town),
  );
  return drawing;
};

const farthestBun = ({ farthest, kilometres, countries }) => {
  const drawing = route(farthest.by);
  const where = farthest.by === 'Bali' ? 'på Bali' : `i ${farthest.by}`;
  const joke = /copenhagen/i.test(farthest.navn) ? 'Ja, den hedder det. ' : '';
  return [
    animated('p', 'lille', 'Den længste tur efter en bolle', 0),
    counter('stor mellem', kilometres, value => `${wholeNumber(value)} km`, 1, -2),
    animateIn(drawing, 1.6),
    sentence(2.2, 'Til ', [farthest.navn], ` ${where}.`),
    animated('p', 'note', `${joke}Boller med ost i ${countries} lande.`, 3),
  ];
};

const years = ({ perYear, record }) => {
  const chart = animateIn(createElement('div', 'aar'), 2);
  const [recordYear, most] = record;
  perYear.forEach(([year, visits], index) => {
    chart.append(
      barColumn({
        highlighted: year === recordYear,
        valueTag: 'b',
        value: visits,
        height: Math.max(5, (visits / most) * 100),
        order: index,
        label: year,
      }),
    );
  });
  return [
    animated('p', 'lille', 'År for år', 0),
    animated('p', 'titel', `${recordYear} var\u00a0rekordåret`, 1, -2),
    chart,
    sentence(3, [`${most} boller`], ' på ét år.'),
    animated('p', 'note', 'Næste kapitel skriver vi sammen. Bedøm din næste bolle på kortet.', 3.6),
  ];
};

export const recordSlides = [
  {
    name: 'Den bedste',
    background: '#FF632C',
    colour: '#2B1D14',
    duration: 8000,
    confetti: true,
    build: bestBun,
  },
  { name: 'Den værste', background: '#2B1D14', colour: '#FFF9EE', duration: 7000, build: worstBun },
  {
    name: 'Billigst og dyrest',
    background: '#FFF9EE',
    colour: '#2B1D14',
    duration: 7500,
    build: prices,
  },
  {
    name: 'Længst væk',
    background: '#1E2843',
    colour: '#FFD978',
    duration: 8000,
    build: farthestBun,
  },
  { name: 'År for år', background: '#FFB43F', colour: '#2B1D14', duration: 8000, build: years },
];

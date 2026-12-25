import {
  animateIn,
  animated,
  barColumn,
  createElement,
  createSvg,
  decoration,
  sentence,
} from '../elements.js';
import { WEEKDAYS } from '../facts.js';
import { joinWithAnd } from '../text.js';

// Second place to the left, the winner in the middle: rank, colour and the order they rise in.
const PODIUM = [
  { rank: 1, colour: '#FFF9EE', delay: 2 },
  { rank: 0, colour: '#FF632C', delay: 1 },
  { rank: 2, colour: '#FFB43F', delay: 0 },
];

const CHEESE_HOLES = [
  [60, 58, 3],
  [96, 46, 2.4],
  [130, 52, 3.2],
  [162, 40, 2.2],
  [178, 54, 2.6],
  [80, 70, 2],
];

const podium = towns => {
  const stand = animateIn(createElement('div', 'podie'), 2);
  const three = towns.slice(0, 3);
  const most = three[0][1];
  for (const { rank, colour, delay } of PODIUM) {
    if (!three[rank]) continue;
    const column = createElement('div');
    const block = createElement('span', null, String(rank + 1));
    block.style.setProperty('--h', `${Math.round((three[rank][1] / most) * 72) + 18}%`);
    block.style.setProperty('--c', colour);
    block.style.setProperty('--d', delay);
    column.append(createElement('b', null, `${three[rank][0]}, ${three[rank][1]}`), block);
    stand.append(column);
  }
  return stand;
};

const town = ({ towns }) => {
  const stand = podium(towns);
  return [
    animated('p', 'lille', 'Bollebydelen', 0),
    animated('p', 'stor mellem', towns[0][0], 1, -2),
    sentence(1.6, [`${towns[0][1]} boller.`], ' Ingen andre steder er der spist flere.'),
    stand,
  ];
};

const weekday = ({ weekdays, favouriteDay, count }) => {
  const chart = animateIn(createElement('div', 'uge'), 2);
  const most = Math.max(...weekdays);
  weekdays.forEach((visits, day) => {
    chart.append(
      barColumn({
        highlighted: day === favouriteDay,
        valueTag: 'em',
        value: visits,
        height: Math.max(6, (visits / most) * 100),
        order: day,
        label: WEEKDAYS[day].slice(0, 3),
      }),
    );
  });
  return [
    decoration(6, 70, 14, 26, 12, 6),
    animated('p', 'lille', 'Bolledagen er', 0),
    animated('p', 'stor', WEEKDAYS[favouriteDay], 1, -3),
    sentence(
      1.6,
      [`${weekdays[favouriteDay]} af ${count}`],
      ` boller blev spist en ${WEEKDAYS[favouriteDay]}.`,
    ),
    chart,
  ];
};

const cheeseSlice = () => {
  const slice = createSvg('svg', { viewBox: '0 0 220 120', class: 'skive', 'aria-hidden': 'true' });
  slice.append(
    createSvg('path', { d: 'M20 40 200 22 212 70 186 60 40 84 14 96Z', fill: '#F7C548' }),
  );
  for (const [x, y, radius] of CHEESE_HOLES)
    slice.append(createSvg('circle', { cx: x, cy: y, r: radius, fill: '#FFF8DC' }));
  return slice;
};

const cheese = ({ cheeses }) => {
  const slice = cheeseSlice();
  const runnersUp = cheeses.slice(1, 3).map(([name, visits]) => `${name} (${visits})`);
  return [
    animated('p', 'lille', 'Yndlingsosten', 0),
    animated('p', 'stor mellem', cheeses[0][0], 1, -2),
    animateIn(slice, 1.6, -6),
    sentence(2.2, 'På ', [`${cheeses[0][1]} boller`], '.'),
    animated('p', 'note', `Derefter kom ${joinWithAnd(runnersUp)}.`, 3),
  ];
};

export const favouriteSlides = [
  { name: 'Bydelen', background: '#BEDDEB', colour: '#2B1D14', duration: 7500, build: town },
  { name: 'Ugedagen', background: '#FFF9EE', colour: '#2B1D14', duration: 6500, build: weekday },
  { name: 'Osten', background: '#FFE7A0', colour: '#2B1D14', duration: 7000, build: cheese },
];

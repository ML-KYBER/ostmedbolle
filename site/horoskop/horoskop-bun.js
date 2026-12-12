import { SIGNS } from './horoskop-data.js';

const NS = 'http://www.w3.org/2000/svg';
const BACKGROUNDS = ['#FFB43F', '#F9D7B5', '#FFE9A8', '#F4B9A0', '#E8D3A8', '#FFC9A3'];
const BUN_FILLS = ['#E08A3C', '#D9944F', '#C97B2E', '#E6A25C'];
const CHEESES = ['#FFB43F', '#F7C548', '#FFD27A'];

const node = (tag, attributes) => {
  const item = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) item.setAttribute(name, String(value));
  return item;
};

export const bunBadge = signId => {
  const index = SIGNS.findIndex(sign => sign.id === signId);
  const svg = node('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true', focusable: 'false' });
  const fill = BUN_FILLS[index % BUN_FILLS.length];
  const cheese = CHEESES[index % CHEESES.length];
  svg.append(
    node('circle', { cx: 32, cy: 32, r: 30, fill: BACKGROUNDS[index % BACKGROUNDS.length] }),
  );
  const width = 15 + (index % 4) * 1.5;
  const height = 11 + (index % 3) * 1.5;
  svg.append(
    node('ellipse', {
      cx: 32,
      cy: 39,
      rx: width + 2,
      ry: 5,
      fill,
      stroke: '#2B1D14',
      'stroke-width': 2,
    }),
  );
  if (index % 3 !== 1) {
    svg.append(
      node('path', {
        d: `M${32 - width - 1} 38 L${32 - width + 6} 46 L${32 - width + 12} 39 L${32 - width + 17} 47 L${32 + width - 5} 39 L${32 + width + 1} 38 Z`,
        fill: cheese,
        stroke: '#2B1D14',
        'stroke-width': 2,
        'stroke-linejoin': 'round',
      }),
    );
  }
  svg.append(
    node('path', {
      d: `M${32 - width} 38 C${32 - width} ${38 - height * 2.2} ${32 + width} ${38 - height * 2.2} ${32 + width} 38 Z`,
      fill,
      stroke: '#2B1D14',
      'stroke-width': 2,
      'stroke-linejoin': 'round',
    }),
  );
  const marks = index % 4;
  if (marks === 0) {
    svg.append(
      node('path', {
        d: 'M24 27 L40 27',
        stroke: '#2B1D14',
        'stroke-width': 2,
        'stroke-linecap': 'round',
      }),
    );
    svg.append(
      node('path', {
        d: 'M27 22 L37 22',
        stroke: '#2B1D14',
        'stroke-width': 2,
        'stroke-linecap': 'round',
      }),
    );
  } else if (marks === 1) {
    for (const [x, y] of [
      [26, 27],
      [32, 22],
      [38, 27],
      [32, 30],
    ]) {
      svg.append(node('ellipse', { cx: x, cy: y, rx: 1.8, ry: 1, fill: '#FFF9EE' }));
    }
  } else if (marks === 2) {
    svg.append(
      node('path', {
        d: 'M25 29 C28 22 36 22 39 29',
        fill: 'none',
        stroke: '#FFF9EE',
        'stroke-width': 2,
        'stroke-linecap': 'round',
      }),
    );
  } else {
    svg.append(node('circle', { cx: 32, cy: 25, r: 2.2, fill: '#2B1D14' }));
    svg.append(node('circle', { cx: 25, cy: 30, r: 1.6, fill: '#2B1D14' }));
    svg.append(node('circle', { cx: 39, cy: 30, r: 1.6, fill: '#2B1D14' }));
  }
  return svg;
};

import { SIGNS } from './horoskop-data.js';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#2B1D14';
const SEED_COLOUR = '#FFF9EE';
const BACKGROUNDS = ['#FFB43F', '#F9D7B5', '#FFE9A8', '#F4B9A0', '#E8D3A8', '#FFC9A3'];
const BUN_FILLS = ['#E08A3C', '#D9944F', '#C97B2E', '#E6A25C'];
const CHEESES = ['#FFB43F', '#F7C548', '#FFD27A'];
const OUTLINE = { stroke: INK, 'stroke-width': 2 };

const node = (tag, attributes) => {
  const item = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) item.setAttribute(name, String(value));
  return item;
};

const line = (d, stroke) =>
  node('path', { d, stroke, 'stroke-width': 2, 'stroke-linecap': 'round' });

const dot = (cx, cy, r) => node('circle', { cx, cy, r, fill: INK });

// What is on top of the bun: two cuts, seeds, a swirl or raisins.
const TOPPINGS = [
  () => [line('M24 27 L40 27', INK), line('M27 22 L37 22', INK)],
  () =>
    [
      [26, 27],
      [32, 22],
      [38, 27],
      [32, 30],
    ].map(([x, y]) => node('ellipse', { cx: x, cy: y, rx: 1.8, ry: 1, fill: SEED_COLOUR })),
  () => [
    node('path', {
      d: 'M25 29 C28 22 36 22 39 29',
      fill: 'none',
      stroke: SEED_COLOUR,
      'stroke-width': 2,
      'stroke-linecap': 'round',
    }),
  ],
  () => [dot(32, 25, 2.2), dot(25, 30, 1.6), dot(39, 30, 1.6)],
];

const cheeseSlice = (width, fill) =>
  node('path', {
    d: `M${32 - width - 1} 38 L${32 - width + 6} 46 L${32 - width + 12} 39 L${32 - width + 17} 47 L${32 + width - 5} 39 L${32 + width + 1} 38 Z`,
    fill,
    ...OUTLINE,
    'stroke-linejoin': 'round',
  });

const dome = (width, height, fill) =>
  node('path', {
    d: `M${32 - width} 38 C${32 - width} ${38 - height * 2.2} ${32 + width} ${38 - height * 2.2} ${32 + width} 38 Z`,
    fill,
    ...OUTLINE,
    'stroke-linejoin': 'round',
  });

export const bunBadge = signId => {
  const index = SIGNS.findIndex(sign => sign.id === signId);
  const svg = node('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true', focusable: 'false' });
  const fill = BUN_FILLS[index % BUN_FILLS.length];
  const width = 15 + (index % 4) * 1.5;
  const height = 11 + (index % 3) * 1.5;
  svg.append(
    node('circle', { cx: 32, cy: 32, r: 30, fill: BACKGROUNDS[index % BACKGROUNDS.length] }),
    node('ellipse', { cx: 32, cy: 39, rx: width + 2, ry: 5, fill, ...OUTLINE }),
  );
  if (index % 3 !== 1) svg.append(cheeseSlice(width, CHEESES[index % CHEESES.length]));
  svg.append(dome(width, height, fill), ...TOPPINGS[index % TOPPINGS.length]());
  return svg;
};

const NS = 'http://www.w3.org/2000/svg';
const INK = '#2b1d14';
const CRUST = '#a05a2d';
const BUTTER = '#fff0b8';
const CHEESE = '#ffb43f';
const PALE = '#f1e6cb';

const draw = (tag, attrs, ...children) => {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
};

const lined = { stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' };

const bun = (cx, cy, rx, ry) => draw('ellipse', { cx, cy, rx, ry, fill: CRUST, ...lined });

const half = (x, band) => [
  draw('path', { d: `M${x} 22a10 9 0 0 1 20 0z`, fill: CRUST, ...lined }),
  draw('rect', { x, y: 22, width: 20, height: band, fill: BUTTER, ...lined, 'stroke-width': 1.4 }),
  draw('rect', {
    x,
    y: 22 + band,
    width: 20,
    height: 6,
    rx: 2.5,
    fill: CRUST,
    ...lined,
  }),
];

const ART = {
  rampe: () => [
    draw('path', {
      d: 'M5 38L51 11',
      fill: 'none',
      stroke: '#e2b878',
      'stroke-width': 6,
      'stroke-linecap': 'round',
    }),
    draw('path', { d: 'M5 41L51 14', fill: 'none', ...lined, 'stroke-linecap': 'round' }),
    bun(14, 29, 5, 4),
    bun(28, 21, 5.5, 4.5),
    bun(42, 12, 6, 5),
  ],
  bolle: () => [
    draw('path', { d: 'M3 38h50', fill: 'none', ...lined, 'stroke-linecap': 'round' }),
    bun(15, 34, 11, 4),
    bun(40, 27, 9, 11),
  ],
  smoer: () => [...half(4, 1.6), ...half(31, 5)],
  ost: () => [
    draw('rect', { x: 5, y: 12, width: 20, height: 22, rx: 3, fill: PALE, ...lined }),
    draw('rect', { x: 31, y: 12, width: 20, height: 22, rx: 3, fill: CHEESE, ...lined }),
    draw('circle', { cx: 39, cy: 20, r: 2.6, fill: '#e08f1a' }),
    draw('circle', { cx: 44, cy: 27, r: 2, fill: '#e08f1a' }),
    draw('circle', { cx: 36, cy: 28, r: 1.6, fill: '#e08f1a' }),
  ],
  pris: () => [
    draw('path', { d: 'M20 3c-6 6-2 10 4 12', fill: 'none', ...lined, 'stroke-width': 1.6 }),
    draw('path', { d: 'M12 18h24l7 8-7 8H12z', fill: '#fff9ee', ...lined }),
    draw('circle', { cx: 18, cy: 26, r: 2.4, fill: INK }),
  ],
  tidligere: () => [bun(36, 24, 9, 8), bun(22, 30, 13, 10)],
  lukket: () => [
    bun(24, 31, 10, 6),
    draw('path', {
      d: 'M5 40c0-22 7-30 19-30s19 8 19 30z',
      fill: '#c9d3e6',
      'fill-opacity': 0.82,
      ...lined,
    }),
    draw('path', {
      d: 'M15 38c1-9 3-15 5-19M33 38c-1-9-3-15-5-19',
      fill: 'none',
      stroke: INK,
      'stroke-width': 1.2,
      opacity: 0.45,
    }),
    draw('rect', {
      x: 43,
      y: 30,
      width: 9,
      height: 7,
      rx: 1.5,
      fill: '#ff632c',
      ...lined,
      'stroke-width': 1.6,
    }),
  ],
  spor: () => [
    draw('path', { d: 'M12 40V8', fill: 'none', ...lined, 'stroke-linecap': 'round' }),
    draw('path', { d: 'M12 8l15 6-15 6z', fill: '#ff632c', ...lined }),
    draw('rect', { x: 34, y: 28, width: 14, height: 11, rx: 2, fill: '#c98f4b', ...lined }),
    bun(41, 24, 7, 5),
  ],
};

export const legendArt = name => {
  const svg = draw('svg', {
    viewBox: '0 0 56 44',
    width: 56,
    height: 44,
    'aria-hidden': 'true',
    focusable: 'false',
  });
  svg.append(
    draw('rect', {
      x: 1,
      y: 1,
      width: 54,
      height: 42,
      rx: 8,
      fill: '#fff9ee',
      stroke: INK,
      'stroke-width': 2,
    }),
    ...ART[name](),
  );
  return svg;
};

export const LEGEND = [
  [
    'rampe',
    'Rækkefølgen',
    'Jo højere oppe, jo højere score. Den laveste står ved døren og den bedste under åben himmel.',
  ],
  [
    'bolle',
    'Bollen',
    'Højde og runding viser karakteren for selve bollen. En lav og flad bolle fik en lav karakter.',
  ],
  ['smoer', 'Smørret', 'Et tyndt lag er en lav karakter for smørret og et tykt bånd en høj.'],
  [
    'ost',
    'Osten',
    'En tyk skive er en høj karakter for osten. Farve og huller viser, hvilken ost det er.',
  ],
  [
    'pris',
    'Prisen',
    'Der hænger et prisskilt i en snor på bollen. Uden skilt kender vi ikke prisen.',
  ],
  [
    'tidligere',
    'Tidligere besøg',
    'En mindre bolle bag den første er et besøg, der ligger før det nyeste.',
  ],
  ['lukket', 'Lukket', 'Et klæde over bollen og et lille skilt betyder, at stedet er lukket.'],
  [
    'spor',
    'Dine spor',
    'Der står et flag ved de steder, du selv har bedømt. Din egen bolle fra Bollesimulatoren står på sin egen sokkel.',
  ],
];

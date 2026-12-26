import * as art from '../street.js';

export const { INK, CREAM, PAPER, CHEESE, WOOD, BARK, EMBER, FONDUE_HOT, GLOW } = art;
export const { num, seeded, curve, wobble, oval, drawn, shape, soft, line, dot, ring } = art;

export const CAVE = {
  black: '#0E0B15',
  dark: '#120E1C',
  far: '#17121F',
  farShape: '#1D1728',
  farShape2: '#211A2E',
  mid: '#261E35',
  midEdge: '#352B47',
  roof: '#231C32',
  rock: '#30283F',
  rockTop: '#40354F',
  edge: '#5A4B73',
  iron: '#3A2E4D',
};
export const HAZARD = {
  rim: '#A898D0',
  rock: '#45395A',
  top: '#6A5A86',
  body: '#4A3B66',
  wing: '#6A57A0',
};
export const RECORD_CLOTH = '#7CC8F2';
export const HOT = { lava: '#FF7A3A', deep: '#8A2318', red: '#D63A3A', core: '#FFC9A0' };

export const rim = (d, ink) =>
  `<path d="${d}" fill="${HAZARD.rim}" stroke="${HAZARD.rim}" stroke-width="${ink + 7}" stroke-linejoin="round"/>`;

export const GOLD = { light: '#FFD27A', cream: '#FFF3D6' };

export const wrap = (width, content) =>
  `<g transform="translate(${-width} 0)">${content}</g><g>${content}</g><g transform="translate(${width} 0)">${content}</g>`;

export const wave = (width, base, terms) => x =>
  terms.reduce(
    (y, [amp, count, phase = 0]) => y + amp * Math.sin((2 * Math.PI * count * x) / width + phase),
    base,
  );

export const sample = (width, fn, step) => {
  const points = [];
  for (let x = -2 * step; x <= width + 2 * step + 0.01; x += step) points.push([x, fn(x)]);
  return points;
};

export const path = points => `M${points.map(([x, y]) => `${num(x)},${num(y)}`).join('L')}`;

export const vertical = (id, y1, y2, stops) =>
  `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}">${stops
    .map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`)
    .join('')}</linearGradient></defs>`;

export const horizontal = (id, x1, x2, stops) =>
  `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="0" x2="${x2}" y2="0">${stops
    .map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`)
    .join('')}</linearGradient></defs>`;

export const hotCrack = (d, width = 1) =>
  line(d, 14 * width, EMBER, { opacity: '.16' }) +
  line(d, 3.6 * width, INK, { opacity: '.85' }) +
  line(d, 2 * width, EMBER) +
  line(d, 0.8 * width, HOT.core, { opacity: '.9' });

export const dimCrack = d =>
  line(d, 10, EMBER, { opacity: '.08' }) +
  line(d, 3, INK, { opacity: '.7' }) +
  line(d, 1.4, EMBER, { opacity: '.55' });

import { CREAM, INK } from './paint.js';
import { drawn, line, num, plate, seeded } from './shapes.js';

export const INTRO = {
  green: '#3DB36B',
  red: '#E5484D',
  ticker: '#22302A',
  silver: '#C9CED6',
  silverDark: '#9AA1AC',
  gold: '#E8A93A',
  goldDark: '#9A6A1A',
  tray: '#5E6573',
  vinyl: '#2A2233',
  groove: '#4A3D5C',
};

const GLYPHS = {
  0: 'M5,0Q10,0 10,8Q10,16 5,16Q0,16 0,8Q0,0 5,0Z',
  1: 'M2,4L6,0L6,16',
  2: 'M0,4Q0,0 5,0Q10,0 10,4Q10,8 0,16L10,16',
  3: 'M0,2Q5,-1 9,2Q10,7 4,7Q10,8 10,12Q8,17 0,14',
  4: 'M7,16L7,0L0,11L10,11',
  5: 'M9,0L2,0L1,7Q6,5 9,9Q10,15 5,16Q2,16 0,14',
  6: 'M8,1Q2,1 1,9Q1,16 5,16Q9,16 9,11Q9,7 5,7Q2,7 1,10',
  7: 'M0,0L10,0L4,16',
  8: 'M5,7Q1,6 1,3.5Q1,0 5,0Q9,0 9,3.5Q9,6 5,7Q0,8 0,12Q0,16 5,16Q10,16 10,12Q10,8 5,7Z',
  9: 'M9,6Q8,9 5,9Q1,9 1,5Q1,0 5,0Q9,0 9,6Q9,15 2,16',
  '+': 'M5,3L5,13M0,8L10,8',
  '-': 'M1,8L9,8',
  ',': 'M3,14L1,19',
  '%': 'M1,16L9,0M0,3a2,2 0 1 0 4,0a2,2 0 1 0 -4,0M6,13a2,2 0 1 0 4,0a2,2 0 1 0 -4,0',
};

const ADVANCE = { ',': 6, 1: 10 };
const glyphAdvance = ch => ADVANCE[ch] ?? 14;
export const numeralsWidth = (text, size) =>
  ([...text].reduce((w, ch) => w + glyphAdvance(ch), 0) - 4) * (size / 16);
export const numerals = (text, x, y, size, color, width) => {
  const s = size / 16;
  let out = '',
    cx = x;
  for (const ch of text) {
    out += `<g transform="translate(${num(cx)} ${num(y)}) scale(${num(s)})">${line(GLYPHS[ch], num(width / s), color)}</g>`;
    cx += glyphAdvance(ch) * s;
  }
  return out;
};
export const inked = (d, width, color) => line(d, width + 3.4, INK) + line(d, width, color);

export const introArrow = (up, color, seed) => {
  const r = seeded(seed),
    points = [
      [50, 8],
      [90, 50],
      [67, 50],
      [67, 90],
      [33, 90],
      [33, 50],
      [10, 50],
    ];
  return (
    plate(drawn(up ? points : points.map(([x, y]) => [x, 100 - y]), r, 14, 1.2), color, r) +
    line(up ? 'M42,58L42,82' : 'M42,18L42,42', 3.4, CREAM, { opacity: '.7' })
  );
};

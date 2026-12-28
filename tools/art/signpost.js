import fs from 'node:fs';
import path from 'node:path';
import { ASSETS, outputTo } from './paths.js';
import { ABYSS_STONE } from './street/abyss.js';
import { BARK, INK, WOOD } from './street/paint.js';
import { dot, drawn, line, plate, seeded, shape } from './street/shapes.js';
import { blob } from './street/townsfolk.js';

const OUT = outputTo(path.join(ASSETS, 'vejskilt.svg'));

const board = (random, left, top, tip, lean) => {
  const shoulder = tip - 19;
  return (
    plate(
      drawn(
        [
          [left, top],
          [shoulder, top + lean],
          [tip, top + lean + 18],
          [shoulder, top + lean + 36],
          [left, top + 36],
        ],
        random,
        11,
        1,
      ),
      WOOD,
      random,
      3,
    ) +
    line(
      `M${left + 11},${top + 5}L${shoulder - 9},${top + lean + 5}M${left + 11},${top + 31}L${shoulder - 9},${top + lean + 31}`,
      1.6,
      BARK,
      { opacity: '.45' },
    ) +
    dot(left + 5, top + 5, 1.8, INK) +
    dot(left + 5, top + 31, 1.8, INK) +
    dot(shoulder, top + lean + 5, 1.8, INK) +
    dot(shoulder, top + lean + 31, 1.8, INK)
  );
};

const signpost = () => {
  const r = seeded(271);
  return (
    shape(blob(58, 113, 24, 6, 3, r), ABYSS_STONE, 2.6) +
    line('M58,111L58,5', 10) +
    line('M58,111L58,5', 5.6, WOOD) +
    line('M56,108L56,92', 1.6, BARK, { opacity: '.5' }) +
    board(r, 3, 12, 148, -3) +
    board(r, 5, 52, 146, 2)
  );
};

const svg = `<svg xmlns="http://www.w3.org/2000/svg"><symbol id="vejskilt" viewBox="0 0 150 120">${signpost()}</symbol></svg>\n`;
fs.writeFileSync(OUT, svg);
console.log(path.basename(OUT), svg.length, 'bytes');

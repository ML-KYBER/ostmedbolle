'use strict';
const fs = require('fs');
const path = require('path');
const H = require('../hav/haand.js');
const { C, INK, CREAM, CHEESE, seeded, drawn, box, shape, soft, line, rect, faint, tint } = H;

const TOWN = fs.readFileSync(
  path.join(__dirname, '..', '..', '..', 'site', 'assets', 'gade.svg'),
  'utf8',
);

const town = id => {
  const found = TOWN.match(
    new RegExp(`<symbol id="${id}"[^>]*?viewBox="([^"]+)"[^>]*>([\\s\\S]*?)</symbol>`),
  );
  if (!found) throw new Error(`gade.svg has no ${id}`);
  return { view: found[1], art: found[2] };
};
const fromTown = (name, id, view = town(id).view) => [name, view, () => town(id).art];

const bun = (mood, seed = 41) => H.facelessBun(seeded(seed), 50, 86, 88, mood);
const cheese = () => {
  const r = seeded(17);
  return (
    shape(
      drawn(
        [
          [14, 66],
          [80, 34],
          [87, 48],
          [87, 74],
          [14, 76],
        ],
        r,
        12,
        1.2,
      ),
      CHEESE,
      3.4,
    ) +
    line('M16,66L86,50', 2.6) +
    H.hole(40, 69, 5) +
    H.hole(62, 64, 6.4) +
    H.hole(76, 70, 3.6)
  );
};
const butter = () => {
  const r = seeded(23);
  return (
    shape(box(20, 44, 80, 70, r, 14, 1), C.butter, 3.4) +
    soft(rect(24, 48, 76, 53), C.butterLight) +
    line('M36,46V68M52,46V68', 2, C.butterShade) +
    shape(box(12, 70, 88, 78, r, 16, 1), CREAM, 3.2)
  );
};
const cup = (steam = CREAM) => {
  const r = seeded(29);
  return (
    line('M70,44Q88,42 86,54Q84,66 68,64', 8.6) +
    line('M70,44Q88,42 86,54Q84,66 68,64', 3.4, CREAM) +
    shape(
      drawn(
        [
          [24, 38],
          [74, 38],
          [70, 70],
          [60, 78],
          [38, 78],
          [28, 70],
        ],
        r,
        12,
        1,
      ),
      CREAM,
      3.4,
    ) +
    H.oblong(49, 40, 21, 5, 0, C.rye, 2.6) +
    faint('M38,28Q34,22 38,16M52,28Q48,22 52,16', 3.2, 0.9, steam)
  );
};
const star = (color = CHEESE) =>
  shape(H.curve(H.star(50, 50, 44, 17, 4)), color, 5) +
  tint(H.curve(H.star(47, 45, 24, 9, 4)), '#FFFFFF', 0.35);

module.exports = { ...H, INK, town, fromTown, bun, cheese, butter, cup, star };

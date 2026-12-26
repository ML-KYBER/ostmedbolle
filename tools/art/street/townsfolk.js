import { bun } from './bun.js';
import { arm } from './figures.js';
import {
  BARK,
  CHEESE,
  CREAM,
  CRUST,
  INK,
  LILAC,
  ORANGE,
  PAPER,
  PINK,
  PLUM,
  WOOD,
} from './paint.js';
import { box, curve, dot, drawn, line, num, ring, seeded, shape, soft, wobble } from './shapes.js';

export const blob = (cx, cy, rx, ry, bumps, random, amount = 1.6) =>
  curve(
    wobble(
      Array.from({ length: 30 }, (_, i) => {
        const t = (Math.PI * 2 * i) / 30;
        const k = 1 + 0.08 * Math.sin(t * bumps);
        return [cx + rx * k * Math.cos(t), cy + ry * k * Math.sin(t)];
      }),
      random,
      amount,
    ),
  );

export const crown = (random, cx, cy, rx, ry, color, light) =>
  shape(blob(cx, cy, rx, ry, 7, random), color, 3.6) +
  soft(blob(cx - rx * 0.3, cy - ry * 0.32, rx * 0.42, ry * 0.32, 5, random, 1), light, {
    opacity: '.55',
  }) +
  line(
    `M${num(cx - rx * 0.5)},${num(cy + ry * 0.1)}q6,-6 12,0M${num(cx + rx * 0.2)},${num(cy - ry * 0.3)}q6,-6 12,0M${num(cx + rx * 0.35)},${num(cy + ry * 0.35)}q6,-6 12,0`,
    2.2,
    INK,
    { opacity: '.3' },
  );

export const trunk = (random, x, top, bottom, w) =>
  shape(box(x - w / 2, top, x + w / 2, bottom, random, 18, 1), WOOD, 3.4) +
  line(`M${num(x - w * 0.15)},${num(top + 14)}L${num(x - w * 0.1)},${num(bottom - 12)}`, 1.8, INK, {
    opacity: '.3',
  });

export const tulip = (x, y, color) =>
  line(`M${x},${y}L${x},${y - 18}`, 2.4, '#3F7A4C') +
  shape(
    `M${x - 6},${y - 26}Q${x - 6},${y - 15} ${x},${y - 15}Q${x + 6},${y - 15} ${x + 6},${y - 26}L${x + 3},${y - 22}L${x},${y - 27}L${x - 3},${y - 22}Z`,
    color,
    1.8,
  );

export const holgerFigure = () => {
  const r = seeded(167);
  const shoeAt = (x, y) =>
    shape(
      drawn(
        [
          [x - 11, y - 2],
          [x + 12, y - 2],
          [x + 14, y + 10],
          [x - 12, y + 10],
        ],
        r,
        6,
        0.8,
      ),
      BARK,
      2.8,
    );
  const brow = flip => {
    const X = x => (flip ? 120 - x : x);
    return shape(
      `M${X(41)},73Q${X(44)},66 ${X(50)},69Q${X(54)},65 ${X(58)},70Q${X(53)},73 ${X(48)},72Q${X(44)},75 ${X(41)},73Z`,
      CREAM,
      1.8,
    );
  };
  const lens = x =>
    `<circle cx="${x}" cy="82" r="8" fill="#FFFFFF" opacity=".25"/>` + ring(x, 82, 8, 'none', 2.2);
  return (
    line('M47,112L45,140', 6.4) +
    line('M73,112L75,140', 6.4) +
    shoeAt(44, 142) +
    shoeAt(76, 142) +
    line('M14,104L9,152', 5.4) +
    line('M14,104L9,152', 2.6, WOOD) +
    line('M14,105Q13,95 20,96Q25,97 24,104', 5.4) +
    line('M14,105Q13,95 20,96Q25,97 24,104', 2.6, WOOD) +
    bun(r, 60, 118, 78, 'smile') +
    lens(49) +
    lens(71) +
    line('M57,81Q60,79 63,81', 2) +
    brow(false) +
    brow(true) +
    shape(
      'M60,88Q54,84 48,87Q42,90 39,96Q46,94 50,96Q55,97 60,92Q65,97 70,96Q74,94 81,96Q78,90 72,87Q66,84 60,88Z',
      CREAM,
      2,
    ) +
    shape('M27,68Q25,46 60,42Q93,41 96,62Q90,67 62,66Q42,66 27,68Z', '#8C7B6B', 3) +
    line('M40,62L50,48M54,62L64,46M68,62L78,47M82,63L89,52', 2, INK, { opacity: '.25' }) +
    shape('M22,71Q34,61 64,63L63,68Q44,68 25,76Z', '#7A6A5B', 2.8) +
    dot(60, 43, 3.2, '#6B5B4B', { stroke: INK, 'stroke-width': '1.8' }) +
    arm('M24,104Q17,106 15,111') +
    dot(15, 111, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' }) +
    arm('M96,104Q106,103 108,108') +
    shape(
      drawn(
        [
          [101, 108],
          [117, 108],
          [119, 128],
          [99, 128],
        ],
        r,
        6,
        0.6,
      ),
      PAPER,
      2.4,
    ) +
    line('M101,112L117,112', 1.6, INK, { opacity: '.35' }) +
    dot(108, 109, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' })
  );
};

export const luluFigure = () => {
  const r = seeded(173);
  const heel = x =>
    shape(
      drawn(
        [
          [x - 9, 139],
          [x + 10, 139],
          [x + 11, 149],
          [x - 10, 149],
        ],
        r,
        6,
        0.6,
      ),
      PINK,
      2.6,
    ) + line(`M${x + 7},149L${x + 7.5},153`, 4);
  const cup = corners => shape(drawn(corners, r, 6, 0.6), PLUM, 2.6);
  const band = 'M24,97Q21,55 60,55Q99,55 96,97';
  return (
    line('M51,112L49,140', 6.2) +
    line('M69,112L71,140', 6.2) +
    heel(48) +
    heel(72) +
    arm('M25,104Q14,108 21,115') +
    dot(21, 115, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' }) +
    arm('M95,103Q106,99 107,90') +
    ring(110, 79, 12.5, INK, 2) +
    `<circle cx="110" cy="79" r="8.4" fill="none" stroke="#5A4A42" stroke-width="1.2"/>` +
    ring(110, 79, 4.4, ORANGE, 1.6) +
    dot(110, 79, 1.3, CREAM) +
    dot(107, 90, 5, CRUST, { stroke: INK, 'stroke-width': '2.2' }) +
    bun(r, 60, 118, 76, 'smile') +
    line('M47,80.5L43.5,77.5', 1.8) +
    line('M49.5,79.4L48.5,75.6', 1.8) +
    line('M73,80.5L76.5,77.5', 1.8) +
    line('M70.5,79.4L71.5,75.6', 1.8) +
    shape('M54.2,89Q60,95.6 65.8,89Q60,91.6 54.2,89Z', '#E8467C', 1.6) +
    line(band, 6.4) +
    line(band, 3, LILAC) +
    cup([
      [13, 88],
      [27, 86],
      [29, 107],
      [15, 109],
    ]) +
    cup([
      [93, 86],
      [107, 88],
      [105, 109],
      [91, 107],
    ]) +
    line('M18,92L19,102', 1.6, CREAM, { opacity: '.5' }) +
    shape('M38,60L27,52L28,68Z', PINK, 2.2) +
    shape('M38,60L49,52L48,68Z', PINK, 2.2) +
    ring(38, 60, 3.6, PINK, 2)
  );
};

export const vogterFigure = () => {
  const r = seeded(181);
  const boot = x =>
    shape(
      drawn(
        [
          [x - 11, 147],
          [x + 12, 147],
          [x + 13, 156],
          [x - 11, 156],
        ],
        r,
        6,
        0.8,
      ),
      BARK,
      2.8,
    );
  const hood = 'M23,104Q18,52 60,50Q102,52 97,104';
  return (
    shape(
      drawn(
        [
          [60, 38],
          [84, 46],
          [98, 70],
          [104, 104],
          [110, 150],
          [60, 154],
          [10, 150],
          [16, 104],
          [22, 70],
          [36, 46],
        ],
        r,
        14,
        1,
      ),
      PLUM,
      3,
    ) +
    line('M40,120L36,148M80,120L84,148', 2, INK, { opacity: '.3' }) +
    boot(46) +
    boot(74) +
    dot(104, 46, 16, '#FFC25A', { opacity: '.3' }) +
    line('M104,156L104,58', 6.4) +
    line('M104,156L104,58', 3, WOOD) +
    line('M104,58L104,53', 2.4) +
    shape(
      drawn(
        [
          [97, 38],
          [111, 38],
          [113, 54],
          [95, 54],
        ],
        r,
        6,
        0.5,
      ),
      CHEESE,
      2.4,
    ) +
    line('M95,38L113,38M104,38L104,54', 2.2) +
    bun(r, 60, 120, 74, 'look') +
    line('M43,75L53,78', 3.2) +
    line('M77,75L67,78', 3.2) +
    line(hood, 8) +
    line(hood, 4.4, PLUM) +
    arm('M25,106Q12,98 11,86') +
    line('M6,77L6,71M10.5,75L10.5,68M15,77L15,71', 3.6) +
    line('M6,77L6,71M10.5,75L10.5,68M15,77L15,71', 1.6, CRUST) +
    ring(10.5, 81, 6.2, CRUST, 2.2) +
    arm('M95,106Q101,106 104,104') +
    ring(104, 104, 5, CRUST, 2.2)
  );
};

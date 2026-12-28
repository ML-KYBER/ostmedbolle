import { piece } from './host.js';
import { CHEESE, CREAM, INK, LEAF, ORANGE, WOOD } from './paint.js';
import {
  box,
  curve,
  dot,
  drawn,
  line,
  num,
  rect,
  ring,
  seeded,
  shape,
  snowCap,
  soft,
} from './shapes.js';

export const WALL = 704;
const SURFACE = 727;
const EDGE = 740;
const STREET = 760;
const STONE = '#D9CDB8';
const STONE_DARK = '#C9BBA2';
const WATER = 'var(--havn-vand-3, #53ABDF)';
const FOAM = 'var(--havn-skum, #F4FBFE)';

export const bend = (x, way, stone, liquid) => {
  const rim = curve(
    [
      [x + way * 7, 744],
      [x + way * 7, 721],
      [x + way * 34, WALL - 2],
      [x + way * 53, WALL - 2],
    ],
    false,
  );
  const pool = `M${x + way * 7},746L${x + way * 7},732Q${x + way * 10},707 ${x + way * 40},${WALL}V746Z`;
  return line(rim, 15) + line(rim, 9, stone) + soft(pool, liquid);
};

export const stoneEdge = (random, from, to, tones) => {
  const count = Math.round((to - from) / 38);
  const wide = (to - from) / count;
  return Array.from({ length: count }, (_, i) =>
    shape(
      box(from + i * wide, EDGE, from + (i + 1) * wide, STREET, random, 12, 1),
      tones[i % tones.length],
      2.8,
    ),
  ).join('');
};

export const drawbridge = (cx, half, hookX, hookY) => {
  const reach = y => half + (y - WALL) * 0.6;
  const across = y => `M${num(cx - reach(y))},${y}L${num(cx + reach(y))},${y}`;
  const deck = [
    [cx - half, WALL],
    [cx + half, WALL],
    [cx + reach(STREET), STREET],
    [cx - reach(STREET), STREET],
  ];
  const side = way => {
    const beam = `M${cx + way * half},${WALL + 3}L${num(cx + way * reach(755))},755`;
    const chain = `M${cx + way * hookX},${hookY}L${num(cx + way * reach(750))},750`;
    return (
      line(beam, 9) +
      line(beam, 4, '#A9714B') +
      line(chain, 6.4) +
      line(chain, 2.6, CREAM, { 'stroke-dasharray': '2 6.6' }) +
      ring(cx + way * hookX, hookY, 5, CHEESE, 2.4)
    );
  };
  return (
    shape(drawn(deck, seeded(397), 24, 1), WOOD, 3.2) +
    line([713, 723, 734, 746].map(across).join(''), 2.2, INK, { opacity: '.6' }) +
    side(-1) +
    side(1)
  );
};

const wave = (x, y) => `M${x},${y}q8,-7 16,0t16,0`;
const snow = (random, from, to) =>
  snowCap(
    [
      [from, EDGE - 4],
      [to, EDGE - 4],
      [to, EDGE + 4],
      [(from + to) / 2, EDGE + 1],
      [from, EDGE + 5],
    ],
    random,
  );

export const moat = () => {
  const r = seeded(389);
  return (
    bend(0, 1, STONE, WATER) +
    soft(rect(38, WALL, 510, 746), WATER) +
    soft(`M62,${WALL}H510V713H72Z`, INK, { opacity: '.2' }) +
    line(`M62,${WALL}L508,${WALL}`, 3.4) +
    line([wave(64, 734), wave(404, 721), wave(452, 732)].join(''), 2.6, FOAM) +
    line(`M72,${WALL + 3}q6,-7 12,0q6,-7 12,0q6,-7 10,0`, 3, FOAM) +
    stoneEdge(r, 0, 200, [STONE, STONE_DARK]) +
    stoneEdge(r, 400, 508, [STONE_DARK, STONE]) +
    snow(r, 2, 198) +
    snow(r, 402, 506)
  );
};

const ripple = (x, wide) =>
  line(`M${x - wide},${SURFACE + 1}q${wide / 2},5 ${wide},0t${wide},0`, 2.6, FOAM);
const hump = (x, wide, high) =>
  shape(
    `M${x - wide},${SURFACE + 1}Q${x - wide * 0.8},${SURFACE - high} ${x},${SURFACE - high}Q${x + wide * 0.8},${SURFACE - high} ${x + wide},${SURFACE + 1}`,
    LEAF,
    3,
  ) +
  line(
    `M${num(x - wide * 0.4)},${num(SURFACE - high * 0.62)}l3,7M${num(x + wide * 0.2)},${num(SURFACE - high * 0.62)}l3,7`,
    2,
    INK,
    { opacity: '.4' },
  ) +
  ripple(x, wide + 1);

export const serpent = () =>
  piece('orm-2', hump(138, 13, 22)) +
  piece('orm-3', hump(108, 12, 17)) +
  piece(
    'orm-4',
    shape('M37,728Q41,716 33,703Q50,702 53,713Q55,720 54,728', LEAF, 3) + ripple(46, 12),
  ) +
  piece(
    'orm-1',
    shape('M155,690l-9,-3l7,-6l-6,-7l10,0l2,-8l7,7Z', ORANGE, 2.4) +
      shape(
        curve(
          [
            [155, SURFACE + 1],
            [156, 706],
            [152, 690],
            [160, 676],
            [176, 672],
            [192, 680],
            [194, 692],
            [182, 698],
            [174, 700],
            [174, 712],
            [176, SURFACE + 1],
          ],
          false,
        ),
        LEAF,
        3,
      ) +
      dot(175, 684, 3.2, INK) +
      dot(176, 683, 1.1, CREAM) +
      dot(189, 685, 1.5, INK) +
      line('M192,692Q184,696 177,692', 2) +
      ripple(166, 13),
  );

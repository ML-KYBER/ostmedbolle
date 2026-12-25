import {
  FONDUE_HOT,
  HAZARD,
  drawn,
  hotCrack,
  line,
  num,
  rim,
  seeded,
  shape,
  soft,
} from './paint.js';

const rock = (seed, w, h, outline, cracks, cap) => {
  const r = seeded(seed);
  const base = h - 5;
  return (
    `<ellipse cx="${w / 2}" cy="${base}" rx="${w / 2 - 2}" ry="3" fill="${FONDUE_HOT}" opacity=".45"/>` +
    (body => rim(body, 3.6) + shape(body, HAZARD.rock, 3.6))(drawn(outline, r, 12, 0.8)) +
    soft(drawn(cap, r, 10, 0.6), HAZARD.top, { opacity: '.9' }) +
    cracks.map((d, i) => hotCrack(d, i ? 0.8 : 1)).join('') +
    line(`M${num(w * 0.14)},${num(base - 3)}L${num(w * 0.86)},${num(base - 3)}`, 3, FONDUE_HOT, {
      opacity: '.55',
    })
  );
};

export const rocks = [
  {
    name: 'sten-lille',
    w: 0.9,
    h: 0.8,
    ax: 45,
    ay: 75,
    draw: () =>
      rock(
        317,
        90,
        80,
        [
          [8, 76],
          [6, 54],
          [16, 30],
          [36, 14],
          [58, 16],
          [76, 32],
          [84, 56],
          [82, 76],
        ],
        ['M44,20L40,36L50,46L44,62L50,74', 'M50,46L66,52L72,66'],
        [
          [16, 32],
          [36, 17],
          [56, 19],
          [48, 28],
          [26, 38],
        ],
      ),
  },
  {
    name: 'sten-bred',
    w: 1.8,
    h: 0.8,
    ax: 90,
    ay: 75,
    draw: () =>
      rock(
        331,
        180,
        80,
        [
          [8, 76],
          [10, 50],
          [26, 28],
          [52, 18],
          [76, 26],
          [92, 36],
          [112, 20],
          [140, 16],
          [164, 34],
          [174, 58],
          [172, 76],
        ],
        ['M52,24L48,40L60,50L54,66L60,76', 'M132,20L126,36L138,48L132,64', 'M60,50L80,56L90,70'],
        [
          [26, 30],
          [52, 21],
          [72, 28],
          [56, 34],
          [34, 40],
        ],
      ),
  },
  {
    name: 'sten-hoej',
    w: 0.9,
    h: 1.7,
    ax: 45,
    ay: 165,
    draw: () =>
      rock(
        337,
        90,
        170,
        [
          [8, 166],
          [10, 120],
          [14, 74],
          [24, 34],
          [42, 12],
          [62, 22],
          [72, 60],
          [78, 110],
          [82, 166],
        ],
        ['M42,22L36,48L48,66L40,92L50,112L44,140L50,164', 'M48,66L62,78L64,98', 'M40,92L26,104'],
        [
          [16, 76],
          [26, 38],
          [42, 16],
          [40, 36],
          [26, 70],
        ],
      ),
  },
];

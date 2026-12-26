import { poly } from './castle-kit.js';
import { CREAM, INK } from './paint.js';
import { curve, dot, drawn, line, num, ring, seeded, shape, soft, wobble } from './shapes.js';
import { blob } from './townsfolk.js';

export const HAT = {
  pink: '#FF9AC8',
  pinkDark: '#E77FB0',
  toque: '#FFFDF7',
  toqueShade: '#E9DFCF',
  red: '#D63A3A',
  redDark: '#A82A30',
  iron: '#8C93A0',
  ironDark: '#5E6573',
  bone: '#F3E6CF',
  gold: '#E39A2B',
  goldDark: '#B8741A',
  goldLight: '#EFAE45',
  cheese: '#E8952A',
  rind: '#C97A1C',
  hole: '#B86A16',
  ruby: '#D63A3A',
  sapphire: '#3E7CC9',
  emerald: '#2E9E6B',
};

const domeY = x => 76 - 52 * Math.sqrt(Math.max(0, 1 - ((x - 70) / 58) ** 2));

export const brim = (half, lift = 0, count = 8) =>
  Array.from({ length: count + 1 }, (_, i) => {
    const x = 70 - half + (2 * half * i) / count;
    return [x, domeY(x) + 3 - lift];
  });

export const hatFest = () => {
  const r = seeded(457);
  const base = brim(25, 0, 6);
  const apex = [76, -30];
  const edge = (from, t) => [from[0] + (apex[0] - from[0]) * t, from[1] + (apex[1] - from[1]) * t];
  const canvasStripes = [0.2, 0.52]
    .map(t => {
      const a = edge(base[0], t);
      const b = edge(base[base.length - 1], t);
      const c = edge(base[base.length - 1], t + 0.15);
      const d = edge(base[0], t + 0.15);
      return soft(poly([a, b, c, d]), CREAM);
    })
    .join('');
  const cone = drawn([...base.slice().reverse(), apex], r, 10, 0.8);
  return (
    shape(cone, HAT.pink, 3.4) +
    canvasStripes +
    line(curve([edge(base[0], 0.08), edge(apex, 0), edge(base[0], 0.9)], false), 2.6, '#FFFFFF', {
      opacity: '.55',
    }) +
    `<path d="${cone}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>` +
    shape(blob(77, -35, 9, 8.5, 5, r, 0.8), CREAM, 3) +
    line('M73,-38q3,-3 7,-1', 1.8, INK, { opacity: '.35' })
  );
};

export const hatBager = () => {
  const r = seeded(461);
  const band = [...brim(32, 0, 8).reverse(), ...brim(32, 18, 8)];
  const cloth = drawn(
    [
      [36, 14],
      [28, -6],
      [34, -26],
      [50, -32],
      [62, -42],
      [80, -42],
      [92, -32],
      [108, -24],
      [112, -4],
      [104, 14],
    ],
    r,
    10,
    1,
  );
  return (
    shape(cloth, HAT.toque, 3.4) +
    line('M52,8L48,-24M70,8L70,-34M88,8L92,-24', 2.4, HAT.toqueShade) +
    line('M44,-20Q56,-34 70,-36', 3, '#FFFFFF') +
    shape(curve(band), HAT.toque, 3.4) +
    line(curve(brim(30, 9, 8), false), 2.2, HAT.toqueShade)
  );
};

export const hatNisse = () => {
  const r = seeded(463);
  const trimBottom = brim(34, 0, 8);
  const trimTop = brim(32, 14, 8);
  const body = drawn(
    [
      [40, 22],
      [50, -6],
      [66, -26],
      [88, -34],
      [108, -26],
      [120, -8],
      [118, 0],
      [104, -14],
      [92, -14],
      [98, 8],
      [100, 22],
    ],
    r,
    10,
    1,
  );
  return (
    shape(body, HAT.red, 3.4) +
    line('M58,-4Q70,-22 90,-26', 2.6, '#FF7B6E', { opacity: '.8' }) +
    line('M92,-12Q98,0 96,12', 2.4, HAT.redDark) +
    shape(curve(wobble([...trimBottom.reverse(), ...trimTop], r, 1.6)), CREAM, 3.4) +
    shape(blob(117, 3, 8.5, 8.5, 6, r, 1), CREAM, 3)
  );
};

export const hatViking = () => {
  const r = seeded(467);
  const horn = side => {
    const s = x => 70 + side * (x - 70);
    return (
      shape(
        `M${num(s(38))},${num(18)}Q${num(s(20))},${num(12)} ${num(s(16))},${num(-8)}Q${num(s(14))},${num(-22)} ${num(s(20))},${num(-36)}Q${num(s(24))},${num(-18)} ${num(s(30))},${num(-6)}Q${num(s(36))},${num(2)} ${num(s(44))},${num(4)}Z`,
        HAT.bone,
        3,
      ) +
      line(
        `M${num(s(19))},${num(-14)}L${num(s(28))},${num(-12)}M${num(s(18))},${num(-24)}L${num(s(25))},${num(-23)}`,
        2,
        INK,
        { opacity: '.45' },
      )
    );
  };
  const capBase = brim(36, 0, 10);
  const cap = drawn(
    [...capBase, [104, 10], [96, -10], [82, -20], [70, -22], [58, -20], [44, -10], [36, 10]],
    r,
    10,
    0.8,
  );
  const band = [...brim(37, 0, 8).reverse(), ...brim(36, 12, 8)];
  return (
    horn(-1) +
    horn(1) +
    shape(cap, HAT.iron, 3.4) +
    line('M70,-21L70,14', 6, HAT.ironDark) +
    line('M48,-6Q58,-18 70,-19', 2.6, '#C3C8D2', { opacity: '.85' }) +
    shape(curve(band), HAT.ironDark, 3.2) +
    [42, 56, 70, 84, 98].map(x => ring(x, domeY(x) - 3, 2.4, '#C3C8D2', 1.6)).join('') +
    ring(70, -10, 2.2, '#C3C8D2', 1.6) +
    ring(70, 2, 2.2, '#C3C8D2', 1.6)
  );
};

export const hatOst = () => {
  const r = seeded(479);
  const base = brim(36, 0, 8);
  const front = drawn([...base, [108, -30]], r, 12, 0.8);
  const top = drawn(
    [
      [34, base[0][1] - 1],
      [108, -30],
      [98, -40],
      [26, 20],
    ],
    r,
    12,
    0.8,
  );
  return (
    shape(top, HAT.rind, 3.4) +
    shape(front, HAT.cheese, 3.4) +
    `<ellipse cx="84" cy="2" rx="7" ry="5.5" fill="${HAT.hole}" stroke="${INK}" stroke-width="2"/>` +
    `<ellipse cx="62" cy="18" rx="5" ry="4" fill="${HAT.hole}" stroke="${INK}" stroke-width="1.8"/>` +
    `<ellipse cx="98" cy="-16" rx="4" ry="3.4" fill="${HAT.hole}" stroke="${INK}" stroke-width="1.8"/>` +
    `<ellipse cx="94" cy="20" rx="4.4" ry="3.6" fill="${HAT.hole}" stroke="${INK}" stroke-width="1.8"/>` +
    line('M44,22L100,-26', 2.6, HAT.goldLight, { opacity: '.8' })
  );
};

export const hatKrone = () => {
  const bottom = brim(37, 0, 10);
  const top = brim(36, 24, 10);
  const tips = [
    [34, -14],
    [52, -24],
    [70, -34],
    [88, -24],
    [106, -14],
  ];
  const valleys = [43, 61, 79, 97].map(x => [x, domeY(x) - 18]);
  const crownPoints = [
    top[0],
    tips[0],
    valleys[0],
    tips[1],
    valleys[1],
    tips[2],
    valleys[2],
    tips[3],
    valleys[3],
    tips[4],
    top[top.length - 1],
  ];
  return (
    shape(poly([...bottom.slice().reverse(), ...crownPoints]), HAT.gold, 3.4) +
    line(curve(top, false), 3, HAT.goldDark) +
    line('M44,4L52,-18M64,0L70,-26', 2.4, HAT.goldLight, { opacity: '.9' }) +
    tips.map(([x, y], i) => ring(x, y - 3, i === 2 ? 5.5 : 4.4, HAT.goldLight, 2.4)).join('') +
    ring(70, 14, 6, HAT.ruby, 2.4) +
    ring(48, domeY(48) - 9, 4.4, HAT.sapphire, 2.2) +
    ring(92, domeY(92) - 9, 4.4, HAT.sapphire, 2.2) +
    ring(34, domeY(34) - 8, 3, HAT.emerald, 2) +
    ring(106, domeY(106) - 8, 3, HAT.emerald, 2) +
    dot(68, 12, 1.8, '#FFFFFF', { opacity: '.8' })
  );
};

export const HATS = [
  { id: 'fest', draw: hatFest },
  { id: 'bager', draw: hatBager },
  { id: 'nisse', draw: hatNisse },
  { id: 'viking', draw: hatViking },
  { id: 'ost', draw: hatOst },
  { id: 'krone', draw: hatKrone },
];

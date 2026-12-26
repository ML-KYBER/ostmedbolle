import * as H from './hand.js';
import { small } from './wares.js';
import { rock, plinth, theSix } from './six-rocks.js';
import seagulls from './gulls.js';

const { C, INK, num, seeded, drawn, shape, soft, line, dot, move } = H;
const gulls = new Map(seagulls.map(([id, , draw]) => [id, draw]));

const SUN = [418, 150];
const FOG = '#FBF8F4';
const FOG_SHADE = '#DCD9E8';
const FOG_LINE = '#8F88AE';

const sky = () => {
  const [x, y] = SUN;
  const disc = (a, color) => soft(H.curve(H.oval(x, y, a, a * 0.94, 34)), color);
  const rays = Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2 + 0.09;
    const w = 0.075;
    const at = (angle, d) => `${num(x + d * Math.cos(angle))},${num(y + d * Math.sin(angle))}`;
    return `M${at(a - w * 0.5, 92)}L${at(a - w, 520)}L${at(a + w, 520)}L${at(a + w * 0.5, 92)}Z`;
  }).join('');
  return (
    soft('M0,0H600V400H0Z', '#6FB4E0') +
    disc(330, '#8FCBEC') +
    disc(248, '#B9E1F3') +
    disc(178, '#E3F0E6') +
    disc(126, '#FFF1BE') +
    soft(rays, '#FFF6D2', { opacity: '.42' }) +
    disc(98, '#FFE488') +
    disc(82, '#FFF3C0')
  );
};

const far = () =>
  soft(
    'M0,262Q20,250 50,252T96,262ZM548,262L552,212H562L566,262ZM548,212H566V206H548ZM551,206V196H563V206ZM549,197L557,186L565,197Z',
    '#7FB3D6',
  ) + soft('M552,226H562.500L563.300,238H551ZM550,250H564.500L565.500,262H549Z', '#A9CFE6');

const sea = () => {
  const wave = (x, y, s, color, width = 2.6) =>
    line(
      `M${x},${y}q${num(8 * s)},${num(-6 * s)} ${num(16 * s)},0t${num(16 * s)},0`,
      num(width * s),
      color,
    );
  return (
    soft('M0,260H600V400H0Z', '#74C3EF') +
    soft('M0,282Q90,275 200,282T420,281T600,279V400H0Z', C.sea) +
    soft('M0,322Q100,313 220,323T460,320T600,318V400H0Z', C.seaDeep) +
    soft(
      'M352,262H484L500,270H338ZM330,276H378L372,281H322ZM470,275H524L532,280H478ZM300,292H350L344,297H292ZM498,290H556L564,296H504Z',
      '#FFE9A0',
      { opacity: '.85' },
    ) +
    [
      [28, 274, 0.7],
      [120, 270, 0.6],
      [226, 275, 0.7],
      [70, 300, 1],
      [250, 306, 0.9],
      [560, 306, 0.9],
      [18, 334, 1.2],
      [262, 348, 1.2],
      [230, 384, 1.3],
      [560, 346, 1.1],
    ]
      .map(([x, y, s]) => wave(x, y, s, '#F4FBFE'))
      .join('') +
    [
      [150, 316, 1],
      [286, 372, 1.2],
      [558, 378, 1.1],
    ]
      .map(([x, y, s]) => wave(x, y, s, '#256FA8'))
      .join('')
  );
};

const bank = (d, dx, curls) =>
  soft(d, FOG_SHADE) +
  move(dx, -9, soft(d, FOG)) +
  line(d, 2.8, FOG_LINE) +
  line(curls, 2.4, FOG_LINE, { opacity: '.65' });

const fogBehind = () =>
  soft(
    'M0,262Q-6,236 20,232Q28,214 52,220Q72,204 94,220Q122,214 130,234Q158,232 162,252Q168,262 150,266H0Z',
    FOG,
    { opacity: '.92' },
  ) +
  line('M18,250q10,-7 20,0t20,0M84,240q10,-7 20,0t18,0', 2.4, FOG_LINE, { opacity: '.5' }) +
  soft('M600,250Q596,230 574,234Q560,222 542,232Q522,232 520,250Q508,262 526,267H600Z', FOG, {
    opacity: '.7',
  });

const fogTop = () =>
  bank(
    'M-10,-10V128Q8,142 28,126Q44,140 62,124Q70,104 56,94Q84,98 94,78Q98,62 84,54Q118,60 130,38Q136,22 122,12Q150,14 160,-10Z',
    -9,
    'M8,112q8,8 16,0q6,-10 -4,-12M66,82q10,4 14,-6M100,44q10,2 12,-8',
  ) +
  bank(
    'M610,-10V170Q592,180 580,164Q560,166 558,148Q560,136 572,132Q548,132 542,112Q542,98 556,92Q532,88 532,66Q536,52 550,50Q524,44 526,20Q528,4 540,-10Z',
    9,
    'M588,150q-8,6 -14,-2M572,112q-10,4 -14,-6M562,70q-10,2 -12,-8',
  );

const boat = () =>
  `<g transform="translate(204 172) scale(.46)">` +
  ['mast', 'sejl-ost', 'vimpel-roed', 'jolle'].map(id => small(id, 0, 0, 1, 1.5)).join('') +
  `</g>` +
  line('M208,298q8,-7 16,0t16,0t16,0t16,0t16,0t16,0t16,0t16,0t16,0', 4, '#F4FBFE') +
  line('M351,264Q366,284 378,282', 5) +
  line('M351,264Q366,284 378,282', 2.2, C.rope);

const thief = () => {
  const art = gulls.get('maage-flyv-1')();
  return (
    line('M150,62Q176,40 206,48M144,82Q160,70 176,68', 3, '#FFFFFF', {
      'stroke-dasharray': '9 8',
      opacity: '.95',
    }) + `<g transform="translate(192 -6) rotate(16 60 80) scale(.98)">${art}</g>`
  );
};

const shore = r => {
  const ground = drawn(
    [
      [-14, 420],
      [-14, 356],
      [14, 362],
      [44, 368],
      [92, 371],
      [150, 371],
      [188, 374],
      [214, 384],
      [228, 402],
      [222, 420],
    ],
    r,
    20,
    1.6,
  );
  return (
    line('M196,382q10,-8 20,0t20,0t20,0', 4.4, '#F4FBFE') +
    shape(ground, '#A3ADC0', 3.4) +
    soft('M-10,384Q80,396 150,390Q200,388 226,402L222,420H-10Z', '#7F8AA3') +
    line('M20,372Q60,378 104,378M150,380l22,3', 2.6, '#CDD4E0') +
    line('M60,390l14,4M180,392l12,4M26,388l-8,4', 2, INK, { opacity: '.35' }) +
    line('M8,362q-3,-14 -9,-20M12,362V338M16,363q2,-13 9,-19M20,364q5,-8 11,-10', 3, C.leafDark) +
    `<g transform="translate(206 369) scale(.17)">${line('M-40,20L-66,40M-30,34L-46,56M40,20L66,40M30,34L46,56M-40,-10Q-70,-20 -62,-44M40,-10Q70,-20 62,-44', 18)}${line('M-14,-30V-50M14,-30V-50', 12)}${shape('M-52,0Q-44,-34 0,-34Q44,-34 52,0Q36,36 0,36Q-36,36 -52,0Z', C.orange, 13)}${dot(-14, -54, 10, INK)}${dot(14, -54, 10, INK)}</g>`
  );
};

const postcard = () => {
  const r = seeded(7507);
  return (
    sky() +
    far() +
    sea() +
    fogBehind() +
    boat() +
    rock(r) +
    plinth(r) +
    theSix(r) +
    fogTop() +
    thief() +
    shore(r)
  );
};

export default [['postkort', '0 0 600 400', postcard]];

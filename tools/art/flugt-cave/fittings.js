import {
  BARK,
  CAVE,
  CHEESE,
  CREAM,
  EMBER,
  FONDUE_HOT,
  HAZARD,
  HOT,
  INK,
  PAPER,
  RECORD_CLOTH,
  WOOD,
  curve,
  dot,
  horizontal,
  line,
  oval,
  rim,
  ring,
  seeded,
  shape,
  soft,
  wobble,
} from './paint.js';

export const lantern = () =>
  dot(45, 56, 40, EMBER, { opacity: '.16' }) +
  dot(45, 58, 26, FONDUE_HOT, { opacity: '.22' }) +
  `<circle cx="45" cy="10" r="4" fill="none" stroke="${HAZARD.rim}" stroke-width="8"/>` +
  rim('M30,15L60,15L67,26L23,26Z', 3) +
  rim('M28,26L62,26L62,80L28,80Z', 3) +
  rim('M23,80L67,80L59,90L31,90Z', 3) +
  `<circle cx="45" cy="91" r="3" fill="${HAZARD.rim}" stroke="${HAZARD.rim}" stroke-width="9"/>` +
  `<path d="M28,26L62,26L62,80L28,80Z" fill="${CAVE.dark}"/>` +
  ring(45, 10, 4, 'none', 3) +
  shape('M30,15L60,15L67,26L23,26Z', HAZARD.body, 3) +
  shape('M28,26L62,26L62,80L28,80Z', EMBER, 3, { 'fill-opacity': '.55' }) +
  shape('M45,44Q56,58 51,70Q45,76 39,70Q34,58 45,44Z', FONDUE_HOT, 2.4) +
  soft('M45,54Q51,62 48,69Q45,72 42,69Q39,62 45,54Z', HOT.core) +
  line('M36,26L36,80M45,26L45,40M54,26L54,80', 3, INK) +
  shape('M23,80L67,80L59,90L31,90Z', HAZARD.body, 3) +
  ring(45, 91, 3, HAZARD.body, 2.4) +
  line('M31,30L31,74', 2, HOT.core, { opacity: '.6' });

export const dripstone = up => {
  const r = seeded(up ? 347 : 349);
  const taper = [
    [118, 600],
    [116, 660],
    [108, 720],
    [96, 780],
    [82, 840],
    [72, 888],
    [64, 850],
    [50, 790],
    [36, 726],
    [26, 662],
    [22, 600],
  ];
  const tip = curve(wobble(taper, r, 0.6), false);
  const outlinePath = `M22,-10L118,-10L118,600${tip.replace(/^M[^QL]+/, '')}L22,600Z`;
  const id = up ? 'g-drypsten-op' : 'g-drypsten-ned';
  const content =
    horizontal(id, 22, 118, [
      [0, HAZARD.top],
      [0.35, HAZARD.rock],
      [1, CAVE.rock],
    ]) +
    rim(outlinePath, 3.6) +
    `<path d="${outlinePath}" fill="url(#${id})"/>` +
    line('M44,-10L44,640M70,-10L70,700M96,-10L96,660', 2, INK, { opacity: '.22' }) +
    line('M30,-10L30,620', 3, HAZARD.rim, { opacity: '.7' }) +
    line('M30,700Q40,760 60,800', 4, EMBER, { opacity: '.25' }) +
    line('M34,690Q46,770 66,850', 2, EMBER, { opacity: '.8' }) +
    line('M110,700Q100,780 76,860', 2, FONDUE_HOT, { opacity: '.7' }) +
    line(`M22,-10L22,600`, 3.6) +
    line(`M118,-10L118,600`, 3.6) +
    soft('M58,826Q72,838 86,820L72,890Z', FONDUE_HOT) +
    soft('M64,846Q72,852 80,842L72,884Z', HOT.core, { opacity: '.85' }) +
    line(tip, 3.6) +
    (up
      ? ''
      : shape('M70,884Q78,894 70,898Q62,894 70,884Z', FONDUE_HOT, 2) + dot(70, 893, 1.6, HOT.core));
  return up ? `<g transform="matrix(1 0 0 -1 0 900)">${content}</g>` : content;
};

const flag = (cloth, mark) =>
  shape(curve(wobble(oval(24, 163, 18, 4, 14), seeded(353), 0.6)), CAVE.rock, 2.6) +
  line('M24,166L24,12', 7.4) +
  line('M24,166L24,12', 3.8, WOOD) +
  ring(24, 10, 4.4, mark, 2.4) +
  shape('M27,16L84,19L72,38L84,57L27,54Z', cloth, 3) +
  line('M30,48L68,50', 2, BARK, { opacity: '.25' });

export const flags = [
  { name: 'flag-rekord', w: 0.9, h: 1.7, ax: 24, ay: 166, draw: () => flag(RECORD_CLOTH, CREAM) },
  { name: 'flag-dag', w: 0.9, h: 1.7, ax: 24, ay: 166, draw: () => flag(PAPER, CHEESE) },
];

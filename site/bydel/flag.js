import { createSvg } from './dom.js';
import { PALETTE, flagDesign } from './flag-design.js';

const WIDTH = 90;
const HEIGHT = 60;

const rect = (x, y, width, height, fill) => createSvg('rect', { x, y, width, height, fill });
const polygon = (points, fill) => createSvg('polygon', { points, fill });

// The second colour of a flag, laid over the first.
const PATTERNS = {
  horizontalStripes: colour => [rect(0, 20, WIDTH, 20, colour)],
  verticalStripes: colour => [rect(30, 0, 30, HEIGHT, colour)],
  cross: colour => [rect(24, 0, 12, HEIGHT, colour), rect(0, 24, WIDTH, 12, colour)],
  diagonal: colour => [polygon('0,60 0,36 54,0 90,0 90,24 36,60', colour)],
  chevron: colour => [polygon('0,0 56,30 0,60', colour)],
};

const fieldFor = (design, [first, second]) => {
  const group = createSvg('g');
  group.append(rect(0, 0, WIDTH, HEIGHT, first), ...PATTERNS[design.pattern](second));
  return group;
};

const outline = { stroke: PALETTE.ink, 'stroke-width': 2.4, 'stroke-linejoin': 'round' };

const dot = (cx, cy, r) => createSvg('circle', { cx, cy, r, fill: PALETTE.ink });

const EMBLEMS = {
  bun: fill => [
    createSvg('path', { d: 'M30 38a15 14 0 0 1 30 0z', fill, ...outline }),
    createSvg('rect', { x: 28, y: 38, width: 34, height: 7, rx: 3.5, fill, ...outline }),
    dot(40, 30, 1.4),
    dot(46, 26, 1.4),
    dot(52, 31, 1.4),
  ],
  cheese: fill => [
    createSvg('path', { d: 'M28 42h34V24z', fill, ...outline }),
    dot(53, 36, 2.3),
    dot(44, 38.5, 1.6),
    dot(55, 29, 1.4),
  ],
  initial: (fill, initial) => {
    const letter = createSvg('text', {
      x: 45,
      y: 40,
      'text-anchor': 'middle',
      'font-size': 29,
      fill: PALETTE.ink,
      class: 'flag-bogstav',
    });
    letter.textContent = initial;
    return [createSvg('circle', { cx: 45, cy: 30, r: 17, fill, ...outline }), letter];
  },
};

const emblemFor = (design, fill) => {
  const group = createSvg('g');
  group.append(...EMBLEMS[design.emblem](fill, design.initial));
  return group;
};

export function createFlag(name, label) {
  const design = flagDesign(name),
    [first, second, third] = design.colours.map(colour => PALETTE[colour]),
    flag = createSvg('svg', {
      class: 'flag',
      viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
      role: label ? 'img' : 'presentation',
      focusable: 'false',
    });
  if (label) flag.setAttribute('aria-label', label);
  else flag.setAttribute('aria-hidden', 'true');
  flag.append(
    fieldFor(design, [first, second]),
    emblemFor(design, third),
    createSvg('rect', {
      x: 1.2,
      y: 1.2,
      width: WIDTH - 2.4,
      height: HEIGHT - 2.4,
      rx: 5,
      fill: 'none',
      stroke: PALETTE.ink,
      'stroke-width': 2.4,
    }),
  );
  return flag;
}

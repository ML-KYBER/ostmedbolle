import { PALETTE, flagDesign } from './flag-design.js';

const NAMESPACE = 'http://www.w3.org/2000/svg';
const WIDTH = 90;
const HEIGHT = 60;

const svg = (tag, attributes = {}) => {
  const node = document.createElementNS(NAMESPACE, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
};

const rect = (x, y, width, height, fill) => svg('rect', { x, y, width, height, fill });
const polygon = (points, fill) => svg('polygon', { points, fill });

const fieldFor = (design, [first, second]) => {
  const group = svg('g');
  group.append(rect(0, 0, WIDTH, HEIGHT, first));
  if (design.pattern === 'horizontalStripes') group.append(rect(0, 20, WIDTH, 20, second));
  else if (design.pattern === 'verticalStripes') group.append(rect(30, 0, 30, HEIGHT, second));
  else if (design.pattern === 'cross')
    group.append(rect(24, 0, 12, HEIGHT, second), rect(0, 24, WIDTH, 12, second));
  else if (design.pattern === 'diagonal')
    group.append(polygon('0,60 0,36 54,0 90,0 90,24 36,60', second));
  else group.append(polygon('0,0 56,30 0,60', second));
  return group;
};

const outline = { stroke: PALETTE.ink, 'stroke-width': 2.4, 'stroke-linejoin': 'round' };

const emblemFor = (design, fill) => {
  const group = svg('g');
  if (design.emblem === 'bun') {
    group.append(
      svg('path', { d: 'M30 38a15 14 0 0 1 30 0z', fill, ...outline }),
      svg('rect', { x: 28, y: 38, width: 34, height: 7, rx: 3.5, fill, ...outline }),
      svg('circle', { cx: 40, cy: 30, r: 1.4, fill: PALETTE.ink }),
      svg('circle', { cx: 46, cy: 26, r: 1.4, fill: PALETTE.ink }),
      svg('circle', { cx: 52, cy: 31, r: 1.4, fill: PALETTE.ink }),
    );
  } else if (design.emblem === 'cheese') {
    group.append(
      svg('path', { d: 'M28 42h34V24z', fill, ...outline }),
      svg('circle', { cx: 53, cy: 36, r: 2.3, fill: PALETTE.ink }),
      svg('circle', { cx: 44, cy: 38.5, r: 1.6, fill: PALETTE.ink }),
      svg('circle', { cx: 55, cy: 29, r: 1.4, fill: PALETTE.ink }),
    );
  } else {
    const letter = svg('text', {
      x: 45,
      y: 40,
      'text-anchor': 'middle',
      'font-size': 29,
      fill: PALETTE.ink,
      class: 'flag-bogstav',
    });
    letter.textContent = design.initial;
    group.append(svg('circle', { cx: 45, cy: 30, r: 17, fill, ...outline }), letter);
  }
  return group;
};

export function createFlag(name, label) {
  const design = flagDesign(name),
    [first, second, third] = design.colours.map(colour => PALETTE[colour]),
    flag = svg('svg', {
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
    svg('rect', {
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

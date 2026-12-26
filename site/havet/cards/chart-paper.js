import { symbolUse } from '../game/art.js';
import { makeSvg } from '../../assets/js/core/elements.js';

export const PAPER = { width: 700, height: 760 };

export const spot = ({ x, z }) => ({ x: x + 350, y: z + 660 });

const piece = (id, x, y, width, height, className = '') => {
  const node = symbolUse('ting', id, className);
  for (const [name, value] of Object.entries({ x, y, width, height }))
    node.setAttribute(name, value);
  return node;
};

const WAVES = [
  [200, 90],
  [470, 70],
  [40, 270],
  [300, 210],
  [430, 280],
  [620, 260],
  [55, 500],
  [250, 440],
  [460, 390],
  [620, 440],
  [170, 560],
  [400, 570],
  [560, 610],
  [220, 660],
];

const SOUNDINGS = [
  [150, 190, 12],
  [290, 120, 31],
  [500, 215, 18],
  [640, 330, 9],
  [300, 320, 22],
  [90, 340, 7],
  [460, 450, 14],
  [250, 505, 6],
  [360, 540, 4],
  [520, 560, 11],
  [130, 640, 3],
];

const tickedEdge = (x1, y1, x2, y2) =>
  makeSvg('line', { x1, y1, x2, y2, class: 'kort-ramme-tern' });

export const pencilRing = (x, y, r) => {
  const wide = r * 1.08,
    tall = r * 0.92;
  return makeSvg('path', {
    class: 'kort-blyant',
    d: `M${x - wide},${y + 4}C${x - wide},${y - tall * 1.15} ${x + wide * 0.9},${y - tall * 1.2} ${x + wide},${y - 4}C${x + wide * 1.08},${y + tall} ${x - wide * 0.7},${y + tall * 1.2} ${x - wide * 0.96},${y - 8}`,
  });
};

export const paper = () => {
  const { width, height } = PAPER,
    root = makeSvg('svg', {
      class: 'kort-papir',
      viewBox: `0 0 ${width} ${height}`,
      'aria-hidden': 'true',
      focusable: 'false',
    });
  root.append(
    makeSvg('rect', { width, height, class: 'kort-ark' }),
    makeSvg('rect', { x: 22, y: 22, width: width - 44, height: height - 44, class: 'kort-vand' }),
  );
  for (let x = 110; x < width - 40; x += 120)
    root.append(makeSvg('line', { x1: x, y1: 24, x2: x, y2: height - 24, class: 'kort-net' }));
  for (let y = 100; y < height - 40; y += 120)
    root.append(makeSvg('line', { x1: 24, y1: y, x2: width - 24, y2: y, class: 'kort-net' }));
  for (const [x, y] of WAVES) root.append(piece('kort-boelger', x, y, 56, 28));
  for (const [x, y, depth] of SOUNDINGS) {
    const text = makeSvg('text', { x, y, class: 'kort-lod' });
    text.textContent = depth;
    root.append(text);
  }
  root.append(
    makeSvg('path', {
      class: 'kort-land',
      d: 'M22,700Q120,676 220,690T300,668H400Q430,692 520,686T678,694V738H22Z',
    }),
    makeSvg('rect', { x: 340, y: 646, width: 20, height: 26, class: 'kort-bro' }),
    piece('kort-rose', 36, 36, 140, 140),
    piece('kort-krakost', 540, 500, 120, 82),
    makeSvg('rect', { x: 10, y: 10, width: width - 20, height: height - 20, class: 'kort-ramme' }),
    tickedEdge(16, 16, width - 16, 16),
    tickedEdge(width - 16, 16, width - 16, height - 16),
    tickedEdge(width - 16, height - 16, 16, height - 16),
    tickedEdge(16, height - 16, 16, 16),
    makeSvg('rect', {
      x: 22,
      y: 22,
      width: width - 44,
      height: height - 44,
      class: 'kort-ramme-inde',
    }),
  );
  return root;
};

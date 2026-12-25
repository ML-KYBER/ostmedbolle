import { poly } from './castle-kit.js';
import { CHEESE, CREAM, INK, LEAF, ORANGE, WOOD } from './paint.js';
import { box, bulbs, dot, drawn, line, shape, snowCap, soft, sparkle } from './shapes.js';
import { cloud } from './sky.js';

export const castleSky = () => {
  const cloudAt = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">${cloud(7)}</g>`;
  return (
    cloudAt(440, 36, 0.8) +
    cloudAt(790, 120, 0.7) +
    sparkle(30, 150, 9, CHEESE, 2.4) +
    sparkle(560, 60, 7, CHEESE, 2.2) +
    sparkle(930, 90, 8, CHEESE, 2.4) +
    dot(250, 80, 3, CREAM) +
    dot(880, 190, 3, CREAM) +
    dot(40, 50, 3, CREAM)
  );
};

export const castleMountains = r => {
  const ridge = pts =>
    shape(drawn(pts, r, 22, 1.6), 'var(--silhuet, #BCCBD9)', 3.2) +
    line(
      pts
        .filter((_, i) => i % 2 === 1 && i < pts.length - 2)
        .map(([x, y]) => `M${x},${y + 6}L${x - 16},${y + 52}M${x},${y + 6}L${x + 14},${y + 44}`)
        .join(''),
      2,
      'var(--silhuet-kant, #93A7BA)',
    ) +
    snowCap(
      pts
        .filter((_, i) => i % 2 === 1 && i < pts.length - 2)
        .flatMap(([x, y]) => [
          [x - 14, y + 18],
          [x, y - 3],
          [x + 14, y + 18],
          [x + 4, y + 14],
          [x - 3, y + 21],
          [x - 9, y + 14],
        ])
        .slice(0, 6),
      r,
    );
  return ridge([
    [760, 540],
    [812, 440],
    [862, 372],
    [900, 440],
    [960, 540],
  ]);
};

export const castleBanner = r =>
  line('M168,146L432,146', 6) +
  line('M168,146L432,146', 3, WOOD) +
  dot(166, 146, 5, CHEESE, { stroke: INK, 'stroke-width': '2.4' }) +
  dot(434, 146, 5, CHEESE, { stroke: INK, 'stroke-width': '2.4' }) +
  line('M200,146L200,152M400,146L400,152', 3) +
  `<g transform="translate(3 3)">${soft(
    poly([
      [180, 150],
      [420, 150],
      [420, 200],
      [180, 200],
    ]),
    INK,
  )}</g>` +
  shape(
    drawn(
      [
        [180, 150],
        [420, 150],
        [420, 200],
        [180, 200],
      ],
      r,
      30,
      1,
    ),
    CREAM,
    3.4,
  ) +
  shape(
    poly([
      [204, 202],
      [216, 202],
      [216, 224],
      [210, 218],
      [204, 224],
    ]),
    ORANGE,
    2.4,
  ) +
  shape(
    poly([
      [384, 202],
      [396, 202],
      [396, 224],
      [390, 218],
      [384, 224],
    ]),
    ORANGE,
    2.4,
  );

export const castleGround = r =>
  shape(box(0, 748, 960, 760, r, 40, 1.4), LEAF, 3) +
  line('M520,756L548,756M610,753L640,753M720,756L756,756M860,753L890,753', 2.4, INK, {
    opacity: '.3',
  });

export const castleGarland = r => {
  const lightsRow = (points, y) =>
    bulbs(
      points.map((x, i) => [x, y + (i % 2 ? 9 : 0)]),
      ['gul', 'roed', 'blaa', 'lyseroed'],
      r,
    );
  return (
    lightsRow([196, 226, 256, 286, 316, 346, 376, 404], 280) +
    lightsRow([684, 716, 756, 796, 836, 876, 916, 950], 522)
  );
};

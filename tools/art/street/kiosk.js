import { bun } from './bun.js';
import { FELT, FELT_DARK, RED, poly, shade, spire } from './castle-kit.js';
import { hatBager, hatFest, hatKrone, hatNisse, hatOst, hatViking } from './hats.js';
import { piece } from './host.js';
import { stripes } from './house-parts.js';
import { CHEESE, CREAM, INK, ORANGE, PAPER, PINK, PLUM, SKY, WOOD } from './paint.js';
import { box, bulbs, line, num, seeded, shape, snowCap, soft } from './shapes.js';

const resized = (art, x, y, scale, weight) =>
  `<g transform="translate(${num(x)} ${num(y)}) scale(${scale})">${art.replace(/stroke-width="([\d.]+)"/g, (_, width) => `stroke-width="${num((width * weight) / scale)}"`)}</g>`;

const kioskShelves = () =>
  [
    [hatFest, 47, 271, 0.6],
    [hatBager, 87, 271, 0.46],
    [hatNisse, 122, 271, 0.41],
    [hatViking, 48, 335, 0.36],
    [hatOst, 88, 335, 0.45],
    [hatKrone, 127, 335, 0.45],
  ]
    .map(([hat, x, shelf, scale]) =>
      resized(hat(), x - 70 * scale, shelf - 39 * scale, scale, 0.62),
    )
    .join('') + line('M28,272L146,272M28,336L146,336', 4.4, WOOD);

const hatter = random => {
  const tape = 'M176,286Q195,298 214,286';
  return (
    bun(random, 195, 304, 52, 'smile') +
    line(tape, 7) +
    line(tape, 4, '#FFE08A') +
    line('M181,290L180,302M209,290L210,302', 7) +
    line('M181,290L180,302M209,290L210,302', 4, '#FFE08A') +
    line('M188,291.4L187,294M195,292L195,295M202,291.4L203,294', 1.4) +
    piece(
      'hat',
      shape(box(183, 249, 207, 269, random, 10, 0.8), PLUM, 2.8) +
        line('M184.6,264L205.4,264', 4, ORANGE) +
        shape(box(176, 267, 214, 273, random, 10, 0.6), PLUM, 2.8),
    )
  );
};

const hatBoxes = random =>
  [
    [164, 384, 228, 420, CHEESE, ORANGE],
    [173, 352, 219, 384, SKY, CREAM],
  ]
    .map(
      ([x1, y1, x2, y2, side, band]) =>
        shape(box(x1 + 3, y1 + 8, x2 - 3, y2, random, 16, 0.8), side, 2.8) +
        shape(
          poly([
            [195 - 5, y1 + 8],
            [195 + 5, y1 + 8],
            [195 + 5, y2],
            [195 - 5, y2],
          ]),
          band,
          2,
        ) +
        shape(box(x1, y1, x2, y1 + 10, random, 16, 0.8), side, 2.8),
    )
    .join('') +
  shape('M195,352Q181,340 184,350Q186,356 195,352Q204,356 206,350Q209,340 195,352Z', CREAM, 2.2);

const kioskHatch = random =>
  shape(box(160, 214, 230, 302, random, 20, 1.2), 'var(--entre, #2A1C14)', 3.4) +
  soft('M166,220L224,220L224,302L166,302Z', 'var(--entre-lys, #4A3324)', { opacity: '.8' }) +
  hatter(seeded(977)) +
  shape(box(154, 301, 236, 314, random, 20, 0.8), WOOD, 3) +
  shape('M150,232L154,206L234,206L238,232Z', RED, 3) +
  stripes(154, 206, 234, 232, 4, RED, CREAM) +
  line('M150,232L154,206L234,206L238,232Z', 3.2) +
  Array.from(
    { length: 4 },
    (_, i) =>
      `<path d="M${num(150 + i * 22)},232A11,8 0 0 0 ${num(172 + i * 22)},232Z" fill="${i % 2 ? CREAM : RED}" stroke="${INK}" stroke-width="2.6"/>`,
  ).join('') +
  hatBoxes(random);

export const kiosk = () => {
  const r = seeded(173);
  return (
    spire(r, 120, 128, 116, 58, FELT, false) +
    piece('hjelm', resized(hatViking(), -2.5, 13, 1.75, 1.15), { up: 60 }) +
    shape(box(10, 124, 230, 148, r, 30, 1.2), `var(--mur-to, ${FELT_DARK})`, 3.4) +
    shape(box(14, 148, 226, 420, r, 40, 1.6), `var(--mur, ${PINK})`, 3.6) +
    shade(14, 148, 40, 420, r, 0.1) +
    line(
      'M162,324h14M204,332h16M160,342h10M17,182h7M17,252h7M17,332h7M152,264h6M218,190h6',
      2.2,
      '#A63D75',
      { opacity: '.45' },
    ) +
    shape(box(24, 156, 216, 200, r, 30, 1), PAPER, 3.2) +
    shape(box(24, 206, 150, 350, r, 30, 1), 'var(--glas, #DDEFF8)', 3.4) +
    kioskShelves() +
    line('M34,214L34,240', 3, '#FFFFFF', { opacity: '.6' }) +
    shape(box(18, 350, 156, 362, r, 20, 0.8), `var(--karm, #F3E2C6)`, 3) +
    shape(box(24, 368, 150, 412, r, 30, 1), CREAM, 3) +
    line('M160,214H230V302H160Z', 12, 'var(--luge-skaer, transparent)', { opacity: '.45' }) +
    kioskHatch(r) +
    snowCap(
      [
        [4, 118],
        [236, 118],
        [236, 126],
        [4, 126],
      ],
      r,
    ) +
    bulbs(
      [
        [24, 152],
        [58, 160],
        [92, 152],
        [126, 160],
        [160, 152],
        [194, 160],
        [216, 152],
      ],
      ['gul', 'roed', 'blaa', 'lyseroed'],
      r,
    )
  );
};

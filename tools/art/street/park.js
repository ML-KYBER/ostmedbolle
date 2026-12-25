import { smallBun } from './bun.js';
import { pin, poly } from './castle-kit.js';
import { piece } from './host.js';
import { CHEESE, INK, LEAF, ORANGE, PAPER, PINK, WOOD } from './paint.js';
import { box, curve, dot, drawn, line, oval, ring, seeded, shape, soft } from './shapes.js';
import { blob, crown, trunk, tulip } from './townsfolk.js';

export const pigeon = () =>
  shape('M29,17L40,13L39,22L29,22Z', '#5E6670', 1.8) +
  shape(curve(oval(22, 18, 12, 8, 20)), '#A7B0BA', 2) +
  shape('M16,14Q26,10 34,17Q26,22 16,19Z', '#8C96A2', 1.6) +
  line('M23,15L25,20M27,15L29,20', 1.6, '#3B414A') +
  soft('M10,15Q14,11 17,14Q15,19 11,19Z', '#6FB59B', { opacity: '.9' }) +
  soft('M11,18Q14,17 16,19Q13,21 11,20Z', '#9C7BC4', { opacity: '.8' }) +
  ring(9, 11, 5.2, '#A7B0BA', 2) +
  dot(7.6, 10.2, 1.6, ORANGE) +
  dot(7.6, 10.2, 0.6, INK) +
  shape('M4.4,10.6L0.8,12.6L4.4,13.6Z', '#5A4A42', 1.2) +
  line('M20,25L19,30M25,25L26,30', 1.6, '#E8838F');

export const parkScene = () => {
  const r = seeded(181);
  const water = 'var(--himmel-1, #7CC8F2)';
  return (
    shape(
      drawn(
        [
          [0, 420],
          [0, 352],
          [70, 342],
          [160, 348],
          [260, 340],
          [360, 346],
          [460, 338],
          [540, 346],
          [600, 348],
          [600, 420],
        ],
        r,
        26,
        1.6,
      ),
      LEAF,
      3.4,
    ) +
    trunk(r, 60, 236, 352, 22) +
    crown(r, 60, 168, 80, 76, '#5FAE6E', '#9AD7A2') +
    trunk(r, 562, 280, 344, 16) +
    crown(r, 562, 236, 48, 46, '#4E9A63', '#8CCB96') +
    shape(blob(24, 344, 30, 17, 4, r), '#4E9A63', 3) +
    shape(blob(584, 340, 28, 16, 4, r), '#4E9A63', 3) +
    tulip(12, 352, ORANGE) +
    tulip(32, 356, PINK) +
    tulip(548, 350, CHEESE) +
    tulip(572, 354, ORANGE) +
    shape(box(120, 382, 260, 418, r, 24, 1), '#D9CDB8', 3.4) +
    shape(box(112, 370, 268, 384, r, 24, 1), '#E8DDC9', 3.2) +
    soft(`M124,377Q190,386 256,377`, water, { opacity: '.9' }) +
    line('M134,398L158,398M206,404L236,404', 2, INK, { opacity: '.18' }) +
    shape(box(180, 306, 200, 372, r, 16, 0.8), '#E8DDC9', 3) +
    shape('M158,306Q190,326 222,306Z', '#D9CDB8', 3) +
    piece(
      'vand',
      `<path d="M190,304L190,282M190,284Q164,284 152,330M190,284Q216,284 228,330M180,312Q170,326 166,366M200,312Q210,326 214,366" fill="none" stroke="${water}" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="7 6" stroke-dashoffset="var(--vand, 0)"/>`,
    ) +
    line('M320,330L320,374M424,330L424,374', 4) +
    shape(box(308, 328, 436, 340, r, 22, 0.8), WOOD, 3) +
    shape(box(308, 346, 436, 358, r, 22, 0.8), WOOD, 3) +
    shape(box(300, 370, 444, 382, r, 22, 0.8), WOOD, 3.2) +
    line('M314,382L308,420M430,382L436,420', 4.6) +
    line('M300,370Q296,352 310,350M444,370Q448,352 434,350', 3.6)
  );
};

export const castleGrounds = () => {
  const r = seeded(191);
  const water = 'var(--himmel-1, #7CC8F2)';
  return (
    shape(
      drawn(
        [
          [0, 300],
          [0, 230],
          [70, 220],
          [150, 228],
          [230, 216],
          [320, 226],
          [320, 300],
        ],
        r,
        22,
        1.4,
      ),
      LEAF,
      3.4,
    ) +
    trunk(r, 214, 132, 226, 20) +
    crown(r, 214, 92, 62, 58, '#5FAE6E', '#9AD7A2') +
    shape(blob(268, 222, 30, 15, 4, r), '#4E9A63', 3) +
    shape(
      drawn(
        [
          [0, 254],
          [56, 250],
          [118, 256],
          [150, 270],
          [150, 300],
          [0, 300],
        ],
        r,
        18,
        1.4,
      ),
      water,
      3.4,
    ) +
    line('M14,270L44,270M70,284L104,284', 2.4, '#FFFFFF', { opacity: '.8' }) +
    shape(
      'M2,268Q73,226 144,268L144,300L118,300Q118,266 73,266Q28,266 28,300L2,300Z',
      '#D9CDB8',
      3.4,
    ) +
    line('M8,258Q73,218 138,258', 3.2) +
    line('M30,250L30,262M52,240L52,252M73,236L73,248M94,240L94,252M116,250L116,262', 2.6) +
    line('M40,282L50,282M98,284L110,284M60,252L70,252', 2, INK, { opacity: '.3' }) +
    `<ellipse cx="73" cy="290" rx="16" ry="4" fill="#4E9A63" stroke="${INK}" stroke-width="2"/>` +
    tulip(244, 230, PINK) +
    tulip(292, 232, ORANGE) +
    line('M286,232L286,140', 5) +
    line('M286,232L286,140', 2.4, WOOD) +
    shape(
      poly([
        [248, 148],
        [298, 148],
        [310, 160],
        [298, 172],
        [248, 172],
      ]),
      PAPER,
      2.6,
    ) +
    smallBun(r, 277, 168, 22) +
    shape(
      poly([
        [264, 182],
        [314, 182],
        [314, 204],
        [264, 204],
        [252, 193],
      ]),
      PAPER,
      2.6,
    ) +
    pin(289, 202, 6, ORANGE, 2)
  );
};

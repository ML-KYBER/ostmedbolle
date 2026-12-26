import { poly } from './castle-kit.js';
import { CHEESE, CREAM, INK, ORANGE, PINK, SLATE, WOOD } from './paint.js';
import { dot, drawn, line, num, seeded, shape, sparkle } from './shapes.js';

export const KAL_A = fallback => `var(--kal-a, ${fallback})`;

export const pennantFlag = () =>
  line('M0,3L24,3', 2.2) +
  shape(
    poly([
      [2, 3],
      [22, 3],
      [12, 30],
    ]),
    KAL_A(ORANGE),
    2.4,
  ) +
  line('M8,8L16,8', 1.8, '#FFFFFF', { opacity: '.7' });

export const partyHat = () => {
  const r = seeded(211);
  return (
    line('M5,38Q15,44 25,38', 1.6, INK, { opacity: '.5' }) +
    shape(
      drawn(
        [
          [3, 37],
          [27, 37],
          [15, 5],
        ],
        r,
        8,
        0.8,
      ),
      PINK,
      2.8,
    ) +
    line('M7,29L23,29M10,21L20,21M12,14L18,14', 2.4, CHEESE) +
    dot(15, 5, 4, CHEESE, { stroke: INK, 'stroke-width': '2' })
  );
};

export const burstA = () => {
  const rays = Array.from({ length: 14 }, (_, i) => {
    const t = (Math.PI * 2 * i) / 14;
    const a = i % 2 ? 40 : 52;
    const b = i % 2 ? 58 : 76;
    return `M${num(80 + a * Math.cos(t))},${num(80 + a * Math.sin(t))}L${num(80 + b * Math.cos(t))},${num(80 + b * Math.sin(t))}`;
  }).join('');
  const tips = Array.from({ length: 14 }, (_, i) => {
    const t = (Math.PI * 2 * i) / 14;
    const b = i % 2 ? 66 : 80;
    return dot(80 + b * Math.cos(t), 80 + b * Math.sin(t), 3.2, i % 2 ? '#FFFFFF' : KAL_A(CHEESE));
  }).join('');
  return line(rays, 4.4, KAL_A(CHEESE)) + tips + dot(80, 80, 5, '#FFFFFF');
};

export const burstB = () => {
  const circle = (n, r, size, color, turn = 0) =>
    Array.from({ length: n }, (_, i) => {
      const t = turn + (Math.PI * 2 * i) / n;
      return dot(80 + r * Math.cos(t), 80 + r * Math.sin(t), size, color);
    }).join('');
  const arms = Array.from({ length: 8 }, (_, i) => {
    const t = (Math.PI * 2 * i) / 8;
    return `M${num(80 + 18 * Math.cos(t))},${num(80 + 18 * Math.sin(t))}Q${num(80 + 40 * Math.cos(t + 0.4))},${num(80 + 40 * Math.sin(t + 0.4))} ${num(80 + 62 * Math.cos(t + 0.2))},${num(80 + 62 * Math.sin(t + 0.2))}`;
  }).join('');
  return (
    line(arms, 3.4, KAL_A(PINK)) +
    circle(16, 74, 3.4, KAL_A(PINK)) +
    circle(8, 48, 3, '#FFFFFF', 0.2) +
    sparkle(80, 80, 9, '#FFFFFF', 0)
  );
};

export const catBarrel = () => {
  const r = seeded(223);
  const barrel = drawn(
    [
      [22, 50],
      [98, 50],
      [108, 92],
      [98, 140],
      [22, 140],
      [12, 92],
    ],
    r,
    14,
    1.4,
  );
  const planks = [34, 46, 60, 74, 86].map(x => `M${x},52L${x < 60 ? x - 3 : x + 3},138`).join('');
  return (
    line('M60,2L36,52M60,2L84,52', 3.4) +
    dot(60, 4, 4, CHEESE, { stroke: INK, 'stroke-width': '2.2' }) +
    shape(barrel, WOOD, 3.6) +
    line(planks, 2, INK, { opacity: '.32' }) +
    shape(
      drawn(
        [
          [14, 66],
          [106, 66],
          [108, 78],
          [12, 78],
        ],
        r,
        20,
        0.8,
      ),
      SLATE,
      2.8,
    ) +
    shape(
      drawn(
        [
          [12, 114],
          [108, 114],
          [106, 126],
          [14, 126],
        ],
        r,
        20,
        0.8,
      ),
      SLATE,
      2.8,
    ) +
    shape(
      drawn(
        [
          [28, 94],
          [32, 82],
          [40, 90],
          [60, 86],
          [80, 90],
          [88, 82],
          [92, 94],
          [92, 108],
          [60, 114],
          [28, 108],
        ],
        r,
        8,
        0.8,
      ),
      CHEESE,
      2.8,
    ) +
    shape(
      poly([
        [30, 92],
        [33, 85],
        [38, 90],
      ]),
      PINK,
      1.6,
    ) +
    shape(
      poly([
        [90, 92],
        [87, 85],
        [82, 90],
      ]),
      PINK,
      1.6,
    ) +
    `<ellipse cx="46" cy="98" rx="3" ry="4" fill="${INK}"/><ellipse cx="74" cy="98" rx="3" ry="4" fill="${INK}"/>` +
    shape(
      poly([
        [57, 104],
        [63, 104],
        [60, 108],
      ]),
      PINK,
      1.4,
    ) +
    line('M60,108L60,111M54,112Q60,115 60,111Q60,115 66,112', 1.6) +
    line('M34,104L48,106M34,110L48,108M86,104L72,106M86,110L72,108', 1.4, INK, { opacity: '.6' }) +
    sparkle(104, 62, 5, CREAM, 1.4)
  );
};

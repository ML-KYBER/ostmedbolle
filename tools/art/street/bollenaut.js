import { bun } from './bun.js';
import { INK, ORANGE } from './paint.js';
import { box, curve, dot, drawn, line, seeded, shape } from './shapes.js';

export const bollenaut = () => {
  const r = seeded(67);
  return (
    shape(box(98, 72, 128, 118, r, 8, 1.2), '#9AA8C8', 3.2) +
    line('M104,84L122,84M104,96L122,96', 2.2, INK, { opacity: '.4' }) +
    line('M70,30L70,10', 3.2) +
    dot(70, 8, 4.5, ORANGE, { stroke: INK, 'stroke-width': '2.4' }) +
    bun(r, 70, 112, 92, 'look') +
    `<ellipse cx="70" cy="76" rx="58" ry="52" fill="rgba(255,255,255,.22)" stroke="${INK}" stroke-width="3.4"/>` +
    line(
      curve(
        [
          [26, 64],
          [36, 42],
          [56, 30],
        ],
        false,
      ),
      4,
      '#FFFFFF',
      { opacity: '.85' },
    )
  );
};

export const leg = () => {
  const r = seeded(73);
  return (
    line('M15,0L15,36', 6) +
    shape(
      drawn(
        [
          [6, 32],
          [28, 32],
          [31, 47],
          [3, 47],
        ],
        r,
        6,
        0.8,
      ),
      ORANGE,
      3,
    )
  );
};

import { lampBody, officer } from './officer.js';
import {
  BARK,
  BLUE,
  BLUE_DARK,
  CHEESE,
  CREAM,
  CRUST,
  INK,
  ORANGE,
  PAPER,
  RED,
  SLATE,
  WOOD,
  box,
  drawn,
  line,
  num,
  ring,
  seeded,
  shape,
  soft,
} from './paint.js';

export const standing = () => {
  const r = seeded(947);
  const arm = d => line(d, 9) + line(d, 5, BLUE);
  const boot = x =>
    line(`M${x},158L${x},176`, 11) +
    line(`M${x},158L${x},174`, 6.4, BLUE_DARK) +
    shape(
      drawn(
        [
          [x - 10, 173],
          [x + 12, 173],
          [x + 15, 185],
          [x - 11, 185],
        ],
        r,
        7,
        0.8,
      ),
      BARK,
      3,
    );
  return (
    boot(53) +
    boot(86) +
    officer(r, 70, 164, 98, true, true) +
    ring(56, 154, 2.8, CHEESE, 1.8) +
    ring(84, 154, 2.8, CHEESE, 1.8) +
    arm('M25,152Q12,148 14,132') +
    `<g transform="rotate(12 16 116)">${shape('M12,104L20,104L20,128L16,136L12,128Z', ORANGE, 2.4)}${line('M12,127L20,127', 2)}</g>` +
    ring(14, 126, 6.4, CRUST, 2.6) +
    `<g transform="rotate(8 118 142)">${shape(box(103, 122, 133, 160, r, 10, 0.8), PAPER, 3)}${shape(box(103, 121, 133, 129, r, 10, 0.5), RED, 2.6)}${line('M109,137L127,137M109,144L127,144M109,151L120,151', 2, INK, { opacity: '.5' })}</g>` +
    arm('M112,156Q116,160 112,154') +
    ring(108, 151, 6.4, CRUST, 2.6)
  );
};

export const barrier = () => {
  const r = seeded(953);
  const leg = x =>
    line(`M${x},40L${x - 13},104M${x},40L${x + 13},104`, 9.4) +
    line(`M${x},40L${x - 13},103M${x},40L${x + 13},103`, 5, WOOD);
  const plank = (y, h, n) => {
    const d = box(6, y, 154, y + h, r, 22, 1);
    const step = 144 / n;
    return (
      shape(d, CREAM, 3.4) +
      Array.from({ length: n / 2 }, (_, i) => {
        const x = 12 + i * 2 * step;
        return soft(
          `M${num(x + 7)},${y + 1}L${num(x + 7 + step)},${y + 1}L${num(x + step - 3)},${y + h - 1}L${num(x - 3)},${y + h - 1}Z`,
          ORANGE,
        );
      }).join('') +
      shape(d, 'none', 3.4)
    );
  };
  return (
    leg(34) +
    leg(126) +
    plank(66, 16, 8) +
    plank(32, 24, 8) +
    shape('M66,24L94,24L94,32L66,32Z', SLATE, 2.6) +
    lampBody(80, 17)
  );
};

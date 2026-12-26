import {
  CHEESE,
  INK,
  PAPER,
  curve,
  dot,
  line,
  seeded,
  shape,
  soft,
  star,
  wobble,
} from './paint.js';

const starPath = r =>
  curve(
    wobble(
      star(24, 26, 24, 12.6, 5).flatMap((p, i, a) => {
        const q = a[(i + 1) % a.length];
        return [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]];
      }),
      r,
      0.4,
    ),
  );

export const fullStar = () =>
  shape(starPath(seeded(941)), CHEESE, 3) +
  line('M16,22Q19,20 21,15', 2.6, '#FFE9A8') +
  dot(28, 24, 2.6, '#E0902A') +
  dot(21, 31, 2, '#E0902A') +
  dot(31, 33, 1.6, '#E0902A');

export const emptyStar = () => {
  const d = starPath(seeded(941));
  return (
    line(d, 4.6, INK) + soft(d, INK, { opacity: '.4' }) + line(d, 1.8, PAPER, { opacity: '.85' })
  );
};

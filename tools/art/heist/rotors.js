import {
  CHEESE,
  GLOW,
  STEEL,
  WOOD,
  box,
  line,
  loose,
  num,
  ring,
  seeded,
  shape,
  soft,
} from './paint.js';

const knife = r =>
  shape(
    loose(
      [
        [148, 5],
        [190, 3],
        [226, 3],
        [237, 7],
        [236, 13],
        [222, 16],
        [148, 14],
      ],
      r,
      0.5,
    ),
    STEEL,
    2.6,
  ) +
  line('M160,7L218,6', 2, '#FFFFFF', { opacity: '.8' }) +
  shape(box(124, 5, 152, 15, r, 10, 0.5), WOOD, 2.6);

export const rotor = () => {
  const half = knife(seeded(937));
  return half + `<g transform="rotate(180 120 10)">${half}</g>` + ring(120, 10, 6, CHEESE, 2.6);
};

export const tailRotor = () => {
  const blade = shape('M18,18L16,5Q20,0 24,5L22,18Z', STEEL, 2.2);
  return (
    [0, 90, 180, 270].map(a => `<g transform="rotate(${a} 20 20)">${blade}</g>`).join('') +
    ring(20, 20, 4.2, CHEESE, 2.2)
  );
};

export const beam = () =>
  Array.from({ length: 9 }, (_, i) => [98 - i * 9, 0.055])
    .map(([h, o]) =>
      soft(
        `M${num(100 - h * 0.1)},0L${num(100 + h * 0.1)},0L${100 + h},378Q${num(100 + h * 0.9)},${num(378 + h * 0.2)} 100,${num(378 + h * 0.2)}Q${num(100 - h * 0.9)},${num(378 + h * 0.2)} ${100 - h},378Z`,
        GLOW,
        { opacity: o },
      ),
    )
    .join('');

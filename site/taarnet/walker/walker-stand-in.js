import { arcPoints, createBuilder } from '../scene/mesh-builder.js';
import { TONES } from '../scene/tones.js';
import { WALKER_HEIGHT } from '../scene/measures.js';

const FRONT = [0, 0, 1];
const UP = [0, 1, 0];

export const walkerStandIn = () => {
  const figure = createBuilder(),
    shadow = createBuilder(),
    height = WALKER_HEIGHT,
    body = grow =>
      arcPoints(0, height * 0.62, 1, 0, Math.PI * 2, 24)
        .slice(0, 24)
        .map(([x, y]) => [
          x * (0.38 + grow),
          height * 0.62 + (y - height * 0.62) * (y > height * 0.62 ? 0.38 + grow : 0.3 + grow),
        ]),
    leg = (x, grow) => [
      [x - 0.045 - grow, -grow * 0.2],
      [x + 0.085 + grow, -grow * 0.2],
      [x + 0.085 + grow, 0.07 + grow],
      [x + 0.03 + grow, 0.07 + grow],
      [x + 0.03 + grow, 0.36],
      [x - 0.045 - grow, 0.36],
    ],
    shape = (points, z, tone) =>
      figure.fan(
        points.map(([x, y]) => [x, y, z]),
        tone,
        FRONT,
      );
  for (const x of [-0.13, 0.1]) {
    shape(leg(x, 0.028).slice(0, 4), -0.004, TONES.ink);
    shape(
      [leg(x, 0.028)[3], leg(x, 0.028)[4], leg(x, 0.028)[5], leg(x, 0.028)[0]],
      -0.004,
      TONES.ink,
    );
    shape(leg(x, 0).slice(0, 4), -0.002, TONES.cutOut);
    shape([leg(x, 0)[3], leg(x, 0)[4], leg(x, 0)[5], leg(x, 0)[0]], -0.002, TONES.cutOut);
  }
  shape(body(0.03), 0, TONES.ink);
  shape(body(0), 0.002, TONES.cutOut);
  shape(arcPoints(0.2, height * 0.68, 0.028, 0, Math.PI * 2, 8).slice(0, 8), 0.004, TONES.ink);
  shadow.fan(
    arcPoints(0, 0, 1, 0, Math.PI * 2, 18)
      .slice(0, 18)
      .map(([x, z]) => [x * 0.36, 0, z * 0.13]),
    TONES.shadow,
    UP,
  );
  return { figure: figure.build(), shadow: shadow.build() };
};

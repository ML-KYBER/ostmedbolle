import { THREE, INK, ball, shapeFrom } from '../kit.js';
import { stick } from '../shared/loft.js';
import { sheet } from '../shared/sheet.js';

export const fin = (points, depth = 0.05, options = {}) => {
  const shape = sheet(shapeFrom(points), { depth, ...options });
  shape.rotateY(-Math.PI / 2);
  return shape;
};

export const plate = (points, side = 1, { depth = 0.04, cuts = [], reach = 9 } = {}) => {
  const shape = sheet(shapeFrom(points.map(([x, z]) => [x * side, -z])), {
    depth,
    reach,
    cuts: cuts.map(([a, b, c]) => [a * side, -b, c]),
  });
  shape.rotateX(-Math.PI / 2);
  return shape;
};

export const both = points => [
  ...points,
  ...points
    .filter(([x]) => x)
    .toReversed()
    .map(([x, z]) => [-x, z]),
];

export const eyes = (model, form, z, angle, size, { white = 0.3, line = 0 } = {}) => {
  for (const turn of [angle, Math.PI - angle]) {
    const at = form.point(z, turn);
    const normal = form.normal(z, turn);
    const eye = ball(size, 7, 5);
    eye.scale(1, 1, 0.55);
    model.add(stick(eye, at, normal), INK, { line });
    if (white)
      model.add(new THREE.CircleGeometry(size * white, 5), '#ffffff', {
        at: [
          at[0] + normal.x * size * 0.7,
          at[1] + normal.y * size * 0.7 + size * 0.34,
          at[2] + normal.z * size * 0.7 - size * 0.2,
        ],
        turn: [0, Math.atan2(normal.x, normal.z), 0],
        line: 0,
      });
  }
};

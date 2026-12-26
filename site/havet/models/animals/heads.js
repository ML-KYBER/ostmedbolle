import { THREE, INK, ball } from '../kit.js';
import { stick } from '../shared/loft.js';

export const cone = (radius, length, sides = 7) => {
  const shape = new THREE.ConeGeometry(radius, length, sides);
  shape.translate(0, length / 2, 0);
  shape.rotateX(-Math.PI / 2);
  return shape;
};

export const birdEyes = (model, form, { z, angle, size, tone = INK, pupil = 0 }) => {
  for (const turn of [angle, Math.PI - angle]) {
    const at = form.point(z, turn);
    const normal = form.normal(z, turn);
    const eye = ball(size, 6, 4);
    eye.scale(1, 1, 0.5);
    model.add(stick(eye, at, normal), tone, { line: 0 });
    if (pupil) {
      const dot = ball(size * pupil, 6, 4);
      dot.scale(1, 1, 0.6);
      model.add(
        stick(
          dot,
          at.map((v, i) => v + normal.getComponent(i) * size * 0.32),
          normal,
        ),
        INK,
        { line: 0 },
      );
    }
  }
};

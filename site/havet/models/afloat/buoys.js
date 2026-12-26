import { THREE, INK, ball, lathe, rod, tube } from '../kit.js';
import { cutout } from '../shared/sheet.js';

const banded = (tone, shade) => (x, y) => {
  if (y > 0.36 && y < 0.62) return '#fffaf0';
  return y < 0.05 ? shade : tone;
};

const brass = (x, y) => {
  if (y > 0.24) return '#ffe27f';
  return y > 0 ? '#ffb43f' : '#c97a12';
};

const buoy = (tone, shade, mark) => model => {
  model
    .add(
      lathe(
        [
          [0, -0.55],
          [0.5, -0.45],
          [0.62, 0],
          [0.52, 0.34],
          [0.24, 0.58],
          [0.17, 1.5],
          [0, 1.52],
        ],
        16,
      ),
      banded(tone, shade),
      { line: 2 },
    )
    .add(rod(0.03, 0.03, 0.5, 5), INK, { at: [0, 1.7, 0], line: 0 })
    .add(
      cutout([
        [0, 0],
        [0.6, 0.2],
        [0, 0.42],
      ]),
      '#ffb43f',
      { at: [0.14, 0.98, 0], line: 1.6 },
    );
  mark(model);
};

export const buoys = {
  'boeje-roed': buoy('#ff632c', '#d14e32', model =>
    model.add(rod(0.16, 0.16, 0.3, 8), '#ff632c', { at: [0, 2.05, 0], line: 1.8 }),
  ),
  'boeje-groen': buoy('#3f9b6b', '#2f7a55', model =>
    model.add(new THREE.ConeGeometry(0.21, 0.38, 8), '#3f9b6b', { at: [0, 2.08, 0], line: 1.8 }),
  ),
  klokke(model) {
    model.add(
      lathe(
        [
          [0, -0.5],
          [0.6, -0.42],
          [0.78, 0],
          [0.7, 0.24],
          [0, 0.3],
        ],
        12,
      ),
      brass,
      { line: 2 },
    );
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4 + 0.125) * Math.PI * 2;
      const [x, z] = [Math.cos(angle), Math.sin(angle)];
      model.add(
        tube(
          [
            [x * 0.55, 0.25, z * 0.55],
            [x * 0.4, 1, z * 0.4],
            [x * 0.16, 1.72, z * 0.16],
          ],
          0.035,
          2,
          4,
        ),
        '#4a3d60',
        {
          line: 1.4,
        },
      );
    }
    model
      .add(rod(0.26, 0.3, 0.1, 8), '#ffb43f', { at: [0, 1.75, 0], line: 1.6 })
      .add(ball(0.12, 7, 5), '#ffe9a8', { at: [0, 1.9, 0], line: 1.4, lamp: true });
  },
};

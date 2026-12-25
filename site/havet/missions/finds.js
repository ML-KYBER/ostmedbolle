import { buildAfloat } from '../models/afloat/index.js';
import { sheet } from '../models/shared/sheet.js';
import { INK, box, createModel, lathe, shapeFrom, tube } from '../models/kit.js';

const boot = () =>
  createModel()
    .add(
      lathe(
        [
          [0, 0],
          [0.2, 0],
          [0.21, 0.3],
          [0.25, 0.72],
          [0.19, 0.72],
          [0, 0.6],
        ],
        12,
      ),
      '#ffca6b',
      { at: [0, 0.12, 0], line: 2 },
    )
    .add(
      tube(
        [
          [0, 0, 0.05],
          [0, 0, -0.18],
          [0, -0.02, -0.42],
        ],
        0.19,
        8,
        8,
      ),
      '#ffb43f',
      { at: [0, 0.16, 0], line: 2 },
    )
    .add(box(0.34, 0.07, 0.72), '#d14e32', { at: [0, 0.03, -0.16], line: 1.6 })
    .add(box(0.07, 0.1, 0.05), INK, { at: [0.09, 0.62, -0.18], line: 0 })
    .build();

const page = () => {
  const model = createModel().add(
    sheet(
      shapeFrom([
        [-0.42, -0.56],
        [0.4, -0.52],
        [0.44, 0.5],
        [0.1, 0.58],
        [-0.4, 0.54],
      ]),
      { depth: 0.03 },
    ),
    '#fff6de',
    { at: [0, 0.6, 0], line: 2 },
  );
  for (const [y, wide] of [
    [0.32, 0.5],
    [0.16, 0.58],
    [0, 0.44],
    [-0.16, 0.56],
    [-0.32, 0.3],
  ])
    model.add(box(wide, 0.03, 0.02), '#7a5a3a', { at: [(wide - 0.6) / 2, 0.6 + y, 0.03], line: 0 });
  return model.build();
};

const chest = () => {
  const { group } = buildAfloat('kasse');
  group.scale.setScalar(1.15);
  return group;
};

export const FINDS = [boot, page, chest];

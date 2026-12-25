import { box, shapeFrom } from '../kit.js';
import { body } from '../shared/loft.js';
import { sheet } from '../shared/sheet.js';

const { shape: bag } = body(
  [
    [-0.34, 0, 0.02, 0.02],
    [-0.3, 0, 0.2, 0.1],
    [-0.12, 0, 0.27, 0.19],
    [0.12, 0, 0.26, 0.19],
    [0.27, 0, 0.12, 0.08],
    [0.31, 0, 0.05, 0.05],
    [0.42, 0, 0.13, 0.07],
    [0.43, 0, 0.02, 0.02],
  ],
  { sides: 6, parts: 1 },
);

export const addSack = (model, { at = [0, 0, 0], turn = 0, lying = false, size = 1 } = {}) => {
  const place = shape => {
    const own = shape.clone();
    if (lying) own.translate(0, 0.17, 0);
    else {
      own.rotateX(-Math.PI / 2);
      own.translate(0, 0.32, 0);
    }
    return own;
  };
  model.add(place(bag), lying ? '#f3e6cc' : (x, y) => (y > 0.68 ? '#e0cda6' : '#f3e6cc'), {
    at,
    turn: [0, turn, 0],
    scale: size,
    line: 1.6,
  });
  if (lying) return;
  const tie = box(0.14, 0.05, 0.14);
  model.add(tie, '#d14e32', { at: [at[0], at[1] + 0.62, at[2]], turn: [0, turn, 0], line: 1 });
  for (const side of [1, -1]) {
    const mark = sheet(
      shapeFrom([
        [0, -0.12],
        [0.05, 0],
        [0, 0.12],
        [-0.05, 0],
      ]),
      { depth: 0.02 },
    );
    mark.translate(0, 0.32, side * 0.19);
    model.add(mark, '#dd8a25', { at, turn: [0, turn, 0], line: 0 });
  }
};

import { createModel, rod } from '../kit.js';
import { body } from '../shared/loft.js';
import { bender } from './bend.js';
import { plate } from './limbs.js';

const CLAWS = [
  [0, 0.09],
  [0.03, 0.02],
  [0.11, -0.08],
  [0.02, -0.05],
  [0, -0.14],
  [-0.02, -0.05],
  [-0.11, -0.08],
  [-0.03, 0.02],
];
const WEBBED = [
  [0, 0.05],
  [0.1, -0.1],
  [0.045, -0.095],
  [0, -0.14],
  [-0.045, -0.095],
  [-0.1, -0.1],
];

export const buildTorso = torso => {
  const model = createModel();
  const form = body(torso.stops, { sides: torso.sides ?? 10, parts: torso.parts ?? 2 });
  model.add(form.shape, (x, y, z) => torso.tone(form.slope(x, y, z), z, x, y), { line: 2 });
  torso.more?.(model, form);
  return model.build();
};

export const buildNeck = neck => {
  const model = createModel();
  const form = body(neck.stops, { sides: 9, parts: neck.parts ?? 2 });
  model.add(form.shape, (x, y, z) => neck.tone(form.slope(x, y, z), z, x, y), { line: 1.8 });
  neck.more?.(model, form);
  const group = model.build();
  const reach = neck.stops[0][0];
  const bend = bender(group, { along: 'z', from: reach, to: 0.02, pivot: 0.02, steps: 20 });
  group.position.set(0, neck.at[0], neck.at[1]);
  return { group, reach, bend };
};

export const buildWings = wing => {
  const model = createModel();
  for (const side of [-1, 1])
    model.add(
      plate(wing.outline, side, { depth: wing.depth ?? 0.03, cuts: wing.cuts }),
      (x, y, z, nx, ny) => wing.tone(Math.abs(x), z, ny),
      { line: 1.8 },
    );
  const group = model.build();
  const span = Math.max(...wing.outline.map(([x]) => x));
  const bend = bender(group, { along: 'x', from: wing.root, to: span, steps: 20, mirror: true });
  group.position.set(0, wing.at[0], wing.at[1]);
  return { group, span, bend };
};

export const buildFolded = fold => {
  const model = createModel();
  for (const side of [-1, 1]) {
    const form = body(fold.stops, { sides: 8, parts: 2 });
    model.add(form.shape, (x, y, z) => fold.tone(form.slope(x, y, z), z, side * x), {
      at: [side * fold.out, fold.up, 0],
      turn: [0, side * (fold.turn ?? 0), side * (fold.tilt ?? 0.25)],
      line: 1.6,
    });
  }
  return model.build();
};

export const buildFeet = ({ foot, height, wide, claws, size = 1 }) => {
  const model = createModel();
  const toes = claws ? CLAWS : WEBBED;
  for (const side of [-1, 1]) {
    model.add(rod(0.022 * size, 0.018 * size, height, 5), foot, {
      at: [side * wide, height / 2, 0],
      line: 1.4,
    });
    model.add(
      plate(
        toes.map(([x, z]) => [x * size, z * size]),
        1,
        { depth: 0.022 },
      ),
      foot,
      { at: [side * wide, 0.012, 0], turn: [0, -side * 0.25, 0], line: 1.4 },
    );
  }
  return model.build();
};

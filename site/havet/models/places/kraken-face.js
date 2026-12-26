import { INK, THREE, ball, createModel, lathe, shapeFrom, slab, tube } from '../kit.js';
import { fingers, land, pairs } from './shapes.js';

export const EYE = { x: 1.08, y: 3.05, z: 1.78, size: 0.98 };

const wobble = angle => 1 + 0.05 * Math.sin(angle * 3 + 1) + 0.03 * Math.sin(angle * 7);

const drip = angle =>
  2 * fingers(angle, 6, 0.4) * (1 - 0.8 * Math.pow(Math.max(0, Math.sin(angle)), 3));

const addDome = model => {
  model.add(
    land(
      pairs([0.5, 4.95, 1.5, 4.55, 2.2, 3.7, 2.42, 2.6, 2.5, 1.5, 2.8, 0.7, 3.5, 0.15, 4.1, -0.7]),
      wobble,
      26,
    ),
    '#ffb43f',
    { line: 2.8 },
  );
};

const addGlaze = model => {
  model.add(
    land(
      [
        [0.4, 5.12],
        [1.2, 4.92],
        [1.9, 4.42],
        [2.36, 3.7],
        [angle => 2.5 + 0.12 * fingers(angle, 6, 0.4), angle => 3.25 - drip(angle)],
        [2.2, angle => 3.3 - drip(angle)],
      ],
      wobble,
      46,
    ),
    '#ffd27a',
    { line: 2.2 },
  );
};

const addSkirt = model => {
  model.add(
    land(
      [
        [3, 0.42],
        [angle => 4.2 + 1.2 * fingers(angle, 7, 1), 0.16],
        [angle => 4.6 + 1.3 * fingers(angle, 7, 1), -0.5],
      ],
      undefined,
      34,
    ),
    '#ffc55c',
    { line: 2 },
  );
};

const addHoles = model => {
  for (const [angle, y, size] of [
    [0.12, 2.2, 0.42],
    [-0.42, 3.1, 0.3],
    [0.62, 1.05, 0.26],
    [2.98, 1.9, 0.36],
    [3.5, 2.8, 0.44],
    [2.52, 0.95, 0.24],
    [4.4, 2.3, 0.5],
    [5.1, 1.4, 0.32],
  ]) {
    const far = (y > 2.4 ? 2.36 : 2.42) * wobble(angle) + (y < 1.2 ? 0.25 : 0);
    model.add(ball(size, 9, 5).scale(1, 0.92, 0.22), '#c97a12', {
      at: [Math.cos(angle) * far, y, Math.sin(angle) * far],
      turn: [-0.08, Math.PI / 2 - angle, 0],
      line: 1.8,
    });
  }
};

const addEyeballs = model => {
  for (const side of [-1, 1]) {
    model.add(ball(EYE.size, 13, 9), '#fffdf6', { at: [side * EYE.x, EYE.y, EYE.z], line: 2.4 });
    model.add(ball(0.4, 9, 5).scale(1, 0.62, 0.2), '#ff8a5c', {
      at: [side * 1.78, 1.72, 1.84],
      turn: [-0.05, side * 0.72, 0],
      line: 0,
    });
  }
};

export const face = () => {
  const model = createModel();
  addDome(model);
  addGlaze(model);
  addSkirt(model);
  addHoles(model);
  addEyeballs(model);
  return model.build();
};

export const pupil = () =>
  createModel()
    .add(ball(0.52, 13, 8).scale(1, 1.08, 0.26), INK, { line: 0 })
    .add(ball(0.19, 8, 5).scale(1, 1, 0.3), '#ffffff', {
      at: [-0.19, 0.24, 0.12],
      line: 0,
      lamp: true,
    })
    .add(ball(0.1, 7, 4).scale(1, 1, 0.3), '#ffffff', {
      at: [0.2, -0.2, 0.13],
      line: 0,
      lamp: true,
    })
    .build();

export const lid = () => {
  const cap = new THREE.SphereGeometry(EYE.size * 1.06, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  return createModel().add(cap, '#ffc55c', { line: 2 }).build();
};

export const brow = side =>
  createModel()
    .add(
      tube(
        [
          [-0.95, -0.12, -0.1],
          [-0.3, 0.12, 0.14],
          [0.4, 0.12, 0.1],
          [0.98, -0.16, -0.22],
        ].map(([x, y, z]) => [x * side, y, z]),
        0.2,
        8,
        6,
      ),
      '#c97a12',
      { line: 2 },
    )
    .build();

const frown = () =>
  createModel()
    .add(
      slab(
        shapeFrom(
          pairs([
            -1.05, -0.3, -0.6, 0.14, 0, 0.26, 0.6, 0.14, 1.05, -0.3, 0.8, -0.62, 0.4, -0.5, 0,
            -0.68, -0.4, -0.5, -0.8, -0.62,
          ]),
        ),
        0.3,
      ),
      '#6b2a14',
      { line: 2.4 },
    )
    .add(slab(shapeFrom(pairs([-0.62, 0.1, -0.36, 0.18, -0.46, -0.22])), 0.36), '#fff9ee', {
      line: 1.4,
    })
    .add(slab(shapeFrom(pairs([0.36, 0.18, 0.62, 0.1, 0.46, -0.22])), 0.36), '#fff9ee', {
      line: 1.4,
    })
    .build();

const gasp = () =>
  createModel()
    .add(ball(0.3, 11, 6).scale(1, 1.25, 0.4), '#6b2a14', { line: 2.4 })
    .build();

const pout = () =>
  createModel()
    .add(
      tube(
        [
          [-0.55, -0.24, -0.06],
          [-0.3, 0.02, 0.03],
          [0, 0.09, 0.05],
          [0.3, 0.02, 0.03],
          [0.55, -0.24, -0.06],
        ],
        0.085,
        10,
        5,
      ),
      INK,
      { line: 0 },
    )
    .add(
      tube(
        [
          [-0.24, -0.34, 0.02],
          [0, -0.28, 0.05],
          [0.24, -0.34, 0.02],
        ],
        0.05,
        5,
        4,
      ),
      '#dd8a25',
      { line: 0 },
    )
    .build();

const grin = () =>
  createModel()
    .add(
      slab(
        shapeFrom(
          pairs([
            -0.72, 0.22, -0.4, 0.12, 0, 0.08, 0.4, 0.12, 0.72, 0.22, 0.56, -0.28, 0.24, -0.52,
            -0.24, -0.52, -0.56, -0.28,
          ]),
        ),
        0.3,
      ),
      '#6b2a14',
      { line: 2.2 },
    )
    .add(ball(0.32, 9, 5).scale(1, 0.6, 0.6), '#ff7f6a', { at: [0, -0.34, 0.06], line: 0 })
    .build();

export const mouths = () => [frown(), gasp(), pout(), grin()];

export const drop = () =>
  createModel()
    .add(lathe(pairs([0, -0.2, 0.17, -0.12, 0.2, 0.02, 0.09, 0.26, 0, 0.42]), 8), '#a8def8', {
      line: 1.8,
    })
    .build();

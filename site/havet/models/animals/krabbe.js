import { THREE, INK, ball, createModel, shapeFrom, tube } from '../kit.js';
import { body } from '../shared/loft.js';
import { sheet } from '../shared/sheet.js';
import { createPoses } from './poses.js';

const SHELL = '#cf6f3c';
const LIGHT = '#e8955a';
const DEEP = '#9c4a28';

const edge = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2;
  const crimp = 1 + (Math.sin(angle) > -0.35 ? 0.055 * (i % 2 ? 1 : -1) : 0);
  return [Math.cos(angle) * 0.34 * crimp, Math.sin(angle) * 0.215 * crimp];
});

const buildShell = () => {
  const model = createModel();
  const rim = sheet(shapeFrom(edge), { depth: 0.06 });
  rim.rotateX(-Math.PI / 2);
  model
    .add(rim, LIGHT, { at: [0, 0.15, 0], line: 1.8 })
    .add(ball(0.3, 12, 7), (x, y) => (y > 0.24 ? LIGHT : SHELL), {
      at: [0, 0.155, 0.005],
      scale: [1, 0.4, 0.62],
      line: 1.6,
    })
    .add(ball(0.26, 9, 4), '#f3d7b0', { at: [0, 0.13, 0], scale: [1, 0.34, 0.66], line: 1.4 });
  for (const side of [-1, 1])
    model
      .add(
        tube(
          [
            [side * 0.07, 0.17, -0.18],
            [side * 0.075, 0.23, -0.215],
            [side * 0.08, 0.26, -0.22],
          ],
          0.014,
          2,
          5,
        ),
        SHELL,
        {
          line: 1.2,
        },
      )
      .add(ball(0.028, 6, 4), INK, { at: [side * 0.08, 0.275, -0.222], line: 0 })
      .add(ball(0.009, 5, 4), '#ffffff', { at: [side * 0.072, 0.289, -0.243], line: 0 })
      .add(ball(0.022, 5, 4), DEEP, {
        at: [side * 0.13, 0.268, 0.04],
        scale: [1, 0.4, 1],
        line: 0,
      });
  return model.build();
};

const buildLegs = odd => {
  const model = createModel();
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      if ((i + (side > 0 ? 1 : 0)) % 2 !== odd) continue;
      const lean = (i - 1.1) * 0.13;
      model.add(
        tube(
          [
            [side * 0.2, 0.13, 0.02 + i * 0.045 - 0.04],
            [side * 0.4, 0.23, lean * 1.0 + 0.04],
            [side * 0.52, 0.12, lean * 1.5 + 0.05],
            [side * 0.57, 0, lean * 1.8 + 0.06],
          ],
          0.022,
          4,
          4,
        ),
        (x, y) => (y < 0.06 ? DEEP : SHELL),
        { line: 1.5 },
      );
    }
  return model.build();
};

const buildClaw = side => {
  const model = createModel();
  const place = shape => {
    shape.translate(0, 0, -0.17);
    return shape;
  };
  model
    .add(
      tube(
        [
          [0, 0, 0],
          [side * 0.09, 0.03, -0.05],
          [side * 0.08, 0.02, -0.14],
        ],
        0.036,
        3,
        5,
      ),
      SHELL,
      { line: 1.5 },
    )
    .add(
      place(
        body(
          [
            [-0.13, 0, 0.05, 0.05],
            [-0.06, 0, 0.075, 0.09],
            [0.03, 0, 0.05, 0.06],
            [0.06, 0, 0.01, 0.01],
          ],
          { sides: 7, parts: 1 },
        ).shape,
      ),
      LIGHT,
      { at: [side * 0.07, 0.01, 0], line: 1.6 },
    );
  for (const up of [1, -1])
    model.add(
      place(
        body(
          [
            [-0.27, up * -0.012, 0.004, 0.004],
            [-0.22, up * 0.018, 0.02, 0.02],
            [-0.12, up * 0.045, 0.038, 0.03],
          ],
          { sides: 5, parts: 1 },
        ).shape,
      ),
      (x, y, z) => (z < -0.3 ? '#2b2420' : LIGHT),
      { at: [side * 0.07, 0.01, 0], line: 1.4 },
    );
  return model.build();
};

export const krabbe = () => {
  const { weights, pose } = createPoses(['sit', 'walk', 'wave']);
  const group = new THREE.Group();
  const inner = new THREE.Group();
  const shell = buildShell();
  const legs = [buildLegs(0), buildLegs(1)];
  const claws = [-1, 1].map(side => {
    const claw = buildClaw(side);
    claw.position.set(side * 0.2, 0.15, -0.13);
    return claw;
  });
  inner.add(shell, ...claws);
  group.add(inner, ...legs);
  const update = t => {
    const pace = weights.walk * Math.sin(t * 13);
    legs[0].rotation.set(0, 0.12 * pace, 0.05 * weights.walk * Math.cos(t * 13));
    legs[1].rotation.set(0, -0.12 * pace, -0.05 * weights.walk * Math.cos(t * 13));
    inner.position.y = 0.012 * Math.sin(t * 1.8) + 0.03 * weights.wave + 0.015 * Math.abs(pace);
    inner.rotation.z = 0.05 * pace;
    for (let i = 0; i < 2; i++) {
      const claw = claws[i];
      const side = i ? 1 : -1;
      const wave = weights.wave * (i ? 0.25 * Math.sin(t * 7) : 0.08 * Math.sin(t * 3));
      claw.rotation.set(
        0.15 + 0.85 * weights.wave,
        -side * (0.25 - 0.1 * weights.wave),
        side * wave,
      );
    }
  };
  update(0);
  return { group, length: 1.1, pose, update, parts: { body: inner } };
};

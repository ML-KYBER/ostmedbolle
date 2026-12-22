import { THREE, createModel, rod } from '../kit.js';
import { body } from '../boats/forms.js';
import { bender } from './bend.js';
import { plate } from './limbs.js';
import { createPoses, step } from './spine.js';

const along = (stops, share) => {
  let i = 0;
  while (i < stops.length - 2 && share > stops[i + 1][0]) i++;
  const [a, from] = stops[i],
    [b, to] = stops[i + 1],
    s = Math.min(1, Math.max(0, (share - a) / (b - a)));
  return from + (to - from) * s;
};

const buildFeet = ({ foot, height, wide, claws, size = 1 }) => {
  const model = createModel();
  for (const side of [-1, 1]) {
    model.add(rod(0.022 * size, 0.018 * size, height, 5), foot, {
      at: [side * wide, height / 2, 0],
      line: 1.4,
    });
    const toes = claws
      ? [
          [0, 0.09],
          [0.03, 0.02],
          [0.11, -0.08],
          [0.02, -0.05],
          [0, -0.14],
          [-0.02, -0.05],
          [-0.11, -0.08],
          [-0.03, 0.02],
        ]
      : [
          [0, 0.05],
          [0.1, -0.1],
          [0.045, -0.095],
          [0, -0.14],
          [-0.045, -0.095],
          [-0.1, -0.1],
        ];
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

export const createBird = spec => {
  const {
      length,
      poses = ['svoem', 'flyv', 'sid'],
      torso,
      neck,
      wing,
      fold,
      feet,
      low,
      pitch = {},
      beat,
    } = spec,
    { weights, pose } = createPoses(poses),
    group = new THREE.Group(),
    inner = new THREE.Group(),
    trunk = createModel(),
    form = body(torso.stops, { sides: torso.sides ?? 10, parts: torso.parts ?? 2 });
  trunk.add(form.shape, (x, y, z) => torso.tone(form.slope(x, y, z), z, x, y), { line: 2 });
  torso.more?.(trunk, form);
  const still = trunk.build();

  const throat = createModel(),
    tubeForm = body(neck.stops, { sides: 9, parts: neck.parts ?? 2 });
  throat.add(tubeForm.shape, (x, y, z) => neck.tone(tubeForm.slope(x, y, z), z, x, y), {
    line: 1.8,
  });
  neck.more?.(throat, tubeForm);
  const throatGroup = throat.build(),
    reach = neck.stops[0][0],
    bendNeck = bender(throatGroup, { along: 'z', from: reach, to: 0.02, pivot: 0.02, steps: 20 });
  throatGroup.position.set(0, neck.at[0], neck.at[1]);

  const spread = createModel();
  for (const side of [-1, 1])
    spread.add(
      plate(wing.outline, side, { depth: wing.depth ?? 0.03, cuts: wing.cuts }),
      (x, y, z, nx, ny) => wing.tone(Math.abs(x), z, ny),
      { line: 1.8 },
    );
  const wings = spread.build(),
    span = Math.max(...wing.outline.map(([x]) => x)),
    bendWings = bender(wings, { along: 'x', from: wing.root, to: span, steps: 20, mirror: true });
  wings.position.set(0, wing.at[0], wing.at[1]);

  const folded = createModel();
  for (const side of [-1, 1]) {
    const side3 = body(fold.stops, { sides: 8, parts: 2 });
    folded.add(side3.shape, (x, y, z) => fold.tone(side3.slope(x, y, z), z, side * x), {
      at: [side * fold.out, fold.up, 0],
      turn: [0, side * (fold.turn ?? 0), side * (fold.tilt ?? 0.25)],
      line: 1.6,
    });
  }
  const shut = folded.build(),
    legs = buildFeet(feet);
  inner.add(still, throatGroup, wings, shut);
  group.add(inner, legs);

  let time = 0,
    open = 0;
  const { flyv: _, ...grounded } = neck.bend,
    calm = Object.keys(grounded),
    neckAngle = z => {
      const share = z / reach;
      let turn = weights.flyv * along(neck.bend.flyv, share);
      for (const name of calm) turn += (weights[name] ?? 0) * along(neck.bend[name], share);
      return turn + 0.05 * Math.sin(time * 1.1 + share) * share * (1 - weights.flyv);
    },
    { speed, inner: near, outer: far, dihedral = 0.05, soar = 0 } = beat,
    wingAngle = x => {
      const power = soar ? 0.25 + 0.75 * step(0.35, 0.8, Math.sin(time * soar)) : 1,
        joint = step(wing.wrist - 0.06 * span, wing.wrist + 0.1 * span, x),
        first = dihedral + near * power * Math.sin(time * speed),
        second = first * 0.55 + far * power * Math.sin(time * speed - 1.15) - 0.06,
        dry = 0.16 - 0.75 * joint + 0.03 * Math.sin(time * 9),
        toer = weights.toer ?? 0;
      return (first + (second - first) * joint) * (1 - toer) + dry * toer;
    },
    wingDrift = x => {
      const joint = step(wing.wrist, span, x);
      return (
        (1 - open) * (x - wing.root) * 0.9 + 0.05 * joint * Math.cos(time * speed) * weights.flyv
      );
    };

  const update = t => {
    time = t;
    const toer = weights.toer ?? 0,
      sit = (weights.sid ?? 0) + toer,
      afloat = weights.svoem ?? 0,
      air = weights.flyv,
      lean =
        (pitch.sid ?? 0) * (weights.sid ?? 0) +
        (pitch.toer ?? 0) * toer +
        (pitch.svoem ?? 0) * afloat;
    open = Math.min(1, air + toer);
    inner.rotation.x = lean + 0.05 * afloat * Math.sin(t * 1.7);
    inner.position.y =
      afloat * (low + 0.015 * Math.sin(t * 2.1)) +
      sit * (feet.height + (feet.lift ?? 0)) -
      air * near * 0.12 * span * Math.sin(t * speed);
    bendNeck(neckAngle);
    shut.visible = open < 0.5;
    wings.visible = open > 0.12;
    if (wings.visible) bendWings(wingAngle, wingDrift, 0.25 + 0.75 * open);
    legs.visible = sit > 0.5;
  };
  update(0);
  return { group, length, pose, update, parts: { body: inner, wings } };
};

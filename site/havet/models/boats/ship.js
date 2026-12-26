import { THREE, createModel, shapeFrom } from '../kit.js';
import { cloth } from './cloth.js';
import { sheet } from '../shared/sheet.js';
import { faerge } from './ship-faerge.js';
import { kutter } from './ship-kutter.js';
import { pram } from './ship-pram.js';

const ships = { faerge, kutter, pram };

const flagOf = tones => {
  const group = createModel()
    .add(
      sheet(
        shapeFrom([
          [0, 0],
          [0.95, 0],
          [0.95, 0.62],
          [0, 0.62],
        ]),
        {
          depth: 0.03,
          reach: 0.42,
          cuts: [
            [1, 0, 0.28],
            [1, 0, 0.42],
            [0, 1, 0.24],
            [0, 1, 0.38],
          ],
        },
      ),
      (x, y) => ((x > 0.28 && x < 0.42) || (y > 0.24 && y < 0.38) ? tones[1] : tones[0]),
      { line: 1.8 },
    )
    .build();
  let time = 0;
  const bend = cloth(group, x => 0.16 * x * Math.sin(x * 6 - time * 6));
  return {
    group,
    wave(t) {
      time = t;
      bend();
    },
  };
};

export const buildShip = id => {
  const { build, flag: flagAt, tones, length, funnel } = ships[id];
  const model = createModel();
  const group = new THREE.Group();
  const flag = flagOf(tones);
  const smoke = new THREE.Object3D();
  build(model);
  flag.group.position.set(...flagAt);
  flag.group.rotation.y = -1.1;
  smoke.position.set(...funnel);
  group.add(model.build(), flag.group, smoke);
  return { group, length, parts: { smoke }, update: t => flag.wave(t) };
};

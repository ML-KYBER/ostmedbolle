import { THREE, createModel, shapeFrom, tube } from '../kit.js';
import { sheet } from '../shared/sheet.js';
import { DECK, MAST } from './trim.js';

export const buildKnife = () =>
  createModel()
    .add(
      sheet(
        shapeFrom([
          [-0.1, -1.18],
          [0.02, -1.24],
          [0.12, -1.1],
          [0.13, -0.16],
          [0.05, 0],
          [-0.05, 0],
          [-0.1, -0.12],
        ]),
        { depth: 0.045 },
      ),
      (x, y, z, nx, ny, nz) => (Math.abs(nz) > 0.5 ? '#dfe6ee' : '#a9b2c4'),
      { line: 1.8 },
    )
    .add(new THREE.CapsuleGeometry(0.062, 0.5, 2, 6), '#ff632c', { at: [0, 0.3, 0], line: 1.8 })
    .add(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 6), '#97a1b6', {
      at: [0, 0.02, 0],
      line: 1.4,
    })
    .add(new THREE.SphereGeometry(0.09, 6, 4), '#ffe27f', {
      at: [0.03, -0.3, 0.02],
      scale: [1, 0.7, 0.7],
      line: 1.4,
    })
    .build();

const buildSix = () =>
  createModel()
    .add(new THREE.TorusGeometry(0.085, 0.036, 6, 12), '#ffb43f', { line: 1.6 })
    .add(
      tube(
        [
          [-0.083, 0.0, 0],
          [-0.075, 0.12, 0],
          [-0.02, 0.22, 0],
          [0.07, 0.25, 0],
        ],
        0.036,
        6,
        6,
      ),
      '#ffd27a',
      { line: 1.6 },
    )
    .build();

export const sackSpots = () => [
  { x: -0.3, y: DECK + 0.06, z: -0.98 },
  { x: 0.06, y: DECK + 0.06, z: -1.06 },
  { x: 0.42, y: DECK + 0.06, z: -0.98 },
  { x: -0.1, y: DECK + 0.31, z: -1 },
  { x: 0.27, y: DECK + 0.31, z: -1 },
  { x: 0.12, y: DECK + 0.56, z: -1 },
];

export const flagSpots = [2.88, 2.52, 2.16].map(y => ({ x: 0.22, y, z: MAST.z + 0.06 }));

export const buildSixes = () => {
  const six = buildSix();
  return flagSpots.map(({ x, y, z }, i) => {
    const copy = i ? six.clone() : six;
    copy.position.set(x, y, z);
    copy.scale.setScalar(0.85);
    copy.visible = false;
    return copy;
  });
};

import { INK, THREE, createModel, lathe, rock, shapeFrom, slab } from '../kit.js';
import { alive, facet, halo, land, pairs, shineWhen, spar, spike } from './shapes.js';
import { barrel, crate, gull, lantern } from './props.js';
import { LIE, ship } from './vrag-ship.js';

const reach = angle => 1 + 0.12 * Math.sin(angle * 3 + 2) + 0.07 * Math.sin(angle * 7 + 1);

const stackTone = (x, y, z, nx, ny) => {
  if (ny > 0.55) return '#a9b2c4';
  return nx < 0 ? '#8c94ab' : '#6f7892';
};

const rocks = model => {
  model.add(
    facet(
      land(
        pairs([10.6, 1, 12.8, 0.6, 14, 0, 14.8, -1.4]),
        angle => reach(angle) * (1 + 0.05 * Math.sin(angle * 11)),
        34,
      ),
    ),
    (x, y, z, nx, ny) => (ny > 0.88 ? '#8c94ab' : '#6f7892'),
    { line: 2.4 },
  );
  for (const [x, z, radius, height, seed, lean] of [
    [-11.4, 3.4, 2.4, 4.6, 1, -0.6],
    [-8.8, 6.4, 1.9, 2.8, 2, 0.3],
    [11.6, 4.4, 2.6, 4, 3, 0.8],
    [8.6, 7.6, 1.6, 2.2, 4, 0.2],
    [4.6, -7.6, 3.4, 6.4, 5, 0.6],
    [-6.6, -7.4, 3, 5, 6, -0.7],
  ])
    model.add(spike(radius, height + 1, { sides: 6, seed, lean: [lean, 0], rows: 3 }), stackTone, {
      at: [x, -0.8, z],
    });
  for (const [x, z, size, seed] of [
    [2.8, 9.8, 1.3, 1],
    [-3, 9, 1, 2],
    [12.6, -2, 1.4, 3],
  ])
    model.add(rock(size, 0.7, seed), (px, y, pz, nx, ny) => (ny > 0.5 ? '#a9b2c4' : '#7a839d'), {
      at: [x, 0.4, z],
    });
};

const flag = () => {
  const model = createModel();
  model.add(
    slab(
      shapeFrom(
        pairs([
          0, 0, 0, 1.7, 0.5, 1.72, 1, 1.66, 1.5, 1.7, 2, 1.62, 2.5, 1.66, 3, 1.5, 2.55, 1.28, 2.9,
          1.02, 2.3, 0.88, 2.65, 0.55, 2, 0.5, 2.1, 0.12, 1.5, 0.22, 1, 0.05, 0.5, 0.1,
        ]),
        [
          [1.1, 1.1, 0.2],
          [1.75, 0.8, 0.13],
        ],
      ),
      0.05,
      0,
      5,
    ),
    '#ffb43f',
    { line: 1.8 },
  );
  return model.build();
};

export const buildVrag = () => {
  const model = createModel();
  const group = new THREE.Group();
  rocks(model);
  ship(model);
  crate(model, { at: [5.6, 0.5, 10.4], turn: [0.1, 0.5, 0.2], scale: 1.2 }, '#e3b078');
  barrel(model, { at: [-6.2, 1.1, 9], turn: [Math.PI / 2 - 0.1, 0.8, 0] });
  model.add(lathe(pairs([0, 0, 0.36, 0, 0.42, 0.16, 0.34, 0.32, 0, 0.4]), 10), '#d98a3d', {
    at: [0.5, 1, 10.6],
    line: 1.6,
  });
  gull(model, { at: [-11.6, 3.7, 3.4], turn: [0, 0.8, 0], scale: 1.2 });
  group.add(model.build());

  const lie = new THREE.Object3D();
  lie.position.set(...LIE.at);
  lie.rotation.set(...LIE.turn, 'YXZ');
  const torn = flag();
  const blow = alive(torn, (spot, t) => {
    const part = spot[0] / 3;
    spot[2] += Math.sin(part * 7 - t * 5.4) * 0.34 * part;
    spot[1] += Math.sin(part * 4 - t * 3.8) * 0.12 * part - part * part * 0.35;
  });
  torn.position.set(4.75, 4.3, 0);
  lie.add(torn);
  const bright = createModel();
  lantern(bright, { at: [0.5, -2.75, 2.1], scale: 2.1 });
  bright.add(spar([0.5, -1.2, 2.1], [0.4, 0, 1.9], 0.04, 0.04, 4), INK, { line: 0 });
  bright.add(
    slab(shapeFrom(pairs([-1.9, -4, 2.2, -4, 2.7, -2.4, 1.6, -1, -1.4, -0.9, -2.3, -2.4])), 0.05),
    '#d9822b',
    {
      at: [0.1, 0, -0.6],
      line: 0,
      lamp: true,
    },
  );
  const shine = halo(10, [0.6, -2, 5], 0.85, '#ffc35a');
  const light = bright.build();
  lie.add(light, shine);
  group.add(lie);

  return {
    group,
    parts: { hole: { x: 0.8, y: 3.4, z: 2.6 }, deck: { x: 6.6, y: 6.6, z: -1.6 } },
    shore: 14,
    shape: angle => 14 * reach(angle),
    dock: { x: 0.6, z: 18.4 },
    height: 16,
    update(t, dt, live) {
      const on = Boolean(live?.done);
      light.visible = on;
      shineWhen(shine, on);
      blow(t);
    },
  };
};

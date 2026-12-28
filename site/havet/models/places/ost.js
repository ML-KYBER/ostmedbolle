import { THREE, createModel, lathe, rock, rod, tube } from '../kit.js';
import { above, byHeight } from '../shared/tones.js';
import { facet, halo, land, pairs, shineWhen } from './shapes.js';
import { crate, jetty, lantern } from './props.js';
import { DENTS, THROUGH, cheese, reach } from './ost-cheese.js';
import { CHEESE, LIGHT, SHADE, cavern, heart, home, mouse } from './ost-mice.js';

const sand = model => {
  model.add(
    land(pairs([24.2, 0.95, 25.4, 0.5, 26, 0, 26.8, -1.3]), reach, 40),
    byHeight(above([0.5, 0], ['#ffd98a', '#ffc55c', '#f0a433'])),
    { line: 2.2 },
  );
};

const caveMouth = model => {
  model.add(cavern(1), '#7a4212', { at: [-1.5, 0, 0.05], line: 0 });
  model.add(rod(1.2, 1.5, 1.2, 9), SHADE, { at: [-1.5, 1.5, 1.6], line: 1.6 });
};

const crumbTone = (x, y, z, nx, ny) => {
  if (ny > 0.5) return LIGHT;
  return ny > -0.1 ? CHEESE : SHADE;
};

const rocks = model => {
  for (const [x, z, size, turn] of [
    [-20.5, 9.5, 1.7, 0.4],
    [21.5, 11.6, 1.5, 0.8],
    [25, 4, 1.9, 0.2],
    [7.2, 14, 0.8, 0.5],
    [-24.6, -2, 1.3, 0.9],
  ]) {
    model.add(facet(rock(size, 0.78, turn * 5)), crumbTone, {
      at: [x, 0.45, z],
      turn: [0, turn, 0.2],
    });
  }
};

const JETTY = { x: 4, from: 14.8, to: 21.4, y: 1.2, width: 2.8 };

const landing = model => {
  jetty(model, JETTY);
  crate(model, { at: [3.2, 1.2, 17], turn: [0, 0.2, 0] });
  model.add(rod(0.62, 0.62, 0.5, 11), (x, y, z, nx, ny) => (ny > 0.5 ? LIGHT : '#d14e32'), {
    at: [4.95, 1.45, 18.2],
    line: 1.8,
  });
  model.add(rod(0.62, 0.62, 0.5, 11), (x, y, z, nx, ny) => (ny > 0.5 ? LIGHT : '#ff632c'), {
    at: [4.85, 1.96, 18.3],
    line: 1.8,
  });
  lantern(model, { at: [5.52, 2.12, 21], scale: 1 });
  for (const [x, y, z] of [
    [6.4, 0.9, 14.6],
    [9.2, 0.9, 13],
  ])
    model.add(rod(0.07, 0.09, 1.2, 5), '#a86a3c', { at: [x, y + 0.5, z], line: 1.2 });
  model.add(
    tube(
      [
        [4.9, 2.2, 15],
        [6.4, 2, 14.6],
        [7.8, 1.7, 13.8],
        [9.2, 2, 13],
        [10.3, 2.3, 11.4],
      ],
      0.04,
      8,
      3,
    ),
    '#f3dfae',
    { line: 1 },
  );
};

const caveGlow = () => {
  const glowing = createModel()
    .add(cavern(1), '#ffb84a', { at: [-1.5, 0, 0.2], line: 0, lamp: true })
    .add(cavern(0.74), '#ffd676', { at: [-1.5, 0, 0.35], line: 0, lamp: true })
    .add(heart(), '#fff0a8', { at: [-1.5, 3.5, 1.6], line: 2, lamp: true })
    .add(rod(4.2, 4.6, 0.06, 20), '#ffd98a', { at: [-1.5, 1.24, 4.6], line: 0, lamp: true })
    .build();
  const shine = halo(17, [-1.5, 3.4, 11.4], 0.85, '#ffc35a');
  return { glowing, shine };
};

const falling = () => {
  const drop = createModel()
    .add(lathe(pairs([0, -0.4, 0.26, -0.28, 0.3, -0.05, 0.12, 0.4, 0, 0.75]), 9), LIGHT, {
      line: 1.8,
    })
    .build();
  return drop;
};

export const buildOst = () => {
  const model = createModel();
  const group = new THREE.Group();
  sand(model);
  cheese(model);
  caveMouth(model);
  home(model, DENTS[5]);
  model.add(
    land(pairs([4.4, 0.34, 5.6, 0.22, 6.2, 0]), angle => 1 + 0.12 * Math.sin(angle * 4), 16),
    '#ffe9a8',
    { at: [-1.5, 0.92, 11.6], line: 1.6 },
  );
  rocks(model);
  landing(model);
  group.add(model.build());

  const { glowing, shine } = caveGlow();
  group.add(glowing, shine);

  const [holeX, holeY, holeRadius] = THROUGH[2];
  const fellow = mouse();
  fellow.scale.setScalar(1.15);
  fellow.rotation.y = -0.15;
  group.add(fellow);
  const drop = falling();
  group.add(drop);

  return {
    group,
    parts: { cave: { x: -1.5, y: 1.2, z: 6 }, door: { x: 11.6, y: 1.35, z: 10.4 } },
    shore: 26,
    shape: angle => 26 * reach(angle),
    dock: { x: 4, z: 24.4 },
    jetty: JETTY,
    height: 18.9,
    update(t, dt, live) {
      const on = Boolean(live?.done);
      const peek = Math.min(1, Math.max(0, 1.6 * Math.sin(t * 0.55) + 0.75));
      glowing.visible = on;
      shineWhen(shine, on);
      fellow.position.set(holeX, holeY - holeRadius - 1 + 0.95 * peek, 5.5 + 0.4 * peek);
      fellow.rotation.z = 0.12 * Math.sin(t * 2.2) * peek;
      const fall = (t * 0.24) % 1;
      drop.position.set(-15.4, 4.4 - 5.4 * Math.pow(Math.max(0, fall - 0.55) / 0.45, 2), 6.1);
      drop.scale.setScalar(Math.min(1, fall * 2));
    },
  };
};

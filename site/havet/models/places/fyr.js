import {
  INK,
  THREE,
  ball,
  box,
  createModel,
  lathe,
  ray,
  rod,
  shapeFrom,
  slab,
  tube,
} from '../kit.js';
import { alive, halo, pairs, shineWhen, spar } from './shapes.js';
import { barrel, crate, gable, gull, jetty, lantern, lifebuoy, pane, tuft } from './props.js';
import { island, reach } from './fyr-island.js';
import { TOWER, lighthouse } from './fyr-tower.js';

const LAMP = 18.75;

const hut = model => {
  const cottage = gable(model, {
    at: [5, 2.7, 1.2],
    turn: -0.35,
    width: 3.4,
    depth: 3,
    wall: 2.3,
    roof: 1.5,
    walls: '#fff6e2',
    roofs: '#d14e32',
  });
  cottage.add(box(0.95, 1.7, 0.16), '#3f9b6b', { at: [-0.7, 0.85, 1.52], line: 1.6 });
  pane(cottage, { at: [0.75, 1.3, 1.52], width: 1, height: 0.95 });
  cottage.add(box(1.1, 0.24, 0.34), '#a86a3c', { at: [0.75, 0.74, 1.66], line: 1.2 });
  for (const [x, tone] of [
    [0.4, '#ff632c'],
    [0.75, '#ffb43f'],
    [1.1, '#ff632c'],
  ])
    cottage.add(ball(0.17, 5, 4), tone, { at: [x, 0.95, 1.7], line: 1.2 });
  cottage.add(box(0.55, 1.5, 0.55), '#b9692b', { at: [0.9, 3.5, -0.6], line: 1.6 });
  cottage.add(box(0.7, 0.18, 0.7), '#8a5a3a', { at: [0.9, 4.28, -0.6], line: 1.2 });
  lifebuoy(cottage, { at: [-0.05, 2.75, 1.6], scale: 0.62 });
};

const wash = () => {
  const model = createModel();
  const hang = (points, x, tone) =>
    model.add(slab(shapeFrom(points), 0.06), tone, {
      at: [x, 0, 0],
      line: 1.5,
    });
  hang(
    pairs([
      -0.3, 0, 0.3, 0, 0.72, -0.35, 0.52, -0.62, 0.32, -0.45, 0.34, -1.35, -0.34, -1.35, -0.32,
      -0.45, -0.52, -0.62, -0.72, -0.35,
    ]),
    0,
    (x, y) => (Math.floor((y + 3) * 4.5) % 2 ? '#fff9ee' : '#4a90c8'),
  );
  hang(
    pairs([-0.35, 0, 0.35, 0, 0.4, -1.5, 0.1, -1.5, 0, -0.6, -0.1, -1.5, -0.4, -1.5]),
    1.45,
    '#ff632c',
  );
  for (const x of [2.35, 2.8])
    hang(
      pairs([-0.13, 0, 0.13, 0, 0.13, -0.55, 0.36, -0.7, 0.32, -0.88, -0.13, -0.82]),
      x,
      (px, y) => (y < -0.5 ? '#ffb43f' : '#fff9ee'),
    );
  return model.build();
};

const JETTY = { x: 0, from: 9.4, to: 14.6, y: 1.15, width: 2.6 };

const landing = model => {
  jetty(model, JETTY);
  for (let i = 0; i < 6; i++)
    model.add(box(2.1 - 0.06 * i, 0.7, 0.75), i % 2 ? '#c3cad8' : '#d5dbe6', {
      at: [0.1 - 0.1 * i, 1.05 + i * 0.43, 9.2 - i * 0.56],
      turn: [0, 0.05 * Math.sin(i * 2), 0],
      line: 1.6,
    });
  for (const [x, y, z] of [
    [1.3, 1.6, 9.2],
    [0.95, 3.3, 5.4],
  ])
    model.add(rod(0.07, 0.09, 1.3, 5), '#a86a3c', { at: [x, y + 0.3, z], line: 1.2 });
  model.add(
    tube(
      [
        [1.3, 2.4, 9.2],
        [1.1, 2.8, 7.2],
        [0.95, 4.1, 5.4],
      ],
      0.045,
      8,
      4,
    ),
    '#f3dfae',
    { line: 1 },
  );
};

const yard = model => {
  model.add(rod(0.08, 0.1, 2.7, 5), '#a86a3c', { at: [-7, 4.2, 2.4], line: 1.4 });
  model.add(box(0.9, 0.1, 0.1), '#a86a3c', { at: [-7, 5.4, 2.4], turn: [0, 1.2, 0], line: 1.2 });
  model.add(spar([-7, 5.4, 2.4], [-2.9, 5.6, 1.15], 0.025, 0.025, 4), INK, { line: 0 });
  barrel(model, { at: [2.4, 3.3, 3] });
  crate(model, { at: [-0.7, 1.15, 12.4], turn: [0, 0.3, 0], scale: 0.8 });
  lantern(model, { at: [1.45, 2.05, 14.2], scale: 0.9 });
  model.add(
    lathe(pairs([0, 0, 0.2, 0.05, 0.24, 0.22, 0.13, 0.42, 0.09, 0.55, 0, 0.6]), 8),
    '#b8c94a',
    { at: [1, 3.6, 3.9], turn: [0.4, 0, 1.1], line: 1.4 },
  );
  for (const [x, z] of pairs([-5.4, -4.2, 2.6, -5, -5.6, 3, 3, 4.6])) tuft(model, [x, 3.2, z], 0.8);
  gull(model, { at: [9.3, 1.35, 4.6], turn: [0, 0.9, 0], scale: 1.1 });
};

const washingLine = () => {
  const clothes = wash();
  const blow = alive(clothes, (spot, t) => {
    const down = -spot[1];
    spot[2] += down * (0.16 + 0.17 * Math.sin(t * 2.4 + spot[0] * 1.6));
  });
  clothes.position.set(-6.3, 5.42, 2.2);
  clothes.rotation.y = 0.295;
  return { clothes, blow };
};

const beacon = () => {
  const glass = createModel()
    .add(rod(1.45, 1.45, 2.16, 16), '#ffe27f', {
      at: [TOWER[0], TOWER[1] + 15.75, TOWER[2]],
      line: 0,
      lamp: true,
    })
    .add(rod(0.5, 0.5, 1.2, 8), '#fffdf0', {
      at: [TOWER[0], TOWER[1] + 15.75, TOWER[2]],
      line: 0,
      lamp: true,
    })
    .build();
  const shine = halo(13, [TOWER[0], LAMP + 0.5, TOWER[2]], 0.85, '#ffd98a');
  const beam = new THREE.Group();
  const rays = [0, Math.PI].map(turn => {
    const light = ray(64, 0.5, 6.5);
    light.rotation.y = turn;
    beam.add(light);
    return light;
  });
  beam.position.set(TOWER[0], TOWER[1] + 15.75, TOWER[2]);
  return { glass, shine, beam, rays };
};

export const buildFyr = () => {
  const model = createModel();
  const group = new THREE.Group();
  island(model);
  lighthouse(model);
  hut(model);
  landing(model);
  yard(model);
  group.add(model.build());

  const { clothes, blow } = washingLine();
  group.add(clothes);
  const { glass, shine, beam, rays } = beacon();
  group.add(glass, shine, beam);

  return {
    group,
    parts: { beam },
    shore: 11,
    shape: angle => 11 * reach(angle),
    dock: { x: 0, z: 17.6 },
    jetty: JETTY,
    height: 24.5,
    update(t, dt, live) {
      const on = Boolean(live?.lit);
      glass.visible = beam.visible = on;
      shineWhen(shine, on);
      beam.rotation.y = t * 0.45;
      rays[0].material.opacity = rays[1].material.opacity = shine.visible ? 1 : 0.55;
      blow(t);
    },
  };
};

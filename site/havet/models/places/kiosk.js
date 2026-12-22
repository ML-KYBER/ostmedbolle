import { INK, THREE, ball, box, createModel, lathe, rod, shapeFrom, slab } from '../kit.js';
import { halo, pairs, smoke, spar, within } from './shapes.js';
import { crate, gull, lantern, lifebuoy } from './props.js';

const hat = (model, at, tone, band) => {
  const all = within(model, { at });
  all.add(rod(0.34, 0.34, 0.05, 11), tone, { line: 1.4 });
  all.add(
    lathe(pairs([0.22, 0, 0.21, 0.1, 0.2, 0.2, 0.12, 0.3, 0, 0.31]), 9),
    (x, y) => (y < 0.1 ? band : tone),
    { line: 1.4 },
  );
};

export const buildKiosk = () => {
  const model = createModel(),
    group = new THREE.Group(),
    raft = new THREE.Group();
  for (const z of [-1.35, 1.35])
    for (let i = 0; i < 3; i++)
      model.add(
        lathe(
          pairs([0, -0.78, 0.42, -0.78, 0.5, -0.36, 0.52, 0, 0.5, 0.36, 0.42, 0.78, 0, 0.78]),
          10,
        ).rotateZ(Math.PI / 2),
        x => (Math.abs(x) > 0.36 ? '#ff632c' : '#fff9ee'),
        { at: [-1.85 + i * 1.85, -0.02, z], line: 1.8 },
      );
  for (let i = 0; i < 7; i++)
    model.add(
      box(0.78, 0.16, 3.9 + 0.1 * Math.sin(i * 3)),
      ['#d9a066', '#e3b078', '#cf9459'][(i * 2) % 3],
      {
        at: [-2.4 + i * 0.8, 0.52, 0],
        line: 1.6,
      },
    );
  const at = 0.6;
  model.add(box(3.5, 1.02, 0.16), '#d14e32', { at: [0.25, at + 0.51, 0.95], line: 2 });
  for (let i = 0; i < 6; i++)
    model.add(box(0.05, 0.98, 0.18), '#a93a24', { at: [-1.2 + i * 0.58, at + 0.5, 0.96], line: 0 });
  model.add(box(3.9, 0.12, 0.7), '#e3b078', { at: [0.25, at + 1.06, 1.05], line: 1.8 });
  model.add(box(3.5, 2.3, 0.14), '#4a3d60', { at: [0.25, at + 1.15, -1.1], line: 1.8 });
  for (const y of [1.25, 1.85])
    model.add(box(3.2, 0.09, 0.4), '#a86a3c', { at: [0.25, at + y, -0.85], line: 1.2 });
  for (const x of [-1.5, 2])
    for (const [z, tall] of [
      [-1.1, 3.1],
      [1.1, 2.7],
    ])
      model.add(box(0.13, tall, 0.13), '#fff9ee', { at: [x, at + tall / 2, z], line: 1.6 });
  for (let i = 0; i < 7; i++)
    model.add(
      slab(
        shapeFrom(pairs([-1.45, 2.95, 1.55, 2.38, 1.72, 2.1, 1.64, 1.88, 1.5, 2.16, -1.45, 2.8])),
        0.62,
      ).rotateY(-Math.PI / 2),
      i % 2 ? '#fff9ee' : '#ff632c',
      { at: [-1.61 + i * 0.62, at + 0.4, 0], line: 2 },
    );
  for (const [x, y, tone] of pairs([0, 0, 1, 0, 2, 0]).map(([i]) => [
    -0.9 + i * 0.75,
    1.34,
    ['#ffb43f', '#7cc8f2', '#8fcf9a'][i],
  ]))
    model.add(lathe(pairs([0, 0, 0.18, 0, 0.2, 0.3, 0.12, 0.4, 0, 0.42]), 8), tone, {
      at: [x, at + y - 0.04, -0.82],
      line: 1.4,
    });
  hat(model, [1.45, at + 1.32, -0.78], '#ffd83f', '#ffb43f');
  hat(model, [-0.9, at + 1.93, -0.78], '#4a3d60', '#ffb43f');
  hat(model, [1.3, at + 1.93, -0.78], '#d14e32', '#fff9ee');
  model.add(rod(0.36, 0.36, 0.3, 11), (x, y, z, nx, ny) => (ny > 0.5 ? '#ffd27a' : '#ffb43f'), {
    at: [1.4, at + 1.27, 1.05],
    line: 1.6,
  });
  for (let i = 0; i < 3; i++)
    model.add(lathe(pairs([0, 0, 0.2, 0.02, 0.24, 0.1, 0.18, 0.2, 0, 0.25]), 8), '#d98a3d', {
      at: [-0.95 + i * 0.42, at + 1.12, 1.08],
      line: 1.4,
    });
  gull(model, { at: [0.42, at + 0.8, 0], scale: 1.05 });
  model.add(rod(0.26, 0.28, 0.12, 9), '#fff9ee', { at: [0.42, at + 2.08, 0.38], line: 1.4 });
  model.add(rod(0.2, 0.2, 0.05, 9), '#2f3f73', { at: [0.42, at + 2, 0.45], line: 0 });
  lantern(model, { at: [2.32, at + 1.65, 1.25], scale: 0.9 });
  model.add(spar([2, at + 2.35, 1.1], [2.35, at + 2.29, 1.25], 0.04, 0.04, 4), '#a86a3c', {
    line: 1.2,
  });
  lifebuoy(model, { at: [2.9, 0.35, 0.4], turn: [0, Math.PI / 2, 0], scale: 0.85 });
  crate(model, { at: [2.45, at, -0.6], turn: [0, 0.15, 0], scale: 0.72 });
  model.add(box(0.5, 0.85, 0.5), '#5b6d8c', { at: [-2.95, 0.95, 0], line: 1.8 });
  model.add(box(0.56, 0.28, 0.56), '#ff632c', { at: [-2.95, 1.46, 0], line: 1.8 });
  model.add(rod(0.09, 0.09, 1.3, 6), '#3b2a3f', { at: [-3, 0, 0], line: 1.4 });
  model.add(rod(0.07, 0.09, 0.5, 6), '#3b2a3f', { at: [-3.05, 1.8, 0.1], line: 1.4 });
  model.add(spar([-2.7, 1.2, 0], [-1.85, 1.35, 0], 0.05, 0.04, 5), INK, { line: 0 });
  raft.add(model.build());

  const goods = createModel(),
    swing = [
      [-1.15, '#d14e32'],
      [-0.62, null],
      [1.15, '#7cc8f2'],
      [1.62, '#ffb43f'],
    ];
  for (const [x, tone] of swing) {
    goods.add(spar([x, 0, 0], [x, -0.32, 0], 0.018, 0.018, 3), INK, { line: 0 });
    if (tone) goods.add(ball(0.16, 8, 6).scale(1, 1.25, 1), tone, { at: [x, -0.5, 0], line: 1.4 });
    else
      goods.add(slab(shapeFrom(pairs([-0.24, 0, 0.24, 0, 0.24, 0.24]), []), 0.14), '#ffb43f', {
        at: [x, -0.56, 0],
        line: 1.4,
      });
  }
  const hanging = goods.build();
  hanging.position.set(0.1, at + 2.5, 1.5);
  const steam = smoke({
      at: [-3.05, 2.1, 0.1],
      count: 3,
      size: 0.22,
      rise: 1.5,
      drift: -1.1,
      tone: '#e6e9f0',
    }),
    shine = halo(3.4, [2.32, at + 1.8, 1.4], 0.7);
  raft.add(hanging, steam.group, shine);
  group.add(raft);
  return {
    group,
    parts: { raft },
    shore: 3.2,
    shape: () => 3.2,
    dock: { x: 0, z: 4.8 },
    height: 4,
    update(t) {
      raft.position.y = 0.05 * Math.sin(t * 1.5);
      raft.rotation.set(0.025 * Math.sin(t * 1.2), 0, 0.03 * Math.sin(t * 0.95 + 1));
      hanging.rotation.x = 0.22 * Math.sin(t * 1.9);
      steam.update(t * 2.2);
    },
  };
};

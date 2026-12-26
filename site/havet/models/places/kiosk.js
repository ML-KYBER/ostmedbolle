import { INK, THREE, box, createModel, lathe, rod } from '../kit.js';
import { halo, pairs, smoke, spar } from './shapes.js';
import { crate, lantern, lifebuoy } from './props.js';
import { FLOOR, addStall, hangingGoods } from './kiosk-stall.js';

const floats = model => {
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
};

const planks = model => {
  for (let i = 0; i < 7; i++)
    model.add(
      box(0.78, 0.16, 3.9 + 0.1 * Math.sin(i * 3)),
      ['#d9a066', '#e3b078', '#cf9459'][(i * 2) % 3],
      {
        at: [-2.4 + i * 0.8, 0.52, 0],
        line: 1.6,
      },
    );
};

const fittings = model => {
  lantern(model, { at: [2.32, FLOOR + 1.65, 1.25], scale: 0.9 });
  model.add(spar([2, FLOOR + 2.35, 1.1], [2.35, FLOOR + 2.29, 1.25], 0.04, 0.04, 4), '#a86a3c', {
    line: 1.2,
  });
  lifebuoy(model, { at: [2.9, 0.35, 0.4], turn: [0, Math.PI / 2, 0], scale: 0.85 });
  crate(model, { at: [2.45, FLOOR, -0.6], turn: [0, 0.15, 0], scale: 0.72 });
  model.add(box(0.5, 0.85, 0.5), '#5b6d8c', { at: [-2.95, 0.95, 0], line: 1.8 });
  model.add(box(0.56, 0.28, 0.56), '#ff632c', { at: [-2.95, 1.46, 0], line: 1.8 });
  model.add(rod(0.09, 0.09, 1.3, 6), '#3b2a3f', { at: [-3, 0, 0], line: 1.4 });
  model.add(rod(0.07, 0.09, 0.5, 6), '#3b2a3f', { at: [-3.05, 1.8, 0.1], line: 1.4 });
  model.add(spar([-2.7, 1.2, 0], [-1.85, 1.35, 0], 0.05, 0.04, 5), INK, { line: 0 });
};

export const buildKiosk = () => {
  const model = createModel();
  const group = new THREE.Group();
  const raft = new THREE.Group();
  floats(model);
  planks(model);
  addStall(model);
  fittings(model);
  raft.add(model.build());

  const hanging = hangingGoods();
  const steam = smoke({
    at: [-3.05, 2.1, 0.1],
    count: 3,
    size: 0.22,
    rise: 1.5,
    drift: -1.1,
    tone: '#e6e9f0',
  });
  const shine = halo(3.4, [2.32, FLOOR + 1.8, 1.4], 0.7);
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

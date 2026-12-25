import { THREE, ball, box, createModel, materials, rod, shapeFrom, slab } from '../kit.js';
import { facet, halo, land, pairs, shineWhen } from './shapes.js';
import { write } from './letters.js';
import { bun } from './seks-bun.js';

const reach = angle => 1 + 0.07 * Math.sin(angle * 3 + 2) + 0.04 * Math.sin(angle * 7);

const stone = (x, y, z, nx, ny) => {
  if (ny > 0.75) return '#c3cad8';
  return y < 0.3 ? '#8791a8' : '#a9b2c4';
};

const islet = model => {
  model.add(facet(land(pairs([3.5, 1.15, 4.4, 0.75, 5, 0, 5.6, -1.3]), reach, 22)), stone, {
    line: 2.4,
  });
  model.add(
    facet(land(pairs([2.8, 1.75, 3.3, 1.55, 3.6, 0.9]), angle => reach(angle + 1), 20)),
    stone,
    {
      at: [0, 0, -0.4],
      line: 2,
    },
  );
  for (let i = 0; i < 3; i++)
    model.add(box(2.1 - 0.2 * i, 0.5, 0.72), i % 2 ? '#e6e9f0' : '#f1f3f7', {
      at: [0, 0.72 + i * 0.36, 3.9 - i * 0.6],
      turn: [0, 0.04 * (i - 1), 0],
      line: 1.8,
    });
};

const plinth = model => {
  model.add(rod(1.75, 1.9, 0.34, 8), '#a9b2c4', {
    at: [0, 1.9, -0.2],
    turn: [0, Math.PI / 8, 0],
    line: 2.2,
  });
  model.add(rod(1.2, 1.35, 1.4, 8), (x, y, z, nx) => (nx > 0.6 ? '#a9b2c4' : '#c3cad8'), {
    at: [0, 2.7, -0.2],
    turn: [0, Math.PI / 8, 0],
    line: 2.2,
  });
  model.add(rod(1.72, 1.5, 0.32, 8), '#d5dbe6', {
    at: [0, 3.5, -0.2],
    turn: [0, Math.PI / 8, 0],
    line: 2.2,
  });
  write(model, '6', {
    size: 0.85,
    tone: '#6f7892',
    at: [0, 2.28, 1.06],
    turn: [-0.1, 0, 0],
    weight: 0.17,
  });
};

const moss = model => {
  for (const [x, z, turn] of [
    [3.2, 1.4, 0.4],
    [-3.3, 1, 2],
    [2.2, -2.4, 1],
  ])
    model.add(ball(0.5, 7, 4).scale(1, 0.35, 0.8), '#5fa873', {
      at: [x, 1.02, z],
      turn: [0, turn, 0],
      line: 1.4,
    });
};

const display = () => {
  const treasure = bun(),
    skin = materials.lit.clone(),
    holder = new THREE.Group(),
    shine = halo(9.5, [0, 1.2, 0], 0.9, '#ffd27a'),
    stars = createModel()
      .add(
        slab(
          shapeFrom(
            pairs([
              0, 0.34, 0.07, 0.07, 0.34, 0, 0.07, -0.07, 0, -0.34, -0.07, -0.07, -0.34, 0, -0.07,
              0.07,
            ]),
          ),
          0.04,
        ),
        '#fff3b8',
        {
          line: 0,
          lamp: true,
        },
      )
      .instances(5);
  for (const mesh of treasure.children) if (mesh.material === materials.lit) mesh.material = skin;
  holder.add(treasure, shine, stars.group);
  holder.position.set(0, 3.66, -0.2);
  return { treasure, skin, holder, shine, stars };
};

const leftovers = () => {
  const crumbs = createModel();
  for (const [x, z, size] of [
    [0.3, 0.6, 0.1],
    [-0.4, 0.2, 0.07],
    [0.05, -0.3, 0.08],
    [-0.7, 0.75, 0.06],
  ])
    crumbs.add(ball(size, 5, 4), '#d98a3d', { at: [x, 3.72, z - 0.2], line: 1.2 });
  crumbs.add(
    slab(shapeFrom(pairs([-0.55, 0, 0, 0.13, 0.62, 0.02, 0, -0.13])), 0.03).rotateX(-1.4),
    '#fff9ee',
    {
      at: [0.55, 3.72, 0.2],
      turn: [0, 0.5, 0],
      line: 1.3,
    },
  );
  return crumbs.build();
};

export const buildSeks = () => {
  const model = createModel(),
    group = new THREE.Group();
  islet(model);
  plinth(model);
  moss(model);
  group.add(model.build());

  const { treasure, skin, holder, shine, stars } = display(),
    day = new THREE.Color('#ffffff');
  group.add(holder);
  const left = leftovers();
  group.add(left);

  return {
    group,
    parts: { bun: holder },
    shore: 5,
    shape: angle => 5 * reach(angle),
    dock: { x: 0, z: 8.2 },
    height: 6.1,
    update(t, dt, live) {
      const gone = Boolean(live?.taken);
      holder.visible = !gone;
      left.visible = gone;
      shineWhen(shine, !gone);
      skin.color.copy(materials.lit.color).lerp(day, 0.8);
      treasure.rotation.y = 0.16 * Math.sin(t * 0.5);
      for (let i = 0; i < 5; i++) {
        const angle = i * 1.257 + t * 0.12,
          blink = Math.pow(Math.max(0, Math.sin(t * 1.4 + i * 1.9)), 2);
        stars.set(
          i,
          Math.cos(angle) * 1.95,
          0.7 + 1.9 * Math.abs(Math.sin(i * 2.3)),
          Math.sin(angle) * 1.95,
          0,
          0,
          0.001 + blink * 1.7,
        );
      }
    },
  };
};

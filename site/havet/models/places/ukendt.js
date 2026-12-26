import { INK, THREE, ball, box, createModel, lathe, rock, rod, shapeFrom, slab } from '../kit.js';
import { above, byHeight } from '../shared/tones.js';
import { TAU, alive, bend, land, pairs, spar, within } from './shapes.js';
import { tuft } from './props.js';

const reach = angle => 1 + 0.08 * Math.sin(angle * 3 + 1);
const CROWN = [-1.35, 6.35, -1.05];

const leaf = () => {
  const shape = shapeFrom(
    pairs([
      0, -0.1, 0.5, -0.42, 0.8, -0.3, 1.1, -0.55, 1.4, -0.36, 1.75, -0.52, 2, -0.3, 2.35, -0.36,
      2.6, -0.14, 3.1, 0, 2.6, 0.14, 2.35, 0.36, 2, 0.3, 1.75, 0.52, 1.4, 0.36, 1.1, 0.55, 0.8, 0.3,
      0.5, 0.42, 0, 0.1,
    ]),
  );
  return bend(slab(shape, 0.07).rotateX(-Math.PI / 2), spot => {
    const out = spot[0] / 3.1;
    spot[1] += 0.75 * Math.sin(out * 1.9) - 1.7 * out * out - Math.abs(spot[2]) * 0.4;
    spot[0] *= 0.93;
  });
};

const crown = () => {
  const model = createModel();
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * TAU + 0.2 * Math.sin(i * 3);
    model.add(leaf(), i % 2 ? '#5fa873' : '#3f9b6b', {
      at: [0, i % 2 ? 0.12 : 0, 0],
      turn: [0, angle, i % 2 ? 0.16 : -0.06],
      scale: i % 2 ? 0.86 : 1,
      line: 1.8,
    });
  }
  for (const [x, z] of pairs([0.25, 0.2, -0.28, 0.12, 0.02, -0.28]))
    model.add(ball(0.24, 8, 6), '#8a5a3a', { at: [x, -0.24, z], line: 1.6 });
  return model.build();
};

const chair = model => {
  const deckchair = within(model, { at: [1.5, 1.15, 0.9], turn: [0, 0.5, 0], scale: 1.12 });
  const cloth = pairs([-0.85, 1.72, -0.55, 1.08, -0.2, 0.58, 0.25, 0.42, 0.8, 0.62]);
  for (let i = 0; i < cloth.length - 1; i++)
    for (let k = 0; k < 5; k++)
      deckchair.add(
        spar([...cloth[i], 0], [...cloth[i + 1], 0], 0.05, 0.05, 4)
          .translate(-(cloth[i][0] + cloth[i + 1][0]) / 2, -(cloth[i][1] + cloth[i + 1][1]) / 2, 0)
          .scale(1, 1, 2.9)
          .translate((cloth[i][0] + cloth[i + 1][0]) / 2, (cloth[i][1] + cloth[i + 1][1]) / 2, 0),
        k % 2 ? '#fff9ee' : '#ff632c',
        { at: [0, 0, (k - 2) * 0.22], line: 1.4 },
      );
  for (const z of [-0.62, 0.62]) {
    deckchair.add(spar([-0.95, 1.85, z], [0.95, -0.05, z], 0.055, 0.055, 5), '#a86a3c', {
      line: 1.4,
    });
    deckchair.add(spar([-0.75, -0.05, z], [0.95, 0.72, z], 0.055, 0.055, 5), '#d9a066', {
      line: 1.4,
    });
  }
  for (const [x, y] of pairs([-0.88, 1.78, 0.88, 0.68]))
    deckchair.add(spar([x, y, -0.7], [x, y, 0.7], 0.055, 0.055, 5), '#a86a3c', { line: 1.4 });
  deckchair.add(box(0.5, 0.07, 0.4), '#d9a066', { at: [0.35, 0.86, 0.68], line: 1.2 });
  deckchair.add(rod(0.13, 0.1, 0.22, 8), '#fff9ee', { at: [0.35, 1, 0.68], line: 1.4 });
  deckchair.add(rod(0.11, 0.11, 0.03, 8), '#6b4025', { at: [0.35, 1.11, 0.68], line: 0 });
  deckchair.add(new THREE.TorusGeometry(0.07, 0.025, 4, 8), '#fff9ee', {
    at: [0.5, 1, 0.68],
    line: 1,
  });
};

const things = model => {
  const cooler = within(model, { at: [-1.1, 1.15, 2.5], turn: [0, 0.35, 0] });
  cooler.add(box(1.35, 0.72, 0.85), '#4a90c8', { at: [0, 0.36, 0], line: 2 });
  cooler.add(box(1.37, 0.16, 0.87), '#fff9ee', { at: [0, 0.4, 0], line: 0 });
  cooler.add(box(1.45, 0.2, 0.95), '#fff9ee', { at: [0, 0.82, 0], line: 1.8 });
  const radio = within(cooler, { at: [0.05, 0.92, 0], turn: [0, -0.15, 0] });
  radio.add(box(0.95, 0.56, 0.3), '#d14e32', { at: [0, 0.28, 0], line: 1.8 });
  radio.add(rod(0.17, 0.17, 0.32, 10).rotateX(Math.PI / 2), '#fff9ee', {
    at: [-0.23, 0.26, 0],
    line: 0,
  });
  radio.add(rod(0.09, 0.09, 0.34, 8).rotateX(Math.PI / 2), INK, { at: [-0.23, 0.26, 0], line: 0 });
  radio.add(box(0.32, 0.12, 0.33), '#ffe27f', { at: [0.23, 0.38, 0], line: 0 });
  radio.add(ball(0.05, 5, 4), '#ffb43f', { at: [0.15, 0.17, 0.16], line: 0 });
  radio.add(ball(0.05, 5, 4), '#ffb43f', { at: [0.31, 0.17, 0.16], line: 0 });
  radio.add(spar([0.35, 0.56, 0], [0.75, 1.5, 0], 0.02, 0.015, 4), '#4a3d60', { line: 1 });
  const bun = within(model, { at: [3.1, 0.75, 3.1], turn: [0, 0.3, 0] });
  bun.add(
    lathe(
      pairs([0, 0, 0.62, 0, 0.7, 0.2, 0.6, 0.32, 0.72, 0.38, 0.7, 0.5, 0.45, 0.75, 0, 0.86]),
      12,
    ),
    '#e6cd96',
    {
      line: 1.8,
    },
  );
  bun.add(rod(0.02, 0.02, 0.8, 4), '#8a5a3a', { at: [0, 1.1, 0], line: 1 });
  bun.add(slab(shapeFrom(pairs([0, 0, 0.45, 0.14, 0, 0.3])), 0.03), '#ff632c', {
    at: [0, 1.2, 0],
    line: 1.2,
  });
  for (let i = 0; i < 6; i++)
    model.add(ball(0.15, 6, 3).scale(0.8, 0.2, 1.3), '#d8bf85', {
      at: [0.5 + 0.35 * Math.sin(i * 0.9) + (i % 2 ? 0.16 : -0.16), 1.13 - 0.05 * i, 2 + i * 0.42],
      line: 0,
    });
};

const song = () => {
  const note = createModel()
    .add(ball(0.17, 7, 5).scale(1.2, 0.85, 0.6), INK, { turn: [0, 0, 0.3], line: 1 })
    .add(box(0.05, 0.62, 0.05), INK, { at: [0.17, 0.32, 0], line: 0 })
    .add(slab(shapeFrom(pairs([0, 0, 0.3, -0.2, 0.26, -0.36, 0, -0.2])), 0.05), INK, {
      at: [0.18, 0.63, 0],
      line: 0,
    });
  return note.instances(3);
};

export const buildUkendt = () => {
  const model = createModel();
  const group = new THREE.Group();
  model.add(
    land(pairs([0.6, 1.3, 2.8, 1.15, 4.4, 0.72, 6, 0, 7, -1.3]), reach, 34),
    byHeight(above([0.72, 0], ['#f8e8c0', '#f3dfae', '#d8bf85'])),
    { line: 2.4 },
  );
  const trunk = [[-0.4, 0.9, -1.4], [-0.15, 2.4, -1.4], [-0.45, 4.2, -1.25], CROWN];
  const curve = new THREE.CatmullRomCurve3(trunk.map(point => new THREE.Vector3(...point)));
  for (let i = 0; i < 9; i++) {
    const a = curve.getPoint(i / 9);
    const b = curve.getPoint((i + 1) / 9);
    model.add(
      spar(a.toArray(), b.toArray(), 0.27 - 0.012 * i, 0.36 - 0.014 * i, 8),
      i % 2 ? '#b98352' : '#a86a3c',
      {
        line: 1.8,
      },
    );
  }
  chair(model);
  things(model);
  for (const [x, z, size, seed] of [
    [-4.4, 1.6, 0.8, 1],
    [4.6, -1.8, 0.9, 3],
    [5.2, -0.8, 0.5, 4],
  ])
    model.add(rock(size, 0.7, seed), (px, y, pz, nx, ny) => (ny > 0.5 ? '#c3cad8' : '#97a1b6'), {
      at: [x, 0.4, z],
    });
  tuft(model, [0.3, 1, -2.1], 1);
  tuft(model, [-1.3, 1, -1.5], 0.8);
  group.add(model.build());
  const palm = crown();
  const blow = alive(palm, (spot, t) => {
    const out = Math.sqrt(spot[0] * spot[0] + spot[2] * spot[2]);
    spot[1] += out * out * 0.035 * Math.sin(t * 1.7 + spot[0] * 0.9 + spot[2] * 0.6);
    spot[0] += out * 0.05 * Math.sin(t * 1.1);
  });
  palm.position.set(...CROWN);
  const notes = song();
  group.add(palm, notes.group);
  return {
    group,
    parts: { seat: { x: 1.5, y: 1.75, z: 0.9 } },
    shore: 6,
    shape: angle => 6 * reach(angle),
    dock: { x: 0, z: 9.4 },
    height: 7.8,
    update(t) {
      blow(t);
      for (let i = 0; i < 3; i++) {
        const part = (t * 0.22 + i / 3) % 1;
        notes.set(
          i,
          -0.9 + 0.5 * Math.sin(part * 5 + i * 2),
          2.9 + part * 1.9,
          2.5,
          0.3,
          0,
          Math.sin(part * Math.PI) * 1.05,
        );
      }
    },
  };
};

import { THREE, box, createModel, lathe, rock, rod, shapeFrom, slab, tube } from '../kit.js';
import { bend, facet, fingers, halo, land, pairs, shineWhen, within } from './shapes.js';
import { arch, crate, jetty, lantern } from './props.js';
import { CHEESE, LIGHT, SHADE, DEEP, home, mouse, heart, cavern } from './ost-mus.js';

const LEFT = -21,
  RIGHT = 20;
const topAt = x => 4.6 + ((x - LEFT) / (RIGHT - LEFT)) * 13.2;
const thin = x => 0.42 + 0.58 * Math.min(1, Math.max(0, (x - LEFT) / (RIGHT - LEFT)));
const taper = shape =>
  bend(shape, spot => {
    spot[2] *= thin(spot[0]);
  });
const reach = angle =>
  (1 / Math.hypot(Math.cos(angle), Math.sin(angle) / 0.66)) *
  (1 + 0.035 * Math.sin(angle * 5) + 0.02 * Math.sin(angle * 9));

const THROUGH = [
  [12.2, 11.4, 2.3],
  [-8.6, 5.7, 1.35],
  [2.6, 9.7, 1.15],
];
const DENTS = [
  [-14.6, 3.4, 1.15],
  [-12, 6, 0.5],
  [-5, 8.4, 0.7],
  [6.6, 11.8, 0.85],
  [16.6, 14.7, 0.8],
  [17.2, 7.6, 1.2],
  [7.9, 7.4, 0.75],
  [-17.6, 4.4, 0.45],
  [-15.6, 1, 0.6],
  [11.2, 6, 0.5],
];
const CAVE = [-1.5, 4.9, 6.6];

const outline = (holes, cave) => {
  const shape = new THREE.Shape();
  shape.moveTo(LEFT, -1.4);
  shape.lineTo(LEFT - 0.3, 3.4);
  shape.quadraticCurveTo(LEFT - 0.2, topAt(LEFT), LEFT + 1.4, topAt(LEFT + 1.4));
  shape.lineTo(RIGHT, topAt(RIGHT));
  shape.lineTo(RIGHT, -1.4);
  if (cave) {
    const [x, wide, tall] = cave;
    shape.lineTo(x + wide, -1.4);
    shape.bezierCurveTo(x + wide + 0.6, tall * 0.72, x + wide * 0.5, tall, x, tall);
    shape.bezierCurveTo(x - wide * 0.7, tall, x - wide - 0.5, tall * 0.5, x - wide, -1.4);
  }
  for (const [x, y, radius] of holes) {
    const count = radius > 1 ? 14 : radius > 0.6 ? 10 : 8;
    shape.holes.push(
      new THREE.Path(
        Array.from({ length: count }, (_, i) => {
          const angle = (i / count) * Math.PI * 2;
          return new THREE.Vector2(
            x + radius * Math.cos(angle),
            y + radius * 0.93 * Math.sin(angle),
          );
        }),
      ),
    );
  }
  return shape;
};

const paint = front => (x, y, z, nx, ny, nz) => {
  if (Math.abs(nz) > 0.75) return nz > 0 ? front : CHEESE;
  if (y > topAt(x) - 0.4 && ny > 0.5) return LIGHT;
  return ny > 0.35 ? SHADE : DEEP;
};

const drips = steps => {
  const points = [
    [RIGHT, topAt(RIGHT) + 0.35],
    [LEFT + 0.9, topAt(LEFT + 0.9) + 0.35],
    [LEFT - 0.35, topAt(LEFT) - 0.6],
  ];
  for (let i = 0; i <= steps; i++) {
    const x = LEFT - 0.35 + ((RIGHT - LEFT + 0.35) * i) / steps,
      fall = 0.55 + 2.5 * fingers(x * 0.16, 5, 1.3) * (0.65 + 0.35 * Math.sin(x * 0.9));
    points.push([x, topAt(x) - fall - (i ? 0 : 0.8)]);
  }
  return shapeFrom(points);
};

const cheese = model => {
  const plate = (holes, cave, depth, z, front = CHEESE) => {
    const body = slab(outline(holes, cave), depth, 0, 8);
    body.translate(0, 0, z);
    model.add(taper(body), paint(front), { line: 2.6 });
  };
  plate([...THROUGH, ...DENTS], CAVE, 1.6, 9.2);
  plate(THROUGH, [CAVE[0], 5.4, 7.2], 8.4, 4.2, SHADE);
  plate(THROUGH, null, 7, -3.5);
  plate([...THROUGH, ...DENTS.slice(4, 6)], null, 1.6, -7.8);
  for (const z of [10, -8.6]) {
    const body = slab(drips(z > 0 ? 48 : 22), 0.7);
    body.translate(0, 0, z + Math.sign(z) * 0.2);
    model.add(taper(body), (x, y, z2, nx, ny, nz) => (Math.abs(nz) > 0.6 ? LIGHT : '#ffc55c'), {
      line: 2.2,
    });
  }
  const top = box(RIGHT - LEFT - 1, 0.5, 19);
  top.rotateZ(Math.atan2(13.2, RIGHT - LEFT));
  top.scale(1 / Math.cos(0.311), 1, 1);
  top.translate(0.4, topAt(0.4) + 0.12, 0.7);
  model.add(taper(top), LIGHT, { line: 0 });
  const rind = slab(
    shapeFrom(pairs([0, -1.4, 1, -1.4, 1.5, 8, 1.05, 18.4, 0.2, 18.7, -0.5, 18.3, -0.25, 9])),
    20.6,
    0.25,
    4,
  );
  rind.translate(RIGHT, 0, 0.7);
  model.add(rind, (x, y, z, nx, ny) => (ny > 0.6 ? '#ff8a4f' : nx > 0.5 ? '#d14e32' : '#ff632c'), {
    line: 2.6,
  });
  const label = within(model, { at: [RIGHT + 1.85, 9.4, 0.7], turn: [0, Math.PI / 2, 0] });
  label.add(rod(5.4, 5.4, 0.2, 18).rotateX(Math.PI / 2), '#ffb43f', { line: 2 });
  label.add(rod(4.8, 4.8, 0.3, 18).rotateX(Math.PI / 2), '#fff9ee', { line: 0 });
  label.add(slab(arch(5.4, 2.7), 0.5), '#d98a3d', { at: [0, 0.35, 0], line: 2 });
  label.add(
    slab(
      shapeFrom(
        pairs([
          -3.1, 0, 3.1, 0, 2.4, -0.55, 1.7, -0.2, 0.6, -1.2, -0.4, -0.3, -1.6, -0.7, -2.4, -0.2,
        ]),
      ),
      0.6,
    ),
    CHEESE,
    { at: [0, 0.3, 0], line: 1.8 },
  );
  label.add(slab(shapeFrom(pairs([-2.7, 0, -2.2, -1.1, 2.2, -1.1, 2.7, 0])), 0.46), '#b9692b', {
    at: [0, -0.5, 0],
    line: 2,
  });
  for (const [x, y] of pairs([-1.3, 1.5, 0, 2.2, 1.3, 1.6, -0.2, 1.2]))
    label.add(rod(0.22, 0.22, 0.62, 6).rotateX(Math.PI / 2), '#fff6df', { at: [x, y, 0], line: 0 });
  for (const [x, z, size] of [
    [9, 2, 1.5],
    [-4, 3.4, 0.9],
    [2, -3, 1.2],
    [15, -4, 0.8],
    [-13, -1, 0.7],
  ])
    model.add(rod(size, size, 0.12, 12), DEEP, {
      at: [x, topAt(x) + 0.42, z * thin(x)],
      turn: [0, 0, 0.311],
      line: 0,
    });
};

export const buildOst = () => {
  const model = createModel(),
    group = new THREE.Group();
  model.add(
    land(pairs([24.2, 0.95, 25.4, 0.5, 26, 0, 26.8, -1.3]), reach, 40),
    (x, y) => (y > 0.5 ? '#ffd98a' : y > 0 ? '#ffc55c' : '#f0a433'),
    { line: 2.2 },
  );
  cheese(model);
  model.add(cavern(1), '#7a4212', { at: [-1.5, 0, 0.05], line: 0 });
  model.add(rod(1.2, 1.5, 1.2, 9), SHADE, { at: [-1.5, 1.5, 1.6], line: 1.6 });
  home(model, DENTS[5]);
  model.add(
    land(pairs([4.4, 0.34, 5.6, 0.22, 6.2, 0]), angle => 1 + 0.12 * Math.sin(angle * 4), 16),
    '#ffe9a8',
    { at: [-1.5, 0.92, 11.6], line: 1.6 },
  );
  for (const [x, z, size, turn] of [
    [-20.5, 9.5, 1.7, 0.4],
    [21.5, 11.6, 1.5, 0.8],
    [25, 4, 1.9, 0.2],
    [7.2, 14, 0.8, 0.5],
    [-24.6, -2, 1.3, 0.9],
  ]) {
    model.add(
      facet(rock(size, 0.78, turn * 5)),
      (px, y, pz, nx, ny) => (ny > 0.5 ? LIGHT : ny > -0.1 ? CHEESE : SHADE),
      {
        at: [x, 0.45, z],
        turn: [0, turn, 0.2],
      },
    );
  }
  jetty(model, { x: 4, from: 14.8, to: 21.4, y: 1.2, width: 2.8 });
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
  group.add(model.build());

  const glowing = createModel()
      .add(cavern(1), '#ffb84a', { at: [-1.5, 0, 0.2], line: 0, lamp: true })
      .add(cavern(0.74), '#ffd676', { at: [-1.5, 0, 0.35], line: 0, lamp: true })
      .add(heart(), '#fff0a8', { at: [-1.5, 3.5, 1.6], line: 2, lamp: true })
      .add(rod(4.2, 4.6, 0.06, 20), '#ffd98a', { at: [-1.5, 1.24, 4.6], line: 0, lamp: true })
      .build(),
    shine = halo(17, [-1.5, 3.4, 11.4], 0.85, '#ffc35a');
  group.add(glowing, shine);

  const [hx, hy, radius] = THROUGH[2],
    fellow = mouse();
  fellow.scale.setScalar(1.15);
  fellow.rotation.y = -0.15;
  group.add(fellow);
  const drop = createModel()
    .add(lathe(pairs([0, -0.4, 0.26, -0.28, 0.3, -0.05, 0.12, 0.4, 0, 0.75]), 9), LIGHT, {
      line: 1.8,
    })
    .build();
  group.add(drop);

  return {
    group,
    parts: { cave: { x: -1.5, y: 1.2, z: 6 }, door: { x: 11.6, y: 1.35, z: 10.4 } },
    shore: 26,
    shape: angle => 26 * reach(angle),
    dock: { x: 4, z: 24.4 },
    height: 18.9,
    update(t, dt, live) {
      const on = Boolean(live?.done),
        peek = Math.min(1, Math.max(0, 1.6 * Math.sin(t * 0.55) + 0.75));
      glowing.visible = on;
      shineWhen(shine, on);
      fellow.position.set(hx, hy - radius - 1 + 0.95 * peek, 5.5 + 0.4 * peek);
      fellow.rotation.z = 0.12 * Math.sin(t * 2.2) * peek;
      const fall = (t * 0.24) % 1;
      drop.position.set(-15.4, 4.4 - 5.4 * Math.pow(Math.max(0, fall - 0.55) / 0.45, 2), 6.1);
      drop.scale.setScalar(Math.min(1, fall * 2));
    },
  };
};

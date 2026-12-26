import { THREE, createModel, rod, shapeFrom } from '../kit.js';
import { cloth } from './cloth.js';
import { sheet } from '../shared/sheet.js';

const REACH = 0.52;
const WIDE = 1.8;
const TALL = 2.4;

const triangle = [
  [-0.05, 0.05],
  [-1.7, 0.08],
  [-1.79, 0.15],
  [-1.77, 0.26],
  [-1.3, 0.98],
  [-0.72, 1.76],
  [-0.16, 2.4],
  [-0.05, 2.42],
];

const slice = [
  [-0.05, 0.05],
  [-1.5, 0.05],
  [-1.56, 1.2],
  [-1.68, 1.42],
  [-1.56, 1.72],
  [-0.9, 2.1],
  [-0.05, 2.32],
];

const inset = (points, by) => {
  const middle = [0, 1].map(k => points.reduce((sum, p) => sum + p[k] / points.length, 0));
  return points.map(p => {
    const dx = p[0] - middle[0];
    const dy = p[1] - middle[1];
    const size = Math.hypot(dx, dy);
    return [p[0] - (dx / size) * by, p[1] - (dy / size) * by];
  });
};

const star = (x, y, size, turn = 0) =>
  Array.from({ length: 10 }, (_, i) => {
    const angle = turn + (i / 10) * Math.PI * 2;
    const reach = i % 2 ? size * 0.45 : size;
    return [x + Math.sin(angle) * reach, y + Math.cos(angle) * reach];
  });

const both = (tone, shade) => (x, y, z, nx, ny, nz) => (Math.abs(nz) > 0.4 ? tone(x, y) : shade);

const patterns = {
  ost(model) {
    const holes = [
      [-0.5, 0.56, 0.22],
      [-1.14, 0.48, 0.15],
      [-0.36, 1.2, 0.16],
      [-0.84, 1.04, 0.11],
      [-0.24, 1.76, 0.1],
      [-0.84, 0.22, 0.07],
    ];
    model.add(
      sheet(shapeFrom(triangle, holes), { reach: REACH, depth: 0.09, curve: 4 }),
      both(() => '#ffb43f', '#dd8a25'),
      { line: 2.4 },
    );
  },
  rugbroed(model) {
    const crumb = inset(slice, 0.12);
    const edges = crumb.map(([x, y], i) => {
      const [x2, y2] = crumb[(i + 1) % crumb.length];
      return [y2 - y, x - x2, (y2 - y) * x + (x - x2) * y];
    });
    const inside = (x, y) => {
      let hit = false;
      crumb.forEach(([ax, ay], i) => {
        const [bx, by] = crumb[(i + 1) % crumb.length];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
      });
      return hit;
    };
    model.add(
      sheet(shapeFrom(slice), { reach: REACH, depth: 0.1, cuts: edges }),
      both((x, y) => (inside(x, y) ? '#b07a48' : '#5c3a22'), '#472b18'),
      { line: 2.4 },
    );
    for (let i = 0; i < 20; i++) {
      const x = -0.2 - 1.25 * ((i * 0.755 + 0.2) % 1);
      const y = 0.2 + 1.85 * ((i * 0.57 + 0.1) % 1);
      if (y > 1.9 + x * 0.35) continue;
      const long = 0.06 + 0.02 * (i % 3);
      model.add(
        sheet(
          shapeFrom([
            [-long, 0],
            [0, -0.035],
            [long, 0],
            [0, 0.035],
          ]),
          { depth: 0.16 },
        ),
        ['#f3d79e', '#e6c08a', '#6b4429'][i % 3],
        { at: [x, y, 0], turn: [0, 0, i * 1.9], line: 0 },
      );
    }
  },
  stribet(model) {
    const wide = 0.345;
    model.add(
      sheet(shapeFrom(triangle), {
        reach: REACH,
        depth: 0.05,
        cuts: [1, 2, 3, 4, 5, 6].map(i => [0, 1, 0.05 + i * wide]),
      }),
      both((x, y) => (Math.floor((y - 0.05) / wide) % 2 ? '#fff9ee' : '#ff632c'), '#c9491d'),
      { line: 2.4 },
    );
  },
  dannebrog(model) {
    const [left, right, low, high] = [-0.78, -0.5, 0.66, 0.94];
    model.add(
      sheet(shapeFrom(triangle), {
        reach: REACH,
        depth: 0.05,
        cuts: [
          [1, 0, left],
          [1, 0, right],
          [0, 1, low],
          [0, 1, high],
        ],
      }),
      both(
        (x, y) => ((x > left && x < right) || (y > low && y < high) ? '#fff9ee' : '#d1342f'),
        '#9e2320',
      ),
      { line: 2.4 },
    );
  },
  stjerner(model) {
    model.add(
      sheet(shapeFrom(triangle), {
        reach: REACH,
        depth: 0.05,
        cuts: [[0, 1, 0.24]],
      }),
      both((x, y) => (y < 0.24 ? '#4a3d60' : '#2a3c78'), '#1d2a5b'),
      { line: 2.4 },
    );
    for (const [x, y, size, turn] of [
      [-0.36, 0.62, 0.17, 0.2],
      [-1.3, 0.5, 0.13, 0.5],
      [-0.86, 0.9, 0.1, 0],
      [-0.3, 1.5, 0.13, 0.4],
      [-0.6, 1.36, 0.07, 0.1],
      [-0.2, 1.98, 0.08, 0.2],
      [-0.82, 0.44, 0.07, 0.6],
      [-0.2, 1.06, 0.06, 0.3],
    ])
      model.add(sheet(shapeFrom(star(x, y, size, turn)), { depth: 0.17 }), '#fff0b8', {
        line: 0,
        lamp: true,
      });
  },
};

export const createSail = id => {
  const model = createModel();
  const state = { fill: 0.4, time: 0 };
  patterns[id](model);
  model
    .add(rod(0.036, 0.036, 1.92, 7), '#8a5a3a', {
      at: [-0.94, -0.02, 0],
      turn: [0, 0, Math.PI / 2],
      line: 1.6,
    })
    .add(new THREE.SphereGeometry(0.06, 6, 4), '#ffb43f', { at: [-1.92, -0.02, 0], line: 1.4 });
  for (const y of [0.45, 1.25, 2.05])
    model.add(new THREE.TorusGeometry(0.075, 0.02, 3, 6), '#e6cd96', {
      at: [0, y, 0],
      turn: [Math.PI / 2, 0, 0],
      line: 1,
    });
  const group = model.build();
  const push = (x, y) => {
    if (y <= 0.03 || x >= -0.02) return 0;
    const across = Math.min(1, -x / WIDE);
    const up = Math.min(1, y / TALL);
    const belly = Math.sin(Math.PI * Math.min(1, across * (1 + up * 1.1)) ** 0.85);
    const body = Math.min(1, up * 5) * (1 - 0.45 * up);
    const flap = (1 - state.fill) * 0.13 * across * Math.min(1, up * 6);
    return (
      -(0.1 + 0.46 * state.fill) * belly * body +
      flap * Math.sin(x * 5 + y * 2.2 + state.time * 8) +
      0.012 * across * state.fill * Math.sin(y * 9 + state.time * 17)
    );
  };
  const bend = cloth(group, push);
  return {
    group,
    glows: id === 'stjerner',
    update(time, fill) {
      state.time = time;
      state.fill = fill;
      bend();
    },
  };
};

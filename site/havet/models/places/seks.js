import { THREE, ball, box, createModel, materials, lathe, rod, shapeFrom, slab } from '../kit.js';
import { TAU, facet, halo, land, pairs, shineWhen, within } from './shapes.js';
import { write } from './letters.js';

const reach = angle => 1 + 0.07 * Math.sin(angle * 3 + 2) + 0.04 * Math.sin(angle * 7);
const stone = (x, y, z, nx, ny) => (ny > 0.75 ? '#c3cad8' : y < 0.3 ? '#8791a8' : '#a9b2c4');

const square = angle =>
  Math.pow(Math.pow(Math.abs(Math.cos(angle)), 7) + Math.pow(Math.abs(Math.sin(angle)), 7), -1 / 7);
const droop = far => -0.72 * Math.pow(Math.max(0, far - 1.12), 1.7);

const cheese = model => {
  const all = within(model, { at: [0, 1.06, 0], turn: [0, 0.36, 0] }),
    sizes = [0.6, 1.02, 1.16, 1.3, 1.42];
  all.add(
    land(
      [
        ...sizes.map(size => [size, angle => 0.09 + droop(size * square(angle))]),
        [1.42, angle => -0.09 + droop(1.42 * square(angle))],
        [1, -0.06],
      ],
      square,
      40,
    ),
    (x, y, z, nx, ny) => (ny > 0.25 ? '#ffb43f' : '#dd8a25'),
    { line: 2.2 },
  );
  for (const [angle, far, size] of [
    [Math.PI / 4 + 0.06, 1.58, 0.19],
    [Math.PI / 4 + 0.32, 1.34, 0.1],
    [(Math.PI * 3) / 4, 1.55, 0.17],
    [(Math.PI * 5) / 4, 1.55, 0.18],
    [(Math.PI * 7) / 4 - 0.05, 1.56, 0.15],
    [Math.PI / 2 - 0.12, 1.3, 0.12],
  ]) {
    const tilt = Math.atan((droop(far - 0.05) - droop(far + 0.05)) / 0.1);
    all.add(rod(size, size, 0.05, 10), '#c97a12', {
      at: [Math.cos(angle) * far, 0.1 + droop(far), Math.sin(angle) * far],
      turn: [tilt, Math.PI / 2 - angle, 0],
      line: 1.3,
    });
  }
};

const CROWN = pairs([0, 2.39, 0.34, 2.36, 0.72, 2.24, 1.1, 1.98, 1.32, 1.62, 1.4, 1.4]);
const crownAt = far => {
  for (let i = 1; i < CROWN.length; i++)
    if (far <= CROWN[i][0]) {
      const [[a, high], [b, low]] = [CROWN[i - 1], CROWN[i]];
      return high + ((far - a) / (b - a)) * (low - high);
    }
  return 1.4;
};

const bun = () => {
  const model = createModel();
  model.add(
    lathe(pairs([0, 0, 0.98, 0, 1.18, 0.14, 1.27, 0.4, 1.22, 0.62, 0, 0.66]), 26),
    (x, y) => (y > 0.56 ? '#f3d79e' : y < 0.16 ? '#b9692b' : '#d98a3d'),
    { line: 2.4 },
  );
  model.add(
    land(
      [
        [0.9, 0.86],
        [angle => 1.2 + 0.07 * Math.sin(angle * 9), 0.8],
        [angle => 1.27 + 0.09 * Math.sin(angle * 9), 0.7],
        [1.1, 0.6],
      ],
      undefined,
      36,
    ),
    '#ffe27f',
    { line: 2 },
  );
  const curl = [];
  for (let i = 0; i <= 14; i++) {
    const angle = -1.4 + (i / 14) * TAU * 0.92,
      far = 0.33 * (1 - 0.6 * (i / 14));
    curl.push([Math.cos(angle) * far, Math.sin(angle) * far]);
  }
  for (let i = 14; i >= 0; i--) {
    const angle = -1.4 + (i / 14) * TAU * 0.92,
      far = 0.33 * (1 - 0.6 * (i / 14)) - 0.11;
    curl.push([Math.cos(angle) * far, Math.sin(angle) * far]);
  }
  model.add(
    slab(shapeFrom(curl), 0.95),
    (x, y, z, nx, ny, nz) => (Math.abs(nz) > 0.5 ? '#fff0a8' : '#ffe27f'),
    {
      at: [-0.55, 0.76, 0.98],
      turn: [0, 0.15, 0],
      line: 1.8,
    },
  );
  cheese(model);
  model.add(
    lathe(
      pairs([
        0, 1.14, 1.16, 1.16, 1.34, 1.34, 1.32, 1.62, 1.1, 1.98, 0.72, 2.24, 0.34, 2.36, 0, 2.39,
      ]),
      26,
    ),
    (x, y) => (y < 1.3 ? '#f3d79e' : y < 1.6 ? '#c97a34' : y < 1.95 ? '#d98a3d' : '#eaa552'),
    { line: 2.4 },
  );
  for (const [turn, up, size] of [
    [-0.62, 0.92, 0.34],
    [-0.2, 1.06, 0.14],
  ]) {
    const all = within(model, { at: [0, 1.32, 0], turn: [0, turn, 0] });
    all.add(ball(size, 9, 5).scale(1.35, 0.55, 0.12), '#fff3d6', {
      at: [0, Math.sin(up) * 1.02, Math.cos(up) * 1.36],
      turn: [-up - 0.1, 0, 0.12],
      line: 0,
    });
  }
  for (let i = 0; i < 26; i++) {
    const angle = i * 2.4,
      far = 0.16 + 1.09 * Math.pow(i / 25, 0.62),
      y = crownAt(far),
      tilt = Math.atan((crownAt(far - 0.04) - crownAt(far + 0.04)) / 0.08);
    model.add(ball(0.075, 5, 4).scale(0.85, 0.6, 1.5), '#fff6df', {
      at: [Math.cos(angle) * far, y + 0.02, Math.sin(angle) * far],
      turn: [tilt, Math.PI / 2 - angle, 0],
      line: 1.1,
    });
  }
  return model.build();
};

export const buildSeks = () => {
  const model = createModel(),
    group = new THREE.Group();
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
  group.add(model.build());

  const treasure = bun(),
    skin = materials.lit.clone(),
    day = new THREE.Color('#ffffff'),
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
  group.add(holder);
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
  const left = crumbs.build();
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

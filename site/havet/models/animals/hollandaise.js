import { THREE, createModel, glow, isNight, rod, shapeFrom, tube } from '../kit.js';
import { body, loft } from '../shared/loft.js';
import { sheet } from '../shared/sheet.js';
import { cloth } from '../boats/cloth.js';
import { ghostly } from './ghost.js';
import { createPoses } from './poses.js';

const PALE = '#eafaf3';
const SAUCE = '#ffe27f';

const lip = u => (u < 0 ? 0.9 * Math.pow(-u, 2.4) : 0.25 * u * u);

const wide = u =>
  1.75 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), u < 0 ? 1.7 : 3.2) * 0.985), 0.62);

const rib = (u, scale, top) =>
  Array.from({ length: 11 }, (_, i) => {
    const angle = (Math.PI * i) / 10;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    return [
      wide(u) * Math.sign(cos) * Math.pow(Math.abs(cos), 0.8) * scale,
      top + lip(u) - (top + 0.75) * (1 - 0.45 * u * u) * Math.pow(Math.max(0, sin), 0.85) * scale,
      u * 4.1 * scale + (scale < 1 ? 0 : -0.1 * sin * u),
    ];
  });

const bowl = (scale, top) =>
  loft(
    Array.from({ length: 15 }, (_, i) => rib(-1 + (2 * i) / 14, scale, top)),
    { closed: false, inward: scale < 1 },
  );

const rimLine = Array.from({ length: 40 }, (_, i) => {
  const angle = (i / 40) * Math.PI * 2;
  const u = -Math.cos(angle);
  return [(angle < Math.PI ? 1 : -1) * wide(u), 1.55 + lip(u), u * 4.1];
});

const addBoat = model => {
  const outline = [-0.86, -0.6, -0.25, 0.1, 0.5, 0.8, 0.93];
  const sauce = sheet(
    shapeFrom([
      ...outline.map(u => [wide(u) * 0.93, -u * 4.1]),
      ...outline.toReversed().map(u => [-wide(u) * 0.93, -u * 4.1]),
    ]),
    { depth: 0.1 },
  );
  sauce.rotateX(-Math.PI / 2);
  model
    .add(
      bowl(1, 1.55),
      (x, y, z) => {
        const u = z / 4.1;
        const share = (1.55 + lip(u) - y) / (2.3 * (1 - 0.45 * u * u));
        return share > 0.37 && share < 0.62 ? '#8fd6c8' : PALE;
      },
      { line: 2.6 },
    )
    .add(bowl(0.94, 1.55), '#cfeee4', { line: 0 })
    .add(tube(rimLine, 0.1, 36, 5, true), '#ffffff', { line: 2 })
    .add(sauce, SAUCE, { at: [0, 1.32, 0], line: 1.4 })
    .add(
      tube(
        [
          [0, 1.75, 3.9],
          [0, 2.5, 4.35],
          [0, 2.7, 4.95],
          [0, 2.05, 5.2],
          [0, 1.2, 4.75],
          [0, 0.75, 3.9],
        ],
        0.15,
        14,
        6,
      ),
      PALE,
      { line: 2.4 },
    )
    .add(rod(0.07, 0.1, 4.6, 7), PALE, { at: [0, 3.4, -0.7], line: 2 });
};

const addSpoon = model => {
  const spoon = body(
    [
      [-0.55, 0, 0.01, 0.01],
      [-0.42, 0, 0.26, 0.07],
      [-0.1, 0, 0.38, 0.1],
      [0.3, 0, 0.24, 0.08],
      [0.52, 0, 0.07, 0.06],
    ],
    { sides: 9, parts: 1 },
  ).shape;
  spoon.rotateX(Math.PI / 2);
  model.add(spoon, '#d5efe8', { at: [0, 6.1, -0.7], line: 2 });
};

const addSpear = model => {
  const spear = body(
    [
      [-2.1, 0, 0.01, 0.01],
      [-1.95, 0, 0.09, 0.09],
      [-1.6, 0, 0.13, 0.13],
      [-1.3, 0, 0.09, 0.09],
      [1.9, 0, 0.1, 0.1],
      [2, 0, 0.01, 0.01],
    ],
    { sides: 7, parts: 1 },
  ).shape;
  spear.rotateY(Math.PI / 2);
  model.add(spear, x => (x < -1.3 ? '#8a7fb0' : '#a9dcae'), {
    at: [0, 5.05, -0.78],
    turn: [0, 0.35, 0.06],
    line: 1.8,
  });
};

const addDrips = model => {
  for (const [x, z, long] of [
    [1.55, 0.6, 0.75],
    [-1.62, -0.5, 0.95],
    [-1.5, 1.4, 0.55],
    [1.35, -1.6, 0.6],
  ])
    model.add(
      body(
        [
          [-long, 0, 0.02, 0.02],
          [-long * 0.85, 0, 0.12, 0.1],
          [-long * 0.5, 0, 0.09, 0.07],
          [0, 0, 0.17, 0.08],
        ],
        { sides: 6, parts: 1 },
      ).shape,
      SAUCE,
      { at: [x * 1.06, 1.62, z], turn: [-Math.PI / 2, 0, 0], line: 1.6 },
    );
};

const buildHull = () => {
  const model = createModel();
  addBoat(model);
  addSpoon(model);
  addSpear(model);
  addDrips(model);
  return model.build();
};

const buildSail = () => {
  const holes = [
    [-0.68, -0.95, 0.27],
    [0.62, -1.02, 0.22],
    [0.02, -1.85, 0.38],
  ];
  return createModel()
    .add(
      sheet(
        shapeFrom(
          [
            [-1.7, 0],
            [1.7, 0],
            [1.8, -1.2],
            [1.62, -1.75],
            [1.85, -2.5],
            [1.3, -2.2],
            [1.05, -3.0],
            [0.6, -2.45],
            [0.3, -3.25],
            [-0.1, -2.6],
            [-0.5, -2.95],
            [-0.7, -2.2],
            [-1.2, -2.8],
            [-1.5, -2.1],
            [-1.85, -2.2],
            [-1.6, -1.2],
          ],
          holes,
        ),
        { reach: 0.85, depth: 0.05, curve: 5 },
      ),
      (x, y) => (Math.floor(y / 0.5) % 5 === 0 ? '#d5efe8' : '#ffffff'),
      { line: 2.2 },
    )
    .build();
};

const buildDrip = () =>
  createModel()
    .add(
      body(
        [
          [-0.36, 0, 0.01, 0.01],
          [-0.3, 0, 0.13, 0.13],
          [-0.12, 0, 0.19, 0.19],
          [0.15, 0, 0.09, 0.09],
          [0.4, 0, 0.02, 0.02],
        ],
        { sides: 8, parts: 1 },
      ).shape,
      SAUCE,
      { turn: [-Math.PI / 2, 0, 0], line: 1.8 },
    )
    .build();

export const hollandaise = () => {
  const { weights, pose } = createPoses(['svoem', 'svind']);
  const group = new THREE.Group();
  const inner = new THREE.Group();
  const hull = buildHull();
  const sail = buildSail();
  const drip = buildDrip();
  const halos = [
    [0, 1.6, 0, 9, 0.42],
    [0, 4.2, -0.8, 6.5, 0.36],
    [0, 2.6, -4, 2.2, 0.6],
  ].map(([x, y, z, size, strength]) => {
    const halo = glow(size, '#74f2df', strength);
    halo.position.set(x, y, z);
    halo.userData.full = strength;
    return halo;
  });
  const fades = [
    ghostly(hull, { opacity: 0.62, shine: 0.2, ink: '#1f6f74' }),
    ghostly(sail, { opacity: 0.55, shine: 0.3, ink: '#1f6f74' }),
    ghostly(drip, { opacity: 0.85, shine: 0.12, ink: '#1f6f74' }),
  ];
  let time = 0;
  const wave = cloth(
    sail,
    (x, y) =>
      -0.55 * Math.sin(Math.min(1, -y / 2.6) * 2.3) * (1 - 0.12 * x * x) +
      0.16 * (-y / 3) * Math.sin(x * 2.2 + y * 1.6 + time * 2.2),
  );
  sail.position.set(0, 4.98, -0.85);
  sail.rotation.y = 0.35;
  inner.add(hull, sail, drip, ...halos);
  group.add(inner);
  const update = t => {
    time = t;
    const share = 1 - weights.svind;
    const fall = (t % 3.4) / 3.4;
    const hang = Math.min(1, fall / 0.55);
    const drop = Math.max(0, fall - 0.55) / 0.45;
    wave();
    drip.position.set(0, 2.32 - 0.15 * hang - 2.6 * drop * drop, -4.24);
    drip.scale.set(0.4 + 0.6 * hang, 0.4 + 0.9 * hang, 0.4 + 0.6 * hang);
    inner.position.y = 0.12 + 0.14 * Math.sin(t * 0.8);
    inner.rotation.z = 0.045 * Math.sin(t * 0.63);
    inner.visible = share > 0.01;
    for (const fade of fades) fade(share, isNight() ? 0.75 : 0.22);
    for (const halo of halos)
      halo.material.opacity =
        halo.userData.full * share * (0.85 + 0.15 * Math.sin(t * 2.3 + halo.position.y));
  };
  update(0);
  return { group, length: 9.4, pose, update, parts: { body: inner, sail, drip } };
};

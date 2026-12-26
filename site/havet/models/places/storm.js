import {
  INK,
  THREE,
  ball,
  createModel,
  isNight,
  lathe,
  materials,
  rock,
  rod,
  shapeFrom,
  slab,
} from '../kit.js';
import { above, byHeight } from '../shared/tones.js';
import { TAU, alive, facet, halo, pairs, shineWhen, spar, spike, within } from './shapes.js';

const BASE = '#38314a';
const SIDE = '#4c4363';
const EDGE = '#756b93';
const TEETH = [
  [-0.16, 10.6, 2.6, 5.2, 0.5],
  [0.22, 11.2, 1.9, 3.4, 0.8],
  [-0.62, 10.4, 3.1, 7.6, 1.6],
  [-1.06, 10.2, 2.7, 6, 1.3],
  [-1.5, 10.6, 3.3, 9.2, 2.1],
  [-1.98, 10.3, 2.6, 5.6, 1.2],
  [-2.4, 10.4, 3, 8.2, 1.9],
  [-2.88, 10.7, 2.8, 6.4, 1.2],
  [-3.3, 11, 2.1, 3.8, 0.7],
];

const paint = (x, y, z, nx, ny) => {
  if (ny > 0.42) return EDGE;
  return nx < -0.15 ? SIDE : BASE;
};

const teeth = model => {
  TEETH.forEach(([angle, far, radius, height, lean], i) => {
    const x = Math.cos(angle) * far;
    const z = Math.sin(angle) * far;
    model.add(
      spike(radius, height + 1.4, {
        sides: 6,
        seed: i * 1.3 + 0.4,
        rows: 4,
        lean: [-Math.cos(angle) * lean, -Math.sin(angle) * lean],
      }),
      paint,
      { at: [x, -1.4, z], line: 2.6 },
    );
    model.add(
      spike(radius * 0.6, height * 0.42 + 1.4, {
        sides: 5,
        seed: i * 2.1,
        rows: 2,
        lean: [0.2, 0],
      }),
      paint,
      {
        at: [Math.cos(angle + 0.2) * (far + 1), -1.4, Math.sin(angle + 0.2) * (far + 1)],
        line: 2,
      },
    );
  });
  for (const [x, z, size, seed] of [
    [7.6, 5.4, 1, 1],
    [-8.4, 5.8, 1.2, 2],
    [4.4, -5.4, 1.1, 3],
    [-5, -4.6, 0.9, 5],
  ])
    model.add(facet(rock(size, 0.8, seed)), paint, { at: [x, 0.1, z] });
};

const flotsam = model => {
  const umbrella = within(model, { at: [7, 7.7, -4.6], turn: [0.35, 0.4, -0.4], scale: 1.35 });
  umbrella.add(rod(0.06, 0.06, 3, 5), '#8a5a3a', { at: [0, 0.2, 0], line: 1.4 });
  for (let i = 0; i < 7; i++) {
    if (i === 2) continue;
    umbrella.add(
      slab(shapeFrom(pairs([0, 0, 1.55, 0.72, 1.62, 0.2, 1.3, -0.1])), 0.05).rotateX(-0.9),
      i % 2 ? '#fff9ee' : '#ff632c',
      { at: [0, 1.4, 0], turn: [0, (i / 7) * TAU, 0], line: 1.6 },
    );
  }
  model.add(spar([-7.2, 0.2, 3.8], [-9.6, 4.4, 1.6], 0.09, 0.08, 5), '#a86a3c', { line: 1.6 });
  model.add(
    slab(shapeFrom(pairs([-0.26, 0, 0.26, 0, 0.32, 1.1, 0.1, 1.5, -0.05, 1.2, -0.3, 1.36])), 0.08),
    '#d9a066',
    {
      at: [-9.5, 4.2, 1.7],
      turn: [-0.35, 0.5, 0.45],
      line: 1.6,
    },
  );
};

const bell = () => {
  const model = createModel();
  model.add(
    lathe(pairs([0, -1, 0.9, -0.8, 1.25, 0, 1.1, 0.45, 0.35, 0.62, 0, 0.62]), 14),
    byHeight(above([0.5, 0], ['#8f341f', '#d14e32', '#a93a24'])),
    { line: 2.2 },
  );
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * TAU + 0.78;
    model.add(
      spar(
        [Math.cos(angle) * 0.8, 0.5, Math.sin(angle) * 0.8],
        [Math.cos(angle) * 0.34, 2.9, Math.sin(angle) * 0.34],
        0.07,
        0.06,
        5,
      ),
      '#4a3d60',
      { line: 1.4 },
    );
  }
  model.add(rod(0.5, 0.56, 0.16, 8), '#4a3d60', { at: [0, 2.95, 0], line: 1.6 });
  model.add(rod(0.16, 0.2, 0.36, 6), '#ffe08a', { at: [0, 3.2, 0], line: 1.6, lamp: true });
  const buoy = model.build();
  const clapper = createModel()
    .add(lathe(pairs([0.42, -0.72, 0.36, -0.6, 0.24, -0.2, 0.12, 0, 0, 0]), 11), '#ffb43f', {
      line: 1.8,
    })
    .add(ball(0.12, 6, 5), INK, { at: [0, -0.78, 0], line: 0 })
    .build();
  clapper.position.y = 2.75;
  const group = new THREE.Group();
  group.add(buoy, clapper);
  return { group, clapper };
};

const puff = (model, x, y, z, size) =>
  model.add(ball(1, 13, 8), byHeight(above([0.3, -0.3], ['#ffffff', '#dddceb', '#b9b6d2'])), {
    at: [x, y, z],
    scale: [size * 1.15, size * 0.78, size * 0.9],
    line: 3,
  });

const cloud = () => {
  const model = createModel();
  for (const [x, y, z, size] of [
    [-14.5, -0.6, 0, 4.4],
    [-9.4, 1.6, -0.8, 5.8],
    [-3, 3.6, 0, 7],
    [4.4, 2.8, -1, 6.6],
    [10.4, 1.2, 0.2, 5.4],
    [15.4, -0.8, 0, 3.9],
    [-6.4, -1.4, 2.6, 4.8],
    [1.2, -1.6, 3, 5.4],
    [8, -1.6, 2.4, 4.4],
  ])
    puff(model, x, y, z, size);
  const group = model.build();
  const body = group.children[1];
  body.material = materials.lit.clone();
  return { group, colour: body.material.color };
};

const bolt = flip => {
  const model = createModel();
  const shape = pairs([
    0.6, 0, 3, 0, 1.3, -7.6, 3.4, -7.2, 0.6, -15.2, 2.3, -14.9, -1.7, -26, 0, -16.8, -1.7, -17.2,
    0.3, -9.4, -1.6, -9.8,
  ]);
  model.add(slab(shapeFrom(shape.map(([x, y]) => [x * flip, y])), 0.4), '#ffe27f', {
    line: 3,
    lamp: true,
  });
  return model.build();
};

const rain = () => {
  const model = createModel();
  for (let i = 0; i < 46; i++) {
    const x = -13 + ((i * 7.7) % 26);
    const z = -4 + ((i * 3.1) % 9);
    model.add(new THREE.PlaneGeometry(0.09, 1.7), '#cfe3f5', {
      at: [x, 0, z],
      turn: [0, 0, -0.16],
      line: 0,
    });
  }
  return model.build();
};

export const buildStorm = () => {
  const model = createModel();
  const group = new THREE.Group();
  teeth(model);
  flotsam(model);
  group.add(model.build());
  const buoy = bell();
  buoy.group.position.set(5.6, 0, 9.4);
  const lamp = halo(4.5, [0, 3.2, 0], 0.7);
  buoy.group.add(lamp);
  group.add(buoy.group);

  const sky = new THREE.Group();
  const mass = cloud();
  const bolts = [bolt(1), bolt(-1)];
  const flashes = [halo(26, [-7, -12, 2], 0.5, '#fff0a8'), halo(26, [7, -12, 2], 0.5, '#fff0a8')];
  const drops = rain();
  const storm = new THREE.Color('#5a5478');
  const white = new THREE.Color('#ffffff');
  const pour = alive(drops, (spot, t) => {
    const fall = (t * 19 + spot[2] * 40) % 25;
    spot[0] -= 0.16 * fall;
    spot[1] -= 5 + fall;
  });
  sky.position.y = 34;
  bolts[0].position.set(-7.6, -4.4, 2.4);
  bolts[1].position.set(7.8, -4.2, 2);
  sky.add(mass.group, ...bolts, ...flashes, drops);
  group.add(sky);
  const show = (i, on) => {
    bolts[i].visible = on;
    shineWhen(flashes[i], on);
  };
  show(0, false);
  show(1, false);

  return {
    group,
    parts: { cloud: sky, bolt: show, bell: buoy.clapper },
    shore: 12,
    shape: () => 12.6,
    dock: { x: 0, z: 14 },
    height: 9.4,
    update(t, dt, live) {
      const calm = Math.min(1, Math.max(0, live?.calm || 0));
      const size = 1 - 0.52 * calm;
      mass.group.scale.set(
        size * (1 + 0.012 * Math.sin(t * 1.3)),
        size * (1 + 0.03 * Math.sin(t * 1.7)),
        size,
      );
      mass.group.position.x = 0.7 * Math.sin(t * 0.24);
      mass.colour.copy(storm).lerp(white, calm).multiply(materials.lit.color);
      drops.visible = calm < 0.35;
      pour(t);
      buoy.group.rotation.set(0.12 * Math.sin(t * 1.3), 0, 0.16 * Math.sin(t * 1.05 + 1));
      buoy.group.position.y = 0.12 * Math.sin(t * 1.2);
      buoy.clapper.rotation.set(-0.3 * Math.sin(t * 1.3 - 0.8), 0, -0.4 * Math.sin(t * 1.05 + 0.3));
      lamp.visible = isNight() && t % 2 < 1.1;
    },
  };
};

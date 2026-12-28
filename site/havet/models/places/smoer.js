import { THREE, ball, box, createModel, lathe, rod, slab } from '../kit.js';
import { above, byHeight } from '../shared/tones.js';
import { TAU, fingers, halo, land, pairs, shineWhen, waving, within } from './shapes.js';
import { crate, jetty, lantern, pennant } from './props.js';
import { BUTTER, LIGHT, SHADE, curl, stick, snowman, beach } from './smoer-things.js';

const reach = angle => 1 + 0.06 * Math.sin(angle * 3 + 0.4) + 0.03 * Math.sin(angle * 5);

const pat = (model, { at, radius, top, base, count, seed, spokes = 54, fall = 1.5 }) => {
  const shape = angle => 1 + 0.07 * Math.sin(angle * 2 + seed) + 0.04 * Math.sin(angle * 5 + seed);
  const place = { at: [at[0], 0, at[1]] };
  model.add(
    land(
      [
        [radius - 1.3, top - 0.7],
        [radius - 0.7, top - 1.4],
        [radius + 0.5, base],
      ],
      shape,
      24,
    ),
    SHADE,
    { ...place, line: 0 },
  );
  model.add(
    land(
      [
        [radius - 1.6, top],
        [radius - 0.45, top - 0.22],
        [radius, top - 0.75],
        [
          angle => radius + 0.12 * fingers(angle, count, seed),
          angle => top - 1 - fall * fingers(angle, count, seed),
        ],
        [radius - 0.5, angle => top - 0.9 - fall * fingers(angle, count, seed)],
      ],
      shape,
      spokes,
    ),
    (x, y, z, nx, ny) => (ny > 0.8 ? LIGHT : BUTTER),
    { ...place, line: 2.4 },
  );
  return angle => ({
    x: at[0] + Math.cos(angle) * (radius + 0.16) * shape(angle),
    y: top - 1 - fall * fingers(angle, count, seed),
    z: at[1] + Math.sin(angle) * (radius + 0.16) * shape(angle),
    long: fingers(angle, count, seed),
  });
};

const tips = edge => {
  const found = [];
  for (let angle = 0.3; angle < 2.9; angle += 0.03) {
    const spot = edge(angle);
    if (
      spot.long > 0.7 &&
      edge(angle - 0.03).long < spot.long &&
      edge(angle + 0.03).long <= spot.long
    )
      found.push(spot);
  }
  return found.slice(0, 4);
};

const mainland = model => {
  model.add(
    land(
      [
        [16.8, 1.15],
        [angle => 18 + 1.5 * fingers(angle, 8, 2), 0.9],
        [angle => 18.7 + 1.5 * fingers(angle, 8, 2), 0],
        [20.6, -1.3],
      ],
      reach,
      64,
    ),
    byHeight(above([0.9, 0], [LIGHT, BUTTER, SHADE])),
    { line: 2.4 },
  );
  const edge = pat(model, {
    at: [-1.4, -2.6],
    radius: 12.4,
    top: 3.3,
    base: 0.8,
    count: 7,
    seed: 1,
    spokes: 72,
    fall: 1.5,
  });
  pat(model, {
    at: [-7.2, -6.4],
    radius: 6.6,
    top: 5.9,
    base: 2.6,
    count: 6,
    seed: 3,
    spokes: 42,
    fall: 1.8,
  });
  pat(model, {
    at: [-8, -7],
    radius: 3.6,
    top: 7.9,
    base: 5,
    count: 5,
    seed: 5,
    spokes: 30,
    fall: 1.3,
  });
  return edge;
};

const pennants = model => {
  for (const [x, z, tone] of [
    [-1.6, 8.4, '#d14e32'],
    [0.6, 8.7, '#d14e32'],
    [2.8, 11.6, '#4a90c8'],
    [5, 11.2, '#4a90c8'],
  ]) {
    model.add(rod(0.06, 0.06, 2.4, 5), '#fff9ee', { at: [x, z > 10 ? 2.2 : 2.6, z], line: 1.2 });
    model.add(pennant(0.8, 0.6), tone, { at: [x, z > 10 ? 2.8 : 3.2, z], line: 1.4 });
  }
};

const JETTY = { x: 0.6, from: 18.4, to: 25, y: 1.2, width: 2.8 };

const dock = model => {
  jetty(model, JETTY);
  crate(model, { at: [1.3, 1.2, 20.2], turn: [0, 0.2, 0] }, '#f3dfae');
  model.add(box(0.75, 0.42, 0.42), BUTTER, { at: [1.2, 2.22, 20.2], turn: [0, 0.5, 0], line: 1.6 });
  model.add(box(0.75, 0.42, 0.42), LIGHT, {
    at: [-0.3, 1.41, 21.4],
    turn: [0, -0.4, 0],
    line: 1.6,
  });
  lantern(model, { at: [2.12, 2.12, 24.6] });
};

const dripping = edge => {
  const spots = tips(edge);
  const drops = createModel()
    .add(lathe(pairs([0, -0.4, 0.24, -0.28, 0.3, -0.02, 0.2, 0.4, 0, 0.9]), 9), LIGHT, {
      line: 1.8,
    })
    .instances(spots.length);
  return { spots, drops };
};

const flagpole = () => {
  const cloth = createModel();
  const shape = new THREE.BoxGeometry(2.4, 1.4, 0.05, 8, 1, 1).translate(1.2, 0, 0);
  cloth.add(shape, '#ff632c', { line: 2 });
  cloth.add(slab(new THREE.Shape().absarc(1.05, 0, 0.42, 0, TAU), 0.12, 0, 6), '#ffe27f', {
    line: 0,
  });
  const top = within(cloth, { at: [0, -1.05, 0] });
  top.add(rod(0.05, 0.05, 2.4, 5), '#8a5a3a', { at: [0, 0.6, 0], line: 1.4 });
  top.add(ball(0.13, 6, 5), '#ffb43f', { at: [0, 1.85, 0], line: 1.2 });
  const banner = cloth.build();
  const blow = waving(banner, 2.4, { reach: 0.12 });
  banner.position.set(2.75, 15.45, -3.2);
  return { banner, blow };
};

export const buildSmoer = () => {
  const model = createModel();
  const group = new THREE.Group();
  const edge = mainland(model);
  stick(model);
  snowman(model);
  beach(model);
  curl(model, { at: [-13.2, 0.8, 6.6], radius: 2.5, depth: 3, turn: 0.5 });
  curl(model, { at: [13.4, 0.8, 4], radius: 1.7, depth: 2.4, turn: -0.5 });
  curl(model, { at: [-9, 7.6, -7], radius: 1.5, depth: 2, turn: 0.2 });
  pennants(model);
  dock(model);
  group.add(model.build());

  const { spots, drops } = dripping(edge);
  group.add(drops.group);
  const { banner, blow } = flagpole();
  const shine = halo(7, [3.35, 15.2, -3.2], 0.5);
  group.add(banner, shine);
  return {
    group,
    parts: { flag: banner },
    shore: 20,
    shape: angle => (18.7 + 1.5 * fingers(angle, 8, 2)) * reach(angle),
    dock: { x: 0.6, z: 28 },
    jetty: JETTY,
    height: 16,
    update(t, dt, live) {
      const on = Boolean(live?.done);
      banner.visible = on;
      shineWhen(shine, on);
      if (on) blow(t);
      for (let i = 0; i < spots.length; i++) {
        const part = (t * 0.06 + i * 0.31) % 1;
        const slide = Math.max(0, part - 0.55) / 0.45;
        drops.set(
          i,
          spots[i].x,
          spots[i].y - 0.05 - (spots[i].y - 0.7) * slide * slide,
          spots[i].z,
          0,
          0,
          Math.min(1, part * 2.2),
        );
      }
    },
  };
};

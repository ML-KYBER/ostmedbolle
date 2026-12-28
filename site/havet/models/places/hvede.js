import { THREE, createModel, rod, slab } from '../kit.js';
import { alive, halo, land, pairs, shineWhen, within } from './shapes.js';
import { arch, jetty, lantern, pane, sack } from './props.js';
import { MILL, HILL, groundAt, mill, wings, yard, kite } from './hvede-farm.js';

const reach = angle => 1 + 0.07 * Math.sin(angle * 2 + 1.2) + 0.04 * Math.sin(angle * 5);

const pathHeight = z => {
  if (z < 19) return Math.max(1.98, groundAt(z) + 0.1);
  return z < 22.4 ? 2 : 1.05;
};

const path = () => {
  const position = [];
  const index = [];
  for (let i = 0; i <= 20; i++) {
    const z = 1 + i * 1.15;
    const x = 1.6 * Math.cos(z * 0.13) + 0.3 * Math.sin(z * 0.9);
    const half = 1.05 + 0.2 * Math.sin(z * 1.7);
    const y = pathHeight(z);
    position.push(x - half, y, z, x + half, y, z);
    if (i < 20) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  body.setIndex(index);
  body.computeVertexNormals();
  return body;
};

const ground = model => {
  model.add(
    land(pairs([25.4, 0.95, 27, 0.6, 28, 0, 28.8, -1.3]), reach, 40),
    (x, y) => (y > 0.6 ? '#f3dfae' : '#e6cd96'),
    { line: 2.4 },
  );
  model.add(
    land(
      [
        [20.5, 1.95],
        [22.2, 1.8],
        [23.2, angle => 1.15 + 0.1 * Math.sin(angle * 17)],
        [23.1, angle => 0.75 + 0.25 * Math.sin(angle * 17)],
      ],
      reach,
      42,
    ),
    (x, y) => (y > 1.3 ? '#8fcf9a' : '#5fa873'),
    { line: 2.2 },
  );
  model.add(land(HILL.slice(1), undefined, 36), (x, y) => (y > 3 ? '#e9b545' : '#dca53a'), {
    line: 0,
  });
  model.add(path(), '#f3dfae', { line: 0 });
};

const earsIn = (radius, from, to) => Math.round(((to - from) * radius) / 0.76);

const straw = (radius, from, to) => (x, y, z) => {
  if (y - groundAt(radius) > 0.95) return '#ffd667';
  const ear = ((Math.atan2(z, x) - from) * earsIn(radius, from, to)) / (to - from);
  return Math.floor(ear + 200) % 2 ? '#f0b93c' : '#e0a02e';
};

const row = (radius, from, to) => {
  const count = earsIn(radius, from, to);
  const position = [];
  const index = [];
  for (let i = 0; i <= count; i++) {
    const angle = from + ((to - from) * i) / count;
    const tip = i % 2;
    const edge = i === 0 || i === count ? 0.35 : 1;
    const low = groundAt(radius);
    for (const [out, up] of [
      [0.62, 0],
      [0.66 + 0.12 * tip, 0.95],
      [0.14 * Math.sin(i * 2.1), 1.5 + (tip ? 0.62 + 0.18 * Math.sin(i * 1.7) : 0)],
      [-0.55, 0],
    ])
      position.push(
        Math.cos(angle) * (radius + out * edge),
        low + up * edge - 0.05,
        Math.sin(angle) * (radius + out * edge),
      );
    if (i < count)
      for (let k = 0; k < 3; k++) {
        const a = i * 4 + k;
        const b = a + 4;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  body.setIndex(index);
  body.computeVertexNormals();
  return body;
};

const wheat = () => {
  const model = createModel();
  for (const [radius, spans] of [
    [9.6, [0.35, 1.36, 1.86, 2.62]],
    [12.4, [0.1, 1.42, 1.8, 2.42]],
    [15.2, [0, 1.46, 1.74, 3.1]],
    [17.8, [0.05, 1.47, 1.72, 3.1]],
  ])
    for (const [from, to] of pairs(spans))
      model.add(row(radius, from, to), straw(radius, from, to), { line: 1.8 });
  return model.build();
};

const JETTY = { x: 0.4, from: 26, to: 32.6, y: 1.25, width: 3 };

export const buildHvede = () => {
  const model = createModel();
  const group = new THREE.Group();
  ground(model);
  mill(model);
  yard(model);
  jetty(model, JETTY);
  for (const [x, y, z, turn, tilt] of [
    [1.2, 1.25, 28.2, 0.2, 0],
    [0, 1.25, 28.9, 0.9, 0.05],
    [-0.5, 1.25, 30.6, 0.4, 0],
  ])
    sack(model, { at: [x, y, z], turn: [0, turn, tilt], scale: 0.95 });
  lantern(model, { at: [2.02, 2.15, 32.2] });
  model.add(rod(0.1, 0.13, 1.5, 6), '#a86a3c', { at: [-19.5, 2.1, 9], line: 1.6 });
  group.add(model.build());

  const field = wheat();
  const sway = alive(field, (spot, t) => {
    const up = spot[1] - groundAt(Math.sqrt(spot[0] * spot[0] + spot[2] * spot[2]));
    if (up < 0.3) return;
    const push = up * (0.1 + 0.15 * Math.sin(t * 1.5 - spot[0] * 0.32 + spot[2] * 0.2));
    spot[0] += push;
    spot[1] -= push * push * 0.3;
  });
  group.add(field);
  const sails = wings();
  sails.position.set(MILL[0], MILL[1] + 11.1, MILL[2] + 3.7);
  group.add(sails);
  const flyer = kite();
  flyer.position.set(-19.5, 2.7, 9);
  group.add(flyer);

  const lights = createModel();
  const house = within(lights, { at: [-7.6, 3.5, 3.4], turn: [0, 0.35, 0] });
  pane(house, { at: [0.95, 1.25, 3.05], width: 1.25, height: 1, lamp: true });
  pane(house, { at: [0, 3, 3.05], width: 0.85, height: 0.8, lamp: true });
  for (const [y, z] of [
    [5.4, 2.5],
    [8, 2.2],
  ])
    lights.add(slab(arch(0.66, 1.06), 0.36), '#ffe08a', {
      at: [MILL[0], MILL[1] + y + 0.1, MILL[2] + z],
      line: 0,
      lamp: true,
    });
  const windows = lights.build();
  const shines = [
    halo(6, [-5.7, 5, 6.6], 0.6),
    halo(5, [MILL[0], MILL[1] + 6, MILL[2] + 3.4], 0.6),
  ];
  group.add(windows, ...shines);

  let turned = 0.45;
  return {
    group,
    parts: { sails, kite: flyer },
    shore: 28,
    shape: angle => 28 * reach(angle),
    dock: { x: 0.4, z: 35.6 },
    jetty: JETTY,
    height: 22,
    update(t, dt, live) {
      const on = Boolean(live?.done);
      turned -= (dt || 0) * (on ? 1.25 : 0.4);
      sails.rotation.z = turned;
      windows.visible = on;
      for (let i = 0; i < shines.length; i++) shineWhen(shines[i], on);
      sway(t);
      flyer.rotation.set(-0.12 + 0.07 * Math.sin(t * 0.9), 0, 0.42 + 0.12 * Math.sin(t * 0.45));
    },
  };
};

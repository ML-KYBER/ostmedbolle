import { INK, THREE, ball, box, createModel, rod, shapeFrom, slab } from '../kit.js';
import { halo, pairs, shineWhen, smoke, spar, within } from './shapes.js';
import { barrel, bollard, crate } from './props.js';
import { boathouse, noticeBoard, shutDoors } from './havn-houses.js';
import { purchases } from './havn-purchases.js';
import { shipWindows, steamer } from './havn-steamer.js';
import { skyline, townLights } from './skyline.js';

const DECK = 2;

const quay = (model, from, to, posts) => {
  const count = Math.round((to - from) / 1.48);
  const step = (to - from) / count;
  for (let i = 0; i < count; i++)
    model.add(box(step * 0.985, 0.3, 7.4), ['#d9a066', '#e0ab72', '#d19a5e'][(i * 2) % 3], {
      at: [from + step * (i + 0.5), DECK - 0.15, 0],
      line: 1.4,
    });
  model.add(box(to - from + 0.1, 0.52, 0.3), '#d9a066', {
    at: [(from + to) / 2, DECK - 0.58, 3.55],
    line: 2,
  });
  for (const x of posts)
    for (const z of [3.5, -3.3])
      model.add(box(0.62, 3.6, 0.55), '#a86a3c', { at: [x, 0, z - 0.05], line: z > 0 ? 2.2 : 0 });
};

const crane = model => {
  const legs = [
    [17.3, 18],
    [19, 18.3],
  ];
  for (const z of [-0.9, 0.9]) {
    for (const [low, high] of legs)
      model.add(spar([low, DECK, z], [high, 8.7, z * 0.75], 0.17, 0.14, 5), '#ff632c', { line: 2 });
    for (const [fromX, fromY, toX, toY] of [
      [17.5, 3.8, 18.75, 5.8],
      [17.7, 5.8, 18.55, 7.8],
      [17.5, 3.8, 18.85, 3.8],
      [17.75, 5.8, 18.65, 5.8],
    ])
      model.add(spar([fromX, fromY, z * 0.92], [toX, toY, z * 0.84], 0.08, 0.08, 4), '#ff632c', {
        line: 1.4,
      });
  }
  model.add(box(2.16, 1.3, 1.9), '#ffb43f', { at: [18.2, 9.2, 0], line: 2.4 });
  model.add(box(0.8, 0.6, 2), '#cfeafa', { at: [17.7, 9.35, 0], line: 1.6 });
  model.add(
    slab(shapeFrom(pairs([12.5, 10.28, 20.1, 9.84, 20.1, 10.24, 12.5, 10.62])), 0.45),
    '#ff632c',
    { line: 2.2 },
  );
  model.add(box(0.9, 0.9, 0.9), '#4a3d60', { at: [19.8, 9.7, 0], line: 1.8 });
  model.add(spar([12.7, 10.6, 0], [18.2, 11.6, 0], 0.03, 0.03, 4), INK, { line: 0 });
  model.add(spar([18.2, 9.9, 0], [18.2, 11.7, 0], 0.09, 0.07, 5), '#4a3d60', { line: 1.4 });
};

const cat = (model, at) => {
  const barrelTop = within(model, { at, turn: [0, 0.25, 0] });
  barrel(barrelTop, { scale: 1.45 });
  barrelTop.add(ball(0.46, 9, 7), '#ffb43f', {
    at: [0, 1.85, 0.05],
    scale: [1, 0.85, 0.9],
    line: 1.8,
  });
  for (const side of [-1, 1]) {
    barrelTop.add(rod(0.01, 0.17, 0.34, 4), '#ffb43f', {
      at: [side * 0.27, 2.24, 0.05],
      turn: [0, 0, -side * 0.25],
      line: 1.6,
    });
    barrelTop.add(ball(0.055, 5, 4), INK, { at: [side * 0.16, 1.92, 0.44], line: 0 });
    barrelTop.add(ball(0.12, 6, 4), '#fff9ee', { at: [side * 0.32, 1.7, 0.4], line: 1.4 });
  }
  barrelTop.add(ball(0.05, 4, 3), '#ff7f9a', { at: [0, 1.82, 0.47], line: 0 });
};

/** The crate that swings from the crane. */
const hangingLoad = () => {
  const load = createModel();
  const hanging = within(load, { at: [0, -3.4, 0] });
  load.add(spar([0, 0, 0], [0, -2.1, 0], 0.03, 0.03, 4), INK, { line: 0 });
  crate(hanging, { scale: 1.3 }, '#c98f55');
  for (const side of [-1, 1])
    load.add(spar([0, -2.1, 0], [side * 0.62, -2.4, 0], 0.03, 0.03, 4), INK, { line: 0 });
  const swing = load.build();
  swing.position.set(12.92, 10.2, 0);
  return swing;
};

export const buildHavn = () => {
  const model = createModel();
  const group = new THREE.Group();
  quay(model, -23.2, 8.4, [-21.3, -15.9, -10.5, -5.1, 0.3, 5.7, 8.05]);
  quay(model, 14.8, 23.2, [15.3, 18.9, 22.8]);
  skyline(model);
  steamer(model);
  shipWindows(model, false);
  noticeBoard(model);
  boathouse(model);
  crane(model);
  bollard(model, [8, 2, 2.9], 1.25);
  bollard(model, [-8.74, 2, 2.9], 1.25);
  bollard(model, [15.4, 2, 2.6], 1.25);
  cat(model, [-13.9, 2, 1.6]);
  crate(model, { at: [-20.6, 2, -0.6], turn: [0, 0.2, 0], scale: 1.3 });
  crate(model, { at: [-22, 2, -0.9], turn: [0, -0.1, 0], scale: 1.2 }, '#e3b078');
  crate(model, { at: [-21.3, 3.02, -0.7], turn: [0, 0.4, 0], scale: 1.05 });
  for (const x of [8.75, 14.45])
    for (const y of [0.5, 1.1])
      model.add(new THREE.TorusGeometry(0.36, 0.15, 5, 10).rotateY(Math.PI / 2), '#4a3d60', {
        at: [x, y, 1.5],
        line: 1.6,
      });
  group.add(model.build());

  const lights = createModel();
  shipWindows(lights, true);
  lights.add(rod(0.5, 0.5, 0.2, 16).rotateX(Math.PI / 2), '#ffe08a', {
    at: [2.6, 8.32, 2.8],
    line: 0,
    lamp: true,
  });
  townLights(lights);
  const awake = lights.build();
  const shines = [halo(5, [2.6, 8.3, 3.2], 0.65), halo(7, [-8.2, 5.6, -4.4], 0.5)];
  const steam = smoke({ at: [-8.05, 8.9, -6.4], size: 0.6, rise: 4.6, drift: 1.4 });
  const shop = purchases();
  const swing = hangingLoad();
  const doors = shutDoors();
  group.add(swing, awake, ...shines, steam.group, shop.group, doors);

  return {
    group,
    parts: { load: swing, deck: { y: DECK, from: -23.2, to: 8.4, z: 3.7 } },
    shore: 23.5,
    shape: angle =>
      Math.min(
        23.6 / Math.max(0.01, Math.abs(Math.cos(angle))),
        (Math.sin(angle) > 0 ? 4 : 9) / Math.max(0.01, Math.abs(Math.sin(angle))),
      ),
    dock: { x: 11.6, z: 5.6 },
    height: 21,
    update(t, dt, live) {
      const on = Boolean(live?.awake);
      awake.visible = steam.group.visible = on;
      doors.visible = !live?.open;
      for (let i = 0; i < shines.length; i++) shineWhen(shines[i], on);
      if (on) steam.update(t);
      shop.update(t, live?.built);
      swing.rotation.set(
        0.05 * Math.sin(t * 0.8),
        0.25 * Math.sin(t * 0.3),
        0.07 * Math.sin(t * 1.05),
      );
    },
  };
};

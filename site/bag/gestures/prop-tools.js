import * as THREE from '../../assets/three/three.module.min.js';
import {
  BERRY_COLOUR,
  HONEY_COLOUR,
  JAM_COLOUR,
  PEPPER_COLOUR,
  SALT_COLOUR,
} from '../bun/colours.js';
import { BRASS, CHINA, IRON, ORANGE, WOOD, along, dispose, onTop, solid } from './prop-parts.js';

const MILL = [112, 72, 46];
const GLASS = [232, 163, 23];
const CLOTH = [255, 249, 238];

const lathe = (stage, points, rgb, segments = 24) => {
  const geometry = new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    segments,
  );
  return solid(stage, geometry, rgb);
};

const mill = stage => {
  const group = new THREE.Group();
  const body = lathe(
    stage,
    [
      [0, 0],
      [0.11, 0],
      [0.115, 0.04],
      [0.08, 0.34],
      [0.0, 0.34],
    ],
    MILL,
  );
  const ring = lathe(
    stage,
    [
      [0, 0.33],
      [0.095, 0.33],
      [0.09, 0.4],
      [0, 0.4],
    ],
    BRASS,
  );
  const knob = solid(stage, new THREE.SphereGeometry(0.07, 14, 10), BRASS);
  knob.position.y = 0.46;
  group.add(body, ring, knob);
  return group;
};

const shaker = stage => {
  const group = new THREE.Group();
  const body = lathe(
    stage,
    [
      [0, 0],
      [0.11, 0],
      [0.115, 0.04],
      [0.1, 0.28],
      [0, 0.28],
    ],
    CHINA,
  );
  const band = lathe(
    stage,
    [
      [0, 0.1],
      [0.114, 0.1],
      [0.109, 0.16],
      [0, 0.16],
    ],
    ORANGE,
  );
  const cap = lathe(
    stage,
    [
      [0, 0.27],
      [0.102, 0.27],
      [0.07, 0.36],
      [0, 0.37],
    ],
    IRON,
  );
  group.add(body, band, cap);
  return group;
};

const jar = (stage, glass, lid) => {
  const group = new THREE.Group();
  const body = lathe(
    stage,
    [
      [0, 0],
      [0.15, 0],
      [0.16, 0.04],
      [0.16, 0.2],
      [0.12, 0.25],
      [0, 0.25],
    ],
    glass,
  );
  const top = lathe(
    stage,
    [
      [0, 0.24],
      [0.125, 0.24],
      [0.125, 0.3],
      [0, 0.3],
    ],
    lid,
  );
  group.add(body, top);
  return group;
};

const plate = stage => {
  const group = new THREE.Group();
  const disc = solid(stage, new THREE.CylinderGeometry(0.22, 0.22, 0.04, 28), CHINA);
  disc.position.y = 0.02;
  const rim = solid(stage, new THREE.TorusGeometry(0.14, 0.012, 6, 28), ORANGE, false);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.042;
  group.add(disc, rim);
  return group;
};

const dipper = stage => {
  const group = new THREE.Group();
  const stick = solid(stage, along(new THREE.CapsuleGeometry(0.016, 0.52, 4, 8)), WOOD);
  stick.position.x = 0.3;
  const head = lathe(
    stage,
    [
      [0, -0.08],
      [0.05, -0.06],
      [0.06, 0],
      [0.05, 0.06],
      [0, 0.08],
    ],
    HONEY_COLOUR,
    14,
  );
  head.rotation.z = Math.PI / 2;
  head.position.x = 0;
  group.add(stick, head);
  group.rotation.set(0, Math.PI / 5, 0.5);
  return group;
};

const spoon = stage => {
  const group = new THREE.Group();
  const stick = solid(stage, along(new THREE.CapsuleGeometry(0.02, 0.48, 4, 8)), IRON);
  stick.position.x = 0.28;
  const bowl = solid(stage, new THREE.SphereGeometry(0.075, 14, 10), IRON);
  bowl.scale.set(1.2, 0.5, 1);
  const jam = solid(stage, new THREE.SphereGeometry(0.06, 12, 8), JAM_COLOUR, false);
  jam.scale.set(1.1, 0.6, 0.9);
  jam.position.y = 0.03;
  const berry = solid(stage, new THREE.SphereGeometry(0.022, 8, 6), BERRY_COLOUR, false);
  berry.position.set(0.02, 0.06, 0.01);
  group.add(stick, bowl, jam, berry);
  group.rotation.set(0, Math.PI / 5, 0.5);
  return group;
};

export const createTools = stage => {
  const shelf = [
    plate(stage),
    mill(stage),
    shaker(stage),
    jar(stage, GLASS, WOOD),
    jar(stage, JAM_COLOUR, CLOTH),
  ];
  const hand = {
    peber: mill(stage),
    salt: shaker(stage),
    honning: dipper(stage),
    syltetoej: spoon(stage),
  };
  const stand = solid(stage, along(new THREE.CapsuleGeometry(0.014, 0.3, 4, 8)), WOOD);
  stand.rotation.z = Math.PI / 2 - 0.25;
  stand.position.set(0.04, 0.42, 0);
  shelf[3].add(stand);
  const all = [...shelf, ...Object.values(hand)];
  for (const item of all) onTop(stage, item);
  for (const item of Object.values(hand)) item.visible = false;
  return {
    shelf,
    hand,
    grains: { peber: PEPPER_COLOUR, salt: SALT_COLOUR },
    dispose: () => {
      for (const item of all) dispose(item);
    },
  };
};

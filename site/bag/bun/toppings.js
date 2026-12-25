import * as THREE from '../../assets/three/three.module.min.js';
import { seededRandom } from '../../assets/js/core/random.js';
import { BERRY_COLOUR, HONEY_COLOUR, JAM_COLOUR } from './colours.js';
import { createToppingHand } from './topping-hand.js';
import { GRAINS, berryShape, jamShape } from './topping-shapes.js';
import { LAYERS } from '../stage/toon-kit.js';

const REACH = 0.4;
const BERRIES = [
  [-0.1, 0.11, 0.1],
  [0.12, 0.1, -0.04],
  [0.02, 0.12, -0.14],
  [-0.16, 0.08, -0.08],
];

const scatterSpots = (count, seed) => {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => {
    const turn = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * REACH;
    return {
      x: Math.cos(turn) * out,
      z: Math.sin(turn) * out,
      spin: random() * 6,
      size: 0.7 + random() * 0.6,
    };
  });
};

const scatter = (kit, { shape, colour, squash }, count, seed) => {
  const geometry = shape();
  const mesh = new THREE.InstancedMesh(geometry, kit.toon(colour), count);
  const dummy = new THREE.Object3D();
  scatterSpots(count, seed).forEach((spot, i) => {
    dummy.position.set(spot.x, 0.012, spot.z);
    dummy.rotation.set(spot.spin, spot.spin * 2, spot.spin * 3);
    dummy.scale.set(spot.size, spot.size * squash, spot.size);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.frustumCulled = false;
  kit.track(geometry);
  return mesh;
};

const drizzle = kit => {
  const holder = new THREE.Group();
  const points = Array.from(
    { length: 8 },
    (_, i) => new THREE.Vector3(-0.42 + i * 0.12, 0.03, (i % 2 ? 1 : -1) * 0.3),
  );
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 70, 0.034, 6);
  const drop = new THREE.SphereGeometry(1, 10, 8);
  const material = kit.toon(HONEY_COLOUR);
  kit.track(tube, drop);
  holder.add(new THREE.Mesh(tube, material));
  for (const point of [points[0], points[7], points[3]]) {
    const blob = new THREE.Mesh(drop, material);
    blob.position.copy(point);
    blob.scale.set(0.06, 0.035, 0.06);
    holder.add(blob);
  }
  return holder;
};

const spoonful = kit => {
  const holder = new THREE.Group();
  const geometry = jamShape();
  const berry = berryShape();
  kit.track(geometry, berry);
  holder.add(kit.outline(new THREE.Mesh(geometry, kit.toon(JAM_COLOUR))));
  const fruit = kit.toon(BERRY_COLOUR);
  for (const [x, y, z] of BERRIES) {
    const mesh = new THREE.Mesh(berry, fruit);
    mesh.position.set(x, y, z);
    holder.add(mesh);
  }
  return holder;
};

const BUILDERS = {
  peber: kit => scatter(kit, GRAINS.peber, 34, 11),
  salt: kit => scatter(kit, GRAINS.salt, 22, 23),
  honning: drizzle,
  syltetoej: spoonful,
};

export const createToppings = kit => {
  const group = new THREE.Group();
  group.name = 'topping';
  const hand = createToppingHand(kit);
  group.add(hand.group);
  group.userData.hand = hand;
  const made = {};
  let shown = null;

  const swapTo = toppingId => {
    if (made[shown]) made[shown].visible = false;
    shown = toppingId;
    if (!BUILDERS[toppingId] || made[toppingId]) return;
    made[toppingId] = BUILDERS[toppingId](kit);
    group.add(kit.layer(made[toppingId], LAYERS.topping));
  };

  const show = (toppingId, amount, level, spread) => {
    if (toppingId !== shown) swapTo(toppingId);
    if (hand.id && hand.id !== toppingId) hand.clear();
    const item = made[toppingId];
    const isByHand = hand.id === toppingId;
    group.visible = (Boolean(item) || isByHand) && amount > 0.01;
    hand.group.visible = isByHand;
    if (item) item.visible = !isByHand;
    hand.rest.level = level;
    hand.rest.scale = spread;
    if (!item && !isByHand) return;
    group.position.y = level + (1 - amount) * 0.5;
    group.scale.setScalar(spread * (0.6 + 0.4 * amount));
  };

  return { group, show };
};

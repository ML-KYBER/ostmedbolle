import * as THREE from '../assets/three/three.module.min.js';
import {
  BERRY_COLOUR,
  HONEY_COLOUR,
  JAM_COLOUR,
  PEPPER_COLOUR,
  SALT_COLOUR,
} from './bun-colours.js';
import { scatterSpots } from './bun-layers.js';
import { createToppingHand } from './bun-topping-hand.js';
import { LAYERS } from './toon-kit.js';

const REACH = 0.4;

export const createToppings = kit => {
  const group = new THREE.Group();
  group.name = 'topping';
  const hand = createToppingHand(kit);
  group.add(hand.group);
  group.userData.hand = hand;
  const made = {};
  let shown = null;

  const scatter = (geometry, rgb, count, seed, squash) => {
    const mesh = new THREE.InstancedMesh(geometry, kit.toon(rgb), count);
    const dummy = new THREE.Object3D();
    scatterSpots(count, seed, REACH).forEach((spot, i) => {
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

  const honey = () => {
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

  const jam = () => {
    const holder = new THREE.Group();
    const geometry = new THREE.SphereGeometry(0.3, 20, 12);
    const spot = geometry.attributes.position;
    for (let i = 0; i < spot.count; i++) {
      const x = spot.getX(i),
        y = spot.getY(i),
        z = spot.getZ(i),
        lump = 1 + 0.16 * Math.sin(x * 11 + 1) * Math.sin(z * 9 + 2);
      spot.setXYZ(i, x * lump, Math.max(y, 0) * 0.42, z * lump);
    }
    geometry.computeVertexNormals();
    const berry = new THREE.SphereGeometry(0.055, 10, 8);
    kit.track(geometry, berry);
    holder.add(kit.outline(new THREE.Mesh(geometry, kit.toon(JAM_COLOUR))));
    const fruit = kit.toon(BERRY_COLOUR);
    [
      [-0.1, 0.11, 0.1],
      [0.12, 0.1, -0.04],
      [0.02, 0.12, -0.14],
      [-0.16, 0.08, -0.08],
    ].forEach(([x, y, z]) => {
      const mesh = new THREE.Mesh(berry, fruit);
      mesh.position.set(x, y, z);
      holder.add(mesh);
    });
    return holder;
  };

  const builders = {
    peber: () => scatter(new THREE.IcosahedronGeometry(0.024, 0), PEPPER_COLOUR, 34, 11, 0.7),
    salt: () => scatter(new THREE.BoxGeometry(0.044, 0.044, 0.044), SALT_COLOUR, 22, 23, 0.8),
    honning: honey,
    syltetoej: jam,
  };

  const show = (toppingId, amount, level, spread) => {
    if (toppingId !== shown) {
      if (made[shown]) made[shown].visible = false;
      shown = toppingId;
      if (builders[toppingId] && !made[toppingId]) {
        made[toppingId] = builders[toppingId]();
        group.add(kit.layer(made[toppingId], LAYERS.topping));
      }
    }
    if (hand.id && hand.id !== toppingId) hand.clear();
    const item = made[toppingId],
      own = hand.id === toppingId;
    group.visible = (Boolean(item) || own) && amount > 0.01;
    hand.group.visible = own;
    if (item) item.visible = !own;
    hand.rest.level = level;
    hand.rest.scale = spread;
    if (!item && !own) return;
    group.position.y = level + (1 - amount) * 0.5;
    group.scale.setScalar(spread * (0.6 + 0.4 * amount));
  };

  return { group, show };
};

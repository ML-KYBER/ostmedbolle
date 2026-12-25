import * as THREE from '../../assets/three/three.module.min.js';
import { TOPPINGS } from '../bake/options.js';
import { ORANGE } from '../stage/paints.js';
import { colour } from '../stage/toon-kit.js';
import { onTop } from './prop-parts.js';
import { createReadout } from './readout.js';

const SHELF = { z: 1.08, step: 0.52, lift: 0.1 };
const HIT_HEIGHT = 56;
const MIDDLE = (TOPPINGS.length - 1) / 2;

const xOf = index => (index - MIDDLE) * SHELF.step;

const createRing = stage => {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.19, 0.25, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: colour(ORANGE), depthTest: false }),
  );
  ring.visible = false;
  ring.name = 'tool-ring';
  return onTop(stage, ring);
};

const createTag = (space, ray, carrier, topping, index) => {
  const tag = createReadout(space, 'vare');
  const inFront = index % 2 ? 0.66 : 0.36;
  const spot = ray.spotOf(carrier, xOf(index), 0, SHELF.z + inFront);
  tag.show(topping.label, spot.x, spot.y);
  return tag;
};

export const createShelf = ({ stage, space, ray, items }) => {
  const { carrier } = stage;
  const ring = createRing(stage);
  carrier.add(ring);
  items.forEach((item, i) => {
    item.position.set(xOf(i), 0, SHELF.z);
    item.rotation.y = (i % 2 ? 0.2 : -0.15) * (i ? 1 : 0.3);
    carrier.add(item);
  });
  const tags = TOPPINGS.map((topping, i) => createTag(space, ray, carrier, topping, i));

  const screenX = index => ray.project(carrier, xOf(index), 0.15, SHELF.z).x;

  return {
    placeTags: () => tags.forEach(tag => tag.place()),
    spot: index => ray.spotOf(carrier, xOf(index), 0.2, SHELF.z),
    choose: index => {
      items.forEach((item, i) => {
        item.position.y = i === index ? SHELF.lift : 0;
      });
      ring.visible = index >= 0;
      if (index >= 0) ring.position.set(xOf(index), 0.02, SHELF.z);
      stage.wake();
    },
    itemAt: point => {
      const reach = Math.abs(screenX(1) - screenX(0)) / 2;
      let nearest = -1;
      let least = Infinity;
      items.forEach((_, i) => {
        const at = ray.project(carrier, xOf(i), 0.15, SHELF.z);
        const dx = Math.abs(at.x - point.x);
        const dy = Math.abs(at.y - point.y);
        if (dx > reach || dy >= HIT_HEIGHT || dx >= least) return;
        least = dx;
        nearest = i;
      });
      return nearest;
    },
    dispose: () => {
      for (const tag of tags) tag.dispose();
      ring.removeFromParent();
      ring.geometry.dispose();
      ring.material.dispose();
    },
  };
};

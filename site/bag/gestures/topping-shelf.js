import * as THREE from '../../assets/three/three.module.min.js';
import { TOPPINGS } from '../bake/options.js';
import { createReadout } from './readout.js';
import { createTools } from './prop-tools.js';
import { onTop } from './prop-parts.js';

export const SHELF = { z: 1.08, step: 0.52, lift: 0.1 };
const ORANGE = 0xff632c;

export const createShelf = (stage, space, ray, carrier) => {
  const tools = createTools(stage);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.19, 0.25, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: ORANGE, depthTest: false }),
  );
  ring.visible = false;
  ring.name = 'tool-ring';
  onTop(stage, ring);
  carrier.add(ring);
  const middle = (TOPPINGS.length - 1) / 2;
  const spot = i => ({ x: (i - middle) * SHELF.step, z: SHELF.z });
  tools.shelf.forEach((item, i) => {
    item.position.set(spot(i).x, 0, spot(i).z);
    item.rotation.y = (i % 2 ? 0.2 : -0.15) * (i ? 1 : 0.3);
    carrier.add(item);
  });
  for (const item of Object.values(tools.hand)) carrier.add(item);
  const tags = TOPPINGS.map((topping, i) => {
    const tag = createReadout(space, 'vare');
    const at = ray.project(carrier, spot(i).x, 0, spot(i).z + (i % 2 ? 0.66 : 0.36));
    const set = space.toSet(at.x, at.y);
    tag.show(topping.label, set.x, set.y);
    return tag;
  });
  let chosen = -1;

  const choose = index => {
    chosen = index;
    tools.shelf.forEach((item, i) => {
      item.position.y = i === index ? SHELF.lift : 0;
    });
    ring.visible = index >= 0;
    if (index >= 0) ring.position.set(spot(index).x, 0.02, spot(index).z);
    stage.wake();
  };

  return {
    tools,
    spot,
    choose,
    placeTags: () => tags.forEach(tag => tag.place()),
    get chosen() {
      return chosen;
    },
    hit: (point, bounds) => {
      const wide = Math.abs(
        ray.project(carrier, spot(1).x, 0.15, SHELF.z).x -
          ray.project(carrier, spot(0).x, 0.15, SHELF.z).x,
      );
      let best = -1,
        near = Infinity;
      tools.shelf.forEach((_, i) => {
        const at = ray.project(carrier, spot(i).x, 0.15, spot(i).z),
          dx = Math.abs(at.x - point.x),
          dy = Math.abs(at.y - point.y);
        if (dx <= wide / 2 && dy < bounds.y && dx < near) {
          near = dx;
          best = i;
        }
      });
      return best;
    },
    dispose: () => {
      for (const tag of tags) tag.dispose();
      ring.removeFromParent();
      ring.geometry.dispose();
      ring.material.dispose();
      tools.dispose();
    },
  };
};

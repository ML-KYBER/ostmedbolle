import { smoothstep } from '../../assets/js/core/easing.js';
import { SEA } from '../game/places.js';
import { frameOf } from '../quay/framing.js';
import { buildPaperSet, keyOf } from './paper-set.js';

const OPEN_SEA = 600;
const FLAT = 0.002;

/** The drawn quay as a paper set at sea, so the two can take over from each other in one picture. */
export const createHarbourSet = ({ ocean }) => {
  const { scene, places, water } = ocean;
  const { dock, model } = places.get('havn');
  let set = null;
  let wanted = '';
  let ready = null;

  const build = async (order, key) => {
    const made = await buildPaperSet(order);
    if (key !== wanted) {
      made.dispose();
      return ready;
    }
    set?.dispose();
    set = made;
    made.group.position.set(dock.x, 0, dock.z);
    made.group.rotation.y = dock.heading;
    made.group.visible = false;
    scene.add(made.group);
    return made;
  };

  return {
    get frame() {
      return set.frame;
    },
    get standing() {
      return set.group.visible;
    },
    prepare(night) {
      const order = { night, frame: frameOf({ width: innerWidth, height: innerHeight }) };
      const key = keyOf(order);
      if (key === wanted) return ready;
      wanted = key;
      ready = build(order, key).catch(error => {
        wanted = '';
        throw error;
      });
      return ready;
    },
    /** From the harbour of the sea (0) to the drawn one (1): the first folds down, the other up. */
    fold(share) {
      const left = 1 - smoothstep(0, 0.42, share);
      model.group.scale.y = Math.max(FLAT, left);
      model.group.visible = left > FLAT;
      set.group.visible = share > 0;
      set.rise(share);
      water.uniforms.uSea.value.w = share > 0 ? OPEN_SEA : SEA.south;
    },
  };
};

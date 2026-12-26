import { easeOut, smooth } from '../../assets/js/core/easing.js';
import { createKnife } from './prop-knife.js';

export const KNIFE_REST = { x: 0.5, y: 0.05, z: 1.12 };

const HOLD_HEIGHT = 0.1;
const GRAB_SECONDS = 0.09;
const RETURN_SECONDS = 0.3;

export const createButterKnife = ({ stage, motion, ray, frame }) => {
  const { group, dispose } = createKnife(stage);
  const { position } = group;
  let from = null;
  let grabbed = 1;
  let isHeld = false;
  let stopReturn = null;
  position.copy(KNIFE_REST);

  const hold = point => {
    const at = ray.onPlane(stage.carrier, frame.y + HOLD_HEIGHT, point.x, point.y);
    if (!at) return;
    if (grabbed >= 1) position.copy(at);
    else position.lerpVectors(from, at, easeOut(grabbed));
    stage.wake();
  };

  return {
    group,
    hold,
    grab: (point, pointerNow) => {
      stopReturn?.();
      from = position.clone();
      isHeld = true;
      grabbed = motion.still ? 1 : 0;
      hold(point);
      if (motion.still) return;
      motion.run(dt => {
        grabbed += dt / GRAB_SECONDS;
        if (isHeld && grabbed < 1) return hold(pointerNow());
        grabbed = 1;
        return false;
      });
    },
    putBack: () => {
      const { x, y, z } = position;
      isHeld = false;
      stopReturn = motion.tween(
        RETURN_SECONDS,
        part =>
          position.set(
            x + (KNIFE_REST.x - x) * part,
            y + (KNIFE_REST.y - y) * part,
            z + (KNIFE_REST.z - z) * part,
          ),
        { ease: smooth },
      );
    },
    dispose,
  };
};

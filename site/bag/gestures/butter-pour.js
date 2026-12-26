import { smooth } from '../../assets/js/core/easing.js';
import { linear } from './motion.js';
import { createPot } from './prop-pot.js';

const REST = { x: -0.98, z: 1.1 };
const OVER = { x: -0.1, y: 0.62, z: -0.28 };
const TILT = -1.05;
const LIFT_SECONDS = 0.38;
const STREAM_SECONDS = 0.7;
const RETURN_SECONDS = 0.36;

export const createPour = ({ stage, motion, ray, frame }) => {
  const { carrier } = stage;
  const { group, body, stream, radius, height, dispose } = createPot(stage);
  let isPouring = false;
  group.position.set(REST.x, 0, REST.z);

  const lift = done =>
    motion.tween(
      LIFT_SECONDS,
      part => {
        group.position.set(
          REST.x + (OVER.x - REST.x) * part,
          OVER.y * part,
          REST.z + (OVER.z - REST.z) * part,
        );
        body.rotation.z = TILT * part;
      },
      { ease: smooth, done },
    );

  const flow = done => {
    const top = OVER.y + height * 0.55;
    const low = frame.y + 0.02;
    stream.position.set(OVER.x - radius * 1.1, (top + low) / 2, OVER.z);
    stream.scale.set(1, top - low, 1);
    stream.visible = true;
    motion.tween(
      STREAM_SECONDS,
      part => {
        const width = Math.max(0.05, 1 - Math.max(0, part - 0.6) * 2.4);
        stream.scale.x = width;
        stream.scale.z = width;
      },
      { ease: linear, done },
    );
  };

  const putBack = done => {
    stream.visible = false;
    motion.tween(
      RETURN_SECONDS,
      part => {
        group.position.set(
          OVER.x + (REST.x - OVER.x) * part,
          OVER.y * (1 - part),
          OVER.z + (REST.z - OVER.z) * part,
        );
        body.rotation.z = TILT * (1 - part);
      },
      { ease: smooth, done },
    );
  };

  return {
    group,
    stream,
    get isPouring() {
      return isPouring;
    },
    onScreen: () => ray.project(carrier, group.position.x, 0.12, group.position.z),
    start: onPoured => {
      if (motion.still) return onPoured();
      isPouring = true;
      lift(() => {
        onPoured();
        flow(() => putBack(() => (isPouring = false)));
      });
    },
    dispose,
  };
};

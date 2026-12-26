import { easeOut } from '../../assets/js/core/easing.js';
import { createDoughBalls, GAP } from './dough-balls.js';

const SLIDE_SECONDS = 0.2;
const NOD_SECONDS = 0.5;

export const createDoughRow = (stage, motion, start) => {
  const { carrier } = stage;
  const balls = createDoughBalls(stage);
  const { count } = balls;
  let position = start;
  let stopSlide = null;
  carrier.add(balls.group);

  const place = next => {
    position = next;
    balls.layout(position);
  };

  const slide = (target, done) => {
    stopSlide?.();
    const from = position;
    stopSlide = motion.tween(SLIDE_SECONDS, part => place(from + (target - from) * part), {
      ease: easeOut,
      done,
    });
  };

  return {
    count,
    get position() {
      return position;
    },
    pixelsPerBall: () => GAP * 100 * stage.frame.scale,
    show: on => (balls.group.visible = on),
    place,
    slide,
    stop: () => stopSlide?.(),
    nod: () => {
      const from = position;
      motion.tween(NOD_SECONDS, part => place(from + 0.22 * Math.sin(Math.PI * part)));
    },
    nearest: x => {
      const distances = Array.from({ length: count }, (_, i) =>
        Math.abs(carrier.position.x * 100 + (i - position) * GAP * 100 - x),
      );
      return distances.indexOf(Math.min(...distances));
    },
    dispose: balls.dispose,
  };
};

import { easeOut } from '../../assets/js/core/easing.js';

const DIPPER_HEIGHT = 0.05;
const RUN_SECONDS = 0.9;
const WIDTH_FROM = 0.03;
const WIDTH_TO = 0.044;
const DRIP = 0.12;

export const createHoney = ({ ctx, stage, motion, face, tools, commit }) => {
  const { hand } = face;

  const draw = at => {
    tools.show('honning', at, DIPPER_HEIGHT);
    if (!at.isInside) return;
    commit('honning');
    const { x, z } = face.onTopping(at);
    if (!hand.pushHoney(x, z)) return;
    stage.wake();
    ctx.cue('honey-draw', Math.min(1, hand.count / 40));
  };

  const run = () => {
    tools.putAway('honning', 200);
    if (!hand.count) return;
    ctx.cue('honey-run', 1);
    if (motion.still) return;
    motion.tween(
      RUN_SECONDS,
      part => {
        hand.runHoney(WIDTH_FROM + (WIDTH_TO - WIDTH_FROM) * part, DRIP * part);
        stage.wake();
      },
      { ease: easeOut },
    );
  };

  return { press: draw, move: draw, release: run, cancel: run };
};

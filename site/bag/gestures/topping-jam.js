import * as THREE from '../../assets/three/three.module.min.js';
import { easeOut } from '../../assets/js/core/easing.js';
import { JAM_COLOUR } from '../bun/colours.js';
import { inQuad } from './motion.js';
import { dispose, onTop, solid } from './prop-parts.js';

const SPOON_HEIGHT = 0.18;
const DROP_SECONDS = 0.26;
const SPREAD_SECONDS = 0.24;

export const createJam = ({ ctx, stage, motion, face, tools, commit }) => {
  const drop = solid(stage, new THREE.SphereGeometry(1, 12, 8), JAM_COLOUR, false);
  drop.visible = false;
  stage.carrier.add(onTop(stage, drop));

  const show = at => tools.show('syltetoej', at, SPOON_HEIGHT);

  const spread = blob => {
    const { size } = blob.userData;
    motion.tween(
      SPREAD_SECONDS,
      part => {
        const wide = size * (1.5 - 0.5 * part);
        blob.scale.set(wide, size * (0.5 + 0.5 * part), wide);
      },
      { ease: easeOut },
    );
  };

  const land = ({ x, z }) => {
    drop.visible = false;
    const blob = face.hand.addDrop(x, z, 0.55);
    ctx.cue('jam-drop', 1);
    if (!motion.still) spread(blob);
    stage.wake();
  };

  return {
    press: at => {
      if (!at.isInside) return;
      commit('syltetoej');
      show(at);
      const spot = face.onTopping(at);
      if (motion.still) return land(spot);
      drop.visible = true;
      drop.scale.setScalar(0.07);
      motion.tween(
        DROP_SECONDS,
        part => drop.position.set(at.x, face.level + 0.7 * (1 - part) + 0.06, at.z),
        { ease: inQuad, done: () => land(spot) },
      );
    },
    move: show,
    release: () => tools.putAway('syltetoej', 400),
    dispose: () => dispose(drop),
  };
};

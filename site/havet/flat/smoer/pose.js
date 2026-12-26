import { clamp } from '../../../assets/js/core/numbers.js';
import { near } from '../draw.js';
import { slopeAt } from './hills.js';

const TILTS = { rolling: 22, flying: 5 };

export const createPose = stage => {
  const look = { turn: 0, squash: 0, tuck: 0, lean: 0, pose: 'staa', hurt: 0 };
  let spring = 0;

  const poseAt = ({ grounded, air }, hold) => {
    if (hold) return 'trak';
    if (!grounded && air > 0.22) return air > 0.55 ? 'jubel' : 'hop-op';
    return stage.time % 3.1 < 0.13 ? 'blink' : 'staa';
  };

  return {
    look,
    reset: () => Object.assign(look, { turn: 0, squash: 0, tuck: 0, lean: 0 }),
    bounce(force) {
      spring = force;
    },
    freeze() {
      look.pose = 'fryser';
      look.hurt = 0.6;
    },
    step(dt, ride, hold) {
      const { grounded } = ride;
      const tilt = grounded ? Math.atan(slopeAt(ride.x)) : Math.atan2(ride.vy, ride.vx) * 0.75;
      look.turn = near(look.turn, tilt, grounded ? TILTS.rolling : TILTS.flying, dt);
      spring += (-look.squash * 260 - spring * 15) * dt;
      look.squash = clamp(look.squash + spring * dt, -0.16, 0.24);
      look.tuck = near(look.tuck, hold ? 1 : 0, 14, dt);
      look.lean = near(look.lean, grounded ? 0 : 0.24, 6, dt);
      look.hurt = Math.max(0, look.hurt - dt);
      if (!look.hurt) look.pose = poseAt(ride, hold);
    },
  };
};

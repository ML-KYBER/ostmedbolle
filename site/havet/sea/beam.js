import { smooth } from '../../assets/js/core/easing.js';
import { ease } from './easing.js';
import { angleTo } from './motion.js';

const ROUND = 11;
const REST = 0.42;

export const createBeam = ({ ocean, still }) => {
  const place = ocean.places.get('fyr');
  const beam = place.parts.beam;
  const { uBeam, uBeamOn } = ocean.water.uniforms;
  let phase = 0;
  let aim = 0;
  return {
    update(dt, bearing, night) {
      if (!place.live.lit) {
        uBeamOn.value = 0;
        return;
      }
      phase = (phase + dt / ROUND) % 1;
      aim += angleTo(aim, bearing) * ease(dt, 0.8);
      const share = phase < REST ? 0 : (phase - REST) / (1 - REST);
      const round = still ? 0 : smooth(share) * Math.PI * 2;
      const turn = aim + round;
      if (beam) beam.rotation.y = turn + Math.PI / 2 - place.turn;
      uBeam.value.set(place.x, place.z, -Math.sin(turn), -Math.cos(turn));
      uBeamOn.value = night ? 0.6 : 0;
    },
  };
};

import { RANGES } from '../bake/options.js';
import { DIAL } from '../stage/set-plan.js';

const GRAB = 44;
const SWEEP = 120;
const TOO_CLOSE = 6;
const { min, max, step } = RANGES.temp;

export const heatShare = temp => (temp - min) / (max - min);

const degreesTo = (dx, dy) => (Math.atan2(dx, dy) * 180) / Math.PI;

const temperatureAt = share => min + Math.round((share * (max - min)) / step) * step;

export const createDial = space => {
  let angle = 0;

  return {
    isAt: point =>
      Math.hypot(point.x - DIAL.x, point.y - DIAL.y) <= Math.max(GRAB, space.units(38)),
    startFrom: temp => {
      angle = heatShare(temp) * SWEEP * 2 - SWEEP;
    },
    turnTo: point => {
      const dx = point.x - DIAL.x;
      const dy = DIAL.y - point.y;
      if (Math.hypot(dx, dy) < TOO_CLOSE) return null;
      const degrees = degreesTo(dx, dy);
      const nearestEnd = angle >= 0 ? SWEEP : -SWEEP;
      angle = Math.abs(degrees) > SWEEP ? nearestEnd : degrees;
      const share = (angle + SWEEP) / (SWEEP * 2);
      return { share, temp: temperatureAt(share) };
    },
  };
};

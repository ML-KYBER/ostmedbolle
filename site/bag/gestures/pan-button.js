import { clamp } from '../../assets/js/core/numbers.js';
import { createPulse } from './pulse.js';
import { grow, inside, widen } from './space.js';

const LEAST_VISIBLE = 8;
const LEAST_SIZE = 56;
const GRAB = 6;

const visiblePart = (zone, bounds) => {
  const x = Math.max(zone.x, bounds.left);
  const y = Math.max(zone.y, bounds.top);
  const width = Math.min(zone.x + zone.width, bounds.right) - x;
  const height = Math.min(zone.y + zone.height, bounds.bottom) - y;
  return width < LEAST_VISIBLE || height < LEAST_VISIBLE ? null : { x, y, width, height };
};

const keepInside = (zone, bounds) => ({
  ...zone,
  x: clamp(zone.x, bounds.left, bounds.right - zone.width),
  y: clamp(zone.y, bounds.top, bounds.bottom - zone.height),
});

export const createPanButton = (stage, space, motion) => {
  const pulse = createPulse(stage, space, motion);
  let hasBeenUsed = false;

  const zoneNow = () => {
    const zone = stage.screenOf('pan');
    const bounds = space.root.getBoundingClientRect();
    const visible = visiblePart(zone, bounds);
    return visible && keepInside(widen(visible, LEAST_SIZE), bounds);
  };

  const invite = isWanted => {
    const zone = zoneNow();
    if (!isWanted || !zone || hasBeenUsed) return pulse.hide();
    const { x, y, width, height } = zone;
    const centre = space.toSet(x + width / 2, y + height / 2);
    const size = clamp(space.units(Math.min(width, height)) * 0.42, 30, 54);
    pulse.show(centre.x, centre.y, size);
  };

  return {
    invite,
    refresh: () => {
      if (pulse.shown) invite(true);
    },
    isAt: point => {
      const zone = zoneNow();
      return zone !== null && inside(grow(zone, GRAB), point);
    },
    use: () => {
      hasBeenUsed = true;
      pulse.hide();
    },
    dispose: pulse.dispose,
  };
};

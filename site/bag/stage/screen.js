import { UNIT, ZONES } from './set-plan.js';

export const createScreen = ({ root, lens, bun, carrier }) => {
  const bunZone = () => {
    const { form } = bun.userData;
    const reach = form.radius * UNIT;
    const tall = form.height * UNIT;
    const slope = Math.sin(carrier.rotation.x);
    const rise = Math.cos(carrier.rotation.x);
    return {
      x: carrier.position.x * UNIT - reach,
      y: -carrier.position.y * UNIT - tall * rise - reach * slope,
      width: reach * 2,
      height: tall * rise + reach * slope * 2,
    };
  };

  return name => {
    const bounds = root.getBoundingClientRect();
    const { frame, scale } = lens;
    const zone = name === 'bun' ? bunZone() : ZONES[name];
    return {
      x: bounds.left + (zone.x - frame.x) * scale,
      y: bounds.top + (zone.y - frame.y) * scale,
      width: zone.width * scale,
      height: zone.height * scale,
    };
  };
};

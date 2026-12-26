import { clamp } from '../../core/numbers.js';

export const FIELD_OF_VIEW = 42;
export const CAMERA_DISTANCE = 6;
export const TAN_HALF_VIEW = Math.tan((FIELD_OF_VIEW / 2) * (Math.PI / 180));

export const visibleSpan = aspect => CAMERA_DISTANCE * TAN_HALF_VIEW * Math.min(aspect, 1.8);

export const smooth = value => {
  const share = clamp(value, 0, 1);
  return share * share * (3 - 2 * share);
};

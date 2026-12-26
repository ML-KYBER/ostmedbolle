import { clamp } from '../../assets/js/core/numbers.js';

export const unit = value => (Number.isFinite(value) ? clamp(value, 0, 1) : 0);

export const lerp = (from, to, amount) => from + (to - from) * unit(amount);

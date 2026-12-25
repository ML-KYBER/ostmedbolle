import { CHEESES, RANGES, thicknessText } from '../bake/options.js';
import { chips, slider, together } from './controls.js';

export const id = 'ost';
export const title = 'Ost';
export const view = 'board';
export const made = 'cheesed';

export const controls = ctx => {
  ctx.hint('Vælg osten, og skær en skive, der passer til den.');
  return together(
    ctx,
    chips(ctx, { field: 'cheese', label: title, options: CHEESES }),
    slider(ctx, {
      field: 'thickness',
      label: 'Skivens tykkelse',
      range: RANGES.thickness,
      format: thicknessText,
    }),
  );
};

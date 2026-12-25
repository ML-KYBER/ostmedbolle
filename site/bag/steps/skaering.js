import { CUTS } from '../bake/options.js';
import { chips, together } from './controls.js';

export const id = 'skaering';
export const title = 'Skæring';
export const view = 'board';
export const made = 'cut';

export const controls = ctx => {
  ctx.hint('Skær bollen over, lad den være hel, eller rist den på panden.');
  return together(ctx, chips(ctx, { field: 'cut', label: title, options: CUTS }), bake =>
    ctx.stage?.set.pan(bake.cut === 2 ? 1 : 0),
  );
};

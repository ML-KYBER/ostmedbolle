import { BUTTERS } from '../bake/options.js';
import { chips, together } from './controls.js';

export const id = 'smoer';
export const title = 'Smør';
export const view = 'board';
export const made = 'buttered';

export const controls = ctx => {
  ctx.hint('Smør lægger sig forskelligt på en bolle. Se, hvordan det ser ud.');
  return together(ctx, chips(ctx, { field: 'butter', label: title, options: BUTTERS }), bake =>
    ctx.stage?.set.pan(bake.butter === 3 ? 1 : 0),
  );
};

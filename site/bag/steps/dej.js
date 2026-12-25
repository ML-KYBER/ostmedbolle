import { DOUGHS } from '../bake/options.js';
import { chips, together } from './controls.js';

export const id = 'dej';
export const title = 'Dej';
export const view = 'dough';
export const made = 'dough';

export const controls = ctx => {
  ctx.hint('Vælg den dej, du vil bage af. Hver dej hæver og bruner på sin egen måde.');
  return together(ctx, chips(ctx, { field: 'dough', label: title, options: DOUGHS }));
};

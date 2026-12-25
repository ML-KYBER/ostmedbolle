import { TOPPINGS } from '../bake/options.js';
import { chips, together } from './controls.js';

export const id = 'topping';
export const title = 'Topping';
export const view = 'board';
export const made = 'topped';

export const controls = ctx => {
  ctx.hint('Til sidst lidt ovenpå, eller ingenting.');
  return together(ctx, chips(ctx, { field: 'topping', label: title, options: TOPPINGS }));
};

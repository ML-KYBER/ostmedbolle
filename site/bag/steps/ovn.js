import { RANGES } from '../bake-options.js';
import { slider, together } from './controls.js';

export const id = 'ovn';
export const title = 'Ovn';
export const view = 'oven';
export const made = 'baked';

const HEAT_FROM = RANGES.temp.min;
const HEAT_SPAN = RANGES.temp.max - RANGES.temp.min;

export const controls = ctx => {
  ctx.hint('Kig gennem ruden, mens du skruer op og ned for varme og tid.');
  ctx.done();
  return together(
    ctx,
    slider(ctx, {
      field: 'temp',
      label: 'Varme',
      range: RANGES.temp,
      format: value => `${value} °C`,
    }),
    slider(ctx, {
      field: 'minutes',
      label: 'Tid',
      range: RANGES.minutes,
      format: value => `${value} min.`,
    }),
    bake => ctx.stage?.set.heat((bake.temp - HEAT_FROM) / HEAT_SPAN),
  );
};

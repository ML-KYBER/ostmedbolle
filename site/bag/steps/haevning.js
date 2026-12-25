import { RANGES, proofText } from '../bake/options.js';
import { slider, together } from './controls.js';

export const id = 'haevning';
export const title = 'Hævning';
export const view = 'dough';
export const made = 'proofed';

export const controls = ctx => {
  ctx.hint('Dejen hæver, mens morgenen kommer. Giv den så lang tid, som du tror, den skal have.');
  ctx.done();
  return together(
    ctx,
    slider(ctx, { field: 'proof', label: 'Hævetid', range: RANGES.proof, format: proofText }),
  );
};

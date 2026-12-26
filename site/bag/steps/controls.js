import { make } from '../../assets/js/core/elements.js';

export const chips = (ctx, { field, label, options }) => {
  const row = make('div', 'chips');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', label);
  const buttons = options.map((option, index) => {
    const chip = make('button', 'chip', option.label);
    chip.type = 'button';
    chip.dataset.field = field;
    chip.dataset.value = String(index);
    chip.addEventListener('click', () => {
      ctx.cue('chip', index / Math.max(1, options.length - 1));
      ctx.set({ [field]: index });
      ctx.done();
    });
    row.append(chip);
    return chip;
  });
  ctx.panel.append(row);
  return bake => {
    buttons.forEach((chip, index) =>
      chip.setAttribute('aria-pressed', String(ctx.picked.has(field) && bake[field] === index)),
    );
  };
};

export const slider = (ctx, { field, label, range, format }) => {
  const wrap = make('div', 'regler');
  const id = `regler-${field}`;
  const name = make('label', null, label);
  name.htmlFor = id;
  const output = make('output');
  output.htmlFor = id;
  output.dataset.output = field;
  const input = make('input');
  input.type = 'range';
  input.id = id;
  input.min = range.min;
  input.max = range.max;
  input.step = range.step;
  input.dataset.field = field;
  input.addEventListener('input', () => {
    ctx.cue('slide', (Number(input.value) - range.min) / (range.max - range.min));
    ctx.set({ [field]: Number(input.value) });
  });
  output.setAttribute('aria-hidden', 'true');
  wrap.append(name, input, output);
  ctx.panel.append(wrap);
  return bake => {
    if (input.value !== String(bake[field])) input.value = String(bake[field]);
    output.textContent = format(bake[field]);
    input.setAttribute('aria-valuetext', format(bake[field]));
  };
};

export const together = (ctx, ...syncs) => {
  const run = bake => syncs.forEach(sync => sync(bake));
  run(ctx.bake);
  return run;
};

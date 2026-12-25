export const watchControls = (ctx, fields, onChange) => {
  const read = () => fields.map(field => ctx.bake[field]);
  let last = read();

  const check = () => {
    const before = last;
    last = read();
    const changed = fields.filter((_, i) => last[i] !== before[i]);
    if (changed.length) onChange(ctx.bake, changed);
  };
  ctx.panel.addEventListener('click', check);
  ctx.panel.addEventListener('input', check);

  return {
    remember: () => {
      last = read();
    },
    off: () => {
      ctx.panel.removeEventListener('click', check);
      ctx.panel.removeEventListener('input', check);
    },
  };
};

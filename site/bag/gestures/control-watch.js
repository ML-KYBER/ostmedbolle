export const watchControls = (ctx, fields, onChange) => {
  let last = fields.map(field => ctx.bake[field]);
  const run = () => {
    const now = fields.map(field => ctx.bake[field]);
    if (now.every((value, i) => value === last[i])) return;
    last = now;
    onChange(ctx.bake);
  };
  ctx.panel.addEventListener('click', run);
  ctx.panel.addEventListener('input', run);
  return {
    remember: () => {
      last = fields.map(field => ctx.bake[field]);
    },
    off: () => {
      ctx.panel.removeEventListener('click', run);
      ctx.panel.removeEventListener('input', run);
    },
  };
};

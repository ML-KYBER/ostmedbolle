import { h } from '../core/dom.js';
import { changed, clearError } from './review-state.js';

export function labelled(ctx, key, label, control, { wrap = control, after = [] } = {}) {
  control.id = `f-${key}`;
  const message = h('p.besked', { id: `f-${key}-fejl`, role: 'alert', hidden: true });
  control.setAttribute('aria-describedby', message.id);
  ctx.fields.set(key, { control, message });
  return h('div.felt', h('label', { for: control.id }, label), wrap, ...after, message);
}

export function textInput(ctx, key, store, attributes = {}) {
  const control = h('input', {
    type: 'text',
    autocomplete: 'off',
    value: store[key] ?? '',
    ...attributes,
  });
  control.addEventListener('input', () => {
    store[key] = control.value;
    clearError(ctx, key);
    changed(ctx);
  });
  return control;
}

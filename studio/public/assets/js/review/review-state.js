import { h } from '../core/dom.js';
import { navigate } from '../core/shell.js';
import { validateStep } from './review-rules.js';
import { saveDraft } from './drafts.js';

const SAVE_DELAY = 800;

let recheck = null;

export function changed(ctx) {
  for (const run of ctx.repaint) run();
  clearTimeout(ctx.timer);
  ctx.timer = setTimeout(() => keep(ctx), SAVE_DELAY);
}

export function keep(ctx, step = ctx.step) {
  clearTimeout(ctx.timer);
  ctx.timer = 0;
  if (ctx.done || ctx.draft.sted === null) return;
  ctx.draft.trin = step;
  saveDraft(ctx.draft).then(() => ctx.alive && ctx.paintStatus?.());
}

function go(ctx, step) {
  keep(ctx, step);
  navigate(`#ny/${ctx.draft.id}/${step}`);
}

export function leave(ctx) {
  keep(ctx);
  navigate('#hjem');
}

export function firstProblem(draft, upTo) {
  for (let step = 1; step <= upTo; step += 1) {
    const errors = validateStep(draft, step);
    if (errors.length) return { step, errors };
  }
  return null;
}

export function showErrors(ctx, errors) {
  for (const { field, message } of errors) {
    const entry = ctx.fields.get(field);
    if (!entry) continue;
    entry.message.textContent = message;
    entry.message.hidden = false;
    entry.control.setAttribute('aria-invalid', 'true');
  }
  ctx.fields.get(errors[0]?.field)?.control.focus();
}

export function clearError(ctx, key) {
  const entry = ctx.fields.get(key);
  if (!entry) return;
  entry.message.hidden = true;
  entry.control.removeAttribute('aria-invalid');
}

export function fail(ctx, problem) {
  if (problem.step === ctx.step) {
    showErrors(ctx, problem.errors);
    return;
  }
  recheck = ctx.draft.id;
  go(ctx, problem.step);
}

export function takeRecheck(id) {
  if (recheck !== id) return false;
  recheck = null;
  return true;
}

export function next(ctx) {
  ctx.normalise?.();
  const problem = firstProblem(ctx.draft, ctx.step);
  if (problem) fail(ctx, problem);
  else go(ctx, ctx.step + 1);
}

export function gate(ctx, button, upTo = ctx.step) {
  const paint = () => {
    const open = firstProblem(ctx.draft, upTo) !== null;
    button.classList.toggle('ufaerdig', open);
    button.setAttribute('aria-disabled', String(open));
  };
  ctx.repaint.push(paint);
  paint();
  return button;
}

export function nextButton(ctx) {
  return gate(ctx, h('button.btn.fuld', { type: 'button', onclick: () => next(ctx) }, 'Videre'));
}

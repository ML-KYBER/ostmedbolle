import { h, icon, clear } from './dom.js';
import { get } from './api-client.js';
import { state, subscribe } from './state.js';
import { navigate } from './shell.js';
import { clock } from './format.js';
import { validateStep } from './score-rule.js';
import { draftStatus, emptyDraft, loadDraft, newDraftId, saveDraft } from './drafts.js';
import { placeStep } from './review-place.js';
import { gradesStep } from './review-grades.js';
import { detailsStep } from './review-details.js';
import { publishStep } from './review-publish.js';

const STEPS = [
  ['ny-sted', 'Sted'],
  ['ny-karakterer', 'Karakterer'],
  ['ny-detaljer', 'Detaljer'],
  ['ny-udgiv', 'Udgiv'],
];
const SAVE_DELAY = 800;

let recheck = null;

export function changed(ctx) {
  clearTimeout(ctx.timer);
  ctx.timer = setTimeout(() => keep(ctx), SAVE_DELAY);
}

function keep(ctx, step = ctx.step) {
  clearTimeout(ctx.timer);
  ctx.timer = 0;
  if (ctx.done || ctx.draft.sted === null) return;
  ctx.draft.trin = step;
  saveDraft(ctx.draft).then(() => ctx.alive && ctx.paintStatus?.());
}

export function go(ctx, step) {
  keep(ctx, step);
  navigate(`#ny/${ctx.draft.id}/${step}`);
}

function leave(ctx) {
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

export function next(ctx) {
  ctx.normalise?.();
  const problem = firstProblem(ctx.draft, ctx.step);
  if (problem) fail(ctx, problem);
  else go(ctx, ctx.step + 1);
}

export function nextButton(ctx) {
  return h('button.btn.fuld', { type: 'button', onclick: () => next(ctx) }, 'Videre');
}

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

function header(ctx) {
  const back = ctx.step === 1 ? '#hjem' : `#ny/${ctx.draft.id}/${ctx.step - 1}`;
  return h(
    'header.top',
    h('a.rund', { href: back, 'aria-label': 'Tilbage' }, icon('tilbage')),
    h('h2', 'Ny anmeldelse'),
    h('button.link', { type: 'button', onclick: () => leave(ctx) }, 'Gem og luk'),
  );
}

function trail(ctx) {
  return h(
    'ol.trin',
    { 'aria-label': 'Trin' },
    STEPS.map(([, name], index) => {
      const position = index + 1;
      const kind = position === ctx.step ? '.nu' : position < ctx.step ? '.klar' : '';
      return h(
        `li${kind}`,
        position === ctx.step ? { 'aria-current': 'step' } : {},
        h('i', position < ctx.step ? icon('tjek') : null),
        name,
      );
    }),
  );
}

function statusLine(ctx) {
  const line = h('p.gemt', { role: 'status' });
  ctx.paintStatus = () => {
    const saved = draftStatus(ctx.draft.id);
    const text = saved
      ? `Krypteret kladde, gemt ${clock(saved)}`
      : state.locked
        ? 'Kladden gemmes først, når telefonen er låst op.'
        : 'Kladden gemmes automatisk.';
    clear(line).append(icon('laas', 's'), text);
  };
  ctx.paintStatus();
  ctx.stops.push(subscribe(() => ctx.paintStatus()));
  return line;
}

async function placeFor(id) {
  try {
    return (await get('sted', { id })).sted;
  } catch (error) {
    return null;
  }
}

async function begin(params) {
  const known = params.id === undefined ? null : await loadDraft(params.id);
  const draft = known ?? emptyDraft(params.id ?? newDraftId());
  const place = !known && params.query?.sted ? await placeFor(params.query.sted) : null;
  if (place) draft.sted = { id: place.id, navn: place.navn, by: place.by };
  if (params.id !== undefined) return { draft, step: params.step, place };
  const step = place ? 2 : 1;
  history.replaceState(null, '', `#ny/${draft.id}/${step}`);
  return { draft, step, place };
}

export async function mount(root, params) {
  const { draft, step, place } = await begin(params);
  const ctx = {
    root,
    draft,
    step,
    place,
    alive: true,
    done: false,
    busy: false,
    timer: 0,
    fields: new Map(),
    stops: [],
    enter: null,
    normalise: null,
    paintStatus: null,
    onPlace: null,
  };
  ctx.enter = () => next(ctx);
  root.dataset.skaerm = STEPS[step - 1][0];
  root.classList.add('flow');
  const builders = [placeStep, gradesStep, detailsStep, publishStep];
  root.append(header(ctx), trail(ctx), statusLine(ctx), ...builders[step - 1](ctx));
  root.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || !(event.target instanceof HTMLInputElement))
      return;
    event.preventDefault();
    ctx.enter();
  });
  if (recheck === draft.id) {
    recheck = null;
    const errors = validateStep(draft, step);
    if (errors.length) showErrors(ctx, errors);
  }
  return () => {
    ctx.alive = false;
    if (ctx.timer) keep(ctx);
    for (const stop of ctx.stops) stop();
  };
}

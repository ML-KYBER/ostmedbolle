import { h, icon, clear } from '../core/dom.js';
import { get } from '../core/api-client.js';
import { state, subscribe } from '../core/state.js';
import { navigate } from '../core/shell.js';
import { clock } from '../core/format.js';
import { placeCard } from '../places/place-card.js';
import { bmoScore, kitScore, normaliseLink, parseDecimal, validateStep } from './score-rule.js';
import { draftFull, draftStatus, emptyDraft, loadDraft, newDraftId, saveDraft } from './drafts.js';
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
  for (const run of ctx.repaint) run();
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
    const text = draftFull(ctx.draft.id)
      ? 'Du har 100 kladder. Slet en, før du starter en ny.'
      : saved
        ? `Krypteret kladde, gemt ${clock(saved)}`
        : state.locked
          ? 'Kladden gemmes først, når telefonen er låst op.'
          : 'Kladden gemmes automatisk.';
    line.classList.toggle(
      'stille',
      !saved && state.locked && ctx.step === 3 && !draftFull(ctx.draft.id),
    );
    clear(line).append(icon('laas', 's'), text);
  };
  ctx.paintStatus();
  ctx.stops.push(subscribe(() => ctx.paintStatus()));
  return line;
}

export function basePlace(draft) {
  const ny = draft.sted?.ny;
  return {
    navn: draft.sted?.navn ?? ny?.navn ?? '',
    by: draft.sted?.by ?? ny?.by ?? '',
    bun: ny?.bun ?? 1,
    lukket: 0,
    besog: [],
  };
}

export function previewPlace(ctx) {
  const { draft } = ctx;
  const place = ctx.place ?? basePlace(draft);
  const { karakterer, detaljer } = draft;
  const price = text => {
    const value = parseDecimal(text);
    return Number.isFinite(value) ? value : null;
  };
  const base = ['bolle', 'smor', 'ost'].every(key => typeof karakterer[key] === 'number');
  const all = base && ['kaffe', 'sodt'].every(key => typeof karakterer[key] === 'number');
  const visit = {
    dato: detaljer.dato,
    ...Object.fromEntries(
      Object.entries(karakterer).filter(([, value]) => typeof value === 'number'),
    ),
    bmo: base ? bmoScore(karakterer) : null,
    kit: all ? kitScore(karakterer) : null,
    ostetype: detaljer.ostetype.trim() || null,
    pris: price(detaljer.pris),
    prisKit: price(detaljer.prisKit),
    link: normaliseLink(detaljer.link)?.link ?? null,
  };
  const earlier = (place.besog ?? []).filter(item => !item.skjult);
  return {
    ...place,
    navn: place.navn || (draft.sted?.ny ? 'Nyt sted' : 'Vælg et sted'),
    besog: [visit, ...earlier].sort((a, b) => b.dato.localeCompare(a.dato)),
  };
}

export async function loadPlace(ctx) {
  const id = ctx.draft.sted?.id;
  if (!id) return;
  let loaded;
  try {
    loaded = (await get('sted', { id })).sted;
  } catch (error) {
    return;
  }
  if (!ctx.alive || ctx.draft.sted?.id !== id) return;
  ctx.place = loaded;
  ctx.onPlace?.();
}

export function previewAside(ctx, live = true) {
  const holder = h('div');
  const paint = () => holder.replaceChildren(placeCard(previewPlace(ctx)));
  ctx.onPlace = paint;
  if (live) ctx.repaint.push(paint);
  paint();
  loadPlace(ctx);
  return h('aside.live', h('h2', 'Sådan ser det ud på kortet'), holder);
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
    repaint: [],
    enter: null,
    normalise: null,
    paintStatus: null,
    onPlace: null,
  };
  ctx.enter = () => next(ctx);
  if (place) keep(ctx);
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

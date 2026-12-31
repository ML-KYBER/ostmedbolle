import { h, icon, clear } from '../core/dom.js';
import { get } from '../core/api-client.js';
import { state, subscribe } from '../core/state.js';
import { clock } from '../core/format.js';
import { confirmSheet, navigate, notify } from '../core/shell.js';
import { canUnlock } from '../keys/lock-reasons.js';
import { lockedCard } from '../keys/locked-card.js';
import { stepUp } from '../keys/step-up.js';
import { validateStep } from './review-rules.js';
import {
  deleteDraft,
  draftFull,
  draftStatus,
  draftsSaved,
  emptyDraft,
  isLockedAway,
  loadDraft,
  newDraftId,
} from './drafts.js';
import { keep, leave, next, showErrors, takeRecheck } from './review-state.js';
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

function header(ctx) {
  const back = ctx.step === 1 ? '#hjem' : `#ny/${ctx.draft.id}/${ctx.step - 1}`;
  return h(
    'header.top',
    h('a.rund', { href: back, 'aria-label': 'Tilbage' }, icon('tilbage')),
    h('h2', 'Ny anmeldelse'),
    h('button.link', { type: 'button', onclick: () => leave(ctx) }, 'Gem og luk'),
  );
}

function trailClass(position, step) {
  if (position === step) return '.nu';
  return position < step ? '.klar' : '';
}

function trail(ctx) {
  return h(
    'ol.trin',
    { 'aria-label': 'Trin' },
    STEPS.map(([, name], index) => {
      const position = index + 1;
      const kind = trailClass(position, ctx.step);
      return h(
        `li${kind}`,
        position === ctx.step ? { 'aria-current': 'step' } : {},
        h('i', position < ctx.step ? icon('tjek') : null),
        name,
      );
    }),
  );
}

function statusText(id, saved) {
  if (draftFull(id)) return 'Du har 100 kladder. Åbn en gammel fra Hjem, og slet den.';
  if (saved) return `Krypteret kladde, gemt ${clock(saved)}`;
  if (state.locked) return 'Kladden gemmes først, når telefonen er låst op.';
  return 'Kladden gemmes automatisk.';
}

async function askToDelete(ctx) {
  const sure = await confirmSheet({
    title: 'Slet kladden?',
    text: 'En kladde kommer ikke i papirkurven og kan ikke hentes igen. Det kræver Face ID.',
    label: 'Slet',
    run: async () => {
      await deleteDraft(ctx.draft.id);
      ctx.done = true;
      clearTimeout(ctx.timer);
      ctx.timer = 0;
    },
  });
  if (!sure) return;
  notify('Kladden er slettet');
  if (ctx.alive) navigate('#hjem');
}

function statusLine(ctx) {
  const line = h('p.gemt', { role: 'status' });
  const open = h('button.link', { type: 'button', onclick: () => stepUp('laas-op') }, 'Lås op');
  const remove = h(
    'button.link',
    {
      type: 'button',
      'aria-label': 'Slet kladden',
      'aria-haspopup': 'dialog',
      onclick: () => askToDelete(ctx),
    },
    'Slet',
  );
  ctx.paintStatus = () => {
    const saved = draftStatus(ctx.draft.id);
    clear(line).append(icon('laas', 's'), statusText(ctx.draft.id, saved));
    open.hidden = !state.locked || !canUnlock();
    remove.hidden = !saved;
  };
  ctx.paintStatus();
  ctx.stops.push(
    subscribe(() => {
      ctx.paintStatus();
      draftsSaved().then(() => ctx.alive && ctx.paintStatus());
    }),
  );
  return h('div.kladde', line, open, remove);
}

async function placeFor(id) {
  try {
    return (await get('sted', { id })).sted;
  } catch {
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

/** A saved draft on a locked device: opens itself again as soon as the device is unlocked. */
function mountLocked(root) {
  root.classList.add('flow');
  root.append(
    h(
      'div.stak',
      h(
        'header.top',
        h('a.rund', { href: '#hjem', 'aria-label': 'Tilbage' }, icon('tilbage')),
        h('h2', 'Ny anmeldelse'),
      ),
      lockedCard('Kladden er låst'),
    ),
  );
  return subscribe(() => {
    if (!state.locked) navigate(location.hash);
  });
}

export async function mount(root, params) {
  if (params.id !== undefined && (await isLockedAway(params.id))) return mountLocked(root);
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
  if (takeRecheck(draft.id)) {
    const errors = validateStep(draft, step);
    if (errors.length) showErrors(ctx, errors);
  }
  return () => {
    ctx.alive = false;
    if (ctx.timer) keep(ctx);
    for (const stop of ctx.stops) stop();
  };
}

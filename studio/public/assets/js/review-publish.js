import { h, icon } from './dom.js';
import { ApiError, post } from './api-client.js';
import { notify, setActionBar } from './shell.js';
import { sealNote } from './e2e-keys.js';
import { publishNow } from './publish.js';
import { placeCard } from './place-card.js';
import { placeBody, visitBody } from './score-rule.js';
import { forgetDraft, saveDraft } from './drafts.js';
import { loadPlace, previewPlace } from './review-grades.js';
import { fail, firstProblem } from './review-flow.js';

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colours = ['--orange', '--cheese', '--jam', '--ok'];
  const layer = h('div.konfetti', { 'aria-hidden': 'true' });
  for (let index = 0; index < 28; index += 1) {
    const piece = h('i');
    piece.style.setProperty('--x', `${Math.random() * 100}%`);
    piece.style.setProperty('--c', `var(${colours[index % colours.length]})`);
    layer.append(piece);
    piece.animate(
      [
        { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
        {
          transform: `translate(${(Math.random() - 0.5) * 30}vw, 105vh) rotate(${Math.random() * 720}deg)`,
          opacity: 0.2,
        },
      ],
      { duration: 1200 + Math.random() * 900, easing: 'ease-in', fill: 'forwards' },
    );
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 2300);
}

function failureText(error) {
  if (error?.code === 'laast') return error.message;
  if (error instanceof ApiError && error.code === 'net')
    return 'Der er ingen forbindelse. Prøv igen.';
  if (error instanceof ApiError && error.status === 429) return 'Prøv igen om lidt.';
  if (error instanceof ApiError && error.code === 'trin') {
    return 'Face ID blev ikke bekræftet. Det du har skrevet er gemt. Prøv igen.';
  }
  return 'Det lykkedes ikke. Tjek felterne og prøv igen.';
}

function finished(ctx, { live, created, visit }) {
  setActionBar(null);
  const title = live ? 'Udgivet. Nu er den på kortet.' : 'Gemt. Venter på udgivelse.';
  if (ctx.alive) {
    ctx.root.replaceChildren(
      h(
        'div.kort.faerdig',
        h('div.kort-hoved', h('h2', title)),
        h(
          'p.sub',
          live
            ? 'Anmeldelsen er signeret og står i logbogen.'
            : 'Du kan udgive fra Hjem, når du er klar.',
        ),
        h(
          'div.stak',
          visit ? h('a.btn.ost', { href: `#instagram/${visit.id}` }, 'Lav Instagram-kort') : null,
          h('a.btn.papir', { href: '#ny' }, 'Ny anmeldelse'),
          h('a.btn.papir', { href: '#hjem' }, 'Til Hjem'),
        ),
      ),
    );
  }
  notify(title);
  if (live && created) confetti();
}

async function publish(ctx, button, message) {
  if (ctx.busy) return;
  const problem = firstProblem(ctx.draft, 3);
  if (problem) {
    fail(ctx, problem);
    return;
  }
  ctx.busy = true;
  button.disabled = true;
  message.hidden = true;
  const { draft } = ctx;
  try {
    if (!draft.sted.id) {
      const { sted } = await post('sted-gem', { sted: placeBody(draft.sted.ny) });
      draft.sted = { id: sted.id, navn: sted.navn, by: sted.by };
      draft.oprettet = true;
      saveDraft(draft);
    }
    const body = visitBody(draft, draft.id);
    const note = draft.detaljer.note.trim();
    if (note) body.note = await sealNote(draft.id, note);
    let visit = null;
    try {
      visit = (await post('besoeg-gem', { sted: draft.sted.id, besoeg: body })).besoeg;
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'optaget') throw error;
    }
    ctx.done = true;
    clearTimeout(ctx.timer);
    forgetDraft(draft.id);
    let live = true;
    try {
      await publishNow();
    } catch (error) {
      live = false;
    }
    finished(ctx, { live, created: draft.oprettet === true, visit });
  } catch (error) {
    message.textContent = failureText(error);
    message.hidden = false;
    button.disabled = false;
  } finally {
    ctx.busy = false;
  }
}

export function publishStep(ctx) {
  const holder = h('div');
  const paint = () => holder.replaceChildren(placeCard(previewPlace(ctx)));
  ctx.onPlace = paint;
  paint();
  loadPlace(ctx);
  const message = h('p.besked', { role: 'alert', hidden: true });
  const button = h(
    'button.btn.fuld',
    { type: 'button', onclick: () => publish(ctx, button, message) },
    icon('face'),
    'Udgiv med Face ID',
  );
  ctx.enter = () => publish(ctx, button, message);
  setActionBar([message, button, h('p.sub', 'Signeres to gange og skrives i logbogen.')]);
  return [h('div.ny-to', h('div', h('h3.sp', 'Sådan ser det ud på kortet'), holder))];
}

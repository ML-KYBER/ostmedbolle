import { h, icon } from '../core/dom.js';
import { ApiError, post } from '../core/api-client.js';
import { notify, setActionBar } from '../core/shell.js';
import { LockedError, sealNote } from '../keys/e2e-keys.js';
import { publishNow } from '../publish/publish.js';
import { placeBody, visitBody } from './score-rule.js';
import { forgetDraft, saveDraft } from './drafts.js';
import { fail, firstProblem, gate } from './review-state.js';
import { previewAside } from './review-preview.js';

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
    return 'Face ID blev ikke bekræftet. Det, du har skrevet, er gemt. Prøv igen.';
  }
  return 'Det lykkedes ikke. Tjek felterne og prøv igen.';
}

function finished(ctx, { live, created, visit, placeId, why }) {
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
            : (why ?? 'Du kan udgive fra Hjem, når du er klar.'),
        ),
        h(
          'div.stak',
          visit
            ? h(
                'a.btn.ost',
                { href: `#instagram/${visit.id}?sted=${placeId}` },
                'Lav Instagram-kort',
              )
            : null,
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
    let why = null;
    try {
      await publishNow();
    } catch (error) {
      live = false;
      if (error instanceof LockedError) why = error.message;
    }
    finished(ctx, {
      live,
      created: draft.oprettet === true,
      visit,
      placeId: draft.sted.id,
      why,
    });
  } catch (error) {
    message.textContent = failureText(error);
    message.hidden = false;
    button.disabled = false;
  } finally {
    ctx.busy = false;
  }
}

export function publishStep(ctx) {
  const aside = previewAside(ctx);
  const message = h('p.besked', { role: 'alert', hidden: true });
  const button = h(
    'button.btn.fuld',
    { type: 'button', onclick: () => publish(ctx, button, message) },
    icon('face'),
    'Udgiv med Face ID',
  );
  gate(ctx, button, 3);
  ctx.enter = () => publish(ctx, button, message);
  setActionBar([message, h('p.sub', 'Signeres to gange og skrives i logbogen.'), button]);
  return [
    h(
      'div.ny-to',
      h(
        'div',
        h('h3.sp', 'Klar til at udgive?'),
        h(
          'p.sub',
          'Tjek kortet. Når du trykker, gemmer vi anmeldelsen, og du signerer udgivelsen med Face ID.',
        ),
      ),
      aside,
    ),
  ];
}

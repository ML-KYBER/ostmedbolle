import { h, icon, clear } from '../core/dom.js';
import { get } from '../core/api-client.js';
import { state } from '../core/state.js';
import { setActionBar } from '../core/shell.js';
import { namesByCount } from '../core/format.js';
import { normaliseLink, today, tomorrow, validateStep } from './score-rule.js';
import { changed, clearError, nextButton, showErrors } from './review-state.js';
import { labelled, textInput } from './review-fields.js';
import { previewAside } from './review-preview.js';

let cheeses = null;

async function loadCheeses() {
  if (cheeses) return cheeses;
  const count = new Map();
  try {
    const { indhold } = await get('eksport', { format: 'json' });
    for (const place of JSON.parse(indhold).steder) {
      for (const visit of place.besog) {
        if (visit.ostetype) count.set(visit.ostetype, (count.get(visit.ostetype) ?? 0) + 1);
      }
    }
  } catch {
    count.clear();
  }
  cheeses = namesByCount(count);
  return cheeses;
}

function dateField(ctx, details) {
  const date = textInput(ctx, 'dato', details, {
    type: 'date',
    min: '2015-01-01',
    max: tomorrow(),
  });
  const chip = h(
    'button.chip',
    {
      type: 'button',
      'aria-pressed': details.dato === today(),
      onclick: () => {
        date.value = today();
        date.dispatchEvent(new Event('input'));
        ctx.onPlace?.();
      },
    },
    'I dag',
  );
  date.addEventListener('input', () =>
    chip.setAttribute('aria-pressed', String(date.value === today())),
  );
  return { date, chip };
}

function cheeseSuggestions(ctx) {
  const suggestions = h('datalist', { id: 'ostetyper' });
  loadCheeses().then(names => {
    if (ctx.alive)
      suggestions.append(...names.slice(0, 40).map(name => h('option', { value: name })));
  });
  return suggestions;
}

function priceField(ctx, key, label, example) {
  const control = textInput(ctx, key, ctx.draft.detaljer, {
    inputmode: 'decimal',
    placeholder: example,
  });
  return labelled(ctx, key, label, control, { wrap: h('span.enhed', control, h('i', 'kr.')) });
}

function linkField(ctx, details) {
  const hint = h('small.fint', { role: 'status' });
  const link = textInput(ctx, 'link', details, {
    inputmode: 'url',
    placeholder: 'instagram.com/p/...',
    autocapitalize: 'off',
    spellcheck: 'false',
  });
  const paintHint = () => {
    const found = normaliseLink(details.link);
    clear(hint);
    if (found)
      hint.append(
        h('span.ok.mini', icon('tjek')),
        found.kind === 'reel' ? 'Ligner en reel' : 'Ligner et opslag',
      );
  };
  link.addEventListener('input', paintHint);
  link.addEventListener('change', () => {
    showErrors(
      ctx,
      validateStep(ctx.draft, 3).filter(item => item.field === 'link'),
    );
  });
  paintHint();
  return { link, hint };
}

function noteField(ctx, details) {
  if (state.locked) {
    return h(
      'div.felt.hemmelig',
      h('span', icon('laas', 's'), 'Privat note'),
      h(
        'div.laast',
        'Lås telefonen op for at skrive en privat note. Kladden gemmes først, når telefonen er låst op.',
      ),
    );
  }
  const area = h('textarea', { rows: 2, maxlength: 1500, value: details.note });
  area.addEventListener('input', () => {
    details.note = area.value;
    clearError(ctx, 'note');
    changed(ctx);
  });
  const note = labelled(ctx, 'note', [icon('laas', 's'), 'Privat note'], area, {
    after: [h('small', 'Kun holdet kan læse den. Den bliver aldrig udgivet.')],
  });
  note.classList.add('hemmelig');
  return note;
}

export function detailsStep(ctx) {
  const details = ctx.draft.detaljer;
  const { date, chip } = dateField(ctx, details);
  const suggestions = cheeseSuggestions(ctx);
  const cheese = textInput(ctx, 'ostetype', details, {
    list: 'ostetyper',
    maxlength: 60,
    placeholder: 'Vesterhavsost',
  });
  const { link, hint } = linkField(ctx, details);
  const note = noteField(ctx, details);
  setActionBar(nextButton(ctx));
  const fields = h(
    'div.felter',
    labelled(ctx, 'dato', 'Dato', date, { wrap: h('div.med', date, chip) }),
    labelled(ctx, 'ostetype', 'Ostetype', cheese, { after: [suggestions] }),
    h(
      'div.to-felter',
      priceField(ctx, 'pris', 'Bolle med ost', '35'),
      priceField(ctx, 'prisKit', 'Med kaffe og sødt', '108'),
    ),
    labelled(ctx, 'link', 'Link til Instagram', link, { after: [hint] }),
    note,
  );
  fields.addEventListener('change', () => ctx.onPlace?.());
  return [
    h('div.ny-to', h('div', h('h3.sp', 'Lidt mere om besøget'), fields), previewAside(ctx, false)),
  ];
}

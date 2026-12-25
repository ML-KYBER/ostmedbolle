import { h, icon, clear } from '../core/dom.js';
import { get } from '../core/api-client.js';
import { state } from '../core/state.js';
import { setActionBar } from '../core/shell.js';
import { normaliseLink, today, tomorrow, validateStep } from './score-rule.js';
import {
  changed,
  clearError,
  labelled,
  nextButton,
  previewAside,
  showErrors,
  textInput,
} from './review-flow.js';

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
  } catch (error) {
    count.clear();
  }
  cheeses = [...count]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'da'))
    .map(([name]) => name);
  return cheeses;
}

export function detailsStep(ctx) {
  const details = ctx.draft.detaljer;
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
  const suggestions = h('datalist', { id: 'ostetyper' });
  loadCheeses().then(names => {
    if (ctx.alive)
      suggestions.append(...names.slice(0, 40).map(name => h('option', { value: name })));
  });
  const cheese = textInput(ctx, 'ostetype', details, {
    list: 'ostetyper',
    maxlength: 60,
    placeholder: 'Vesterhavsost',
  });
  const price = (key, label, example) => {
    const control = textInput(ctx, key, details, { inputmode: 'decimal', placeholder: example });
    return labelled(ctx, key, label, control, { wrap: h('span.enhed', control, h('i', 'kr.')) });
  };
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
  let note;
  if (state.locked) {
    note = h(
      'div.felt.hemmelig',
      h('span', icon('laas', 's'), 'Privat note'),
      h(
        'div.laast',
        'Lås telefonen op for at skrive en privat note. Kladden gemmes først, når telefonen er låst op.',
      ),
    );
  } else {
    const area = h('textarea', { rows: 2, maxlength: 1500, value: details.note });
    area.addEventListener('input', () => {
      details.note = area.value;
      clearError(ctx, 'note');
      changed(ctx);
    });
    note = labelled(ctx, 'note', [icon('laas', 's'), 'Privat note'], area, {
      after: [h('small', 'Kun holdet kan læse den. Den bliver aldrig udgivet.')],
    });
    note.classList.add('hemmelig');
  }
  setActionBar(nextButton(ctx));
  const fields = h(
    'div.felter',
    labelled(ctx, 'dato', 'Dato', date, { wrap: h('div.med', date, chip) }),
    labelled(ctx, 'ostetype', 'Ostetype', cheese, { after: [suggestions] }),
    h(
      'div.to-felter',
      price('pris', 'Bolle med ost', '35'),
      price('prisKit', 'Med kaffe og sødt', '108'),
    ),
    labelled(ctx, 'link', 'Link til Instagram', link, { after: [hint] }),
    note,
  );
  fields.addEventListener('change', () => ctx.onPlace?.());
  return [
    h('div.ny-to', h('div', h('h3.sp', 'Lidt mere om besøget'), fields), previewAside(ctx, false)),
  ];
}

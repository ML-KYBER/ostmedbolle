import { createButton, createElement, hasMap } from '../core/helpers.js';

const twoDigits = number => String(number).padStart(2, '0');

const choiceRow = (label, options, current, onPick) => {
  const row = createElement('div', 'rute-valg');
  const name = createElement('span', 'rute-navn', label);
  const chips = createElement('div', 'rute-chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', label);
  for (const [value, text] of options) {
    const chip = createButton('chip', text);
    chip.setAttribute('aria-pressed', String(value === current));
    chip.addEventListener('click', () => onPick(value));
    chips.append(chip);
  }
  row.append(name, chips);
  return row;
};

const departureRows = (settings, handlers) => {
  const row = createElement('div', 'rute-valg rute-hvornaar');
  const label = createElement('label', 'rute-navn', 'Klokken');
  const input = createElement('input', 'rute-klokke');
  Object.assign(input, { type: 'time', step: 900, id: 'rute-klokke' });
  label.htmlFor = 'rute-klokke';
  const { minutes, days } = settings.when;
  input.value = `${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`;
  input.addEventListener('change', () => {
    const [hour, minute] = input.value.split(':').map(Number);
    if (Number.isFinite(hour))
      handlers.set({ when: { ...settings.when, minutes: hour * 60 + minute } });
  });
  row.append(label, input);
  const dayRow = choiceRow(
    'Dag',
    [
      [0, 'I dag'],
      [1, 'I morgen'],
    ],
    days,
    value => handlers.set({ when: { ...settings.when, days: value } }),
  );
  return [row, dayRow];
};

export const settingsBlock = (model, handlers) => {
  const { settings } = model;
  const block = createElement('div', 'rute-indstil');
  block.append(
    choiceRow(
      'Start',
      [
        ['forste', 'Første bolle'],
        ['mig', 'Din placering'],
      ],
      settings.start,
      value => handlers.set({ start: value }),
    ),
    choiceRow(
      'Slut',
      [
        ['sidste', 'Sidste bolle'],
        ['station', 'Nærmeste station'],
        ['start', 'Tilbage til start'],
      ],
      settings.end,
      value => handlers.set({ end: value }),
    ),
    choiceRow(
      'Tid ved hver bolle',
      model.stayChoices.map(minutes => [minutes, `${minutes} min`]),
      settings.stay,
      value => handlers.set({ stay: value }),
    ),
    choiceRow(
      'Afgang',
      [
        ['nu', 'Nu'],
        ['senere', 'Vælg tid'],
      ],
      settings.when ? 'senere' : 'nu',
      value => handlers.set({ when: value === 'nu' ? null : model.defaultWhen }),
    ),
  );
  if (settings.when) block.append(...departureRows(settings, handlers));
  return block;
};

const filterRow = (form, handlers) => {
  const toggle = (text, key) => {
    const chip = createButton('chip', text);
    chip.setAttribute('aria-pressed', String(form[key]));
    chip.addEventListener('click', () => handlers.form({ [key]: !form[key] }));
    return chip;
  };
  const row = createElement('div', 'rute-valg');
  const chips = createElement('div', 'rute-chips');
  chips.append(toggle('Kun åbne steder', 'openOnly'), toggle('Score 5+', 'topOnly'));
  row.append(createElement('span', 'rute-navn', 'Filtre'), chips);
  return row;
};

export const suggestionForm = (model, handlers) => {
  const { form } = model;
  const block = createElement('section', 'rute-forslag');
  block.setAttribute('aria-labelledby', 'rute-forslag-titel');
  const title = createElement('h3', null, 'Lav en rute for mig');
  title.id = 'rute-forslag-titel';
  const find = createButton('ig rute-find', model.searching ? 'Finder en rute…' : 'Find en rute');
  find.disabled = model.searching;
  find.addEventListener('click', handlers.suggest);
  block.append(
    title,
    choiceRow(
      'Start',
      [
        ['mig', 'Din placering'],
        ['midte', hasMap() ? 'Kortets midte' : 'Midt i København'],
      ],
      form.from,
      value => handlers.form({ from: value }),
    ),
    choiceRow(
      'Længde',
      [
        [2, '2 boller'],
        [4, '4 boller'],
      ],
      form.size,
      value => handlers.form({ size: value }),
    ),
    filterRow(form, handlers),
    find,
  );
  return block;
};

import { createElement } from './dom.js';
import { createFlag } from './flag.js';
import { formatKr, formatKurs } from './format.js';
import { createPlaceLink, createTally } from './medals-view.js';
import { rankedPlaces } from './standings.js';

const facts = rows => {
  const list = createElement('dl', 'kort-tal');
  for (const [label, value] of rows) {
    const group = createElement('div');
    group.append(createElement('dt', null, label));
    const term = createElement('dd');
    if (typeof value === 'string') term.textContent = value;
    else term.append(value);
    group.append(term);
    list.append(group);
  }
  return list;
};

export function createCard(dialog) {
  let opener = null,
    keyboard = false;
  dialog.tabIndex = -1;
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Tab') keyboard = true;
  });
  dialog.addEventListener('close', () => {
    if (keyboard) opener?.focus();
  });

  return function open(row, verdict, source, fromKeyboard) {
    opener = source;
    keyboard = fromKeyboard;
    const close = createElement('button', 'kort-luk', 'Luk');
    close.type = 'button';
    close.addEventListener('click', () => dialog.close());
    const best = rankedPlaces(row.places).slice(0, 3);
    const title = createElement('h3', null, row.label);
    title.id = 'bydelskort-h';
    const places = createElement('ul', 'kort-steder');
    for (const place of best) {
      const item = createElement('li');
      item.append(createPlaceLink(place, `score ${formatKurs(place.score)}`));
      places.append(item);
    }
    const head = createElement('div', 'kort-hoved');
    head.append(createFlag(row.name, `Flag for ${row.label}`), title);
    dialog.replaceChildren(
      close,
      head,
      createElement('p', 'kort-dom', verdict.text),
      facts([
        ['Steder', String(row.count)],
        ['Besøg', String(row.visits)],
        ['Snitscore', row.score == null ? 'Ingen' : formatKurs(row.score)],
        ['Median pris', row.price == null ? 'Ingen' : formatKr(row.price)],
        ['Medaljer', createTally(row)],
      ]),
      createElement(
        'h4',
        null,
        best.length === 1 ? 'Stedet med højest score' : 'De højest scorede steder',
      ),
      places,
    );
    if (!keyboard) document.activeElement?.blur();
    if (!dialog.open) dialog.showModal();
    (keyboard ? close : dialog).focus();
  };
}

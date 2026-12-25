import { scoreApi } from './leaderboard.js';
import { createNameTools } from './name-tools.js';

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

export function createTopNames(game, changed) {
  const section = make('section', 'top-navne');
  section.setAttribute('aria-labelledby', 'top-navne-h');
  const heading = make('h3', '', 'Dine navne');
  heading.id = 'top-navne-h';
  const own = make('ul', 'top-mine');
  const status = make('p', 'top-fund top-status');
  status.setAttribute('role', 'status');
  status.hidden = true;
  const box = make('details', 'top-har');
  const summary = make('summary', '', 'Jeg har en navnekode');
  const label = make('label', '', 'Navnekode');
  label.htmlFor = 'top-kode';
  const field = make('input', 'top-felt');
  field.id = 'top-kode';
  field.type = 'text';
  field.autocomplete = 'off';
  field.autocapitalize = 'characters';
  field.setAttribute('autocorrect', 'off');
  field.spellcheck = false;
  field.maxLength = 24;
  field.placeholder = 'ABCD-EFGH-JKLM-NPQR';
  const fetchButton = make('button', 'btn top-hent', 'Hent mine navne');
  fetchButton.type = 'button';
  const row = make('div', 'top-kode-raekke');
  row.append(field, fetchButton);
  const found = make('p', 'top-fund');
  found.setAttribute('role', 'status');
  found.hidden = true;
  box.append(summary, label, row, found);
  section.append(heading, own, status, box);

  const tools = createNameTools({
    own,
    box,
    heading,
    codeInput: field,
    fetchButton,
    found,
    status,
    pickable: false,
    focusTarget: next => next || summary,
    game,
    changed,
  });
  tools.setup(scoreApi);

  return {
    section,
    render: () => {
      status.hidden = true;
      status.textContent = '';
      tools.reset();
    },
  };
}

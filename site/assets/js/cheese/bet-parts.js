import { make, makeSvg, makeSymbol } from '../core/elements.js';
import { TIERS } from './targets.js';

const drawing = (path, className) => {
  const svg = makeSvg('svg', { viewBox: '0 0 24 24', class: className, 'aria-hidden': 'true' });
  svg.append(makeSvg('path', { d: path }));
  return svg;
};

const makeButton = (className, text) => {
  const button = make('button', className, text);
  button.type = 'button';
  return button;
};

export const cheeseSlice = () => {
  const sheet = document.querySelector('.gade use')?.getAttribute('href')?.split('#')[0];
  return makeSymbol(`${sheet || 'assets/gade.svg'}#ostskive`, {
    viewBox: '0 0 48 48',
    class: 'sats-ost',
    'aria-hidden': 'true',
  });
};

export const addBetButton = row => {
  const button = makeButton('btn sats', 'Sats');
  button.dataset.spil = row.dataset.spil;
  button.hidden = true;
  row.after(button);
  return button;
};

const makeStep = (name, path) => {
  const button = makeButton('sats-trin');
  button.setAttribute('aria-label', name);
  button.append(drawing(path, 'sats-tegn'));
  return button;
};

const makeStakeRow = () => {
  const row = make('div', 'sats-indsats');
  const label = make('span', 'sats-etiket', 'Indsats');
  label.id = 'sats-indsats-h';
  const minus = makeStep('En ost mindre', 'M6 12h12');
  const count = make('output', 'sats-antal');
  count.setAttribute('aria-labelledby', label.id);
  const plus = makeStep('En ost mere', 'M12 6v12M6 12h12');
  const value = make('span', 'sats-vaerdi');
  value.append(cheeseSlice(), count);
  row.append(label, minus, value, plus);
  return { row, minus, count, plus };
};

const makeOption = (tier, index) => {
  const label = make('label', 'sats-mulighed');
  const input = make('input');
  input.type = 'radio';
  input.name = 'sats-mal';
  input.value = String(index);
  const target = make('span', 'sats-mal');
  label.append(
    input,
    drawing('M5 12.5l4.5 4.5L19 7.5', 'sats-hak'),
    make('b', 'sats-navn', tier.name),
    target,
    make('span', 'sats-faktor', `giver ${tier.factor}x`),
  );
  return { label, input, target };
};

const makeChoices = () => {
  const choices = make('div', 'sats-valg');
  choices.setAttribute('role', 'radiogroup');
  choices.setAttribute('aria-label', 'Mål');
  const options = TIERS.map(makeOption);
  choices.append(...options.map(option => option.label));
  return { choices, options };
};

export const makeBetView = () => {
  const view = make('section', 'sats-view');
  view.setAttribute('aria-labelledby', 'sats-h');
  const heading = make('h2', '', '');
  heading.id = 'sats-h';
  const stake = makeStakeRow();
  const { choices, options } = makeChoices();
  const outcome = make('p', 'sats-linje');
  outcome.setAttribute('aria-live', 'polite');
  const actions = make('div', 'actions');
  const go = makeButton('btn sats-spil', 'Sats og spil');
  actions.append(go, makeButton('btn alt sats-tilbage', 'Tilbage'));
  const note = make(
    'p',
    'sats-note',
    'Målene følger dine seneste spil. Forlader du spillet, er indsatsen tabt. Kun ost, ingen penge.',
  );
  view.append(heading, stake.row, choices, outcome, actions, note);
  return { ...stake, view, heading, choices, options, outcome, go };
};

import { fetchVoteData, timeLeft, vote } from './vote-data.js';
import { actions } from './state.js';
import {
  FORWARD_ICON,
  createBunImage,
  createButton,
  createElement,
  createIcon,
  monthName,
  readStored,
  writeStored,
} from './helpers.js';

const HIDDEN_KEY = 'bmo-genveje';

let block = null,
  cards = null,
  toggle = null,
  voteSubtitle = null;

const createEntry = (className, bunNumber, title, subtitle, href) => {
  const entry = href ? createElement('a', className) : createButton(className);
  if (href) Object.assign(entry, { href, target: '_top' });
  const text = createElement('span', 'nv');
  text.append(createElement('b', null, title), subtitle);
  entry.append(createBunImage(bunNumber, 44, 31), text, createIcon(FORWARD_ICON));
  return entry;
};

const setHidden = hidden => {
  cards.classList.toggle('vaek', hidden);
  toggle.setAttribute('aria-expanded', String(!hidden));
  toggle.textContent = hidden ? 'Vis genveje' : 'Skjul genveje';
};

export const createShortcuts = () => {
  const quizEntry = createEntry(
    'quiz-ind',
    3,
    'Find din bolle',
    createElement('small', null, '6 spørgsmål, én bolle til dig'),
  );
  quizEntry.addEventListener('click', e => actions.startQuiz(e.detail === 0));
  voteSubtitle = createElement('small', null, 'Stem på, hvor BMO skal hen næste gang');
  const voteEntry = createEntry('quiz-ind stem-ind', 5, 'Folkets næste bolle', voteSubtitle);
  voteEntry.addEventListener('click', e => actions.openVote(e.detail === 0));
  const routeEntry = createEntry(
    'quiz-ind rute-ind',
    6,
    'Bolleruten',
    createElement('small', null, 'Gå en tur forbi de bedste boller'),
  );
  routeEntry.addEventListener('click', e => actions.openRoute(e.detail === 0));
  const indexEntry = createEntry(
    'quiz-ind indeks-ind',
    2,
    'Bolleindekset',
    createElement('small', null, 'Hvad koster en bolle?'),
    '/indeks/',
  );
  const storyEntry = createEntry(
    'quiz-ind regnskab-ind',
    4,
    'Bolleregnskabet',
    createElement('small', null, 'Fem år med boller i tal'),
    '/regnskab/',
  );
  const entries = createElement('div');
  entries.append(quizEntry, voteEntry, routeEntry, indexEntry, storyEntry);
  cards = createElement('div', 'genvej-kort');
  cards.append(entries);
  toggle = createButton('genvej-knap');
  toggle.addEventListener('click', () => {
    const hidden = !cards.classList.contains('vaek');
    writeStored(HIDDEN_KEY, hidden);
    setHidden(hidden);
  });
  setHidden(readStored(HIDDEN_KEY) === true);
  const inner = createElement('div');
  inner.append(toggle, cards);
  block = createElement('div', 'genveje');
  block.append(inner);
  return block;
};

export const foldShortcuts = searching => block.classList.toggle('vaek', searching);

export const updateVoteShortcut = () =>
  fetchVoteData().then(() => {
    if (voteSubtitle && vote.data)
      voteSubtitle.textContent = vote.data.aaben
        ? `${monthName(vote.data.runde, true)}: ${timeLeft()}`
        : 'Se, hvem folket valgte';
  });

import { fetchVoteData, resetVote, timeLeft, vote } from '../community/vote-data.js';
import {
  deselectPlace,
  openSheet,
  prefetchVote,
  replaceSheetContent,
  resizeSheetAround,
  returnFocus,
  sheet,
  sheetContent,
  updateAddress,
  updateToolbarButtons,
} from './panel.js';
import { actions, state } from './state.js';
import {
  FORWARD_ICON,
  createBunImage,
  createButton,
  createElement,
  createIcon,
  hasMap,
  monthName,
  removeStored,
} from './helpers.js';

const TITLE = 'Udforsk BMO';

let section = null,
  heading = null,
  voteSubtitle = null;

const createEntry = (className, bunNumber, title, subtitle, href) => {
  const entry = href ? createElement('a', className) : createButton(className);
  if (href) Object.assign(entry, { href, target: '_top' });
  const text = createElement('span', 'nv');
  text.append(createElement('b', null, title), subtitle);
  entry.append(createBunImage(bunNumber, 44, 31), text, createIcon(FORWARD_ICON));
  return entry;
};

const buildMenu = () => {
  heading = createElement('h2', null, TITLE);
  heading.tabIndex = -1;
  const quizEntry = createEntry(
    'quiz-ind k-ost',
    3,
    'Find din bolle',
    createElement('small', null, '6 spørgsmål, én bolle til dig'),
  );
  quizEntry.addEventListener('click', e => actions.startQuiz(e.detail === 0));
  voteSubtitle = createElement('small', null, 'Stem på, hvor BMO skal hen næste gang');
  const voteEntry = createEntry('quiz-ind stem-ind k-syl', 5, 'Folkets næste bolle', voteSubtitle);
  voteEntry.addEventListener('click', e => actions.openVote(e.detail === 0));
  for (const type of ['pointerenter', 'pointerdown', 'focus'])
    voteEntry.addEventListener(type, prefetchVote);
  const guessEntry = createEntry(
    'quiz-ind gaet-ind k-him',
    4,
    'Gæt bollen',
    createElement('small', null, 'Seks gæt, én bolle om dagen'),
  );
  guessEntry.addEventListener('click', e => actions.openGuess(e.detail === 0));
  const timeEntry = createEntry(
    'quiz-ind tid-ind k-ost',
    4,
    'Tidsmaskinen',
    createElement('small', null, 'Fem år med boller, en måned ad gangen'),
  );
  timeEntry.addEventListener('click', e => actions.openTimeMachine(e.detail === 0));
  const tasteEntry = createEntry(
    'quiz-ind smag-ind k-papir',
    2,
    'Smagsprofilen',
    createElement('small', null, 'Dig mod BMO og folket'),
  );
  tasteEntry.addEventListener('click', e => actions.openTaste(e.detail === 0));
  const askEntry = createEntry(
    'quiz-ind spoerg-ind k-ost',
    4,
    'Spørg bollen',
    createElement('small', null, 'Skriv på dansk, få listen'),
  );
  askEntry.addEventListener('click', e => actions.openAsk(e.detail === 0));
  const routeEntry = createEntry(
    'quiz-ind rute-ind k-nat',
    6,
    'Bolleruten',
    createElement(
      'small',
      null,
      hasMap() ? 'Gå en tur forbi bollerne, eller flyv ruten' : 'Gå en tur forbi bollerne',
    ),
  );
  routeEntry.addEventListener('click', e => actions.openRoute(e.detail === 0));
  const sunEntry = createEntry(
    'quiz-ind sol-ind k-ost',
    1,
    'Bolle i solskin',
    createElement('small', null, 'Find en bolle i solen'),
  );
  sunEntry.addEventListener('click', e => {
    actions.closePanel();
    actions.openSun({ fromKeyboard: e.detail === 0 });
  });
  const indexEntry = createEntry(
    'quiz-ind indeks-ind k-papir',
    5,
    'Bolleindekset',
    createElement('small', null, 'Hvad koster en bolle? Fem år med priser'),
    '/indeks/',
  );
  const storyEntry = createEntry(
    'quiz-ind regnskab-ind k-ost',
    6,
    'Bolleregnskabet',
    createElement('small', null, 'Fem år med boller i tal'),
    '/regnskab/',
  );
  const exchangeEntry = createEntry(
    'quiz-ind boers-ind k-ost',
    1,
    'Bollebørsen',
    createElement('small', null, 'Hver bolle er en aktie. Kurser, sektorer og klokken'),
    '/boersen/',
  );
  const galaxyEntry = createEntry(
    'quiz-ind galakse-ind k-nat',
    2,
    'Bollegalaksen',
    createElement('small', null, 'Alle steder som planeter om BMO\u2011solen'),
    '/galaksen/',
  );
  const towerEntry = createEntry(
    'quiz-ind taarn-ind k-syl',
    3,
    'Bolletårnet',
    createElement('small', null, 'Gå op gennem alle boller, og tril ned igen'),
    '/taarnet/',
  );
  const districtEntry = createEntry(
    'quiz-ind bydel-ind k-nat',
    3,
    'Bydelskampen',
    createElement('small', null, 'Bydelene kæmper om medaljerne'),
    '/bydel/',
  );
  const bakeEntry = createEntry(
    'quiz-ind bag-ind k-syl',
    5,
    'Bollesimulatoren',
    createElement('small', null, 'Bag en bolle og få tre point'),
    '/bag/',
  );
  const horoscopeEntry = createEntry(
    'quiz-ind horoskop-ind k-him',
    6,
    'Bollehoroskopet',
    createElement('small', null, 'Dagens bolle efter dit tegn'),
    '/horoskop/',
  );
  const top = createElement('div', 'q-top');
  top.append(heading);
  section = createElement('section', 'mere-menu');
  section.append(top);
  for (const [label, items] of [
    [
      'På kortet',
      [quizEntry, voteEntry, sunEntry, routeEntry, guessEntry, timeEntry, tasteEntry, askEntry],
    ],
    [
      'Sider',
      [
        exchangeEntry,
        galaxyEntry,
        towerEntry,
        indexEntry,
        storyEntry,
        districtEntry,
        bakeEntry,
        horoscopeEntry,
      ],
    ],
  ]) {
    const entries = createElement('div', 'mere-kort');
    entries.append(...items);
    section.append(createElement('h3', 'mere-gruppe', label), entries);
  }
};

const updateVoteEntry = () =>
  fetchVoteData().then(() => {
    if (!vote.data) return;
    const text = vote.data.aaben
      ? `${monthName(vote.data.runde, true)}: ${timeLeft()}`
      : 'Se, hvem folket valgte';
    if (text === voteSubtitle.textContent) return;
    if (state.view === 'mere') resizeSheetAround(() => (voteSubtitle.textContent = text));
    else voteSubtitle.textContent = text;
  });

export const openMore = fromKeyboard => {
  const from = state.view;
  if (state.view === 'liste') state.listScrollTop = sheetContent.scrollTop;
  if (!section) buildMenu();
  state.view = 'mere';
  state.cameFromList = false;
  resetVote();
  deselectPlace();
  updateToolbarButtons();
  updateAddress(-1);
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  sheet.setAttribute('aria-label', TITLE);
  openSheet();
  updateVoteEntry();
  if (returnFocus(from)) return;
  if (fromKeyboard) heading.focus({ preventScroll: true });
};

export const setupMore = () => {
  removeStored('bmo-genveje');
};

import { storage } from '../../../assets/js/core/storage.js';
import { make } from '../../../assets/js/core/elements.js';
import { fetchVoteData, resetVote, timeLeft, vote } from '../community/vote-data.js';
import { hasMap } from './page.js';
import { FORWARD_ICON, createBunImage, createButton, createIcon } from './parts.js';
import { monthName } from './words.js';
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

const TITLE = 'Udforsk BMO';

const openSunMode = fromKeyboard => {
  actions.closePanel();
  actions.openSun({ fromKeyboard });
};

const FEATURES = [
  {
    className: 'k-ost',
    bun: 3,
    title: 'Find din bolle',
    subtitle: '6 spørgsmål, én bolle til dig',
    open: fromKeyboard => actions.startQuiz(fromKeyboard),
  },
  {
    className: 'stem-ind k-syl',
    bun: 5,
    title: 'Folkets næste bolle',
    subtitle: 'Stem på, hvor BMO skal hen næste gang',
    open: fromKeyboard => actions.openVote(fromKeyboard),
  },
  {
    className: 'sol-ind k-ost',
    bun: 1,
    title: 'Bolle i solskin',
    subtitle: 'Find en bolle i solen',
    open: openSunMode,
  },
  {
    className: 'rute-ind k-nat',
    bun: 6,
    title: 'Bolleruten',
    get subtitle() {
      return hasMap() ? 'Gå en tur forbi bollerne, eller flyv ruten' : 'Gå en tur forbi bollerne';
    },
    open: fromKeyboard => actions.openRoute(fromKeyboard),
  },
  {
    className: 'gaet-ind k-him',
    bun: 4,
    title: 'Gæt bollen',
    subtitle: 'Seks gæt, én bolle om dagen',
    open: fromKeyboard => actions.openGuess(fromKeyboard),
  },
  {
    className: 'tid-ind k-ost',
    bun: 4,
    title: 'Tidsmaskinen',
    subtitle: 'Fem år med boller, en måned ad gangen',
    open: fromKeyboard => actions.openTimeMachine(fromKeyboard),
  },
  {
    className: 'smag-ind k-papir',
    bun: 2,
    title: 'Smagsprofilen',
    subtitle: 'Dig mod BMO og folket',
    open: fromKeyboard => actions.openTaste(fromKeyboard),
  },
  {
    className: 'spoerg-ind k-ost',
    bun: 4,
    title: 'Spørg bollen',
    subtitle: 'Skriv på dansk, få listen',
    open: fromKeyboard => actions.openAsk(fromKeyboard),
  },
];
const PAGES = [
  {
    className: 'boers-ind k-ost',
    bun: 1,
    title: 'Bollebørsen',
    subtitle: 'Hver bolle er en aktie. Kurser, sektorer og klokken',
    href: '/boersen/',
  },
  {
    className: 'galakse-ind k-nat',
    bun: 2,
    title: 'Bollegalaksen',
    subtitle: 'Alle steder som planeter om BMO\u2011solen',
    href: '/galaksen/',
  },
  {
    className: 'taarn-ind k-syl',
    bun: 3,
    title: 'Bolletårnet',
    subtitle: 'Gå op gennem alle boller, og tril ned igen',
    href: '/taarnet/',
  },
  {
    className: 'indeks-ind k-papir',
    bun: 5,
    title: 'Bolleindekset',
    subtitle: 'Hvad koster en bolle? Fem år med priser',
    href: '/indeks/',
  },
  {
    className: 'regnskab-ind k-ost',
    bun: 6,
    title: 'Bolleregnskabet',
    subtitle: 'Fem år med boller i tal',
    href: '/regnskab/',
  },
  {
    className: 'bydel-ind k-nat',
    bun: 3,
    title: 'Bydelskampen',
    subtitle: 'Bydelene kæmper om medaljerne',
    href: '/bydel/',
  },
  {
    className: 'bag-ind k-syl',
    bun: 5,
    title: 'Bollesimulatoren',
    subtitle: 'Bag en bolle og få tre point',
    href: '/bag/',
  },
  {
    className: 'horoskop-ind k-him',
    bun: 6,
    title: 'Bollehoroskopet',
    subtitle: 'Dagens bolle efter dit tegn',
    href: '/horoskop/',
  },
];

let section = null;
let heading = null;
let voteSubtitle = null;

const createEntry = ({ className, bun, title, subtitle, href, open }) => {
  const classes = `quiz-ind ${className}`;
  const entry = href ? make('a', classes) : createButton(classes);
  if (href) Object.assign(entry, { href, target: '_top' });
  else entry.addEventListener('click', e => open(e.detail === 0));
  const text = make('span', 'nv');
  text.append(make('b', null, title), make('small', null, subtitle));
  entry.append(createBunImage(bun, 44, 31), text, createIcon(FORWARD_ICON));
  return entry;
};

const createGroup = (label, items) => {
  const entries = make('div', 'mere-kort');
  entries.append(...items.map(createEntry));
  return [make('h3', 'mere-gruppe', label), entries];
};

const buildMenu = () => {
  heading = make('h2', null, TITLE);
  heading.tabIndex = -1;
  const top = make('div', 'q-top');
  top.append(heading);
  section = make('section', 'mere-menu');
  section.append(top, ...createGroup('På kortet', FEATURES), ...createGroup('Sider', PAGES));
  const voteEntry = section.querySelector('.stem-ind');
  for (const type of ['pointerenter', 'pointerdown', 'focus'])
    voteEntry.addEventListener(type, prefetchVote);
  voteSubtitle = voteEntry.querySelector('small');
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
  storage.remove('bmo-genveje');
};

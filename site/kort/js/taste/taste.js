import { make } from '../../../assets/js/core/elements.js';
import { shareOrCopy } from '../../../assets/js/core/share.js';
import { storage } from '../../../assets/js/core/storage.js';
import { oneDecimal } from '../../../assets/js/core/text.js';
import { steder } from '../../../assets/js/places/place-data.js';
import { formatPrice } from '../core/words.js';
import { createBunImage, createButton } from '../core/parts.js';
import { hasMap } from '../core/page.js';
import {
  createReturnButton,
  deselectPlace,
  keyboardUsed,
  openSheet,
  replaceSheetContent,
  setAddress,
  sheet,
  sheetContent,
  updateToolbarButtons,
} from '../core/panel.js';
import { RATING_API } from '../community/scores.js';
import { fitRoute } from '../route/route-map.js';
import { resetVote } from '../community/vote-data.js';
import { actions, state } from '../core/state.js';
import { buildRadar } from './taste-radar.js';
import {
  bmoProfile,
  communityProfile,
  recommendations,
  shareText,
  userProfile,
  verdicts,
} from './taste-logic.js';

const TITLE = 'Din smagsprofil';
const COMMUNITY_WAIT_MS = 400;
const MIN_RATINGS_NOTE = 'Folkets form kommer, når et sted har fået fem bedømmelser.';
const PRIVACY_NOTE = 'Din profil regnes ud her på enheden. Intet af den bliver sendt nogen steder.';

let community = null;
let title = null;
let escapeHandlerInstalled = false;

const loadCommunity = async () => {
  if (community) return community;
  try {
    const response = await fetch(RATING_API, { cache: 'no-store' });
    if (response.ok) community = (await response.json()).steder || {};
  } catch {}
  return community;
};

const waitForCommunity = () =>
  Promise.race([loadCommunity(), new Promise(resolve => setTimeout(resolve, COMMUNITY_WAIT_MS))]);

const buildRecommendations = indices => {
  const section = make('section', 'smag-forslag');
  const list = make('ul', 'alle');
  const points = [];
  for (const index of indices) {
    const place = steder[index];
    const visit = place.besog[0];
    const item = make('li');
    const link = make('a', 'rad');
    const name = make('span', 'nv');
    const facts = [place.by, visit.pris != null ? formatPrice(visit.pris) : null].filter(Boolean);
    link.href = `#${place.slug}`;
    name.append(make('b', null, place.navn), make('small', null, facts.join(', ')));
    link.append(createBunImage(place.bun, 44, 31), name, make('span', 'pt', oneDecimal(visit.bmo)));
    item.append(link);
    list.append(item);
    points.push([place.lon, place.lat]);
  }
  const showButton = createButton('ig alt', 'Vis på kortet');
  showButton.addEventListener('click', () => fitRoute(points));
  section.append(make('h3', 'mere-gruppe', 'Tre boller til dig'), list);
  if (hasMap()) section.append(showButton);
  return section;
};

const buildVerdicts = lines => {
  const list = make('ul', 'smag-dom');
  for (const line of lines) list.append(make('li', null, line));
  return list;
};

const buildShareButton = lines => {
  const button = createButton('ig', 'Del din profil');
  const text = shareText(lines);
  button.addEventListener('click', async () => {
    if ((await shareOrCopy({ text }, text)) !== 'copied') return;
    button.textContent = 'Kopieret';
    setTimeout(() => {
      button.textContent = 'Del din profil';
    }, 1800);
  });
  return button;
};

const buildEmptyActions = () => {
  const buttons = make('div', 'tak-knapper');
  const quizButton = createButton('ig', 'Tag quizzen');
  const rateButton = createButton('ig alt', 'Bedøm en bolle');
  quizButton.addEventListener('click', e => actions.startQuiz(e.detail === 0));
  rateButton.addEventListener('click', e => actions.showList(e.detail === 0 ? 'soeg' : null));
  buttons.append(quizButton, rateButton);
  return buttons;
};

const render = fromKeyboard => {
  const ratings = storage.read('bmo-bedom') || {};
  const quiz = storage.read('bmo-bolletype');
  const bmo = bmoProfile(steder);
  const user = userProfile({ ratings, quiz }, steder);
  const crowd = communityProfile(community, steder);
  const series = [
    user && { name: 'Dig', className: 'smag-du', profile: user },
    { name: 'BMO', className: 'smag-bmo', profile: bmo },
    crowd && { name: 'Folket', className: 'smag-folk', profile: crowd },
  ].filter(Boolean);
  const radar = buildRadar(series);
  const lines = verdicts({ user, bmo, crowd, quiz });
  const picks = recommendations({ user, ratings, steder });
  const section = make('section', 'smag');
  const top = make('div', 'q-top');
  title = make('h2', null, TITLE);
  title.tabIndex = -1;
  top.append(title);
  section.append(
    createReturnButton('mere'),
    top,
    make(
      'p',
      'sub',
      user
        ? 'Dig mod BMO og folket, ud fra din quiz og dine bedømmelser.'
        : 'Sådan ser BMO og folket ud. Tag quizzen eller bedøm en bolle, så får du din egen form.',
    ),
    radar.figure,
  );
  if (!crowd && community) section.append(make('p', 'fint', MIN_RATINGS_NOTE));
  if (user) {
    section.append(buildVerdicts(lines));
    if (picks.length) section.append(buildRecommendations(picks));
    section.append(buildShareButton(lines));
  } else section.append(buildEmptyActions());
  section.append(make('p', 'fint', PRIVACY_NOTE));
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  radar.animate();
  if (fromKeyboard) title.focus({ preventScroll: true });
};

const installEscapeHandler = () => {
  if (escapeHandlerInstalled) return;
  escapeHandlerInstalled = true;
  addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Escape' || state.view !== 'smag') return;
      e.stopPropagation();
      actions.openMore(keyboardUsed());
    },
    true,
  );
};

export const openTaste = async fromKeyboard => {
  if (state.view === 'liste') state.listScrollTop = sheetContent.scrollTop;
  installEscapeHandler();
  deselectPlace();
  state.view = 'smag';
  state.cameFromList = false;
  resetVote();
  updateToolbarButtons();
  sheet.setAttribute('aria-label', TITLE);
  setAddress('#smagsprofil');
  const hadCommunity = Boolean(community);
  await waitForCommunity();
  if (state.view !== 'smag') return;
  render(fromKeyboard);
  openSheet();
  if (!hadCommunity && !community)
    loadCommunity().then(() => {
      if (community && state.view === 'smag') render(false);
    });
};

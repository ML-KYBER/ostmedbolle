import { make } from '../../../assets/js/core/elements.js';
import { oneDecimal } from '../../../assets/js/core/text.js';
import { stationer } from '../../../assets/js/places/place-data.js';
import { openingStatus, openingStatusText } from '../../../assets/js/places/opening-hours.js';
import {
  FORWARD_ICON,
  createBunImage,
  createButton,
  createExternalLink,
  createIcon,
  directionsUrl,
} from '../core/parts.js';
import { narrowScreen } from '../core/page.js';
import { highlightPlace } from '../map/map.js';
import {
  createBackButton,
  flyToPlace,
  openSheet,
  replaceSheetContent,
  setAddress,
  setFullCard,
  sheet,
  sheetContent,
  updateToolbarButtons,
} from '../core/panel.js';
import { ratingButton, showCommunityScore } from '../community/ratings.js';
import { createSunLine, forgetSunLines } from '../sun/sun-line.js';
import { resetVote } from '../community/vote-data.js';
import { actions, state } from '../core/state.js';
import { openingHoursDetails } from './opening-details.js';
import { shareButton, stationLine } from './place-card.js';
import { locationOf, showPlace } from './places.js';
import { brandOf, drawUnvisited, loadUnvisited, selectUnvisited } from './unvisited.js';

const VOTE_ICON = ['M4 12.5h16V20H4z', 'M8 12.5V4.5h8v8', 'M10.2 8.2l1.4 1.4 2.4-2.6'];
const BUN_ICON = [
  'M4 12.5a8 7 0 0 1 16 0z',
  'M4.2 16h15.6a3.4 3.4 0 0 1-3.4 3.4H7.6A3.4 3.4 0 0 1 4.2 16z',
];

const forwardLine = (icon, text, onClick) => {
  const button = createButton('pil-linje');
  button.append(createIcon(...icon), make('span', null, text), createIcon(FORWARD_ICON));
  button.addEventListener('click', onClick);
  return button;
};

const nextStepLine = place => {
  const brand = brandOf(place);
  const score = brand?.besog[0].bmo;
  if (score != null)
    return forwardLine(BUN_ICON, `BMO gav en anden ${brand.navn} ${oneDecimal(score)}`, e =>
      showPlace(brand, 'fly', e.detail === 0),
    );
  if (!place.kandidat) return null;
  return forwardLine(VOTE_ICON, 'Skal BMO forbi? Stem på stedet', e =>
    actions.openCandidate(place.kandidat, false, e.detail === 0, place),
  );
};

const titleLines = place => [
  make('span', 'kandidat-skilt', 'Ikke besøgt af BMO'),
  make('h2', null, place.navn),
  make('p', 'sub', locationOf(place)),
];

const factLines = place => {
  const lines = [createSunLine(place)];
  if (place.st) {
    const [navn, typer, metres] = place.st;
    lines.push(stationLine({ navn, typer }, metres));
  }
  lines.push(nextStepLine(place));
  return lines.filter(Boolean);
};

const compactCard = (place, route) => {
  const card = make('div', 'kort');
  const top = make('div', 'kort-top');
  const bun = make('span', 'kort-score bleg');
  const details = make('div');
  const info = make('div', 'kort-info');
  const buttons = make('div', 'kort-knapper');
  const infoButton = createButton('ig alt detaljer', 'Info');
  const status = openingStatus(place);
  bun.append(createBunImage(place.bun, 44, 31));
  details.append(...titleLines(place), make('p', 'kort-folk'));
  top.append(bun, details, shareButton(place, false));
  if (status)
    info.append(make('p', `aab ${status.open ? 'ja' : 'nej'}`, openingStatusText(status)));
  info.append(...factLines(place));
  infoButton.addEventListener('click', () => setFullCard(true));
  buttons.append(ratingButton(place), createExternalLink('ig alt', 'Vis rute', route), infoButton);
  card.append(top, info, buttons);
  return card;
};

const fullCard = (place, route) => {
  const section = make('section', 'ubesoegt');
  const header = make('header', 'bleg');
  const details = make('div');
  const community = make('div', 'folk');
  const links = make('div', 'handlinger');
  details.append(...titleLines(place), openingHoursDetails(place), ...factLines(place));
  header.append(createBunImage(place.bun, 56, 56), details);
  community.append(make('p', 'folk-linje'), ratingButton(place));
  links.append(createExternalLink('ig', 'Vis rute', route));
  if (place.web) links.append(createExternalLink('ig', 'Hjemmeside', place.web));
  links.append(shareButton(place, true));
  section.append(header, community, links);
  return section;
};

export const openUnvisited = (place, flight = true, fromKeyboard = false) => {
  if (state.view === 'liste') {
    state.listScrollTop = sheetContent.scrollTop;
    state.cameFromList = true;
  }
  state.view = 'sted';
  state.activePlace = -1;
  selectUnvisited(place);
  highlightPlace(
    -1,
    stationer.findIndex(({ navn }) => navn === place.st?.[0]),
  );
  resetVote();
  updateToolbarButtons();
  forgetSunLines();
  const route = directionsUrl(place.lat, place.lon);
  const sections = [compactCard(place, route), fullCard(place, route)];
  if (state.cameFromList)
    sections.unshift(
      createBackButton('Liste', e => actions.showList(e.detail === 0 ? place : null)),
    );
  replaceSheetContent(() => sheetContent.replaceChildren(...sections), {
    mode: narrowScreen.matches ? 'kort' : '',
  });
  openSheet();
  sheet.setAttribute('aria-label', place.navn);
  setAddress(`#${place.slug}`);
  showCommunityScore(place).then(drawUnvisited);
  if (fromKeyboard && state.cameFromList) sections[0].focus({ preventScroll: true });
  if (flight) flyToPlace(place, flight);
};

export const openUnvisitedLink = async slug => {
  const places = await loadUnvisited().catch(() => []);
  const place = places.find(candidate => candidate.slug === slug);
  if (place) openUnvisited(place, 'fly');
};

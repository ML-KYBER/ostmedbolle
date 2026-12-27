import { make } from '../../../assets/js/core/elements.js';
import { shareOrCopy } from '../../../assets/js/core/share.js';
import { ABROAD, areaOf } from '../../../assets/js/places/geography.js';
import { openingStatus, openingStatusText } from '../../../assets/js/places/opening-hours.js';
import { joinWithAnd, longDate, oneDecimal, withComma } from '../../../assets/js/core/text.js';
import { steder, stationer } from '../../../assets/js/places/place-data.js';
import {
  SHARE_ICON,
  TRAIN_ICON,
  createBunImage,
  createButton,
  createExternalLink,
  createIcon,
  directionsUrl,
  flashCopied,
  fullSetScoreParts,
} from '../core/parts.js';
import { formatDistance, formatPrice, formatVoteCount, monthName } from '../core/words.js';
import { narrowScreen, reducedMotion } from '../core/page.js';
import { highlightPlace } from '../map/map.js';
import {
  createBackButton,
  flyToPlace,
  openSheet,
  replaceSheetContent,
  setFullCard,
  sheet,
  sheetContent,
  updateAddress,
  updateToolbarButtons,
} from '../core/panel.js';
import {
  RATING_CATEGORIES,
  ownRatingControls,
  ratingButton,
  showCommunityScore,
} from '../community/ratings.js';
import { resetVote } from '../community/vote-data.js';
import { quiz } from '../quiz/quiz-data.js';
import { actions, state } from '../core/state.js';
import { routeToggle } from '../route/route.js';
import { createSunLine, forgetSunLines } from '../sun/sun-line.js';
import { openingHoursDetails } from './opening-details.js';
import { selectUnvisited } from './unvisited.js';
import { priceCheck } from './price-check.js';

const STATION_TYPES = { M: 'metro', S: 'S-tog', L: 'letbane', T: 'tog' };

const stationSign = types => {
  const sign = make('span', 'skilt');
  sign.setAttribute('aria-hidden', 'true');
  for (const type of types) {
    const badge = make('i', null, type === 'T' ? null : type);
    if (type === 'T') badge.append(createIcon(TRAIN_ICON));
    sign.append(badge);
  }
  return sign;
};

export const stationLine = (station, metres) => {
  const typeNames = joinWithAnd([...station.typer].map(type => STATION_TYPES[type]));
  const line = make('p', 'st');
  line.append(
    make('span', 'sr', `Nærmeste station, ${typeNames}: `),
    stationSign(station.typer),
    `${station.navn}, ${formatDistance(metres)}`,
  );
  return line;
};

const peoplesChoiceLine = place => {
  const [round, votes] = place.folket;
  return make(
    'p',
    'folket-linje',
    `Folket valgte den i ${monthName(round)} ${round.slice(0, 4)} med ${formatVoteCount(votes)}`,
  );
};

const scoreDots = score => {
  const dots = make('span', 'prikker');
  const count = Math.max(6, Math.ceil(score));
  for (let i = 1; i <= count; i++) {
    const dot = make('i');
    if (score >= i) dot.className = i > 6 ? 'fuld ekstra' : 'fuld';
    else if (score > i - 1) dot.className = 'halv';
    dots.append(dot);
  }
  return dots;
};

const priceLine = (tag, className, price, onCheck) => {
  const line = make(tag, className, `Bolle med ost: ${formatPrice(price)}`);
  if (!onCheck) return line;
  const button = createButton('tjek-pris', 'Tjek prisen');
  button.addEventListener('click', onCheck);
  line.append(' ', button);
  return line;
};

const showPriceCheck = check => {
  setFullCard(true);
  check.open();
  check.button.focus({ preventScroll: true });
  requestAnimationFrame(() =>
    check.button.scrollIntoView({
      block: 'start',
      behavior: reducedMotion.matches ? 'auto' : 'smooth',
    }),
  );
};

const visitDate = date => longDate(date).replace(/ /g, '\u00a0');

const visitScore = visit => {
  const row = make('div', 'score');
  const label = make('span');
  label.append(make('strong', null, 'BMO-score'), make('small', null, 'ud af 6'));
  row.append(make('b', null, visit.bmo != null ? oneDecimal(visit.bmo) : '?'), label);
  if (visit.kit != null) {
    const fullSet = make('span', 'kit');
    fullSet.append(...fullSetScoreParts(visit.kit));
    row.append(fullSet);
  }
  return row;
};

const visitGrades = visit => {
  const grades = make('dl', 'karakterer');
  for (const [category, name] of RATING_CATEGORIES) {
    if (visit[category] == null) continue;
    const row = make('div');
    const value = make('dd');
    value.append(scoreDots(visit[category]), make('span', 'v', withComma(visit[category])));
    row.append(make('dt', null, name), value);
    grades.append(row);
  }
  return grades;
};

const visitFacts = visit => {
  const facts = make('ul', 'fakta');
  if (visit.pris != null) facts.append(priceLine('li', null, visit.pris, null));
  if (visit.prisKit != null)
    facts.append(make('li', null, `Med kaffe og sødt: ${formatPrice(visit.prisKit)}`));
  if (visit.ostetype) facts.append(make('li', null, `Osten: ${visit.ostetype}`));
  return facts;
};

const reviewText = (visit, latest, check) => {
  if (!latest) return `Se anmeldelsen fra ${visit.dato.slice(0, 4)}`;
  return check ? 'Instagram' : 'Se anmeldelsen på Instagram';
};

const visitSection = (visit, latest, check) => {
  const section = make('section', latest ? 'besog' : 'besog tidl');
  if (!latest) section.append(make('h3', null, `Også besøgt ${visitDate(visit.dato)}`));
  section.append(visitScore(visit), visitGrades(visit));
  const facts = visitFacts(visit);
  if (facts.children.length) section.append(facts);
  const buttons = make('div', 'ig-raekke');
  if (visit.link)
    buttons.append(createExternalLink('ig', reviewText(visit, latest, check), visit.link));
  if (check) buttons.append(check.button);
  if (buttons.children.length) section.append(buttons);
  if (check) section.append(check.panel);
  return section;
};

const sharePlace = async (place, button) => {
  const score = place.besog?.[0].bmo;
  const url = `${location.origin}/kort/#${place.slug}`;
  const text = `${place.navn}, ${place.by}: ${score != null ? `BMO-score ${oneDecimal(score)} på Bollekortet` : 'på Bollekortet'}`;
  if ((await shareOrCopy({ title: place.navn, text, url }, url)) === 'copied') flashCopied(button);
};

export const shareButton = (place, withText) => {
  const button = createButton(withText ? 'ig del' : 'del rund');
  button.append(createIcon(...SHARE_ICON));
  if (withText) button.append('Del');
  else button.setAttribute('aria-label', 'Del');
  button.addEventListener('click', () => sharePlace(place, button));
  return button;
};

const fullHeader = (place, sunLine) => {
  const header = make('header');
  const details = make('div');
  if (place.lukket) details.append(make('span', 'lukket-skilt', 'Lukket'));
  details.append(
    make('h2', null, place.navn),
    make('p', 'sub', `${place.by}, besøgt ${visitDate(place.besog[0].dato)}`),
  );
  if (place.st) details.append(stationLine(stationer[place.st[0]], place.st[1]));
  if (place.folket) details.append(peoplesChoiceLine(place));
  if (!place.lukket) details.append(openingHoursDetails(place));
  if (sunLine) details.append(sunLine);
  header.append(createBunImage(place.bun, 56, 56), details);
  return header;
};

const compactCard = (place, index, route, check) => {
  const latestVisit = place.besog[0];
  const card = make('div', 'kort');
  const top = make('div', 'kort-top');
  const score = make('b', 'kort-score');
  score.append(
    make('span', 'sr', 'BMO-score '),
    latestVisit.bmo != null ? oneDecimal(latestVisit.bmo) : '?',
  );
  const details = make('div');
  if (place.lukket) details.append(make('span', 'lukket-skilt', 'Lukket'));
  details.append(make('h2', null, place.navn), make('p', 'sub', place.by));
  if (place.folket) details.append(peoplesChoiceLine(place));
  details.append(make('p', 'kort-folk'));
  top.append(score, details);
  const toggle = routeToggle(index, true);
  if (toggle) top.append(toggle);
  top.append(shareButton(place, false));
  const info = make('div', 'kort-info');
  const status = openingStatus(place);
  if (status)
    info.append(make('p', `aab ${status.open ? 'ja' : 'nej'}`, openingStatusText(status)));
  const sunLine = createSunLine(place);
  if (sunLine) info.append(sunLine);
  if (place.st) info.append(stationLine(stationer[place.st[0]], place.st[1]));
  if (latestVisit.pris != null) {
    const price = priceLine(
      'p',
      'kort-pris',
      latestVisit.pris,
      check && (() => showPriceCheck(check)),
    );
    const sign = make('span', 'skilt');
    sign.setAttribute('aria-hidden', 'true');
    sign.append(make('i', null, 'kr'));
    price.prepend(sign);
    info.append(price);
  }
  const buttons = make('div', 'kort-knapper');
  if (!place.lukket)
    buttons.append(ratingButton(place), createExternalLink('ig alt', 'Vis rute', route));
  else if (latestVisit.link)
    buttons.append(createExternalLink('ig alt', 'Instagram', latestVisit.link));
  const infoButton = createButton('ig alt detaljer', 'Info');
  infoButton.addEventListener('click', () => setFullCard(true));
  buttons.append(infoButton);
  card.append(top);
  if (info.children.length) card.append(info);
  card.append(buttons);
  return card;
};

const placeLinks = (place, index, route) => {
  const links = make('div', 'handlinger');
  for (const [text, href] of [
    ['Vis rute', route],
    ['Hjemmeside', place.web],
    ['Se menu', place.menu],
  ])
    if (href && !place.lukket) links.append(createExternalLink('ig', text, href));
  links.append(shareButton(place, true));
  const toggle = routeToggle(index, false);
  if (toggle) links.append(toggle);
  return links;
};

const BACK_TO = {
  quiz: ['Din bolle', fromKeyboard => actions.showQuizResult(quiz.shownPick, fromKeyboard)],
  gaet: ['Gæt bollen', fromKeyboard => actions.openGuess(fromKeyboard)],
  smag: ['Smagsprofilen', fromKeyboard => actions.openTaste(fromKeyboard)],
  spoerg: ['Spørg bollen', fromKeyboard => actions.openAsk(fromKeyboard, state.askQuestion)],
  rute: ['Bolleruten', fromKeyboard => actions.openRoute(fromKeyboard)],
  stem: ['Folkets næste bolle', fromKeyboard => actions.openVote(fromKeyboard)],
};

const backButton = (previousView, index) => {
  if (state.cameFromList)
    return createBackButton('Liste', e => actions.showList(e.detail === 0 ? index : null));
  if (!BACK_TO[previousView]) return null;
  const [text, goBack] = BACK_TO[previousView];
  return createBackButton(text, e => goBack(e.detail === 0));
};

const buildSections = (place, index, previousView) => {
  const { pris } = place.besog[0];
  const check = pris != null && areaOf(place) !== ABROAD ? priceCheck(index, pris) : null;
  forgetSunLines();
  const sections = [
    fullHeader(place, createSunLine(place)),
    ...place.besog.map((visit, i) => visitSection(visit, i === 0, i === 0 ? check : null)),
  ];
  const route = directionsUrl(place.lat, place.lon);
  const community = make('div', 'folk');
  community.append(make('p', 'folk-linje'));
  community.append(...(place.lukket ? ownRatingControls(place) : [ratingButton(place)]));
  sections[1].append(community, placeLinks(place, index, route));
  sections.unshift(compactCard(place, index, route, check));
  const back = backButton(previousView, index);
  if (back) sections.unshift(back);
  return sections;
};

export const openPlace = (index, flight = true, fromKeyboard = false) => {
  const place = steder[index];
  const previousView = state.view;
  if (previousView === 'liste') {
    state.listScrollTop = sheetContent.scrollTop;
    state.cameFromList = true;
  }
  state.view = 'sted';
  selectUnvisited(null);
  state.activePlace = index;
  highlightPlace(index);
  resetVote();
  updateToolbarButtons();
  const sections = buildSections(place, index, previousView);
  replaceSheetContent(() => sheetContent.replaceChildren(...sections), {
    mode: narrowScreen.matches ? 'kort' : '',
  });
  openSheet();
  sheet.setAttribute('aria-label', place.navn);
  updateAddress(index);
  showCommunityScore(place);
  if (fromKeyboard && state.cameFromList) sections[0].focus({ preventScroll: true });
  if (flight) flyToPlace(place, flight);
};

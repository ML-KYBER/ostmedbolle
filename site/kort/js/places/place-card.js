import { steder, stationer } from './place-data.js';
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
import { RATING_CATEGORIES, ratingButton, showCommunityScore } from '../community/ratings.js';
import { resetVote } from '../community/vote-data.js';
import { quiz } from '../quiz/quiz-data.js';
import { areaOf, openingHoursDetails, openingStatus, openingStatusText } from './places.js';
import { selectUnvisited } from './unvisited.js';
import { actions, state } from '../core/state.js';
import { routeToggle } from '../route/route.js';
import { priceCheck } from './price-check.js';
import { createSunLine, forgetSunLines } from '../sun/sun-line.js';
import {
  SHARE_ICON,
  TRAIN_ICON,
  createBunImage,
  createButton,
  createElement,
  createExternalLink,
  createIcon,
  directionsUrl,
  flashCopied,
  formatDate,
  formatDistance,
  formatPrice,
  formatScore,
  formatVoteCount,
  fullSetScoreParts,
  joinWithAnd,
  monthName,
  narrowScreen,
  reducedMotion,
  shareOrCopy,
} from '../core/helpers.js';

const STATION_TYPES = { M: 'metro', S: 'S-tog', L: 'letbane', T: 'tog' };

const stationSign = types => {
  const sign = createElement('span', 'skilt');
  sign.setAttribute('aria-hidden', 'true');
  for (const type of types) {
    const badge = createElement('i', null, type === 'T' ? null : type);
    if (type === 'T') badge.append(createIcon(TRAIN_ICON));
    sign.append(badge);
  }
  return sign;
};

export const stationLine = (station, metres) => {
  const typeNames = joinWithAnd([...station.typer].map(type => STATION_TYPES[type]));
  const line = createElement('p', 'st');
  line.append(
    createElement('span', 'sr', `Nærmeste station, ${typeNames}: `),
    stationSign(station.typer),
    `${station.navn}, ${formatDistance(metres)}`,
  );
  return line;
};

const peoplesChoiceLine = place => {
  const [round, votes] = place.folket;
  return createElement(
    'p',
    'folket-linje',
    `Folket valgte den i ${monthName(round)} ${round.slice(0, 4)} med ${formatVoteCount(votes)}`,
  );
};

const scoreDots = score => {
  const dots = createElement('span', 'prikker');
  const count = Math.max(6, Math.ceil(score));
  for (let i = 1; i <= count; i++) {
    const dot = createElement('i');
    if (score >= i) dot.className = i > 6 ? 'fuld ekstra' : 'fuld';
    else if (score > i - 1) dot.className = 'halv';
    dots.append(dot);
  }
  return dots;
};

const priceLine = (tag, className, price, onCheck) => {
  const line = createElement(tag, className, `Bolle med ost: ${formatPrice(price)}`);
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

const visitDate = date => formatDate(date).replace(/ /g, '\u00a0');

const visitSection = (visit, latest, check) => {
  const section = createElement('section', latest ? 'besog' : 'besog tidl');
  if (!latest) section.append(createElement('h3', null, `Også besøgt ${visitDate(visit.dato)}`));
  const scoreRow = createElement('div', 'score');
  const scoreLabel = createElement('span');
  scoreLabel.append(
    createElement('strong', null, 'BMO-score'),
    createElement('small', null, 'ud af 6'),
  );
  scoreRow.append(
    createElement('b', null, visit.bmo != null ? formatScore(visit.bmo) : '?'),
    scoreLabel,
  );
  if (visit.kit != null) {
    const fullSet = createElement('span', 'kit');
    fullSet.append(...fullSetScoreParts(visit.kit));
    scoreRow.append(fullSet);
  }
  const grades = createElement('dl', 'karakterer');
  for (const [category, name] of RATING_CATEGORIES) {
    if (visit[category] == null) continue;
    const row = createElement('div');
    const value = createElement('dd');
    value.append(
      scoreDots(visit[category]),
      createElement('span', 'v', String(visit[category]).replace('.', ',')),
    );
    row.append(createElement('dt', null, name), value);
    grades.append(row);
  }
  section.append(scoreRow, grades);
  const facts = createElement('ul', 'fakta');
  if (visit.pris != null) facts.append(priceLine('li', null, visit.pris, null));
  if (visit.prisKit != null)
    facts.append(createElement('li', null, `Med kaffe og sødt: ${formatPrice(visit.prisKit)}`));
  if (visit.ostetype) facts.append(createElement('li', null, `Osten: ${visit.ostetype}`));
  if (facts.children.length) section.append(facts);
  const review =
    visit.link &&
    createExternalLink(
      'ig',
      !latest
        ? `Se anmeldelsen fra ${visit.dato.slice(0, 4)}`
        : check
          ? 'Instagram'
          : 'Se anmeldelsen på Instagram',
      visit.link,
    );
  const buttons = createElement('div', 'ig-raekke');
  if (review) buttons.append(review);
  if (latest && check) buttons.append(check.button);
  if (buttons.children.length) section.append(buttons);
  if (latest && check) section.append(check.panel);
  return section;
};

const sharePlace = async (place, button) => {
  const score = place.besog?.[0].bmo,
    url = `${location.origin}/kort/#${place.slug}`;
  const text = `${place.navn}, ${place.by}: ${score != null ? `BMO-score ${formatScore(score)} på Bollekortet` : 'på Bollekortet'}`;
  if (await shareOrCopy({ title: place.navn, text, url }, url)) flashCopied(button);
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
  const header = createElement('header');
  const details = createElement('div');
  if (place.lukket) details.append(createElement('span', 'lukket-skilt', 'Lukket'));
  details.append(
    createElement('h2', null, place.navn),
    createElement('p', 'sub', `${place.by}, besøgt ${visitDate(place.besog[0].dato)}`),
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
  const card = createElement('div', 'kort');
  const top = createElement('div', 'kort-top');
  const score = createElement('b', 'kort-score');
  score.append(
    createElement('span', 'sr', 'BMO-score '),
    latestVisit.bmo != null ? formatScore(latestVisit.bmo) : '?',
  );
  const details = createElement('div');
  if (place.lukket) details.append(createElement('span', 'lukket-skilt', 'Lukket'));
  details.append(createElement('h2', null, place.navn), createElement('p', 'sub', place.by));
  if (place.folket) details.append(peoplesChoiceLine(place));
  details.append(createElement('p', 'kort-folk'));
  top.append(score, details);
  const toggle = routeToggle(index, true);
  if (toggle) top.append(toggle);
  top.append(shareButton(place, false));
  const info = createElement('div', 'kort-info');
  const status = openingStatus(place);
  if (status)
    info.append(createElement('p', `aab ${status.open ? 'ja' : 'nej'}`, openingStatusText(status)));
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
    const sign = createElement('span', 'skilt');
    sign.setAttribute('aria-hidden', 'true');
    sign.append(createElement('i', null, 'kr'));
    price.prepend(sign);
    info.append(price);
  }
  const buttons = createElement('div', 'kort-knapper');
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

export const openPlace = (index, flight = true, fromKeyboard = false) => {
  const place = steder[index],
    fromQuiz = state.view === 'quiz',
    fromGuess = state.view === 'gaet',
    fromTaste = state.view === 'smag',
    fromAsk = state.view === 'spoerg',
    fromRoute = state.view === 'rute';
  if (state.view === 'liste') {
    state.listScrollTop = sheetContent.scrollTop;
    state.cameFromList = true;
  }
  state.view = 'sted';
  selectUnvisited(null);
  state.activePlace = index;
  highlightPlace(index);
  resetVote();
  updateToolbarButtons();
  const latestPrice = place.besog[0].pris,
    check =
      latestPrice != null && areaOf(place) !== 'Udlandet' ? priceCheck(index, latestPrice) : null;
  forgetSunLines();
  const sections = [
    fullHeader(place, createSunLine(place)),
    ...place.besog.map((visit, i) => visitSection(visit, i === 0, i === 0 && check)),
  ];
  const route = directionsUrl(place.lat, place.lon);
  const community = createElement('div', 'folk');
  community.append(createElement('p', 'folk-linje'));
  if (!place.lukket) community.append(ratingButton(place));
  const links = createElement('div', 'handlinger');
  for (const [text, href] of [
    ['Vis rute', route],
    ['Hjemmeside', place.web],
    ['Se menu', place.menu],
  ])
    if (href && !place.lukket) links.append(createExternalLink('ig', text, href));
  links.append(shareButton(place, true));
  const toggle = routeToggle(index, false);
  if (toggle) links.append(toggle);
  sections[1].append(community, links);
  sections.unshift(compactCard(place, index, route, check));
  if (state.cameFromList)
    sections.unshift(
      createBackButton('Liste', e => actions.showList(e.detail === 0 ? index : null)),
    );
  else if (fromQuiz)
    sections.unshift(
      createBackButton('Din bolle', e => actions.showQuizResult(quiz.shownPick, e.detail === 0)),
    );
  else if (fromGuess)
    sections.unshift(createBackButton('Gæt bollen', e => actions.openGuess(e.detail === 0)));
  else if (fromTaste)
    sections.unshift(createBackButton('Smagsprofilen', e => actions.openTaste(e.detail === 0)));
  else if (fromAsk)
    sections.unshift(
      createBackButton('Spørg bollen', e => actions.openAsk(e.detail === 0, state.askQuestion)),
    );
  else if (fromRoute)
    sections.unshift(createBackButton('Bolleruten', e => actions.openRoute(e.detail === 0)));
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

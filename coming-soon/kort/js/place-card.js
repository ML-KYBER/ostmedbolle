import { steder, stationer } from './place-data.js';
import { highlightPlace } from './map.js';
import {
  createBackButton,
  flyToPlace,
  openSheet,
  setFullCard,
  sheet,
  sheetContent,
  updateAddress,
  updateToolbarButtons,
} from './panel.js';
import { RATING_CATEGORIES, ratingButton, showCommunityScore } from './ratings.js';
import { resetVote } from './vote-data.js';
import { quiz } from './quiz-data.js';
import {
  PLACE_SLUGS,
  areaOf,
  openingHoursDetails,
  openingStatus,
  openingStatusText,
} from './places.js';
import { actions, state } from './state.js';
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
  shareOrCopy,
} from './helpers.js';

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

const stationLine = place => {
  const station = stationer[place.st[0]];
  const typeNames = joinWithAnd([...station.typer].map(type => STATION_TYPES[type]));
  const line = createElement('p', 'st');
  line.append(
    createElement('span', 'sr', `Nærmeste station, ${typeNames}: `),
    stationSign(station.typer),
    `${station.navn}, ${formatDistance(place.st[1])}`,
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

const priceLine = (tag, className, price, withCheck) => {
  const line = createElement(tag, className, `Bolle med ost: ${formatPrice(price)}`);
  if (!withCheck) return line;
  const link = createElement('a', 'tjek-pris', 'Tjek prisen');
  link.href = `/indeks/?pris=${Math.round(price)}#tjek`;
  link.target = '_top';
  line.append(' ', link);
  return line;
};

const visitSection = (visit, latest, priceCheck) => {
  const section = createElement('section', latest ? 'besog' : 'besog tidl');
  if (!latest) section.append(createElement('h3', null, `Også besøgt ${formatDate(visit.dato)}`));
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
  const leftColumn = createElement('div', 'kol'),
    rightColumn = createElement('div', 'kol');
  leftColumn.append(scoreRow);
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
  leftColumn.append(grades);
  const facts = createElement('ul', 'fakta');
  if (visit.pris != null) facts.append(priceLine('li', null, visit.pris, latest && priceCheck));
  if (visit.prisKit != null)
    facts.append(createElement('li', null, `Med kaffe og sødt: ${formatPrice(visit.prisKit)}`));
  if (visit.ostetype) facts.append(createElement('li', null, `Osten: ${visit.ostetype}`));
  if (facts.children.length) rightColumn.append(facts);
  if (visit.link)
    rightColumn.append(
      createExternalLink(
        'ig',
        latest ? 'Se anmeldelsen på Instagram' : `Se anmeldelsen fra ${visit.dato.slice(0, 4)}`,
        visit.link,
      ),
    );
  section.append(leftColumn, rightColumn);
  return section;
};

const sharePlace = async (index, button) => {
  const place = steder[index],
    score = place.besog[0].bmo,
    url = `${location.origin}/kort/#${PLACE_SLUGS[index]}`;
  const text = `${place.navn}, ${place.by}: ${score != null ? `BMO-score ${formatScore(score)} på Bollekortet` : 'på Bollekortet'}`;
  if (await shareOrCopy({ title: place.navn, text, url }, url)) flashCopied(button);
};

const shareButton = (index, withText) => {
  const button = createButton(withText ? 'ig del' : 'del rund');
  button.append(createIcon(...SHARE_ICON));
  if (withText) button.append('Del');
  else button.setAttribute('aria-label', 'Del');
  button.addEventListener('click', () => sharePlace(index, button));
  return button;
};

const fullHeader = place => {
  const header = createElement('header');
  const details = createElement('div');
  if (place.lukket) details.append(createElement('span', 'lukket-skilt', 'Lukket'));
  details.append(
    createElement('h2', null, place.navn),
    createElement('p', 'sub', `${place.by}, besøgt ${formatDate(place.besog[0].dato)}`),
  );
  if (place.st) details.append(stationLine(place));
  if (place.folket) details.append(peoplesChoiceLine(place));
  if (!place.lukket) details.append(openingHoursDetails(place));
  header.append(createBunImage(place.bun, 56, 56), details);
  return header;
};

const compactCard = (place, index, route) => {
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
  top.append(score, details, shareButton(index, false));
  const info = createElement('div', 'kort-info');
  const status = openingStatus(place);
  if (status)
    info.append(createElement('p', `aab ${status.open ? 'ja' : 'nej'}`, openingStatusText(status)));
  if (place.st) info.append(stationLine(place));
  if (latestVisit.pris != null) {
    const price = priceLine('p', 'kort-pris', latestVisit.pris, areaOf(place) !== 'Udlandet');
    const sign = createElement('span', 'skilt');
    sign.setAttribute('aria-hidden', 'true');
    sign.append(createElement('i', null, 'kr'));
    price.prepend(sign);
    info.append(price);
  }
  const buttons = createElement('div', 'kort-knapper');
  if (!place.lukket)
    buttons.append(ratingButton(index), createExternalLink('ig alt', 'Vis rute', route));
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
    fromQuiz = state.view === 'quiz';
  if (state.view === 'liste') {
    state.listScrollTop = sheetContent.scrollTop;
    state.cameFromList = true;
  }
  state.view = 'sted';
  state.activePlace = index;
  highlightPlace(index);
  resetVote();
  sheet.classList.remove('som-liste');
  updateToolbarButtons();
  const sections = [
    fullHeader(place),
    ...place.besog.map((visit, i) => visitSection(visit, i === 0, areaOf(place) !== 'Udlandet')),
  ];
  const route = directionsUrl(place.lat, place.lon);
  const links = createElement('div', 'mere');
  for (const [text, href] of [
    ['Vis rute', route],
    ['Hjemmeside', place.web],
    ['Se menu', place.menu],
  ])
    if (href && !place.lukket) links.append(createExternalLink('ig', text, href));
  links.append(shareButton(index, true));
  if (!place.lukket) links.prepend(ratingButton(index));
  sections[1].lastChild.append(createElement('p', 'folk-linje'), links);
  sections.unshift(compactCard(place, index, route));
  if (state.cameFromList)
    sections.unshift(
      createBackButton('Liste', e => actions.showList(e.detail === 0 ? index : null)),
    );
  else if (fromQuiz)
    sections.unshift(
      createBackButton('Din bolle', e => actions.showQuizResult(quiz.shownPick, e.detail === 0)),
    );
  sheet.classList.toggle('kort-ind', narrowScreen.matches);
  sheetContent.replaceChildren(...sections);
  sheetContent.scrollTop = 0;
  openSheet();
  sheet.setAttribute('aria-label', place.navn);
  updateAddress(index);
  showCommunityScore(index);
  if (fromKeyboard && state.cameFromList) sections[0].focus({ preventScroll: true });
  if (flight) flyToPlace(place, flight);
};

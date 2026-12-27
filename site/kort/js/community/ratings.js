import { make } from '../../../assets/js/core/elements.js';
import { pageStorage } from '../../../assets/js/core/storage.js';
import { oneDecimal } from '../../../assets/js/core/text.js';
import {
  FALLBACK_ERROR,
  pendingChallenges,
  postJson,
  startChallenge,
  submitWithProof,
} from '../../../assets/js/core/proof-of-work.js';
import { bmoScore, kitScore } from '../../../assets/js/places/score-rule.js';
import { createButton, createPrivacyNote, fullSetScoreParts } from '../core/parts.js';
import { createBackButton, replaceSheetContent, sheetContent } from '../core/panel.js';
import { activePlace, showPlace } from '../places/places.js';
import { actions, state } from '../core/state.js';
import { browserId, isIdKept } from './browser-id.js';
import {
  RATING_API,
  communityScores,
  fetchCommunityScores,
  rememberCommunityScore,
} from './scores.js';

export const RATING_CATEGORIES = [
  ['bolle', 'Bollen'],
  ['ost', 'Osten'],
  ['smor', 'Smørret'],
  ['kaffe', 'Kaffen'],
  ['sodt', 'Det søde'],
];

const REQUIRED = { bolle: true, ost: true, smor: true, kaffe: false, sodt: false };

const ERROR_MESSAGES = {
  rate: 'Du har bedømt mange boller på kort tid. Prøv igen senere.',
  igen: 'Stedet er allerede bedømt fra dit netværk for nylig.',
  travlt: 'Der er kommet usædvanligt mange bedømmelser i dag. Prøv igen i morgen.',
  lukket: 'Stedet er lukket.',
};

const PRIVACY_TEXT =
  'Anonymt: intet navn, intet login og ingen cookies. Vi tjekker ikke, om du har købt bollen. Hver browser tæller én gang pr. sted, en ny bedømmelse erstatter den gamle, og der kan kun komme få nye fra samme netværk. En lille regneopgave i din browser holder robotter ude. ';

const NOT_KEPT =
  'Din browser kan ikke huske din bedømmelse. Du kan rette eller slette den, så længe kortet er åbent.';

const PICK_PROMPT = 'Vælg bolle, ost og smør';

const isRated = answer => Number.isFinite(answer.bmo) && Array.isArray(answer.folk);
const isTakenBack = answer => Array.isArray(answer.folk);

const myRatings = () => pageStorage.read('bmo-bedom') || {};

const communityScoreText = (entry, short) => {
  if (!entry || !entry[0]) return 'Ikke bedømt af community';
  const [count, score] = entry;
  if (score == null)
    return `${count} har bedømt. Folkets score vises fra ${communityScores.minimumCount}.`;
  return short
    ? `Folkets score ${oneDecimal(score)} (${count})`
    : `Folkets score ${oneDecimal(score)} fra ${count} bedømmelser`;
};

export const showCommunityScore = async place => {
  const scores = await fetchCommunityScores();
  if (activePlace() !== place) return;
  const entry = scores[place.slug];
  const mine = myRatings()[place.slug];
  for (const line of sheetContent.querySelectorAll('.kort-folk, .folk-linje')) {
    line.hidden = Boolean(place.lukket && !entry?.[0]);
    line.textContent =
      communityScoreText(entry, line.classList.contains('kort-folk')) +
      (mine ? `. Din: ${oneDecimal(mine.bmo)}` : '');
  }
};

const scoreRow = title => {
  const row = make('div', 'score din');
  const value = make('b', null, '–');
  const label = make('span');
  const caption = make('small', null, PICK_PROMPT);
  label.append(make('strong', null, title), caption);
  const fullSet = make('span', 'kit');
  fullSet.hidden = true;
  row.append(value, label, fullSet);
  return { row, value, caption, fullSet };
};

const backToPlaceButton = place => createBackButton(place.navn, () => showPlace(place, false));

const gradeFieldset = (category, label, previous) => {
  const fieldset = make('fieldset', 'karakter');
  const legend = make('legend', null, label);
  if (!REQUIRED[category]) legend.append(make('small', null, ' (valgfri)'));
  const options = make('div', 'tal6');
  for (const grade of REQUIRED[category] ? [1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6]) {
    const option = make('label');
    const input = make('input');
    Object.assign(input, { type: 'radio', name: category, value: String(grade) });
    if (!grade) input.setAttribute('aria-label', `Ingen karakter for ${label.toLowerCase()}`);
    input.checked = previous?.k?.[category] != null ? previous.k[category] === grade : !grade;
    option.append(input, make('span', null, grade ? String(grade) : '–'));
    options.append(option);
  }
  fieldset.append(legend, options);
  return fieldset;
};

const lastRequest = {};

/** One request at a time for a place: what the visitor asked for last is what stands. */
const inTurn = (place, work) => {
  const next = () => work();
  const turn = (lastRequest[place.slug] ?? Promise.resolve()).then(next, next);
  lastRequest[place.slug] = turn;
  return turn;
};

const focusPlaceName = () => {
  const names = [...sheetContent.querySelectorAll('h2')];
  const shown = names.find(name => name.getClientRects().length);
  if (!shown) return;
  shown.tabIndex = -1;
  shown.focus({ preventScroll: true });
};

/** `hold` gets true while the deletion is on its way, and false if it failed. */
const deleteButton = (place, status, hold = () => {}) => {
  const button = createButton('ryd', 'Slet min bedømmelse');
  button.addEventListener('click', async () => {
    if (!button.dataset.sikker) {
      button.dataset.sikker = '1';
      button.textContent = 'Tryk igen for at slette';
      return;
    }
    button.disabled = true;
    hold(true);
    try {
      const request = { action: 'slet', enhed: browserId(), sted: place.slug };
      const deleted = await inTurn(place, () => postJson(request, RATING_API, isTakenBack));
      const ratings = myRatings();
      delete ratings[place.slug];
      pageStorage.write('bmo-bedom', ratings);
      rememberCommunityScore(place.slug, deleted.folk);
      if (activePlace() !== place || !button.isConnected) return showCommunityScore(place);
      showPlace(place, false);
      focusPlaceName();
    } catch (error) {
      status.textContent = ERROR_MESSAGES[error.code] || FALLBACK_ERROR;
      button.disabled = false;
      hold(false);
    }
  });
  return button;
};

const openRatingForm = (place, fromKeyboard) => {
  const previous = myRatings()[place.slug];
  state.view = 'bedom';
  if (!pendingChallenges[RATING_API]) startChallenge(RATING_API);
  const heading = make('h2', null, 'Bedøm bollen');
  heading.tabIndex = -1;
  const form = make('form', 'bedom');
  form.noValidate = true;
  form.setAttribute('aria-label', `Bedøm bollen hos ${place.navn}`);
  const liveScore = scoreRow('Din BMO-score');
  form.append(liveScore.row);
  for (const [category, label] of RATING_CATEGORIES)
    form.append(gradeFieldset(category, label, previous));
  const priceLabel = make('label', 'pris-felt', 'Hvad kostede den?');
  const priceInput = make('input');
  Object.assign(priceInput, {
    type: 'number',
    inputMode: 'numeric',
    min: '5',
    max: '250',
    step: '1',
    placeholder: 'kr.',
  });
  if (previous?.pris) priceInput.value = String(previous.pris);
  priceLabel.append(priceInput);
  const submitLabel = previous ? 'Opdatér bedømmelse' : 'Send bedømmelse';
  const submitButton = make('button', 'ig send', submitLabel);
  submitButton.type = 'submit';
  const status = make('p', 'status');
  status.setAttribute('aria-live', 'polite');
  const bar = make('div', 'send-bar');
  bar.append(status, submitButton);
  form.append(priceLabel, createPrivacyNote(PRIVACY_TEXT));
  let working = false;
  const hold = on => {
    working = on;
    if (removeButton) removeButton.disabled = on;
    updateLiveScore();
  };
  const removeButton = previous && deleteButton(place, status, hold);
  if (removeButton) form.append(removeButton);
  form.append(bar);

  const readGrades = () => {
    const grades = {};
    for (const category of Object.keys(REQUIRED)) {
      const value = Number(form.querySelector(`input[name="${category}"]:checked`)?.value || 0);
      grades[category] = value || null;
    }
    return grades;
  };

  const updateLiveScore = () => {
    const grades = readGrades();
    const complete = Boolean(grades.bolle && grades.ost && grades.smor);
    submitButton.disabled = working || !complete;
    liveScore.value.textContent = complete ? oneDecimal(bmoScore(grades)) : '–';
    liveScore.caption.textContent = complete ? 'ud af 6' : PICK_PROMPT;
    const isFullSet = complete && Boolean(grades.kaffe && grades.sodt);
    liveScore.fullSet.hidden = !isFullSet;
    if (isFullSet) liveScore.fullSet.replaceChildren(...fullSetScoreParts(kitScore(grades)));
  };

  form.addEventListener('change', updateLiveScore);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const grades = readGrades();
    if (!grades.bolle || !grades.ost || !grades.smor || submitButton.disabled) return;
    const price = priceInput.value.trim() ? Math.round(Number(priceInput.value)) : null;
    if (price != null && !(price >= 5 && price <= 250)) {
      status.textContent = 'Skriv en pris mellem 5 og 250 kr.';
      priceInput.focus();
      return;
    }
    hold(true);
    submitButton.textContent = 'Sender…';
    status.textContent = '';
    try {
      const rating = { k: grades, pris: price };
      const request = { action: 'bedom', enhed: browserId(), sted: place.slug, ...rating };
      const turn = inTurn(place, () => submitWithProof(request, RATING_API, isRated));
      const result = await turn;
      const ratings = myRatings();
      ratings[place.slug] = { ...rating, bmo: result.bmo, kit: result.kit };
      pageStorage.write('bmo-bedom', ratings);
      rememberCommunityScore(place.slug, result.folk);
      const isLast = lastRequest[place.slug] === turn;
      if (isLast && state.view === 'bedom' && activePlace() === place) showThanks(place, result);
      else showCommunityScore(place);
    } catch (error) {
      status.textContent = ERROR_MESSAGES[error.code] || FALLBACK_ERROR;
      submitButton.textContent = submitLabel;
      hold(false);
    }
  });

  replaceSheetContent(() => {
    sheetContent.replaceChildren(
      backToPlaceButton(place),
      heading,
      make('p', 'sub', `${place.navn}, ${place.by}. Giv hver del 1 til 6.`),
      form,
    );
  });
  updateLiveScore();
  if (fromKeyboard) heading.focus({ preventScroll: true });
};

const showThanks = (place, result) => {
  const official = place.besog?.[0].bmo;
  const heading = make('h2', null, 'Tak!');
  heading.tabIndex = -1;
  const score = scoreRow('Din BMO-score');
  score.value.textContent = oneDecimal(result.bmo);
  score.caption.textContent = 'ud af 6';
  if (result.kit != null) {
    score.fullSet.hidden = false;
    score.fullSet.append(...fullSetScoreParts(result.kit));
  }
  const facts = make('ul', 'fakta');
  if (official != null) facts.append(make('li', null, `Bolle med Ost gav ${oneDecimal(official)}`));
  facts.append(make('li', null, communityScoreText(result.folk, false)));
  if (!isIdKept()) facts.append(make('li', null, NOT_KEPT));
  const buttons = make('div', 'tak-knapper');
  if (place.kandidat) {
    const voteButton = createButton('ig stem-knap', 'Stem på stedet');
    voteButton.addEventListener('click', e =>
      actions.openCandidate(place.kandidat, false, e.detail === 0, place),
    );
    facts.append(make('li', null, 'Vil du have BMO forbi?'));
    buttons.append(voteButton);
  }
  const editButton = createButton(place.kandidat ? 'ig alt' : 'ig', 'Ret');
  editButton.addEventListener('click', e => openRatingForm(place, e.detail === 0));
  const backButton = createButton('ig alt', 'Tilbage til stedet');
  backButton.addEventListener('click', () => showPlace(place, false));
  const status = make('p', 'status');
  status.setAttribute('aria-live', 'polite');
  buttons.append(editButton, backButton, deleteButton(place, status));
  replaceSheetContent(() =>
    sheetContent.replaceChildren(
      backToPlaceButton(place),
      heading,
      score.row,
      facts,
      buttons,
      status,
    ),
  );
  heading.focus({ preventScroll: true });
};

export const ratingButton = place => {
  const button = createButton('ig bedom-knap', 'Bedøm');
  button.addEventListener('click', e => openRatingForm(place, e.detail === 0));
  return button;
};

/** A closed place takes no new grades, and the visitor's own can still be deleted. */
export const ownRatingControls = place => {
  if (!myRatings()[place.slug]) return [];
  const status = make('p', 'status');
  status.setAttribute('aria-live', 'polite');
  return [deleteButton(place, status), status];
};

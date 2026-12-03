import { steder } from '../steder.js?v=6';
import { createBackButton, replaceSheetContent, sheet, sheetContent } from './panel.js';
import {
  FALLBACK_ERROR,
  RATING_API,
  browserId,
  pendingChallenges,
  postJson,
  startChallenge,
  submitWithProof,
} from './community-api.js';
import { actions, state } from './state.js';
import {
  createButton,
  createElement,
  createPrivacyNote,
  formatScore,
  fullSetScoreParts,
  readStored,
  writeStored,
} from './helpers.js';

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

const PICK_PROMPT = 'Vælg bolle, ost og smør';

const communityScores = { bySlug: null, fetchedAt: 0, minimumCount: 5 };

const myRatings = () => readStored('bmo-bedom') || {};

const rememberCommunityScore = (slug, entry) => {
  if (communityScores.bySlug) communityScores.bySlug[slug] = entry;
};

const fetchCommunityScores = async () => {
  if (communityScores.bySlug && Date.now() - communityScores.fetchedAt < 60000)
    return communityScores.bySlug;
  try {
    const response = await fetch(RATING_API, { cache: 'no-store' });
    if (response.ok) {
      const data = await response.json();
      communityScores.bySlug = data.steder || {};
      communityScores.minimumCount = data.fra || communityScores.minimumCount;
      communityScores.fetchedAt = Date.now();
    }
  } catch {}
  return communityScores.bySlug || {};
};

const communityScoreText = (entry, short) => {
  if (!entry || !entry[0]) return 'Ikke bedømt af community';
  const [count, score] = entry;
  if (score == null)
    return `${count} har bedømt. Folkets score vises fra ${communityScores.minimumCount}.`;
  return short
    ? `Folkets score ${formatScore(score)} (${count})`
    : `Folkets score ${formatScore(score)} fra ${count} bedømmelser`;
};

export const showCommunityScore = async index => {
  const scores = await fetchCommunityScores();
  if (state.activePlace !== index) return;
  const place = steder[index],
    entry = scores[place.slug],
    mine = myRatings()[place.slug];
  for (const line of sheetContent.querySelectorAll('.kort-folk, .folk-linje')) {
    line.hidden = Boolean(place.lukket && !entry?.[0]);
    line.textContent =
      communityScoreText(entry, line.classList.contains('kort-folk')) +
      (mine ? `. Din: ${formatScore(mine.bmo)}` : '');
  }
};

const bmoScoreFrom = grades => {
  const core = [grades.bolle, grades.ost, grades.smor],
    weighted =
      2 * (3 * grades.bolle + 2 * grades.ost + grades.smor) -
      (Math.max(...core) - Math.min(...core));
  return Math.floor((10 * weighted + 6) / 12) / 10;
};

const fullSetScoreFrom = grades => {
  if (grades.kaffe == null || grades.sodt == null) return null;
  const all = [grades.bolle, grades.ost, grades.smor, grades.kaffe, grades.sodt],
    weighted =
      2 * (3 * grades.bolle + 2 * grades.ost + 2 * grades.sodt + grades.smor + grades.kaffe) -
      (Math.max(...all) - Math.min(...all));
  return Math.floor((10 * weighted + 9) / 18) / 10;
};

const scoreRow = title => {
  const row = createElement('div', 'score din');
  const value = createElement('b', null, '–');
  const label = createElement('span');
  const caption = createElement('small', null, PICK_PROMPT);
  label.append(createElement('strong', null, title), caption);
  const fullSet = createElement('span', 'kit');
  fullSet.hidden = true;
  row.append(value, label, fullSet);
  return { row, value, caption, fullSet };
};

const backToPlaceButton = index =>
  createBackButton(steder[index].navn, () => actions.openPlace(index, false));

const gradeFieldset = (category, label, previous) => {
  const fieldset = createElement('fieldset', 'karakter');
  const legend = createElement('legend', null, label);
  if (!REQUIRED[category]) legend.append(createElement('small', null, ' (valgfri)'));
  const options = createElement('div', 'tal6');
  for (const grade of REQUIRED[category] ? [1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6]) {
    const option = createElement('label');
    const input = createElement('input');
    Object.assign(input, { type: 'radio', name: category, value: String(grade) });
    if (!grade) input.setAttribute('aria-label', `Ingen karakter for ${label.toLowerCase()}`);
    input.checked = previous?.k?.[category] != null ? previous.k[category] === grade : !grade;
    option.append(input, createElement('span', null, grade ? String(grade) : '–'));
    options.append(option);
  }
  fieldset.append(legend, options);
  return fieldset;
};

const openRatingForm = (index, fromKeyboard) => {
  const place = steder[index],
    previous = myRatings()[place.slug];
  state.view = 'bedom';
  if (!pendingChallenges[RATING_API]) startChallenge();
  const heading = createElement('h2', null, 'Bedøm bollen');
  heading.tabIndex = -1;
  const form = createElement('form', 'bedom');
  form.noValidate = true;
  form.setAttribute('aria-label', `Bedøm bollen hos ${place.navn}`);
  const liveScore = scoreRow('Din BMO-score');
  form.append(liveScore.row);
  for (const [category, label] of RATING_CATEGORIES)
    form.append(gradeFieldset(category, label, previous));
  const priceLabel = createElement('label', 'pris-felt', 'Hvad kostede den?');
  const priceInput = createElement('input');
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
  const submitButton = createElement('button', 'ig send', submitLabel);
  submitButton.type = 'submit';
  const status = createElement('p', 'status');
  status.setAttribute('aria-live', 'polite');
  const bar = createElement('div', 'send-bar');
  bar.append(status, submitButton);
  form.append(priceLabel, createPrivacyNote(PRIVACY_TEXT), bar);

  const readGrades = () => {
    const grades = {};
    for (const category of Object.keys(REQUIRED)) {
      const value = Number(form.querySelector(`input[name="${category}"]:checked`)?.value || 0);
      grades[category] = value || null;
    }
    return grades;
  };

  const updateLiveScore = () => {
    const grades = readGrades(),
      complete = Boolean(grades.bolle && grades.ost && grades.smor);
    submitButton.disabled = !complete;
    liveScore.value.textContent = complete ? formatScore(bmoScoreFrom(grades)) : '–';
    liveScore.caption.textContent = complete ? 'ud af 6' : PICK_PROMPT;
    const fullSet = complete ? fullSetScoreFrom(grades) : null;
    liveScore.fullSet.hidden = fullSet == null;
    if (fullSet != null) liveScore.fullSet.replaceChildren(...fullSetScoreParts(fullSet));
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
    submitButton.disabled = true;
    submitButton.textContent = 'Sender…';
    status.textContent = '';
    try {
      const result = await submitWithProof({
        action: 'bedom',
        enhed: browserId(),
        sted: place.slug,
        k: grades,
        pris: price,
      });
      const ratings = myRatings();
      ratings[place.slug] = { k: grades, pris: price, bmo: result.bmo, kit: result.kit };
      writeStored('bmo-bedom', ratings);
      rememberCommunityScore(place.slug, result.folk);
      if (state.view === 'bedom' && state.activePlace === index) showThanks(index, result);
    } catch (error) {
      status.textContent = ERROR_MESSAGES[error.code] || FALLBACK_ERROR;
      submitButton.textContent = submitLabel;
      submitButton.disabled = false;
    }
  });

  replaceSheetContent(() => {
    sheet.classList.remove('kort-ind', 'som-liste');
    sheetContent.replaceChildren(
      backToPlaceButton(index),
      heading,
      createElement('p', 'sub', `${place.navn}, ${place.by}. Giv hver del 1 til 6.`),
      form,
    );
  });
  updateLiveScore();
  if (fromKeyboard) heading.focus({ preventScroll: true });
};

const showThanks = (index, result) => {
  const place = steder[index],
    latestVisit = place.besog[0];
  const heading = createElement('h2', null, 'Tak!');
  heading.tabIndex = -1;
  const score = scoreRow('Din BMO-score');
  score.value.textContent = formatScore(result.bmo);
  score.caption.textContent = 'ud af 6';
  if (result.kit != null) {
    score.fullSet.hidden = false;
    score.fullSet.append(...fullSetScoreParts(result.kit));
  }
  const facts = createElement('ul', 'fakta');
  if (latestVisit.bmo != null)
    facts.append(createElement('li', null, `Bolle med Ost gav ${formatScore(latestVisit.bmo)}`));
  facts.append(createElement('li', null, communityScoreText(result.folk, false)));
  const buttons = createElement('div', 'tak-knapper');
  const editButton = createButton('ig', 'Ret');
  editButton.addEventListener('click', e => openRatingForm(index, e.detail === 0));
  const backButton = createButton('ig alt', 'Tilbage til stedet');
  backButton.addEventListener('click', () => actions.openPlace(index, false));
  const deleteButton = createButton('ryd', 'Slet min bedømmelse');
  const status = createElement('p', 'status');
  status.setAttribute('aria-live', 'polite');
  deleteButton.addEventListener('click', async () => {
    if (!deleteButton.dataset.sikker) {
      deleteButton.dataset.sikker = '1';
      deleteButton.textContent = 'Tryk igen for at slette';
      return;
    }
    deleteButton.disabled = true;
    try {
      const deleted = await postJson({ action: 'slet', enhed: browserId(), sted: place.slug });
      const ratings = myRatings();
      delete ratings[place.slug];
      writeStored('bmo-bedom', ratings);
      rememberCommunityScore(place.slug, deleted.folk);
      actions.openPlace(index, false);
    } catch (error) {
      status.textContent = ERROR_MESSAGES[error.code] || FALLBACK_ERROR;
      deleteButton.disabled = false;
    }
  });
  buttons.append(editButton, backButton, deleteButton);
  replaceSheetContent(() =>
    sheetContent.replaceChildren(
      backToPlaceButton(index),
      heading,
      score.row,
      facts,
      buttons,
      status,
    ),
  );
  heading.focus({ preventScroll: true });
};

export const ratingButton = index => {
  const button = createButton('ig bedom-knap', 'Bedøm');
  button.addEventListener('click', e => openRatingForm(index, e.detail === 0));
  return button;
};

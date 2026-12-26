import { make, makeSvg } from '../../../assets/js/core/elements.js';
import { shareOrCopy } from '../../../assets/js/core/share.js';
import { storage } from '../../../assets/js/core/storage.js';
import { steder } from '../../../assets/js/places/place-data.js';
import {
  ABROAD,
  DISTRICTS,
  REST_OF_COPENHAGEN,
  areaOf,
  distanceInMeters,
} from '../../../assets/js/places/geography.js';
import { track } from '../../../assets/js/privacy/consent.js';
import {
  BACK_ICON,
  RESTART_ICON,
  createButton,
  createIcon,
  createProgressBar,
} from '../core/parts.js';
import { hasMap, reducedMotion } from '../core/page.js';
import { formatLongDistance } from '../core/words.js';
import { launchConfetti } from '../core/confetti.js';
import {
  deselectPlace,
  openSheet,
  replaceSheetContent,
  setAddress,
  sheet,
  sheetContent,
  updateToolbarButtons,
} from '../core/panel.js';
import { resetVote } from '../community/vote-data.js';
import { actions, state } from '../core/state.js';
import { BUN_TYPES, QUESTIONS, bunTypeFor, quiz, reasonsFor, scorePlace } from './quiz-data.js';
import { drawQuizBun } from './quiz-drawing.js';

const BUTTON_TILTS = [-0.8, 0.6, -0.4, 0.9];

const AREA_TESTS = {
  kbh: place => DISTRICTS.includes(place.by) || areaOf(place) === REST_OF_COPENHAGEN,
  aarhus: place => place.by === 'Aarhus',
  dk: place => areaOf(place) !== ABROAD,
  her: place => distanceInMeters(quiz.position, place) < 25000,
};

const showQuizView = () => {
  if (state.view === 'liste') state.listScrollTop = sheetContent.scrollTop;
  deselectPlace();
  state.view = 'quiz';
  state.cameFromList = false;
  resetVote();
  updateToolbarButtons();
  sheet.setAttribute('aria-label', 'Find din bolle');
  setAddress('#find-din-bolle');
};

const quizHeader = stepText => {
  const header = make('div', 'q-top');
  header.append(make('h2', null, 'Find din bolle'), make('p', 'q-trin', stepText));
  return header;
};

const locateUser = () =>
  new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      position => resolve({ lat: position.coords.latitude, lon: position.coords.longitude }),
      reject,
      { maximumAge: 300000, timeout: 12000 },
    ),
  );

const renderQuestion = (changedKey, fromKeyboard) => {
  const question = QUESTIONS[quiz.step];
  const section = make('section', 'quiz');
  const answerButtons = make('div', 'q-svar');
  question.answers.forEach(([value, label], i) => {
    if (value === 'her' && !navigator.geolocation) return;
    const button = createButton('q-knap', label);
    button.style.setProperty('--vip', `${BUTTON_TILTS[i]}deg`);
    button.addEventListener('click', () => chooseAnswer(question.key, value, button));
    answerButtons.append(button);
  });
  section.append(
    quizHeader(`${quiz.step + 1} af ${QUESTIONS.length}`),
    createProgressBar(QUESTIONS.length, quiz.step),
    quiz.scene,
    make('h3', 'q-spm', question.prompt),
    answerButtons,
  );
  if (quiz.step) {
    const previousButton = createButton('tilbage q-tilbage');
    previousButton.append(createIcon(BACK_ICON), 'Forrige');
    previousButton.addEventListener('click', () => {
      quiz.step--;
      delete quiz.answers[QUESTIONS[quiz.step].key];
      drawQuizBun();
      renderQuestion();
    });
    section.append(previousButton);
  }
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  drawQuizBun(changedKey);
  if (fromKeyboard) answerButtons.querySelector('button')?.focus({ preventScroll: true });
};

const chooseAnswer = async (key, value, button) => {
  if (value === 'her' && !quiz.position) {
    button.classList.add('vent');
    try {
      quiz.position = state.userPosition || (await locateUser());
    } catch {
      button.classList.remove('vent');
      button.textContent = 'Vi kunne ikke finde dig. Vælg et sted';
      button.disabled = true;
      return;
    }
  }
  if (value !== 'her' && key === 'hvor') quiz.position = null;
  quiz.answers[key] = value;
  quiz.step++;
  if (quiz.step < QUESTIONS.length) renderQuestion(key, button.matches(':focus-visible'));
  else findMatches();
};

const findMatches = () => {
  track('quiz');
  const inArea = AREA_TESTS[quiz.answers.hvor];
  const openPlaces = steder
    .map((_, i) => i)
    .filter(i => !steder[i].lukket && areaOf(steder[i]) !== ABROAD);
  let pool = openPlaces.filter(i => inArea(steder[i]));
  if (pool.length < 3) pool = openPlaces;
  quiz.topPicks = pool
    .map(i => ({ index: i, score: scorePlace(steder[i]) }))
    .filter(pick => pick.score != null)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const section = make('section', 'quiz q-leder');
  section.append(
    quizHeader('Et øjeblik'),
    quiz.scene,
    make('h3', 'q-spm', `Vi smager os igennem ${pool.length} boller`),
  );
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  drawQuizBun('hvor');
  if (reducedMotion.matches) return showQuizResult(0);
  quiz.scene
    .animate(
      {
        transform: [
          'rotate(0)',
          'rotate(-5deg) scale(1.04)',
          'rotate(5deg) scale(1.06)',
          'rotate(-4deg) scale(1.04)',
          'rotate(3deg)',
          'rotate(0)',
        ],
      },
      { duration: 1300, delay: 450, easing: 'ease-in-out' },
    )
    .finished.then(() => showQuizResult(0));
};

const shareResultButton = (typeName, place) => {
  const button = createButton('ig alt', 'Del');
  button.addEventListener('click', async () => {
    const text = `Jeg er ${typeName.toLocaleLowerCase('da')}, og min bolle med ost er ${place.navn}. Find din:`;
    const url = `${location.origin}/kort/#find-din-bolle`;
    if ((await shareOrCopy({ title: 'Find din bolle', text, url }, `${text} ${url}`)) !== 'copied')
      return;
    button.textContent = 'Kopieret';
    setTimeout(() => {
      button.textContent = 'Del';
    }, 1800);
  });
  return button;
};

const createBadge = match => {
  const badge = make('b', 'q-maerke');
  badge.append(make('span', null, `${match} %`), make('small', null, 'match'));
  return badge;
};

const popBadge = badge =>
  badge.animate(
    [
      { transform: 'scale(0) rotate(-40deg)' },
      { transform: 'scale(1.15) rotate(10deg)', offset: 0.7 },
      { transform: 'rotate(8deg)' },
    ],
    { duration: 650, delay: 150, easing: 'cubic-bezier(.3,1.2,.5,1)', fill: 'backwards' },
  );

const reasonList = place => {
  const reasons = make('ul', 'fakta');
  for (const reason of reasonsFor(place)) reasons.append(make('li', null, reason));
  return reasons;
};

const bunTypeCard = (typeName, typeText) => {
  const type = make('div', 'q-type');
  type.append(
    make('small', null, 'Din bolletype'),
    make('b', null, typeName),
    make('p', null, typeText),
  );
  return type;
};

const createShowButton = placeIndex => {
  const button = createButton('ig', hasMap() ? 'Vis på kortet' : 'Se stedet');
  button.addEventListener('click', e => actions.openPlace(placeIndex, 'fly', e.detail === 0));
  return button;
};

const createNextButton = pickIndex => {
  const isLast = pickIndex >= quiz.topPicks.length - 1;
  const button = createButton('ig alt', isLast ? 'Første bud' : 'Næste bud');
  button.addEventListener('click', e =>
    showQuizResult((pickIndex + 1) % quiz.topPicks.length, e.detail === 0),
  );
  return button;
};

const createRestartButton = () => {
  const button = createButton('tilbage q-igen');
  button.append(createIcon(...RESTART_ICON), 'Tag quizzen igen');
  button.addEventListener('click', () => startQuiz(true));
  return button;
};

const placeLine = place =>
  quiz.position
    ? `${place.by}, ${formatLongDistance(distanceInMeters(quiz.position, place))} væk`
    : place.by;

const saveBunType = (place, match, typeName, typeText) =>
  storage.write('bmo-bolletype', {
    type: bunTypeFor(quiz.answers),
    typeNavn: typeName,
    typeTekst: typeText,
    navn: place.navn,
    slug: place.slug,
    pct: match,
    dato: new Date().toISOString().slice(0, 10),
  });

export const showQuizResult = (pickIndex, fromKeyboard) => {
  showQuizView();
  quiz.shownPick = pickIndex;
  const pick = quiz.topPicks[pickIndex];
  if (!pick) return startQuiz();
  const place = steder[pick.index];
  const match = Math.max(41, Math.min(99, Math.round(36 + pick.score * 11)));
  const [typeName, typeText] = BUN_TYPES[bunTypeFor(quiz.answers)];
  const section = make('section', 'quiz q-res');
  const scene = make('div', 'q-res-scene');
  const badge = createBadge(match);
  const name = make('h2', 'q-navn', place.navn);
  const buttons = make('div', 'tak-knapper');
  const showButton = createShowButton(pick.index);
  scene.append(quiz.scene, badge);
  buttons.append(showButton);
  if (quiz.topPicks.length > 1) buttons.append(createNextButton(pickIndex));
  buttons.append(shareResultButton(typeName, place));
  section.append(
    quizHeader(pickIndex ? `Bud ${pickIndex + 1} af ${quiz.topPicks.length}` : 'Resultat'),
    scene,
    make('p', 'q-kicker', pickIndex ? 'Et andet godt bud' : 'Din bolle er'),
    name,
    make('p', 'sub', placeLine(place)),
    reasonList(place),
    bunTypeCard(typeName, typeText),
    buttons,
    createRestartButton(),
  );
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  openSheet();
  if (!reducedMotion.matches) popBadge(badge);
  if (!pickIndex) {
    saveBunType(place, match, typeName, typeText);
    requestAnimationFrame(() => launchConfetti(name));
  }
  if (fromKeyboard) showButton.focus({ preventScroll: true });
};

export const startQuiz = fromKeyboard => {
  quiz.answers = {};
  quiz.step = 0;
  quiz.position = null;
  if (!quiz.scene)
    quiz.scene = makeSvg('svg', {
      viewBox: '0 0 300 196',
      class: 'q-scene',
      'aria-hidden': 'true',
    });
  showQuizView();
  renderQuestion(null, fromKeyboard);
  openSheet();
};

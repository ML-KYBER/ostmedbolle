import { steder } from '../steder.js?v=6';
import {
  deselectPlace,
  openSheet,
  replaceSheetContent,
  setAddress,
  sheet,
  sheetContent,
  updateToolbarButtons,
} from './panel.js';
import { resetVote } from './vote-data.js';
import { BUN_TYPES, QUESTIONS, bunTypeFor, quiz, reasonsFor, scorePlace } from './quiz-data.js';
import { track } from '../../assets/js/consent.js';
import { drawQuizBun } from './quiz-drawing.js';
import { DISTRICTS, areaOf, distanceInMeters } from './places.js';
import { actions, state } from './state.js';
import {
  BACK_ICON,
  RESTART_ICON,
  createButton,
  createElement,
  createIcon,
  createSvgElement,
  formatLongDistance,
  launchConfetti,
  reducedMotion,
  shareOrCopy,
  writeStored,
} from './helpers.js';

const BUTTON_TILTS = [-0.8, 0.6, -0.4, 0.9];

const AREA_TESTS = {
  kbh: place => DISTRICTS.includes(place.by) || areaOf(place) === 'Resten af KBH',
  aarhus: place => place.by === 'Aarhus',
  dk: place => areaOf(place) !== 'Udlandet',
  her: place => distanceInMeters(quiz.position, place) < 25000,
};

const showQuizView = () => {
  if (state.view === 'liste') state.listScrollTop = sheetContent.scrollTop;
  deselectPlace();
  state.view = 'quiz';
  state.cameFromList = false;
  resetVote();
  sheet.classList.remove('kort-ind', 'som-liste');
  updateToolbarButtons();
  sheet.setAttribute('aria-label', 'Find din bolle');
  setAddress('#find-din-bolle');
};

const quizHeader = stepText => {
  const header = createElement('div', 'q-top');
  header.append(
    createElement('h2', null, 'Find din bolle'),
    createElement('p', 'q-trin', stepText),
  );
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
  const question = QUESTIONS[quiz.step],
    section = createElement('section', 'quiz');
  const progress = createElement('div', 'q-bar');
  for (let i = 0; i < QUESTIONS.length; i++)
    progress.append(createElement('i', i < quiz.step ? 'ok' : i === quiz.step ? 'nu' : null));
  const answerButtons = createElement('div', 'q-svar');
  question.answers.forEach(([value, label], i) => {
    if (value === 'her' && !navigator.geolocation) return;
    const button = createButton('q-knap', label);
    button.style.setProperty('--vip', `${BUTTON_TILTS[i]}deg`);
    button.addEventListener('click', () => chooseAnswer(question.key, value, button));
    answerButtons.append(button);
  });
  section.append(
    quizHeader(`${quiz.step + 1} af ${QUESTIONS.length}`),
    progress,
    quiz.scene,
    createElement('h3', 'q-spm', question.prompt),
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
  if (sheet.hidden) sheetContent.replaceChildren(section);
  else replaceSheetContent(() => sheetContent.replaceChildren(section));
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
    .filter(i => !steder[i].lukket && areaOf(steder[i]) !== 'Udlandet');
  let pool = openPlaces.filter(i => inArea(steder[i]));
  if (pool.length < 3) pool = openPlaces;
  quiz.topPicks = pool
    .map(i => ({ index: i, score: scorePlace(steder[i]) }))
    .filter(pick => pick.score != null)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const section = createElement('section', 'quiz q-leder');
  section.append(
    quizHeader('Et øjeblik'),
    quiz.scene,
    createElement('h3', 'q-spm', `Vi smager os igennem ${pool.length} boller`),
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
    const text = `Jeg er ${typeName.toLocaleLowerCase('da')}, og min bolle med ost er ${place.navn}. Find din:`,
      url = `${location.origin}/kort/#find-din-bolle`;
    if (!(await shareOrCopy({ title: 'Find din bolle', text, url }, `${text} ${url}`))) return;
    button.textContent = 'Kopieret';
    setTimeout(() => {
      button.textContent = 'Del';
    }, 1800);
  });
  return button;
};

export const showQuizResult = (pickIndex, fromKeyboard) => {
  showQuizView();
  quiz.shownPick = pickIndex;
  const pick = quiz.topPicks[pickIndex];
  if (!pick) return startQuiz();
  const place = steder[pick.index],
    match = Math.max(41, Math.min(99, Math.round(36 + pick.score * 11))),
    [typeName, typeText] = BUN_TYPES[bunTypeFor(quiz.answers)];
  const section = createElement('section', 'quiz q-res');
  const scene = createElement('div', 'q-res-scene');
  const badge = createElement('b', 'q-maerke');
  badge.append(createElement('span', null, `${match} %`), createElement('small', null, 'match'));
  scene.append(quiz.scene, badge);
  const name = createElement('h2', 'q-navn', place.navn);
  const reasons = createElement('ul', 'fakta');
  for (const reason of reasonsFor(place)) reasons.append(createElement('li', null, reason));
  const type = createElement('div', 'q-type');
  type.append(
    createElement('small', null, 'Din bolletype'),
    createElement('b', null, typeName),
    createElement('p', null, typeText),
  );
  const buttons = createElement('div', 'tak-knapper');
  const showButton = createButton('ig', 'Vis på kortet');
  showButton.addEventListener('click', e => actions.openPlace(pick.index, 'fly', e.detail === 0));
  buttons.append(showButton);
  if (quiz.topPicks.length > 1) {
    const isLast = pickIndex >= quiz.topPicks.length - 1;
    const nextButton = createButton('ig alt', isLast ? 'Første bud' : 'Næste bud');
    nextButton.addEventListener('click', e =>
      showQuizResult((pickIndex + 1) % quiz.topPicks.length, e.detail === 0),
    );
    buttons.append(nextButton);
  }
  const restartButton = createButton('tilbage q-igen');
  restartButton.append(createIcon(...RESTART_ICON), 'Tag quizzen igen');
  restartButton.addEventListener('click', () => startQuiz(true));
  buttons.append(shareResultButton(typeName, place));
  const distance = quiz.position
    ? `${formatLongDistance(distanceInMeters(quiz.position, place))} væk`
    : '';
  section.append(
    quizHeader(pickIndex ? `Bud ${pickIndex + 1} af ${quiz.topPicks.length}` : 'Resultat'),
    scene,
    createElement('p', 'q-kicker', pickIndex ? 'Et andet godt bud' : 'Din bolle er'),
    name,
    createElement('p', 'sub', [place.by, distance].filter(Boolean).join(', ')),
    reasons,
    type,
    buttons,
    restartButton,
  );
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  openSheet();
  if (!reducedMotion.matches)
    badge.animate(
      [
        { transform: 'scale(0) rotate(-40deg)' },
        { transform: 'scale(1.15) rotate(10deg)', offset: 0.7 },
        { transform: 'rotate(8deg)' },
      ],
      { duration: 650, delay: 150, easing: 'cubic-bezier(.3,1.2,.5,1)', fill: 'backwards' },
    );
  if (!pickIndex) {
    writeStored('bmo-bolletype', {
      type: bunTypeFor(quiz.answers),
      typeNavn: typeName,
      typeTekst: typeText,
      navn: place.navn,
      slug: place.slug,
      pct: match,
      dato: new Date().toISOString().slice(0, 10),
    });
    requestAnimationFrame(() => launchConfetti(name));
  }
  if (fromKeyboard) showButton.focus({ preventScroll: true });
};

export const startQuiz = fromKeyboard => {
  quiz.answers = {};
  quiz.step = 0;
  quiz.position = null;
  if (!quiz.scene)
    quiz.scene = createSvgElement('svg', {
      viewBox: '0 0 300 196',
      class: 'q-scene',
      'aria-hidden': 'true',
    });
  showQuizView();
  renderQuestion(null, fromKeyboard);
  openSheet();
};

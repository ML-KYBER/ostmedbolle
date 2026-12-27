import { consentPending } from '../privacy/consent.js';
import {
  FALLBACK_ERROR,
  postJson,
  startChallenge,
  submitWithProof,
} from '../core/proof-of-work.js';
import { storage, tabStorage } from '../core/storage.js';
import { finePointer, reducedMotion } from './config.js';
import { hero, query } from './dom.js';
import { state } from './state.js';

const API = '/api/nyhedsbrev.php';
const CALM_MS = 7000;
const TICK_MS = 250;
const SEEN = 'bmo-nyhed-vist';
const JOINED = 'bmo-nyhed';
const DECLINED = 'bmo-nyhed-nej';
const VISITS = 'bmo-besoeg';
const TRIP = 'bmo-nyhed-tur';
const WAIT_MS = 30000;
const DECLINE_MS = 183 * 24 * 3600 * 1000;
const isDone = answer => answer.ok === true;
const NAME = /^\p{L}[\p{L}\p{M}'’ .-]{0,49}$/u;

const TITLES = {
  form: 'Få bollen i indbakken',
  tak: 'Du står på listen',
  af: 'Afmeld nyhedsbrevet',
  vaek: 'Du er afmeldt',
};

const ERRORS = {
  input: 'Tjek dit fornavn og din mailadresse en gang til.',
  rate: 'Det var mange forsøg. Prøv igen om lidt.',
};

const card = query('#nyhed');
const heading = query('#nyhed-h');
const form = query('.nyhed-form');
const nameInput = query('#nyhed-fornavn');
const emailInput = query('#nyhed-mail');
const consentInput = query('#nyhed-ja');
const formError = query('.nyhed-form .nyhed-fejl');
const sendButton = query('.nyhed-send');
const answer = query('.nyhed-svar');
const answerText = query('.nyhed-svar p');
const leaveBox = query('.nyhed-af');
const leaveError = query('.nyhed-af .nyhed-fejl');
const leaveButton = query('.nyhed-afmeld');
const mailButton = query('.brev');
const policyButton = query('.nyhed-pol');

let calmFor = 0;
let leaveCode = '';
let closeTimer = 0;
let autoWanted = false;
let keyboardUse = false;
let visit = { visits: 0, since: 0 };
let returned = false;

const seenThisSession = () => tabStorage.get(SEEN) === '1';

const countVisit = () => {
  let visits = Number(storage.get(VISITS)) || 0;
  if (!tabStorage.get(TRIP)) {
    tabStorage.set(TRIP, String(Date.now()));
    visits += 1;
    storage.set(VISITS, String(visits));
  }
  return { visits, since: Number(tabStorage.get(TRIP)) || Date.now() };
};

const cameBack = () => {
  try {
    const from = new URL(document.referrer);
    return from.origin === location.origin && from.pathname !== '/';
  } catch {
    return false;
  }
};

const autoReady = () =>
  visit.visits >= 2 &&
  !document.documentElement.classList.contains('velkomst') &&
  (returned || Date.now() - visit.since >= WAIT_MS);

const declinedRecently = () => Date.now() - Number(storage.get(DECLINED) || 0) < DECLINE_MS;

const markSeen = () => tabStorage.set(SEEN, '1');

const calm = () =>
  !consentPending() &&
  !hero.main.inert &&
  state.mode === 'idle' &&
  !document.documentElement.classList.contains('husintro') &&
  !state.privacyOpen &&
  !document.querySelector('dialog:modal') &&
  !document.querySelector('#kiosk:not([hidden])') &&
  document.visibilityState === 'visible';

const show = view => {
  heading.textContent = TITLES[view];
  form.hidden = view !== 'form';
  answer.hidden = view !== 'tak' && view !== 'vaek';
  leaveBox.hidden = view !== 'af';
  formError.hidden = leaveError.hidden = true;
};

const complain = (target, message, field) => {
  target.textContent = message;
  target.hidden = false;
  if (!reducedMotion) {
    card.classList.remove('fejl');
    void card.offsetWidth;
    card.classList.add('fejl');
  }
  if (field) field.focus({ preventScroll: true });
};

const open = (view, byUser) => {
  clearTimeout(closeTimer);
  autoWanted = false;
  keyboardUse = false;
  markSeen();
  show(view);
  card.classList.remove('ud', 'vent', 'fejl');
  card.classList.toggle('lille', view === 'form' && !byUser);
  card.inert = false;
  card.hidden = false;
  mailButton.setAttribute('aria-expanded', 'true');
  if (!byUser) return;
  if (view === 'form' && finePointer) nameInput.focus({ preventScroll: true });
  else heading.focus({ preventScroll: true });
};

const close = () => {
  if (card.hidden || card.classList.contains('ud')) return;
  mailButton.setAttribute('aria-expanded', 'false');
  if (card.contains(document.activeElement)) {
    if (keyboardUse) mailButton.focus({ preventScroll: true });
    else document.activeElement.blur();
  }
  const finish = () => {
    card.hidden = true;
    card.classList.remove('ud');
  };
  if (reducedMotion) return finish();
  card.classList.add('ud');
  closeTimer = setTimeout(finish, 320);
};

const chased = () => document.documentElement.classList.contains('jagt');

const tick = () => {
  const quiet = calm() && !(chased() && (card.hidden || card.classList.contains('lille')));
  if (!card.hidden) {
    card.classList.toggle('vent', !quiet);
    card.inert = !quiet;
    return;
  }
  if (!autoWanted || !autoReady()) return;
  calmFor = quiet ? calmFor + TICK_MS : 0;
  if (calmFor >= CALM_MS) open('form', false);
};

const findMistake = (name, email) => {
  if (!NAME.test(name))
    return [name ? 'Skriv dit fornavn med bogstaver.' : 'Skriv dit fornavn.', nameInput];
  if (!email || !emailInput.checkValidity())
    return ['Skriv en mailadresse, vi kan sende til.', emailInput];
  if (!consentInput.checked) return ['Sæt flueben, hvis du vil have nyhedsbrevet.', consentInput];
  return null;
};

const confirmAddress = email => {
  const address = document.createElement('span');
  address.className = 'nyhed-adresse';
  address.textContent = `${email}.`;
  answerText.replaceChildren(
    'Vi har sendt en bekræftelse til ',
    address,
    ' Nyhedsbrevet er ikke koblet til endnu, så der kommer først mere, når det er klar.',
  );
};

const signUp = async () => {
  if (card.classList.contains('lille')) {
    card.classList.remove('lille');
    nameInput.focus({ preventScroll: true });
    return;
  }
  const name = nameInput.value.trim().replace(/\s+/g, ' ');
  const email = emailInput.value.trim();
  const mistake = findMistake(name, email);
  if (mistake) return complain(formError, ...mistake);
  formError.hidden = true;
  sendButton.disabled = true;
  sendButton.textContent = 'Et øjeblik';
  try {
    const result = await submitWithProof(
      { action: 'tilmeld', navn: name, email, ja: true },
      API,
      isDone,
    );
    storage.set(JOINED, '1');
    if (result.post === false)
      answerText.textContent =
        'Vi kunne ikke sende bekræftelsen lige nu, men du er skrevet op. Du behøver ikke gøre mere.';
    else confirmAddress(email);
    form.reset();
    show('tak');
    heading.focus({ preventScroll: true });
  } catch (error) {
    complain(formError, ERRORS[error.code] || FALLBACK_ERROR);
  }
  sendButton.disabled = false;
  sendButton.textContent = 'Skriv mig op';
};

const leave = async () => {
  leaveError.hidden = true;
  leaveButton.disabled = true;
  try {
    await postJson({ action: 'afmeld', kode: leaveCode }, API, isDone);
    storage.set(JOINED, '');
    answerText.textContent =
      'Dit navn og din mailadresse er slettet. Du kan altid skrive dig op igen.';
    show('vaek');
    heading.focus({ preventScroll: true });
  } catch (error) {
    complain(leaveError, ERRORS[error.code] || FALLBACK_ERROR);
  }
  leaveButton.disabled = false;
};

export function setupNewsletter() {
  form.addEventListener('submit', event => {
    event.preventDefault();
    signUp();
  });
  form.addEventListener('focusin', () => startChallenge(API).catch(() => {}), { once: true });
  leaveButton.addEventListener('click', leave);
  query('#nyhed .shut').addEventListener('click', close);
  mailButton.addEventListener('click', event => {
    if (!card.hidden) return close();
    open('form', true);
    keyboardUse = !event.detail;
  });
  policyButton.addEventListener('click', () => {
    query('.pol').click();
    tick();
    setTimeout(
      () =>
        query('#privat-nyhed').scrollIntoView({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'start',
        }),
      reducedMotion ? 0 : 900,
    );
  });
  card.addEventListener('pointerdown', event => event.stopPropagation());
  card.addEventListener('click', event => {
    if (event.target !== card) return;
    event.stopPropagation();
    close();
  });
  card.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') close();
  });
  addEventListener(
    'keydown',
    event => {
      if (event.key === 'Tab' && !card.hidden) keyboardUse = true;
    },
    true,
  );
  query('.nyhed-aldrig').addEventListener('click', () => {
    storage.set(DECLINED, String(Date.now()));
    close();
  });
  visit = countVisit();
  returned = cameBack();
  autoWanted = !seenThisSession() && storage.get(JOINED) !== '1' && !declinedRecently();
  const code = /^#afmeld=([0-9a-f]{48})$/.exec(location.hash);
  if (code) {
    leaveCode = code[1];
    history.replaceState(history.state, '', location.pathname + location.search);
    open('af', true);
  }
  setInterval(tick, TICK_MS);
}

import { steder } from '../kort/js/places/place-data.js';
import { readStored, writeStored } from '../kort/js/core/helpers.js';
import { setupConsent } from '../assets/js/privacy/consent.js';
import { setupSiteMenu } from '../assets/js/page/site-menu.js?v=2';
import { storage } from '../assets/js/core/utils.js';
import { renderCard } from './horoskop-card.js';
import { SIGNS, TYPE_TO_SIGN } from './horoskop-data.js';
import { copenhagenDay, horoscope, signById } from './horoskop-logic.js';
import { createOverview } from './horoskop-overview.js';
import { createPicker } from './horoskop-picker.js';
import { setupShare } from './horoskop-share.js';

setupConsent();
setupSiteMenu();

const SIGN_KEY = 'bmo-horoskop-tegn';
const QUIZ_KEY = 'bmo-bolletype';

const byId = id => document.getElementById(id);
const card = byId('horo');
const message = byId('besked');

const day = copenhagenDay();
let current = null;

const readingFor = signId => horoscope(signId, day, steder);

// The sign chosen last time, else the one the quiz points to, else the first.
const startSign = () => {
  const saved = readStored(SIGN_KEY) || storage.get(SIGN_KEY);
  if (saved && signById(saved)) return saved;
  const quiz = readStored(QUIZ_KEY);
  return TYPE_TO_SIGN[quiz?.type] ?? SIGNS[0].id;
};

const choose = (signId, fromClick) => {
  writeStored(SIGN_KEY, signId);
  picker.press(signId);
  current = readingFor(signId);
  renderCard(card, current);
  message.textContent = '';
  if (fromClick) picker.reveal(signId);
};

const picker = createPicker(byId('tegn'), signId => choose(signId, true));
const overview = createOverview(
  { section: byId('alle'), list: byId('alle-liste'), toggle: byId('alle-knap') },
  readingFor,
  signId => {
    choose(signId, true);
    overview.close();
    card.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  },
);
setupShare(byId('del'), message, () => current);

const start = startSign();
choose(start, false);
picker.centre(start);

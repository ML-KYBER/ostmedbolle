import { openConsent, setupConsent } from '../assets/js/privacy/consent.js';
import { cheeseBank } from '../assets/js/cheese/bank.js';
import { canDraw } from '../assets/js/core/graphics.js';
import { setupSiteMenu } from '../assets/js/pages/site-menu.js';
import { byId } from '../assets/js/core/elements.js';
import { giveTestsAccess } from '../assets/js/core/test-handle.js';
import { createCardTable } from './card-table.js';
import { symbolUse } from './game/art.js';
import { isNight } from './game/night.js';
import { loadSixes } from './game/sixes.js';
import { sixes } from './game/state.js';
import { createHud } from './hud/hud.js';
import { watchCards } from './hud/modal.js';
import { createRadio } from './hud/radio.js';
import { createQuay } from './quay/index.js';
import { rooms } from './rooms.js';
import { createSeaSound } from './sound/index.js';
import { arrive, backToTown } from './town.js';
import { createTrips } from './trips.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const menu = document.querySelector('.sm');

const createActions = app => (name, detail) => {
  const { hud, sound, where, voyage } = app;
  if (name === 'lyd') hud.setSound(sound.setOn(!sound.on));
  else if (name === 'hjem') {
    if (where === 'kaj') backToTown();
    else if (where === 'hav') app.toQuay('hav');
  } else if (where === 'hav' && voyage) voyage.act(name, detail);
  else if (where !== 'kaj' || !app.quay.casting) app.openCard(name, detail);
};

const restWhileHidden = app => {
  const rest = resting => {
    if (resting) app.voyage.stop();
    else app.voyage.start();
  };
  const sailing = () => app.where === 'hav' && app.voyage;
  watchCards(open => {
    if (sailing()) rest(open);
  });
  document.addEventListener('visibilitychange', () => {
    if (sailing() && !document.documentElement.classList.contains('blad-aaben'))
      rest(document.hidden);
  });
};

const ringOnlyByKey = canvas => {
  let tabbed = false;
  document.addEventListener('keydown', event => (tabbed = event.key === 'Tab'), true);
  canvas.addEventListener('focus', () => canvas.classList.toggle('uden-ring', !tabbed));
};

const followNight = app => {
  new MutationObserver(() => {
    const night = isNight();
    menu.classList.toggle('sm-nat', night);
    app.quay.setNight(night);
    app.voyage?.setNight(night);
    if (app.where === 'hav') app.voyage.ocean.stage.draw();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  menu.classList.toggle('sm-nat', isNight());
};

const loadWhenIdle = load =>
  setTimeout(() => {
    const begin = () => load().catch(() => {});
    if ('requestIdleCallback' in window) requestIdleCallback(begin, { timeout: 1500 });
    else begin();
  }, 900);

const start = () => {
  const app = {
    still,
    sound: createSeaSound(),
    depth: canDraw(['webgl2']),
    known: loadSixes(),
    where: 'kaj',
    voyage: null,
    planned: null,
    sixes: null,
    lost: false,
  };
  app.known.then(found => (app.sixes = found));

  const { sound, depth } = app;
  const act = createActions(app);
  const hud = (app.hud = createHud({ onAction: act }));
  app.radio = createRadio({ sound, still });
  for (const button of document.querySelectorAll('[data-ikon]'))
    button.append(symbolUse('ting', button.dataset.ikon));

  app.openCard = createCardTable(app);
  const { go, load, toQuay, setSail } = createTrips(app);
  app.toQuay = toQuay;
  app.quay = createQuay({
    host: rooms.kaj,
    night: isNight(),
    still,
    sound,
    onOpen: app.openCard,
    onCastOff: () => {
      if (depth) load().catch(() => {});
    },
    onReady: setSail,
    onLeave: backToTown,
  });

  restWhileHidden(app);
  ringOnlyByKey(byId('laerred'));
  document.addEventListener('cheese:change', event => hud.setBank(event.detail.bank));
  document.addEventListener('sea:change', () => hud.setSixes(sixes()));
  followNight(app);

  hud.setSound(sound.on);
  hud.setBank(cheeseBank());
  hud.setSixes(sixes());
  go('kaj');
  arrive();
  app.quay.enter({ from: 'by' });

  const { quay, radio } = app;
  giveTestsAccess('havet', { quay, hud, radio, load, setSail, go, voyage: () => app.voyage });
  if (depth) loadWhenIdle(load);
};

setupConsent();
setupSiteMenu([['Cookies og statistik', openConsent]]);
byId('genindlaes').addEventListener('click', () => location.reload());
addEventListener('pageshow', event => event.persisted && location.reload());
start();

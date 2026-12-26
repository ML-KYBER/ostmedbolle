import { easeOut } from '../../../assets/js/core/easing.js';
import { track } from '../../../assets/js/privacy/consent.js';
import { query, reducedMotion, rootElement } from '../core/page.js';
import { formatPlaceCount } from '../core/words.js';
import { map, setCreditsOpen, startCreditsTimer } from '../map/map.js';
import { closePanel, keyboardUsed, setAddress } from '../core/panel.js';
import { activePlace, showPlace } from '../places/places.js';
import { lightUnvisited, onUnvisitedChange } from '../places/unvisited.js';
import { keepDaylight } from '../core/theme.js';
import { actions, state } from '../core/state.js';
import { doorOf, loadSkylines, sunRuns, sunnySlugs } from './door-sun.js';
import { hideSunLayers, markDoor, markSelected, markSunny, showSunLayers } from './sun-layers.js';
import { CITY, addDays, dayOf, daylightOn, minutesInto, sunAt } from './sun.js';
import { createSunBar } from './sun-bar.js';
import {
  barGivesWay,
  comeClose,
  goToCity,
  isFarAway,
  isRebuilt,
  moveAbove,
  zoomIn,
} from './sun-map.js';
import { describeDoorSun } from './sun-text.js';
import { setSunClock, shownTime, sunClock } from './sun-clock.js';

const NOON = 720;
const LOW_SUN = 2.5;
const STEP = 5;
const STREET = 16.8;
const INTRO = { minutes: 150, duration: 1100 };
const PLAY_DURATION = 10000;
const TICK = 20000;
const GREETING = 6000;
const OWN_MAP_VIEWS = ['tid', 'flyv'];

const button = query('#solside');
const sourceLink = query('#kilder a[href="kilder.txt"]');
const usualSources = sourceLink.textContent;

let bar = null;
let shade = null;
let followed = null;
let motion = 0;
let ticking = 0;
let hiding = 0;
let greeting = '';
let greetingTimer = 0;
let sunnyCount = 0;
let doorShown = '';

const updateAnswer = () => {
  if (!sunClock.on) return;
  if (greeting) return bar.setAnswer(greeting, null);
  const condition = shade.condition();
  if (condition === 'failed')
    return bar.setAnswer('Skyggerne kunne ikke hentes. Prøv igen', () => shade.retry());
  if (condition === 'empty' && isFarAway())
    return bar.setAnswer('Kun København og Frederiksberg. Hop dertil', () =>
      goToCity(bar.bar, CITY),
    );
  if (condition === 'far')
    return bar.setAnswer('Zoom ind for at se skyggerne', () => zoomIn(bar.bar));
  if (followed) {
    const { navn, slug } = followed;
    return bar.setAnswer(`${navn}: ${describeDoorSun(slug).short}`, () =>
      showPlace(followed, true),
    );
  }
  if (isRebuilt()) return bar.setAnswer('De nyeste huse her er ikke med', null);
  if (!sunnyCount) return bar.setAnswer('Ingen steder i solen', null);
  bar.setAnswer(`${formatPlaceCount(sunnyCount)} i solen`, () => actions.showSunny());
};

const refresh = () => {
  const time = shownTime();
  const { apparent, azimuth } = sunAt(time);
  const sunny = sunnySlugs(time);
  const slug = (activePlace() ?? followed)?.slug ?? null;
  const door = `${slug} ${sunny.has(slug)}`;
  shade.setSun({ altitude: apparent, azimuth });
  sunnyCount = markSunny(sunny) + lightUnvisited(sunny);
  bar.setTime(sunClock.minutes);
  bar.path.setRuns(slug ? sunRuns(slug, sunClock.day) : []);
  bar.nowButton.hidden = sunClock.live || !isDaylight();
  if (door !== doorShown) markDoor(slug, sunny.has(slug));
  doorShown = door;
  updateAnswer();
};

const isDaylight = () => {
  const now = Date.now();
  const today = dayOf(now);
  const { rise, set } = daylightOn(today);
  const minutes = minutesInto(today, now);
  return minutes > rise && minutes < set;
};

const setTime = changes => {
  if (changes.day && changes.day !== sunClock.day) bar.setDay(changes.day);
  setSunClock(changes);
  refresh();
};

const stopMotion = () => {
  cancelAnimationFrame(motion);
  motion = 0;
  bar.setPlaying(false);
  bar.setBusy(false);
};

const moveSun = (from, to, duration, ease, then) => {
  bar.setBusy(true);
  const begin = performance.now();
  const step = now => {
    const share = Math.min(1, Math.max(0, now - begin) / duration);
    setTime({ minutes: from + (to - from) * ease(share), live: false });
    if (share < 1) motion = requestAnimationFrame(step);
    else {
      stopMotion();
      then?.();
    }
  };
  step(begin);
};

const play = () => {
  if (motion) return stopMotion();
  clearGreeting();
  const { rise, set } = daylightOn(sunClock.day);
  const from = sunClock.minutes > set - 20 ? rise : sunClock.minutes;
  moveSun(from, set, (PLAY_DURATION * (set - from)) / (set - rise), share => share);
  bar.setPlaying(true);
};

const clearGreeting = () => {
  clearTimeout(greetingTimer);
  greeting = '';
};

const greet = text => {
  clearGreeting();
  greeting = text;
  greetingTimer = setTimeout(() => {
    clearGreeting();
    updateAnswer();
  }, GREETING);
};

const timeNow = () => {
  const now = Date.now();
  const day = dayOf(now);
  return { day, minutes: minutesInto(day, now), live: true };
};

const firstTime = () => {
  const now = timeNow();
  if (sunAt(Date.now()).apparent >= LOW_SUN) return now;
  if (now.minutes < NOON) {
    greet('Solen er knap stået op. Her er kl. 12.');
    return { day: now.day, minutes: NOON, live: false };
  }
  greet(
    now.minutes < daylightOn(now.day).set
      ? 'Solen er på vej ned. Her er i morgen.'
      : 'Solen er gået ned. Her er i morgen.',
  );
  return { day: addDays(now.day, 1), minutes: NOON, live: false };
};

const arrive = ({ day, minutes, live }) => {
  const from = Math.max(daylightOn(day).rise, minutes - INTRO.minutes);
  if (reducedMotion.matches || from >= minutes) return setTime({ day, minutes, live });
  setTime({ day, minutes: from, live: false });
  moveSun(from, minutes, INTRO.duration, easeOut, () => setTime({ live }));
};

const tick = () => {
  if (!sunClock.live || motion || document.hidden) return;
  if (isDaylight()) setTime(timeNow());
};

const chooseDay = day => {
  stopMotion();
  clearGreeting();
  const { rise, set } = daylightOn(day);
  setTime({ day, minutes: Math.min(set, Math.max(rise, sunClock.minutes)), live: false });
};

const settle = () => {
  bar.setBusy(false);
  const { rise, set } = daylightOn(sunClock.day);
  const minutes = Math.round(sunClock.minutes / STEP) * STEP;
  if (!sunClock.live) setTime({ minutes: Math.min(set, Math.max(rise, minutes)) });
};

const viewChanged = () => {
  if (!sunClock.on) return;
  if (OWN_MAP_VIEWS.includes(state.view)) return closeSun();
  if (activePlace()) followed = null;
  markSelected();
  refresh();
};

const onEscape = e => {
  if (e.key !== 'Escape' || !sunClock.on || state.view) return;
  e.stopPropagation();
  closeSun(keyboardUsed());
};

const prepare = () => {
  if (bar) return;
  bar = createSunBar({
    onGrab() {
      stopMotion();
      clearGreeting();
      bar.setBusy(true);
    },
    onMove: minutes => setTime({ minutes, live: false }),
    onRelease: settle,
    onDay: chooseDay,
    onNow() {
      stopMotion();
      clearGreeting();
      setTime(timeNow());
    },
    onPlay: play,
    onClose: e => closeSun(e.detail === 0),
  });
  const previous = actions.routeViewChanged;
  actions.routeViewChanged = () => {
    previous?.();
    viewChanged();
  };
  map.on('moveend', updateAnswer);
  map.on('click', e => {
    const pins = { layers: ['boller', 'bunker', 'flere'] };
    if (!followed || map.queryRenderedFeatures(e.point, pins).length) return;
    followed = null;
    refresh();
  });
  onUnvisitedChange(() => sunClock.on && refresh());
  document.addEventListener('keydown', onEscape, true);
  document.addEventListener('visibilitychange', () => sunClock.on && tick());
};

const showBar = () => {
  clearTimeout(hiding);
  bar.bar.hidden = false;
  requestAnimationFrame(() => bar.bar.classList.add('ind'));
  rootElement.classList.add('sol-paa');
  button.setAttribute('aria-pressed', 'true');
  sourceLink.textContent = '© ESA, København, Frederiksberg';
};

const showSources = () => {
  if (!sunClock.on) return;
  setCreditsOpen(true);
  startCreditsTimer();
};

const showAt = place => {
  const { best } = describeDoorSun(place.slug);
  const now = timeNow();
  const isNow = best.day === now.day && Math.abs(best.minutes - now.minutes) < 1;
  clearGreeting();
  stopMotion();
  if (barGivesWay.matches) {
    closePanel();
    followed = place;
  }
  moveAbove(bar.bar, doorOf(place.slug), Math.max(map.getZoom(), STREET));
  return { ...best, live: isNow };
};

const drawDaylight = place => {
  if (state.view === 'tid' || (!place && barGivesWay.matches)) closePanel();
  shade = showSunLayers(updateAnswer);
  keepDaylight(true);
  showBar();
  track('sol');
};

const startClock = (start, place) => {
  bar.setDay(start.day);
  setSunClock({ ...start, on: true });
  ticking = setInterval(tick, TICK);
  if (!place) comeClose(bar.bar);
  if (map.isMoving()) map.once('moveend', showSources);
  else showSources();
  if (!state.view) setAddress('#sol');
};

export const openSun = async ({ place = null, fromKeyboard = false } = {}) => {
  await loadSkylines();
  prepare();
  const wasOn = sunClock.on;
  if (wasOn && !place) return;
  if (!wasOn) drawDaylight(place);
  const start = place ? showAt(place) : firstTime();
  if (!wasOn) startClock(start, place);
  arrive(start);
  if (fromKeyboard) requestAnimationFrame(() => bar.path.slider.focus({ preventScroll: true }));
};

export const closeSun = (fromKeyboard = false) => {
  if (!sunClock.on) return;
  stopMotion();
  clearGreeting();
  clearInterval(ticking);
  bar.closeDays();
  followed = null;
  doorShown = '';
  markDoor(null);
  lightUnvisited(new Set());
  hideSunLayers();
  bar.bar.classList.remove('ind');
  hiding = setTimeout(() => (bar.bar.hidden = true), reducedMotion.matches ? 0 : 300);
  rootElement.classList.remove('sol-paa');
  button.setAttribute('aria-pressed', 'false');
  sourceLink.textContent = usualSources;
  if (location.hash === '#sol') setAddress(location.pathname + location.search);
  setSunClock({ on: false, live: true });
  keepDaylight(false);
  if (fromKeyboard) button.focus({ preventScroll: true });
};

actions.closeSun = closeSun;

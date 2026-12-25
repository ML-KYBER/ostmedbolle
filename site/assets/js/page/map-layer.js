import { footer, hero, query, root, soundButton } from '../core/dom.js';
import { compactLayout, reducedMotion } from '../core/config.js';
import { clearPush, createFilm, flyPlane, pushPage, startClouds } from './map-dive.js';
import { pageTitle } from './tab-title.js';
import { track } from '../privacy/consent.js';

const mapButton = query('a[href="kort/"]'),
  mapLayer = query('.kortlag'),
  portal = query('.portal'),
  universe = query('.univers'),
  featureCards = [...document.querySelectorAll('.univers-kort a[href^="kort/#"]')];

const FEATURES = { '#sol': 'sol', '#gaet-bollen': 'gaet', '#smagsprofil': 'smag' };

let mapFrame = null,
  opener = mapButton,
  mapOpen = false,
  resolveMapReady = null,
  focusButtonOnClose = false,
  edgeTouchAt = -Infinity,
  queue = Promise.resolve();

const enqueue = task => {
  queue = queue.then(task).catch(error => console.error(error));
};

const centerOf = el => {
  const rect = el.getBoundingClientRect();
  return [rect.left + rect.width / 2, rect.top + rect.height / 2];
};

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const tellMap = (value, light) =>
  mapFrame?.contentWindow?.postMessage({ dyk: value, let: light }, location.origin);

const diveIn = async () => {
  const light = compactLayout.matches,
    buttonCenter = centerOf(opener),
    film = createFilm(light),
    wasReady = mapFrame.contentDocument?.documentElement.classList.contains('klar');
  tellMap('op', light);
  if (light) opener.animate({ scale: [1, 0.9, 1.04] }, { duration: 180, easing: 'ease-out' });
  flyPlane(film, true, light);
  const animations = pushPage(buttonCenter, true, light);
  await wait(light ? 150 : 220);
  const stop = startClouds(film, buttonCenter, true, light);
  await Promise.all([waitForMap(), wait(light ? 420 : 530)]);
  resolveMapReady = null;
  tellMap('op', light);
  if (!wasReady) await wait(light ? 350 : 500);
  showMapLayer(true);
  mapLayer.animate({ opacity: [0, 1] }, { duration: light ? 350 : 450, easing: 'ease-out' });
  tellMap('ned', light);
  await wait(light ? 250 : 350);
  stop();
  await wait(light ? 800 : 1100);
  mapHomeButton()?.animate({ scale: [1.3, 0.9, 1] }, { duration: 450, easing: 'ease-out' });
  await wait(400);
  film.remove();
  clearPush(animations);
};

const diveOut = async () => {
  const light = compactLayout.matches,
    buttonCenter = centerOf(opener),
    film = createFilm(light);
  tellMap('hiv', light);
  flyPlane(film, false, light);
  await wait(light ? 200 : 300);
  const stop = startClouds(film, buttonCenter, false, light);
  await wait(light ? 300 : 400);
  const animations = pushPage(buttonCenter, false, light);
  mapLayer.animate({ opacity: [1, 0] }, { duration: light ? 350 : 450, easing: 'ease-in' });
  showMapLayer(false);
  mapOpen = false;
  if (focusButtonOnClose) opener.focus({ preventScroll: true });
  focusButtonOnClose = false;
  await wait(light ? 350 : 450);
  stop();
  await wait(light ? 400 : 550);
  opener.animate({ scale: [0.85, 1.08, 1] }, { duration: 420, easing: 'ease-out' });
  await wait(light ? 600 : 820);
  film.remove();
  clearPush(animations);
};

const landFromMap = async () => {
  const light = compactLayout.matches,
    buttonCenter = centerOf(mapButton),
    film = createFilm(light);
  flyPlane(film, false, light);
  const stop = startClouds(film, buttonCenter, false, light);
  await wait(light ? 250 : 350);
  const animations = pushPage(buttonCenter, false, light);
  portal.animate(
    { opacity: [1, 0] },
    { duration: light ? 300 : 400, easing: 'ease-out', fill: 'forwards' },
  );
  await wait(light ? 350 : 450);
  stop();
  await wait(light ? 400 : 550);
  mapButton.animate({ scale: [0.85, 1.08, 1] }, { duration: 420, easing: 'ease-out' });
  await wait(light ? 700 : 1000);
  film.remove();
  clearPush(animations);
  for (const animation of portal.getAnimations()) animation.cancel();
};

const mapHomeButton = () => mapFrame?.contentDocument?.querySelector('.hjem') || null;

const createMapFrame = () => {
  if (mapFrame) return;
  mapFrame = document.createElement('iframe');
  mapFrame.title = 'Bollekortet';
  mapFrame.allow = 'geolocation';
  mapFrame.src = '/kort/';
  mapFrame.addEventListener('load', sendMapInsets);
  mapLayer.append(mapFrame);
};

const sendMapInsets = () => {
  if (!mapFrame?.contentWindow) return;
  const style = getComputedStyle(mapLayer);
  mapFrame.contentWindow.postMessage(
    {
      kant: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].map(
        parseFloat,
      ),
    },
    location.origin,
  );
};

const waitForMap = () =>
  new Promise(resolve => {
    if (mapFrame.contentDocument?.documentElement.classList.contains('klar')) return resolve();
    resolveMapReady = resolve;
    setTimeout(resolve, 6000);
  });

const showMapLayer = on => {
  mapLayer.classList.toggle('vis', on);
  mapLayer.inert = !on;
  hero.main.inert = footer.inert = soundButton.inert = on;
  if (universe) universe.inert = on;
  root.classList.toggle('kort', on);
  if (!on) mapFrame?.contentWindow?.postMessage('kort-skjult', location.origin);
  document.title = on ? 'Bollekortet' : pageTitle;
};

const openMap = async (instant = false) => {
  if (mapOpen) return;
  mapOpen = true;
  createMapFrame();
  if (!instant && !reducedMotion) await diveIn();
  else showMapLayer(true);
  mapFrame.contentWindow.postMessage('kort-vist', location.origin);
  mapFrame.focus();
};

const closeMap = async (instant = false) => {
  if (!mapOpen) return;
  if (!instant && !reducedMotion) return diveOut();
  showMapLayer(false);
  mapOpen = false;
  if (focusButtonOnClose) opener.focus({ preventScroll: true });
  focusButtonOnClose = false;
};

const openMapWith = async feature => {
  await openMap();
  if (!feature) return;
  await waitForMap();
  resolveMapReady = null;
  mapFrame.contentWindow.postMessage({ vis: feature }, location.origin);
};

const noteEdgeTouch = x => {
  if (x < 24 || x > innerWidth - 24) edgeTouchAt = performance.now();
};

const preloadOnPhones = () => {
  if (!compactLayout.matches || reducedMotion || navigator.connection?.saveData) return;
  const town = query('.gade');
  const castle = town ? town.querySelectorAll('.borg .uk').length : 0;
  let atCastle = 0;
  let shownFor = 0;
  const calm = () =>
    !hero.main.inert &&
    !root.classList.contains('velkomst') &&
    document.visibilityState === 'visible';
  town?.addEventListener('gade:skridt', event => {
    const here = event.detail.index < castle;
    if (here && !atCastle) atCastle = performance.now();
    if (!here) atCastle = 0;
  });
  const check = () => {
    if (mapFrame) return;
    const now = performance.now();
    shownFor = calm() ? shownFor + 500 : 0;
    if (!calm()) atCastle = 0;
    else if (!atCastle && town) {
      const index = Number(town.dataset.stop);
      if (index < castle) atCastle = now;
    }
    if (shownFor >= 6000 || (calm() && atCastle && now - atCastle >= 2000)) createMapFrame();
    else setTimeout(check, 500);
  };
  setTimeout(check, 500);
};

export function setupMapLayer() {
  preloadOnPhones();
  addEventListener('resize', sendMapInsets);
  mapButton.addEventListener('pointerenter', createMapFrame, { once: true });
  mapButton.addEventListener('focus', createMapFrame, { once: true });
  mapButton.addEventListener('pointerdown', createMapFrame, { once: true });
  addEventListener('touchstart', e => noteEdgeTouch(e.touches[0]?.clientX ?? 0), {
    passive: true,
    capture: true,
  });
  mapButton.addEventListener('click', e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (history.state?.kort) return;
    const toVote = Boolean(e.target.closest('.stemsk'));
    opener = mapButton;
    history.pushState({ kort: 1 }, '', toVote ? '/kort/#stem' : '/kort/');
    track('kort');
    enqueue(() => openMapWith(toVote ? 'stem' : ''));
  });
  for (const card of featureCards) {
    card.addEventListener('pointerenter', createMapFrame, { once: true });
    card.addEventListener('focus', createMapFrame, { once: true });
    card.addEventListener('pointerdown', createMapFrame, { once: true });
    card.addEventListener('click', e => {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (history.state?.kort) return;
      const hash = new URL(card.href).hash;
      opener = card;
      history.pushState({ kort: 1 }, '', '/kort/' + hash);
      track('kort');
      enqueue(() => openMapWith(FEATURES[hash]));
    });
  }
  addEventListener('popstate', e => {
    const swiped = performance.now() - edgeTouchAt < 1200;
    enqueue(() => (e.state?.kort ? openMap(swiped) : closeMap(swiped)));
  });
  addEventListener('message', e => {
    if (!mapFrame || e.source !== mapFrame.contentWindow || e.origin !== location.origin) return;
    if (e.data === 'kort-klar' && resolveMapReady) resolveMapReady();
    if (e.data === 'kort-kant') edgeTouchAt = performance.now();
    if (e.data === 'kort-hjem' || e.data === 'kort-hjem-tast') {
      focusButtonOnClose = e.data === 'kort-hjem-tast';
      if (history.state?.kort) history.back();
      else enqueue(closeMap);
    }
  });
  if (root.classList.contains('fra-kort'))
    enqueue(async () => {
      const byKeyboard = root.classList.contains('fra-tast');
      root.classList.remove('fra-tast');
      if (!reducedMotion) {
        await Promise.race([
          document.fonts?.ready,
          new Promise(resolve => setTimeout(resolve, 800)),
        ]);
        await new Promise(resolve => requestAnimationFrame(resolve));
        await landFromMap();
      }
      root.classList.remove('fra-kort');
      if (byKeyboard) mapButton.focus({ preventScroll: true });
    });
}

import { footer, hero, query, root, soundButton } from './dom.js';
import { compactLayout, reducedMotion } from './config.js';
import { clearPush, createFilm, flyPlane, pushPage, startClouds } from './map-dive-effects.js';
import { pageTitle } from './tab-title.js';
import { track } from './consent.js';

const mapButton = query('a[href="kort/"]'),
  mapLayer = query('.kortlag'),
  portal = query('.portal');

let mapFrame = null,
  mapOpen = false,
  resolveMapReady = null,
  focusButtonOnClose = false,
  queue = Promise.resolve();

const enqueue = task => {
  queue = queue.then(task).catch(error => console.error(error));
};

const centerOf = el => {
  const rect = el.getBoundingClientRect();
  return [rect.left + rect.width / 2, rect.top + rect.height / 2];
};

const coverRadius = ([x, y]) =>
  Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 2;

const circleClip = (radius, [x, y]) =>
  `circle(${radius}px at ${Math.round(x)}px ${Math.round(y)}px)`;

const animatePortal = (from, to, ms, easing) => {
  for (const animation of portal.getAnimations()) animation.cancel();
  return portal.animate({ clipPath: [from, to] }, { duration: ms, easing, fill: 'forwards' })
    .finished;
};

const fadePortalOut = async (under, done) => {
  portal.style.background = getComputedStyle(under).backgroundColor;
  await new Promise(resolve => setTimeout(resolve, 500));
  done();
  portal.style.background = '';
};

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const shouldDive = () => !reducedMotion && !compactLayout.matches;

const tellMap = value => mapFrame?.contentWindow?.postMessage({ dyk: value }, location.origin);

const diveIn = async () => {
  const buttonCenter = centerOf(mapButton),
    film = createFilm(),
    wasReady = mapFrame.contentDocument?.documentElement.classList.contains('klar');
  tellMap('op');
  flyPlane(film, true);
  const animations = pushPage(buttonCenter, true);
  await wait(220);
  const stop = startClouds(film, buttonCenter, true);
  await Promise.all([waitForMap(), wait(530)]);
  resolveMapReady = null;
  tellMap('op');
  if (!wasReady) await wait(500);
  showMapLayer(true);
  mapLayer.animate({ opacity: [0, 1] }, { duration: 450, easing: 'ease-out' });
  tellMap('ned');
  await wait(350);
  stop();
  await wait(1100);
  mapHomeButton()?.animate({ scale: [1.3, 0.9, 1] }, { duration: 450, easing: 'ease-out' });
  await wait(400);
  film.remove();
  clearPush(animations);
};

const diveOut = async () => {
  const buttonCenter = centerOf(mapButton),
    film = createFilm();
  tellMap('hiv');
  flyPlane(film, false);
  await wait(300);
  const stop = startClouds(film, buttonCenter, false);
  await wait(400);
  const animations = pushPage(buttonCenter, false);
  mapLayer.animate({ opacity: [1, 0] }, { duration: 450, easing: 'ease-in' });
  showMapLayer(false);
  mapOpen = false;
  if (focusButtonOnClose) mapButton.focus({ preventScroll: true });
  focusButtonOnClose = false;
  await wait(450);
  stop();
  await wait(550);
  mapButton.animate({ scale: [0.85, 1.08, 1] }, { duration: 420, easing: 'ease-out' });
  await wait(820);
  film.remove();
  clearPush(animations);
};

const mapHomeButton = () => mapFrame?.contentDocument?.querySelector('.hjem') || null;

const mapHomeCenter = () => {
  const home = mapHomeButton();
  if (!home) return [44, 44];
  const [x, y] = centerOf(home),
    frameRect = mapFrame.getBoundingClientRect();
  return [frameRect.left + x, frameRect.top + y];
};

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
  root.classList.toggle('kort', on);
  document.title = on ? 'Bollekortet' : pageTitle;
};

const openMap = async () => {
  if (mapOpen) return;
  mapOpen = true;
  createMapFrame();
  if (shouldDive()) {
    await diveIn();
    mapFrame.contentWindow.postMessage('kort-vist', location.origin);
    mapFrame.focus();
    return;
  }
  const buttonCenter = centerOf(mapButton);
  if (!reducedMotion) {
    portal.classList.add('on');
    await animatePortal(
      circleClip(0, buttonCenter),
      circleClip(coverRadius(buttonCenter), buttonCenter),
      560,
      'cubic-bezier(.25,0,.2,1)',
    );
  }
  showMapLayer(true);
  if (!reducedMotion) {
    await waitForMap();
    resolveMapReady = null;
    await animatePortal(
      circleClip(coverRadius(buttonCenter), buttonCenter),
      circleClip(0, mapHomeCenter()),
      700,
      'cubic-bezier(.65,0,.35,1)',
    );
    mapHomeButton()?.animate({ scale: [1.3, 0.9, 1] }, { duration: 450, easing: 'ease-out' });
  }
  mapFrame.contentWindow.postMessage('kort-vist', location.origin);
  mapFrame.focus();
  if (!reducedMotion) await fadePortalOut(mapLayer, () => portal.classList.remove('on'));
};

const closeMap = async () => {
  if (!mapOpen) return;
  if (shouldDive()) return diveOut();
  const homeCenter = mapHomeCenter();
  if (!reducedMotion) {
    portal.classList.add('on');
    await animatePortal(
      circleClip(0, homeCenter),
      circleClip(coverRadius(homeCenter), homeCenter),
      480,
      'cubic-bezier(.25,0,.2,1)',
    );
  }
  showMapLayer(false);
  mapOpen = false;
  if (focusButtonOnClose) mapButton.focus({ preventScroll: true });
  focusButtonOnClose = false;
  if (!reducedMotion) {
    const buttonCenter = centerOf(mapButton);
    await animatePortal(
      circleClip(coverRadius(homeCenter), homeCenter),
      circleClip(0, buttonCenter),
      640,
      'cubic-bezier(.65,0,.35,1)',
    );
    mapButton.animate({ scale: [0.85, 1.08, 1] }, { duration: 420, easing: 'ease-out' });
    await fadePortalOut(root, () => portal.classList.remove('on'));
  }
};

export function setupMapLayer() {
  addEventListener('resize', sendMapInsets);
  mapButton.addEventListener('pointerenter', createMapFrame, { once: true });
  mapButton.addEventListener('focus', createMapFrame, { once: true });
  mapButton.addEventListener('click', e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (history.state?.kort) return;
    const toVote = Boolean(e.target.closest('.stemsk'));
    history.pushState({ kort: 1 }, '', toVote ? '/kort/#stem' : '/kort/');
    track('kort');
    enqueue(async () => {
      await openMap();
      if (!toVote) return;
      await waitForMap();
      resolveMapReady = null;
      mapFrame.contentWindow.postMessage({ vis: 'stem' }, location.origin);
    });
  });
  addEventListener('popstate', e => enqueue(e.state?.kort ? openMap : closeMap));
  addEventListener('message', e => {
    if (!mapFrame || e.source !== mapFrame.contentWindow || e.origin !== location.origin) return;
    if (e.data === 'kort-klar' && resolveMapReady) resolveMapReady();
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
        const buttonCenter = centerOf(mapButton);
        await animatePortal(
          circleClip(coverRadius(buttonCenter), buttonCenter),
          circleClip(0, buttonCenter),
          640,
          'cubic-bezier(.65,0,.35,1)',
        );
      }
      if (byKeyboard) mapButton.focus({ preventScroll: true });
      if (reducedMotion) root.classList.remove('fra-kort');
      else {
        mapButton.animate({ scale: [0.85, 1.08, 1] }, { duration: 420, easing: 'ease-out' });
        await fadePortalOut(root, () => root.classList.remove('fra-kort'));
      }
    });
}

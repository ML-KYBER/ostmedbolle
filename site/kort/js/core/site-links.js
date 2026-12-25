import { map, setCreditsOpen, startCreditsTimer } from '../map/map.js';
import { PLACE_SLUGS } from '../places/places.js';
import { actions, state } from './state.js';
import { createElement, hasMap, isEmbedded, query, reducedMotion, rootElement } from './helpers.js';

const SAFE_AREA_PROPERTIES = ['--sat', '--sar', '--sab', '--sal'];
const FEATURES = {
  stem: 'openVote',
  gaet: 'openGuess',
  smag: 'openTaste',
  spoerg: 'openAskFromHash',
  sol: 'openSun',
};
const compactLayout = matchMedia('(max-width: 40rem), (max-height: 30rem) and (pointer: coarse)');
let savedCamera = null;

const placeIndexFromHash = () =>
  PLACE_SLUGS.indexOf(decodeURIComponent(location.hash.slice(1)).toLowerCase());

const openUnvisitedFromHash = () => {
  if (!/^#[a-z0-9-]+$/.test(location.hash)) return false;
  actions.openUnvisitedLink(location.hash.slice(1));
  return true;
};

const openVoteFromHash = () => {
  const match = /^#stem(?:\/([^/]+))?$/.exec(location.hash);
  if (!match) return false;
  if (match[1]) actions.openCandidate(decodeURIComponent(match[1]).toLowerCase(), 'fly');
  else if (state.view !== 'stem') actions.openVote();
  return true;
};

const openRouteFromHash = () => {
  const match = /^#rute(?:\/([^/]*))?$/.exec(location.hash);
  if (!match) return false;
  const slugs = match[1]
    ? decodeURIComponent(match[1]).toLowerCase().split('+').filter(Boolean)
    : null;
  actions.openRoute(false, slugs);
  return true;
};

const isModifiedClick = e => e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;

const cameBackFromStory = () => {
  try {
    const left = Number(sessionStorage.getItem('bmo-historie')) || 0;
    const back = performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
    if (!back || Date.now() - left > 15000) return false;
    sessionStorage.removeItem('bmo-historie');
    return true;
  } catch {
    return false;
  }
};

export const setupDeepLinks = () => {
  const backFromStory = !isEmbedded && cameBackFromStory();
  addEventListener('hashchange', () => {
    if (location.hash === '#find-din-bolle') {
      if (state.view !== 'quiz') actions.startQuiz();
      return;
    }
    if (location.hash === '#gaet-bollen') {
      if (state.view !== 'gaet') actions.openGuess();
      return;
    }
    if (location.hash === '#tidsmaskinen') {
      if (state.view !== 'tid') actions.openTimeMachine();
      return;
    }
    if (location.hash === '#smagsprofil') {
      if (state.view !== 'smag') actions.openTaste();
      return;
    }
    if (location.hash === '#sol') {
      actions.openSun();
      return;
    }
    if (/^#spoerg(=|$)/.test(location.hash)) {
      actions.openAskFromHash();
      return;
    }
    if (openVoteFromHash()) return;
    if (/^#rute(\/|$)/.test(location.hash)) {
      if (state.view !== 'rute' || location.hash !== `#rute`) openRouteFromHash();
      return;
    }
    const index = placeIndexFromHash();
    if (index >= 0) actions.openPlace(index, 'fly');
    else openUnvisitedFromHash();
  });
  map.once('load', () => {
    rootElement.classList.add('klar');
    const index = isEmbedded ? -1 : placeIndexFromHash();
    if (index >= 0) actions.openPlace(index, 'fly');
    else if (!isEmbedded && location.hash === '#find-din-bolle') actions.startQuiz();
    else if (!isEmbedded && location.hash === '#gaet-bollen') actions.openGuess();
    else if (!isEmbedded && /^#spoerg(=|$)/.test(location.hash)) actions.openAskFromHash();
    else if (!isEmbedded && location.hash === '#tidsmaskinen') actions.openTimeMachine();
    else if (!isEmbedded && location.hash === '#smagsprofil') actions.openTaste();
    else if (!isEmbedded && location.hash === '#sol') actions.openSun();
    else if (
      !isEmbedded &&
      !openVoteFromHash() &&
      !openRouteFromHash() &&
      !openUnvisitedFromHash() &&
      backFromStory
    )
      actions.showList();
    if (!hasMap() && !state.view) actions.showList();
    if (isEmbedded) parent.postMessage('kort-klar', location.origin);
    else startCreditsTimer();
  });
};

const diveCamera = (direction, light) => {
  if (direction === 'ned') {
    if (savedCamera)
      map.easeTo({ ...savedCamera, duration: light ? 1400 : 1900, easing: t => 1 - (1 - t) ** 3 });
    savedCamera = null;
    return;
  }
  if (!savedCamera) savedCamera = { center: map.getCenter(), zoom: map.getZoom() };
  const overview = {
    center: savedCamera.center,
    zoom: Math.max(savedCamera.zoom - (light ? 3 : 5.5), 1),
  };
  map.stop();
  if (direction === 'hiv')
    map.easeTo({ ...overview, duration: light ? 900 : 1200, easing: t => t * t * t });
  else map.jumpTo(overview);
};

export const setupEmbeddedPage = () => {
  addEventListener(
    'touchstart',
    e => {
      const x = e.touches[0]?.clientX ?? innerWidth / 2;
      if (x < 24 || x > innerWidth - 24) parent.postMessage('kort-kant', location.origin);
    },
    { passive: true, capture: true },
  );
  query('.hjem').addEventListener('click', e => {
    if (isModifiedClick(e)) return;
    e.preventDefault();
    parent.postMessage(e.detail ? 'kort-hjem' : 'kort-hjem-tast', location.origin);
  });
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== parent) return;
    if (Array.isArray(e.data?.kant)) {
      SAFE_AREA_PROPERTIES.forEach((property, i) =>
        rootElement.style.setProperty(property, `${Math.max(0, +e.data.kant[i] || 0)}px`),
      );
      return;
    }
    if (e.data?.dyk) {
      diveCamera(e.data.dyk, e.data.let === true);
      return;
    }
    if (FEATURES[e.data?.vis]) {
      if (e.data.vis === 'sol') actions.closePanel();
      actions[FEATURES[e.data.vis]]();
      return;
    }
    if (e.data === 'kort-skjult') {
      actions.closeSun?.();
      return;
    }
    if (e.data !== 'kort-vist') return;
    setCreditsOpen(true);
    startCreditsTimer();
  });
};

export const setupHomePortal = () => {
  const quiet = () => {};
  query('.hjem').addEventListener('click', e => {
    if (isModifiedClick(e)) return;
    e.preventDefault();
    if (query('.portal')) return;
    try {
      sessionStorage.setItem('bmo-hjem', (e.detail ? 'm' : 'k') + Date.now());
    } catch {}
    const url = e.currentTarget.href;
    if (reducedMotion.matches) {
      location.href = url;
      return;
    }
    const light = compactLayout.matches;
    let dark = false;
    try {
      dark = localStorage.getItem('bmo-mode') === 'dark';
    } catch {}
    const sky = createElement('div', dark ? 'portal mork' : 'portal');
    document.body.append(sky);
    map.on('error', quiet);
    diveCamera('hiv', light);
    sky
      .animate(
        { opacity: [0, 1] },
        { duration: light ? 650 : 800, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' },
      )
      .finished.then(() => {
        location.href = url;
      });
  });
  addEventListener('pageshow', e => {
    if (!e.persisted || !query('.portal')) return;
    query('.portal').remove();
    map.off('error', quiet);
    diveCamera('ned', compactLayout.matches);
  });
};

export const setupStoryTransition = () => {
  let toSheet = false;
  addEventListener(
    'click',
    e => {
      toSheet = Boolean(e.target.closest?.('a[href="/regnskab/"], a[href^="/indeks/"]'));
    },
    true,
  );
  addEventListener('pageshow', () => {
    toSheet = false;
  });
  addEventListener('pageswap', e => {
    if (e.viewTransition && !toSheet) e.viewTransition.skipTransition();
  });
};

export const forwardTopBarClicks = () => {
  query('.top').addEventListener('click', e => {
    if (!e.target.closest('.hjem')) query('.hjem').dispatchEvent(new MouseEvent('click', e));
  });
};

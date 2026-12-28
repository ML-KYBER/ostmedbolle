import { isPlainClick } from '../../../assets/js/core/clicks.js';
import { storage, tabStorage } from '../../../assets/js/core/storage.js';
import { easeOut } from '../../../assets/js/core/easing.js';
import { make } from '../../../assets/js/core/elements.js';
import { map, setCreditsOpen, startCreditsTimer } from '../map/map.js';
import { PLACE_SLUGS } from '../places/places.js';
import { hasMap, isEmbedded, query, reducedMotion, rootElement } from './page.js';
import { actions, state } from './state.js';

const SAFE_AREA_PROPERTIES = ['--sat', '--sar', '--sab', '--sal'];
const FEATURES = {
  stem: 'openVote',
  gaet: 'openGuess',
  smag: 'openTaste',
  spoerg: 'openAskFromHash',
  sol: 'openSun',
};
const PAGES = {
  '#find-din-bolle': { view: 'quiz', action: 'startQuiz' },
  '#gaet-bollen': { view: 'gaet', action: 'openGuess' },
  '#tidsmaskinen': { view: 'tid', action: 'openTimeMachine' },
  '#smagsprofil': { view: 'smag', action: 'openTaste' },
  '#sol': { view: 'sol', action: 'openSun' },
};
const compactLayout = matchMedia('(max-width: 40rem), (max-height: 30rem) and (pointer: coarse)');
let savedCamera = null;

const readable = text => {
  try {
    return decodeURIComponent(text).toLowerCase();
  } catch {
    return '';
  }
};

const placeIndexFromHash = () => PLACE_SLUGS.indexOf(readable(location.hash.slice(1)));

const openUnvisitedFromHash = () => {
  if (!/^#[a-z0-9-]+$/.test(location.hash)) return false;
  actions.openUnvisitedLink(location.hash.slice(1));
  return true;
};

const openAskFromHash = () => {
  if (!/^#spoerg(=|$)/.test(location.hash)) return false;
  actions.openAskFromHash();
  return true;
};

const openVoteFromHash = () => {
  const match = /^#stem(?:\/([^/]+))?$/.exec(location.hash);
  if (!match) return false;
  if (match[1]) actions.openCandidate(readable(match[1]), 'fly');
  else if (state.view !== 'stem') actions.openVote();
  return true;
};

const openRouteFromHash = () => {
  const match = /^#rute(?:\/([^/]*))?$/.exec(location.hash);
  if (!match) return false;
  const slugs = match[1] ? readable(match[1]).split('+').filter(Boolean) : null;
  actions.openRoute(false, slugs);
  return true;
};

const cameBackFromStory = () => {
  const left = Number(tabStorage.get('bmo-historie')) || 0;
  const back = performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
  if (!back || Date.now() - left > 15000) return false;
  tabStorage.remove('bmo-historie');
  return true;
};

const openFirstView = backFromStory => {
  const index = placeIndexFromHash();
  const page = PAGES[location.hash];
  if (index >= 0) actions.openPlace(index, 'fly');
  else if (page) actions[page.action]();
  else if (
    !openAskFromHash() &&
    !openVoteFromHash() &&
    !openRouteFromHash() &&
    !openUnvisitedFromHash() &&
    backFromStory
  )
    actions.showList();
};

const followHash = () => {
  const { hash } = location;
  const page = PAGES[hash];
  if (page) {
    if (state.view !== page.view) actions[page.action]();
    return;
  }
  if (openAskFromHash() || openVoteFromHash()) return;
  if (/^#rute(\/|$)/.test(hash)) {
    if (state.view !== 'rute' || hash !== '#rute') openRouteFromHash();
    return;
  }
  const index = placeIndexFromHash();
  if (index >= 0) actions.openPlace(index, 'fly');
  else openUnvisitedFromHash();
};

export const setupDeepLinks = () => {
  const backFromStory = !isEmbedded && cameBackFromStory();
  addEventListener('hashchange', followHash);
  map.once('load', () => {
    rootElement.classList.add('klar');
    if (!isEmbedded) openFirstView(backFromStory);
    if (!hasMap() && !state.view) actions.showList();
    if (isEmbedded) parent.postMessage('kort-klar', location.origin);
    else startCreditsTimer();
  });
};

const diveCamera = (direction, light) => {
  if (direction === 'ned') {
    if (savedCamera) map.easeTo({ ...savedCamera, duration: light ? 1400 : 1900, easing: easeOut });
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
    if (!isPlainClick(e)) return;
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
    if (!isPlainClick(e)) return;
    e.preventDefault();
    if (query('.portal')) return;
    tabStorage.set('bmo-hjem', (e.detail ? 'm' : 'k') + Date.now());
    const url = e.currentTarget.href;
    if (reducedMotion.matches) {
      location.href = url;
      return;
    }
    const light = compactLayout.matches;
    const dark = storage.get('bmo-mode') === 'dark';
    const sky = make('div', dark ? 'portal mork' : 'portal');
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

import { storage } from '../../../assets/js/core/storage.js';
import { shake, turnSky } from '../../../assets/js/core/day-night.js';
import { make } from '../../../assets/js/core/elements.js';
import { map } from '../map/map.js';
import { themeLayers } from '../map/style.js';
import { isDarkMode, query, reducedMotion, rootElement } from './page.js';
import { actions } from './state.js';

const themeButton = query('#tema');
let transitionRunning = false;
let daylightKept = false;

const paintLayers = night => {
  for (const layer of themeLayers(night ? 'nat' : 'dag')) {
    for (const [property, value] of Object.entries(layer.paint || {}))
      map.setPaintProperty(layer.id, property, value);
  }
};

const applyTheme = night => {
  rootElement.classList.toggle('dark', night);
  themeButton.setAttribute('aria-label', night ? 'Skift til dag' : 'Skift til nat');
  document.querySelector('meta[name="theme-color"]').content = night ? '#141B2F' : '#F9F3E8';
  if (rootElement.classList.contains('klar')) paintLayers(night);
  else map.once('load', () => paintLayers(isDarkMode()));
};

const crossfadeToTheme = async night => {
  if (!rootElement.classList.contains('klar')) return applyTheme(night);
  const mapCanvas = map.getCanvas();
  const snapshot = make('canvas', 'foto');
  let captured = false;
  await new Promise(resolve => {
    const capture = () => {
      snapshot.width = mapCanvas.width;
      snapshot.height = mapCanvas.height;
      try {
        snapshot.getContext('2d').drawImage(mapCanvas, 0, 0);
      } catch {}
      captured = true;
      resolve();
    };
    map.once('render', capture);
    map.triggerRepaint();
    setTimeout(() => {
      map.off('render', capture);
      resolve();
    }, 400);
  });
  if (captured) query('#kort').append(snapshot);
  applyTheme(night);
  await Promise.race([
    new Promise(resolve => map.once('idle', resolve)),
    new Promise(resolve => setTimeout(resolve, 700)),
  ]);
  await snapshot
    .animate({ opacity: [1, 0] }, { duration: 900, easing: 'ease-in-out', fill: 'forwards' })
    .finished.catch(() => {});
  snapshot.remove();
};

const playThemeTransition = async night => {
  transitionRunning = true;
  try {
    await turnSky({
      dark: night,
      logo: query('.hjem'),
      nextLogo: `../assets/bmo-logo${night ? '-night.webp?v=2' : '.webp'}`,
      orb: query(night ? '#maane' : '#sol').content.firstElementChild.cloneNode(true),
      lift: '-.5rem',
      depth: 'perspective(20rem) ',
      glow: 4,
      recolor: () => crossfadeToTheme(night),
    });
  } catch {
    if (isDarkMode() !== night) applyTheme(night);
  } finally {
    query('#kort .foto')?.remove();
    transitionRunning = false;
    syncThemeFromStorage();
  }
};

const wantsNight = () => !daylightKept && storage.get('bmo-mode') === 'dark';

const syncThemeFromStorage = () => {
  const night = wantsNight();
  if (night !== isDarkMode()) applyTheme(night);
};

export const keepDaylight = keep => {
  daylightKept = keep;
  const night = wantsNight();
  if (transitionRunning || night === isDarkMode()) return;
  if (reducedMotion.matches) applyTheme(night);
  else crossfadeToTheme(night);
};

export const setupTheme = () => {
  themeButton.setAttribute('aria-label', isDarkMode() ? 'Skift til dag' : 'Skift til nat');
  themeButton.addEventListener('click', () => {
    if (transitionRunning) {
      shake(themeButton);
      return;
    }
    const night = !isDarkMode();
    storage.set('bmo-mode', night ? 'dark' : 'light');
    if (daylightKept) {
      actions.closeSun();
      return;
    }
    if (reducedMotion.matches) applyTheme(night);
    else playThemeTransition(night);
  });
  addEventListener('storage', e => {
    if (e.key === 'bmo-mode') syncThemeFromStorage();
  });
  addEventListener('pageshow', e => {
    if (e.persisted) syncThemeFromStorage();
  });
};

import { map } from '../map/map.js';
import { themeLayers } from '../map/style.js';
import { actions } from './state.js';
import { createElement, isDarkMode, query, reducedMotion, rootElement } from './helpers.js';

const themeButton = query('#tema');
let transitionRunning = false,
  daylightKept = false;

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
  const mapCanvas = map.getCanvas(),
    snapshot = createElement('canvas', 'foto');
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

const addStars = (sky, centre) => {
  const width = innerWidth,
    height = innerHeight;
  const stars = Array.from(
    { length: Math.round(Math.min(Math.max((width * height) / 50000, 10), 26)) },
    () => [Math.random() * width, Math.random() * height],
  );
  const distanceToCentre = ([x, y]) => Math.hypot(x - centre[0], y - centre[1]);
  stars
    .sort((a, b) => distanceToCentre(a) - distanceToCentre(b))
    .forEach(([x, y], i) => {
      const star = createElement('i', 'star');
      star.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
      star.style.setProperty('--z', `${Math.round(6 + Math.random() * 12)}px`);
      star.style.animationDelay = `-${(Math.random() * 1.2).toFixed(2)}s`;
      sky.append(star);
      star.animate(
        [
          { scale: 0, rotate: '-90deg' },
          { scale: 1.35, rotate: '0deg', offset: 0.4 },
          { scale: 1, rotate: '0deg' },
        ],
        {
          delay: 900 + (i / stars.length) * 1100 + Math.random() * 150,
          duration: 650,
          easing: 'cubic-bezier(.3,.7,.4,1)',
          fill: 'forwards',
        },
      );
      star.animate(
        { scale: [1, 0] },
        {
          delay: 3000 + i * 15,
          duration: 450,
          easing: 'cubic-bezier(.5,0,.75,0)',
          fill: 'forwards',
        },
      );
    });
};

const playThemeTransition = async night => {
  transitionRunning = true;
  const homeLink = query('.hjem'),
    sky = createElement('div', night ? 'sky' : 'sky am'),
    glow = createElement('i', 'glow'),
    orb = query(night ? '#maane' : '#sol').content.firstElementChild.cloneNode(true),
    startTime = performance.now();
  const waitUntil = ms =>
    new Promise(resolve => setTimeout(resolve, ms - (performance.now() - startTime)));
  const flipLogo = async swap => {
    const firstHalf = homeLink.animate(
      {
        transform: [
          'perspective(20rem) translateY(0) rotateY(0deg)',
          'perspective(20rem) translateY(-.5rem) rotateY(90deg)',
        ],
      },
      { duration: 420, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards', composite: 'add' },
    );
    await firstHalf.finished;
    swap();
    const secondHalf = homeLink.animate(
      {
        transform: [
          'perspective(20rem) translateY(-.5rem) rotateY(-90deg)',
          'perspective(20rem) translateY(0) rotateY(0deg)',
        ],
      },
      { duration: 750, easing: 'cubic-bezier(.25,1.6,.45,1)', composite: 'add' },
    );
    firstHalf.cancel();
    await secondHalf.finished;
  };
  try {
    const logoBox = homeLink.getBoundingClientRect(),
      centre = [logoBox.left + logoBox.width / 2, logoBox.top + logoBox.height / 2];
    const logoPreload = new Image();
    logoPreload.src = `../assets/bmo-logo${night ? '-night.webp?v=2' : '.webp'}`;
    sky.setAttribute('aria-hidden', 'true');
    sky.style.setProperty('--o', `${Math.round(logoBox.width * 4)}px`);
    glow.style.translate = `${centre[0]}px ${centre[1]}px`;
    sky.append(glow);
    document.body.append(sky);
    rootElement.classList.add(night ? 'dusk' : 'dawn');
    glow.animate(
      [
        { opacity: 0, scale: 0.3, rotate: '0deg' },
        { opacity: 1, scale: 1, offset: 0.35 },
        { opacity: 1, offset: 0.7 },
        { opacity: 0, scale: 1.15, rotate: '50deg' },
      ],
      { delay: 350, duration: 2700, easing: 'ease-in-out' },
    );
    if (night) addStars(sky, centre);
    setTimeout(() => rootElement.classList.remove('dusk', 'dawn'), 3000);
    await flipLogo(() => homeLink.prepend(orb));
    await waitUntil(1600);
    const crossfade = crossfadeToTheme(night);
    await waitUntil(2600);
    await Promise.race([
      logoPreload.decode().catch(() => {}),
      new Promise(resolve => setTimeout(resolve, 250)),
    ]);
    await flipLogo(() => orb.remove());
    await crossfade;
  } catch {
    if (isDarkMode() !== night) applyTheme(night);
  } finally {
    query('#kort .foto')?.remove();
    sky.remove();
    orb.remove();
    rootElement.classList.remove('dusk', 'dawn');
    transitionRunning = false;
    syncThemeFromStorage();
  }
};

const wantsNight = () => {
  try {
    return !daylightKept && localStorage.getItem('bmo-mode') === 'dark';
  } catch {
    return false;
  }
};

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
      themeButton.animate(
        { rotate: ['0deg', '-16deg', '13deg', '-8deg', '0deg'] },
        { duration: 420, easing: 'ease-out' },
      );
      return;
    }
    const night = !isDarkMode();
    try {
      localStorage.setItem('bmo-mode', night ? 'dark' : 'light');
    } catch {}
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

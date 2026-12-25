import { hidePlacesUnderMessage, showPlacesUnderMessage } from '../galaxy-list.js';
import { tourOrder } from '../planets.js';
import { createCameraControls } from '../scene/camera.js';
import { createScene } from '../scene/scene.js';
import { createLabels } from './labels.js';
import { createLoop } from './loop.js';
import { isCompact, parts } from './parts.js';
import { setupSearch } from './search.js';
import { closeOnSwipe, createSheets } from './sheets.js';
import { createTour } from './tour.js';

const WIDE_SCREEN = 900;
const PHONE_WIDTH = 500;
const TOUCH_HIT = 20;
const WIDE_FIT = 1.3;
const FREE_KEYS = 'input, textarea, select, #forslag, .sm, aside';

const { wrap, canvas, card, legend, legendButton } = parts;

const isPortrait = ({ width, height }) => width / height < 0.8;

const overviewDistance = (outer, size) => {
  const aspect = size.width / size.height;
  const fit = (outer * 1.18) / (Math.tan(Math.PI / 8) * Math.min(aspect, 1.75));
  const room = isPortrait(size) ? 1 : WIDE_FIT;
  return Math.min(fit * room, outer * 4.2 * room);
};

const planetAt = (screen, x, y) => {
  let best = -1;
  let bestScore = 1;
  screen.forEach((item, i) => {
    if (!item.visible) return;
    const score = Math.hypot(item.x - x, item.y - y) / Math.max(item.radius, TOUCH_HIT);
    if (score < bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
};

const linkedPlanet = planets => {
  const slug = decodeURIComponent(location.hash.slice(1)).toLowerCase();
  return planets.findIndex(planet => planet.slug === slug);
};

const watchContext = ({ galaxy, loop, resize }) => {
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    loop.setLost(true);
    parts.lost.hidden = false;
    showPlacesUnderMessage(galaxy);
    loop.stop();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    loop.setLost(false);
    parts.lost.hidden = true;
    hidePlacesUnderMessage();
    resize();
    loop.nudge();
  });
};

const setupCloseButton = ({ sheets, search, nudge }) => {
  let usesKeyboard = false;
  parts.closeCard.addEventListener('click', () => {
    const hadFocus = card.contains(document.activeElement);
    const opener = search.takeOpener();
    sheets.close();
    sheets.returnToView();
    search.clear();
    if (hadFocus && opener && usesKeyboard) opener.focus({ preventScroll: true });
    nudge();
  });
  addEventListener('pointerdown', () => (usesKeyboard = false), true);
  addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.key === 'Enter') usesKeyboard = true;
  });
};

const setupSheetButtons = ({ sheets, tour, search, toSun }) => {
  const closeCard = () => parts.closeCard.click();
  const closeLegend = () => sheets.setLegend(false);
  document.addEventListener('pointerdown', ({ target }) => {
    if (parts.searchForm.contains(target)) return;
    search.closeFromOutside();
    if (isCompact() && !legend.hidden && !legend.contains(target) && target !== legendButton)
      closeLegend();
  });
  parts.sunButton.addEventListener('click', toSun);
  parts.tourButton.addEventListener('click', tour.toggle);
  legendButton.addEventListener('click', () => sheets.setLegend(legend.hidden));
  closeOnSwipe(card, closeCard);
  closeOnSwipe(legend, closeLegend);
  addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (isCompact() && !legend.hidden) closeLegend();
    else if (sheets.selected() >= 0) closeCard();
  });
};

const watchWindow = ({ loop, resize }) => {
  for (const type of ['pointerdown', 'keydown', 'wheel'])
    addEventListener(type, loop.nudge, { passive: true, capture: true });
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) loop.stop();
    else loop.nudge();
  });
};

export const start = galaxy => {
  const { planets } = galaxy;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const size = { width: 1, height: 1 };
  const antialias = innerWidth >= PHONE_WIDTH;
  const pixelRatio = Math.min(devicePixelRatio || 1, 2);
  const scene = createScene(canvas, galaxy, { antialias, pixelRatio, still });
  const labels = createLabels(scene, galaxy, size);
  const controls = createCameraControls({
    camera: scene.camera,
    element: canvas,
    still,
    onTap: (x, y) => {
      const index = planetAt(labels.screen, x, y);
      if (index < 0) return sheets.selected() >= 0 && sheets.close();
      tour.stop();
      sheets.select(index);
    },
    onMove: () => {
      if (sheets.selected() < 0) wrap.dataset.visning = 'fri';
      loop.nudge();
    },
    onTouch: () => tour.pause(),
    ignoreKeys: FREE_KEYS,
  });
  const loop = createLoop({
    still,
    isTouring: () => tour.isRunning(),
    isMoving: () => controls.moving() || scene.moving(),
    distance: controls.distance,
    draw: (elapsed, dt, orbit) => {
      tour.advance(elapsed);
      sheets.follow();
      controls.update(dt);
      scene.update(dt, orbit);
      labels.update(sheets.selected());
    },
  });
  const { wake, nudge } = loop;
  const sheets = createSheets({
    planets,
    scene,
    controls,
    labels,
    size,
    wake,
    stopTour: () => tour.stop(),
  });
  const tour = createTour({ order: tourOrder(planets), select: sheets.select, nudge });

  const toSun = () => {
    tour.stop();
    sheets.clear();
    wrap.dataset.visning = 'overblik';
    controls.overview(overviewDistance(galaxy.outer, size), isPortrait(size));
  };
  const resize = () => {
    size.width = wrap.clientWidth;
    size.height = wrap.clientHeight;
    scene.resize(size.width, size.height);
    if (isCompact() && !card.hidden && !legend.hidden) sheets.setLegend(false);
    sheets.updateShift();
  };
  const search = setupSearch({
    planets,
    measure: labels.measure,
    wake,
    choose: planet => {
      tour.stop();
      sheets.select(planets.indexOf(planet));
    },
  });

  watchContext({ galaxy, loop, resize });
  setupCloseButton({ sheets, search, nudge });
  setupSheetButtons({ sheets, tour, search, toSun });
  watchWindow({ loop, resize });

  if (!isCompact() && innerWidth >= WIDE_SCREEN) sheets.setLegend(true);
  resize();
  controls.start(overviewDistance(galaxy.outer, size), isPortrait(size));
  sheets.updateShift();
  wrap.dataset.planeter = String(planets.length);
  const linked = linkedPlanet(planets);
  if (linked >= 0) sheets.select(linked);
  loop.run();
};

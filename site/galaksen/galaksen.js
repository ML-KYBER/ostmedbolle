import { steder } from '../kort/js/place-data.js';
import {
  buildGalaxy,
  searchPlanets,
  tourOrder,
  scoreText,
  priceText,
  dateText,
} from './planets.js';
import { createScene } from './scene.js';
import { createCameraControls } from './camera.js';
import { setupConsent } from '../assets/js/consent.js';
import { setupSiteMenu } from '../assets/js/site-menu.js?v=2';
import * as THREE from '../assets/three/three.module.min.js';

const TOUR_SECONDS = 6;
const MAX_STEP = 0.12;
const NEAR_LABELS = 8;
const WIDE_SCREEN = 900;
const PHONE_WIDTH = 500;
const TOUCH_HIT = 20;
const MIN_LABEL_FADE = 0.55;
const WIDE_FIT = 1.3;
const IDLE_MS = 12000;
const SWIPE_PIXELS = 56;
const PUBLISH_EVERY = 15;
const LANDSCAPE_PHONE = '(orientation: landscape) and (max-height: 520px)';
const PORTRAIT_PHONE = '(max-width: 699px)';

const byId = id => document.getElementById(id);
const wrap = byId('galakse'),
  canvas = byId('laerred'),
  markers = byId('maerker'),
  card = byId('sted'),
  legend = byId('forklaring'),
  legendButton = byId('forklaring-knap'),
  tourButton = byId('rundtur'),
  topbar = byId('topbar'),
  searchForm = byId('sog'),
  searchField = byId('sog-felt'),
  searchButton = byId('sog-knap'),
  suggestions = byId('forslag');

const layoutOf = () =>
  matchMedia(LANDSCAPE_PHONE).matches
    ? 'landscape'
    : matchMedia(PORTRAIT_PHONE).matches
      ? 'portrait'
      : 'desk';
const compact = () => layoutOf() !== 'desk';

const hasWebGL = () => {
  const probe = document.createElement('canvas'),
    gl = probe.getContext('webgl2') || probe.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
};

const showFallback = () => {
  byId('uden-webgl').hidden = false;
  wrap.hidden = true;
  document.querySelector('.bund').hidden = true;
};

const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

const start = () => {
  const galaxy = buildGalaxy(steder),
    { planets, rings } = galaxy,
    still = matchMedia('(prefers-reduced-motion: reduce)').matches,
    scene = createScene(canvas, galaxy, {
      antialias: innerWidth >= PHONE_WIDTH,
      pixelRatio: Math.min(devicePixelRatio || 1, 2),
      still,
    }),
    controls = createCameraControls({
      camera: scene.camera,
      element: canvas,
      still,
      onTap: (x, y) => pick(x, y),
      onMove: () => {
        if (selected < 0) wrap.dataset.visning = 'fri';
        nudge();
      },
      onTouch: () => {
        if (touring) pauseTour();
      },
      ignoreKeys: 'input, textarea, select, #forslag, .sm, aside',
    }),
    screen = planets.map(() => ({ x: 0, y: 0, distance: 0, radius: 0, visible: false })),
    point = new THREE.Vector3(),
    ringPoint = new THREE.Vector3(),
    ringScreen = { x: 0, y: 0, distance: 0, visible: false },
    planetMarkers = Array.from({ length: NEAR_LABELS + 1 }, () =>
      markers.appendChild(element('span', 'maerke')),
    ),
    ringMarkers = rings.map(ring => markers.appendChild(element('span', 'ring-navn', ring.name))),
    sunMarker = markers.appendChild(element('span', 'ring-navn sol', 'Bolle med Ost')),
    order = tourOrder(planets),
    powerSave = matchMedia('(pointer: coarse)').matches,
    taken = [];
  let selected = -1,
    touring = false,
    paused = false,
    tourStep = 0,
    tourClock = 0,
    size = { width: 1, height: 1 },
    frameId = 0,
    frames = 0,
    pending = 0,
    last = 0,
    lastInput = performance.now(),
    contextLost = false,
    topLimit = 0,
    blockers = [];

  const overviewDistance = () => {
    const aspect = size.width / size.height,
      fit = (galaxy.outer * 1.18) / (Math.tan(Math.PI / 8) * Math.min(aspect, 1.75));
    return Math.min(
      portrait() ? fit : fit * WIDE_FIT,
      galaxy.outer * 4.2 * (portrait() ? 1 : WIDE_FIT),
    );
  };

  const portrait = () => size.width / size.height < 0.8;

  const measureHud = () => {
    blockers = [
      '.topbar .hjem',
      '.topbar h1',
      '.topbar .sm',
      '.sog',
      '#forslag',
      '#sted',
      '#forklaring',
      '.knapper',
      '.fod',
    ]
      .map(selector => document.querySelector(selector))
      .filter(node => node && !node.hidden)
      .map(node => node.getBoundingClientRect())
      .filter(box => box.width > 0);
    topLimit = topbar.getBoundingClientRect().bottom;
  };

  const overlaps = (a, b) =>
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

  const sheetOpen = () => !card.hidden || !legend.hidden;

  const updateLift = () => {
    document.body.dataset.ark = sheetOpen() ? 'aaben' : '';
    measureHud();
    wake();
    const layout = layoutOf();
    if (layout !== 'portrait') {
      return scene.setLift(0, card.hidden ? 0 : (card.getBoundingClientRect().width + 16) / 2);
    }
    const top = Math.min(
      ...[...document.querySelector('.bund').children]
        .filter(child => child !== legend && child.getBoundingClientRect().height > 0)
        .map(child => child.getBoundingClientRect().top),
    );
    scene.setLift(Math.max(0, (size.height - top) / 2));
  };

  const setLegend = open => {
    legend.hidden = !open;
    legendButton.setAttribute('aria-expanded', String(open));
    if (open && compact() && selected >= 0) {
      stopTour();
      clearSelection();
      wrap.dataset.visning = 'fri';
    }
    updateLift();
  };

  const fillCard = planet => {
    byId('k-navn').textContent = planet.name;
    byId('k-by').textContent = planet.district;
    byId('k-score').textContent = `BMO-score ${scoreText(planet.score)}`;
    byId('k-pris').textContent = priceText(planet.price);
    byId('k-ost').textContent = planet.cheese ?? 'ikke oplyst';
    byId('k-dato').textContent = dateText(planet.date);
    byId('k-kort').href = `/kort/#${planet.slug}`;
    const review = byId('k-anmeldelse');
    review.hidden = !planet.instagram;
    if (planet.instagram) review.href = planet.instagram;
  };

  let viewBefore = null,
    keyboardUse = false;

  const select = index => {
    if (selected < 0) viewBefore = controls.snapshot();
    selected = index;
    const planet = planets[index];
    wrap.dataset.valgt = planet.slug;
    wrap.dataset.visning = 'valgt';
    scene.setSelected(index);
    fillCard(planet);
    card.hidden = false;
    if (compact() && !legend.hidden) setLegend(false);
    updateLift();
    scene.planetPosition(index, point);
    controls.flyTo(point, planet.radius * 6 + 5);
    history.replaceState(null, '', `${location.pathname}${location.search}#${planet.slug}`);
  };

  const clearSelection = () => {
    selected = -1;
    controls.stopFollowing();
    wrap.dataset.valgt = '';
    scene.setSelected(-1);
    card.hidden = true;
    updateLift();
    history.replaceState(null, '', location.pathname + location.search);
  };

  const stopTour = () => {
    touring = false;
    paused = false;
    tourButton.textContent = 'Rundtur';
    tourButton.setAttribute('aria-pressed', 'false');
  };

  const pauseTour = () => {
    touring = false;
    paused = true;
    tourButton.textContent = 'Fortsæt';
    tourButton.setAttribute('aria-pressed', 'false');
  };

  const startTour = () => {
    touring = true;
    nudge();
    if (!paused) tourStep = 0;
    paused = false;
    tourClock = 0;
    tourButton.textContent = 'Stop';
    tourButton.setAttribute('aria-pressed', 'true');
    select(order[tourStep]);
  };

  const toSun = () => {
    stopTour();
    clearSelection();
    wrap.dataset.visning = 'overblik';
    controls.overview(overviewDistance(), portrait());
  };

  const pick = (x, y) => {
    let best = -1,
      bestScore = Infinity;
    planets.forEach((planet, i) => {
      const item = screen[i];
      if (!item.visible) return;
      const hit = Math.max(item.radius, TOUCH_HIT),
        score = Math.hypot(item.x - x, item.y - y) / hit;
      if (score < 1 && score < bestScore) {
        best = i;
        bestScore = score;
      }
    });
    if (best < 0) {
      if (selected >= 0) {
        stopTour();
        clearSelection();
        wrap.dataset.visning = 'fri';
      }
      return;
    }
    stopTour();
    select(best);
  };

  const place = (node, x, y, opacity, above, height, keep = false) => {
    if (!node.measured) node.measured = node.offsetWidth;
    node.style.opacity = '0';
    const top = keep && above ? Math.max(y, topLimit + 14 + height) : y,
      box = {
        left: x - node.measured / 2,
        right: x + node.measured / 2,
        top: above ? top - height : top,
        bottom: above ? top : top + height,
      };
    if (
      !keep &&
      (blockers.some(item => overlaps(box, item)) || taken.some(item => overlaps(box, item)))
    )
      return;
    node.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, ${above ? -100 : 0}%)`;
    node.style.opacity = opacity.toFixed(2);
    if (opacity > 0.25) taken.push(box);
  };

  const fillMarker = (node, planet) => {
    node.dataset.slug = planet.slug;
    node.replaceChildren(planet.name);
    if (planet.price != null) node.append(element('span', 'maerke-pris', priceText(planet.price)));
    node.measured = 0;
  };

  const updateMarkers = () => {
    taken.length = 0;
    planets.forEach((_, i) => scene.project(i, screen[i]));
    ringPoint.set(0, 0, 0);
    scene.projectPoint(ringPoint, ringScreen);
    const sunNear = Math.min(1, Math.max(0, (ringScreen.distance - 30) / 40));
    if (!ringScreen.visible || sunNear === 0) sunMarker.style.opacity = '0';
    else {
      const sunRadius = (size.height * 3.6) / (2 * ringScreen.distance * Math.tan(Math.PI / 8));
      place(sunMarker, ringScreen.x, ringScreen.y - sunRadius - 14, sunNear, true, 26);
    }
    const nearest = planets
      .map((_, i) => i)
      .filter(i => screen[i].visible && i !== selected)
      .sort((a, b) => screen[a].distance - screen[b].distance)
      .slice(0, NEAR_LABELS);
    const shown = selected >= 0 ? [selected, ...nearest] : nearest;
    const placePlanet = (node, i) => {
      if (i === undefined || !screen[i].visible) {
        node.style.opacity = '0';
        return;
      }
      const item = screen[i],
        isSelected = i === selected,
        fade = isSelected ? 1 : Math.min(0.95, 1.15 - item.distance / 150);
      if (!isSelected && fade < MIN_LABEL_FADE) {
        node.style.opacity = '0';
        return;
      }
      if (node.dataset.slug !== planets[i].slug) fillMarker(node, planets[i]);
      node.classList.toggle('valgt', isSelected);
      place(node, item.x, item.y - Math.max(item.radius, 4) - 8, fade, true, 30, isSelected);
    };
    if (selected >= 0) placePlanet(planetMarkers[0], shown[0]);
    rings.forEach((ring, i) => {
      ringPoint.set(0, 0, ring.radius);
      scene.projectPoint(ringPoint, ringScreen);
      const near = Math.min(1, Math.max(0, (ringScreen.distance - 25) / 40));
      if (!ringScreen.visible || near === 0) ringMarkers[i].style.opacity = '0';
      else place(ringMarkers[i], ringScreen.x, ringScreen.y + 6, 0.9 * near, false, 16);
    });
    planetMarkers.forEach((node, slot) => {
      if (selected < 0 || slot > 0) placePlanet(node, shown[slot]);
    });
  };

  const resize = () => {
    size = { width: wrap.clientWidth, height: wrap.clientHeight };
    scene.resize(size.width, size.height);
    if (compact() && !card.hidden && !legend.hidden) setLegend(false);
    updateLift();
  };

  const publish = () => {
    wrap.dataset.loeb = frameId ? 'ja' : 'nej';
    wrap.dataset.billeder = String(frames);
    wrap.dataset.afstand = controls.state.distance.toFixed(1);
  };

  const busy = orbit => orbit || touring || pending > 0 || controls.moving() || scene.moving();

  const frame = now => {
    frameId = 0;
    pending = Math.max(0, pending - 1);
    const elapsed = (now - last) / 1000,
      dt = Math.min(MAX_STEP, elapsed),
      orbit = !still && !(powerSave && !touring && now - lastInput > IDLE_MS);
    last = now;
    if (touring) {
      tourClock += Math.min(1, elapsed);
      if (tourClock >= TOUR_SECONDS) {
        tourClock = 0;
        tourStep = (tourStep + 1) % order.length;
        select(order[tourStep]);
      }
    }
    if (selected >= 0) {
      scene.planetPosition(selected, point);
      controls.follow(point);
    }
    controls.update(dt);
    scene.update(dt, orbit);
    updateMarkers();
    frames += 1;
    if (busy(orbit)) frameId = requestAnimationFrame(frame);
    if (!frameId || frames % PUBLISH_EVERY === 0) publish();
  };

  const run = () => {
    cancelAnimationFrame(frameId);
    last = performance.now();
    pending = 3;
    frameId = requestAnimationFrame(frame);
    wrap.dataset.loeb = 'ja';
  };

  function wake() {
    pending = 3;
    if (!frameId && !document.hidden && !contextLost) run();
  }

  function nudge() {
    lastInput = performance.now();
    wake();
  }

  const openSearch = () => {
    topbar.dataset.sog = 'aaben';
    searchButton.setAttribute('aria-expanded', 'true');
    measureHud();
    searchField.focus();
  };

  const closeSearch = () => {
    topbar.dataset.sog = '';
    searchButton.setAttribute('aria-expanded', 'false');
    suggestions.hidden = true;
    searchField.value = '';
    searchField.blur();
    measureHud();
    wake();
  };

  const searchOpen = () => topbar.dataset.sog === 'aaben';

  const watchSwipe = (sheet, close) => {
    let from = null;
    const move = y => {
      if (from === null || y - from < SWIPE_PIXELS || sheet.scrollTop > 0) return;
      from = null;
      close();
    };
    const grab = sheet.querySelector('.greb');
    sheet.addEventListener('touchstart', event => (from = event.touches[0].clientY), {
      passive: true,
    });
    sheet.addEventListener('touchmove', event => move(event.touches[0].clientY), {
      passive: true,
    });
    sheet.addEventListener('touchend', () => (from = null));
    grab.addEventListener('pointerdown', event => {
      from = event.clientY;
      grab.setPointerCapture(event.pointerId);
    });
    grab.addEventListener('pointermove', event => move(event.clientY));
    grab.addEventListener('pointerup', () => (from = null));
  };

  const showSuggestions = matches => {
    suggestions.replaceChildren(
      ...matches.map(planet => {
        const item = document.createElement('li'),
          button = element('button', '', planet.name);
        button.type = 'button';
        button.dataset.slug = planet.slug;
        button.append(element('span', '', planet.district));
        item.append(button);
        return item;
      }),
    );
    suggestions.hidden = matches.length === 0;
    measureHud();
  };

  let cardOpener = null;

  const choose = planet => {
    stopTour();
    select(planets.indexOf(planet));
    if (compact()) {
      cardOpener = searchButton;
      closeSearch();
    } else {
      cardOpener = searchField;
      searchField.value = planet.name;
      suggestions.hidden = true;
    }
    card.focus({ preventScroll: true });
  };

  searchField.addEventListener('input', () =>
    showSuggestions(searchPlanets(planets, searchField.value)),
  );
  searchField.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') suggestions.querySelector('button')?.focus();
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (searchOpen()) return closeSearch();
    suggestions.hidden = true;
    searchField.value = '';
    measureHud();
  });
  searchButton.addEventListener('pointerdown', event => event.preventDefault());
  searchButton.addEventListener('click', () => (searchOpen() ? closeSearch() : openSearch()));
  searchForm.addEventListener('focusout', event => {
    if (searchOpen() && !searchField.value && !searchForm.contains(event.relatedTarget))
      closeSearch();
  });
  searchForm.addEventListener('submit', event => {
    event.preventDefault();
    const [first] = searchPlanets(planets, searchField.value);
    if (first) choose(first);
  });
  suggestions.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) choose(planets.find(planet => planet.slug === button.dataset.slug));
  });
  suggestions.addEventListener('keydown', event => {
    const buttons = [...suggestions.querySelectorAll('button')],
      at = buttons.indexOf(document.activeElement),
      next = { ArrowDown: at + 1, ArrowUp: at - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (next < 0) searchField.focus();
    else buttons[Math.min(next, buttons.length - 1)].focus();
  });
  document.addEventListener('pointerdown', event => {
    if (searchForm.contains(event.target)) return;
    if (searchOpen()) closeSearch();
    else {
      suggestions.hidden = true;
      measureHud();
    }
    if (
      compact() &&
      !legend.hidden &&
      !legend.contains(event.target) &&
      event.target !== legendButton
    )
      setLegend(false);
  });
  for (const type of ['pointerdown', 'keydown', 'wheel'])
    addEventListener(type, nudge, { passive: true, capture: true });

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    contextLost = true;
    cancelAnimationFrame(frameId);
    frameId = 0;
    byId('tabt').hidden = false;
    publish();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    byId('tabt').hidden = true;
    nudge();
  });
  byId('genindlaes').addEventListener('click', () => location.reload());

  byId('luk').addEventListener('click', () => {
    const hadFocus = card.contains(document.activeElement),
      opener = cardOpener;
    cardOpener = null;
    stopTour();
    clearSelection();
    wrap.dataset.visning = 'fri';
    if (viewBefore) controls.restore(viewBefore);
    viewBefore = null;
    searchField.value = '';
    suggestions.hidden = true;
    if (hadFocus && opener && keyboardUse) opener.focus({ preventScroll: true });
    nudge();
  });
  addEventListener('pointerdown', () => (keyboardUse = false), true);
  addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.key === 'Enter') keyboardUse = true;
  });
  byId('til-solen').addEventListener('click', toSun);
  tourButton.addEventListener('click', () => (touring ? stopTour() : startTour()));
  legendButton.addEventListener('click', () => setLegend(legend.hidden));
  watchSwipe(card, () => byId('luk').click());
  watchSwipe(legend, () => setLegend(false));
  addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (compact() && !legend.hidden) setLegend(false);
    else if (selected >= 0) byId('luk').click();
  });
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(frameId);
      frameId = 0;
      publish();
    } else nudge();
  });

  if (!compact() && innerWidth >= WIDE_SCREEN) setLegend(true);
  resize();
  controls.start(overviewDistance(), portrait());
  updateLift();
  wrap.dataset.planeter = String(planets.length);
  const linked = planets.findIndex(
    planet => planet.slug === decodeURIComponent(location.hash.slice(1)).toLowerCase(),
  );
  if (linked >= 0) select(linked);
  run();
};

setupConsent();
setupSiteMenu();

if (hasWebGL()) start();
else showFallback();

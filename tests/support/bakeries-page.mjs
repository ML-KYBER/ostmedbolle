import { gotoMap } from './map-page.mjs';
import { visitorPage } from './visitor-page.mjs';

/** What the suite about the unreviewed bakeries does on the map and reads back from it. */

const OSTERBRO = { latitude: 55.7095, longitude: 12.575 };
const SCORES = { bisgaard: [7, 4.9], 'hart-osterbro': [12, 5.3], 'bager-bosse': [2, null] };

export const until = async (page, test, arg, timeout = 15000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await page.evaluate(test, arg).catch(() => false)) return true;
    await page.waitForTimeout(50);
  }
  return false;
};

export const settled = page =>
  page.evaluate(async () => {
    const { map } = await import('/kort/js/map/map.js');
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
      end = performance.now() + 15000;
    let calm = 0;
    while (calm < 4 && performance.now() < end) {
      calm = map.isMoving() || !map.areTilesLoaded() || !map.loaded() ? 0 : calm + 1;
      await wait(60);
    }
  });

const openWith = async (
  address,
  browser,
  options,
  { hash = '', stored = {}, scores = SCORES, place = OSTERBRO } = {},
) => {
  const page = await visitorPage(browser, address, {
    device: {
      serviceWorkers: 'block',
      geolocation: place,
      permissions: ['geolocation'],
      ...options,
    },
    store: stored,
  });
  page.fetched = [];
  page.on('console', message => {
    if (/could not be loaded/.test(message.text()))
      page.problems.push(message.text().slice(0, 200));
  });
  page.on('request', request => page.fetched.push(request.url()));
  if (scores)
    await page.route('**/api/bedom.php', route =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { steder: scores, fra: 5 } })
        : route.continue(),
    );
  await gotoMap(page, address, hash);
  await settled(page);
  return page;
};

export const facts = page =>
  page.evaluate(async () => {
    const [{ map }, { unvisited }, { steder }, { state }] = await Promise.all(
      [
        '/kort/js/map/map.js',
        '/kort/js/places/unvisited.js',
        '/assets/js/places/place-data.js',
        '/kort/js/core/state.js',
      ].map(address => import(address)),
    );
    const shown = map.getLayer('flere')
      ? map.queryRenderedFeatures({ layers: ['flere'] }).map(({ properties }) => properties.i)
      : [];
    const source = map.getSource('flere')?.serialize().data.features ?? [];
    return {
      on: unvisited.on,
      stored: localStorage.getItem('bmo-kort-lag'),
      loaded: unvisited.places.length,
      drawn: source.length,
      shown: new Set(shown).size,
      title: document.querySelector('.tal').textContent,
      reviewed: steder.length,
      zoom: map.getZoom(),
      view: state.view,
      place: state.activePlace,
      unvisited: state.unvisited?.slug ?? null,
      hash: location.hash,
      wide: document.documentElement.scrollWidth > innerWidth,
    };
  });

export const flip = async (page, isPhone) => {
  const act = selector => (isPhone ? page.locator(selector).tap() : page.locator(selector).click());
  await act('#verden');
  await page.waitForSelector('.hop.ind');
  await page.waitForTimeout(300);
  await act('.hop-skift');
  await page.waitForSelector('.hop', { state: 'hidden' });
  await settled(page);
};

export const jumpTo = async (page, center, zoom) => {
  await page.evaluate(
    async ({ center, zoom }) => {
      const { map } = await import('/kort/js/map/map.js');
      map.jumpTo({ center, zoom });
    },
    { center, zoom },
  );
  await settled(page);
};

export const openPlace = (page, slug) =>
  page.evaluate(async slug => {
    const [{ loadUnvisited }, { openUnvisited }] = await Promise.all([
      import('/kort/js/places/unvisited.js'),
      import('/kort/js/places/unvisited-card.js'),
    ]);
    const places = await loadUnvisited();
    openUnvisited(
      places.find(place => place.slug === slug),
      false,
    );
  }, slug);

export const pinOf = (page, slug) =>
  page.evaluate(async slug => {
    const { map } = await import('/kort/js/map/map.js');
    const { unvisited } = await import('/kort/js/places/unvisited.js');
    const place = unvisited.places.find(one => one.slug === slug);
    const { x, y } = map.project([place.lon, place.lat]);
    const feature = map
      .getSource('flere')
      .serialize()
      .data.features.find(({ properties }) => properties.i === place.id);
    return { x, y, score: feature?.properties.s ?? null };
  }, slug);

export const visible = (page, selector) => page.locator(`#sted ${selector}:visible`).first();

export const openerFor = address => (browser, options, extra) =>
  openWith(address, browser, options, extra);

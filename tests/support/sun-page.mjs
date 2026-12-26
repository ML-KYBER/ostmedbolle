import path from 'node:path';
import { comesTrue } from './comes-true.mjs';
import { faultsOf } from './map-visitor.mjs';
import { RESULTS } from './paths.mjs';
import { openVisitor } from './visitor.mjs';

/** What the sun suite does on the map and reads back from it. */

const SHOTS = path.join(RESULTS, 'sun');

/** A visitor on the map at a given hour, and the check that nothing went wrong on the way. */
export const sunVisits = (address, check) => {
  const newPage = async (browser, options, time, store = {}) => {
    const visitor = await openVisitor(browser, address, {
      device: { serviceWorkers: 'block', ...options },
      store,
      now: time,
    });
    const { page } = visitor;
    page.faults = () => faultsOf(visitor);
    page.fetched = [];
    page.on('request', request => page.fetched.push(request.url()));
    return page;
  };
  const open = async (page, hash = '') => {
    await page.goto(`${address}/kort/${hash}`);
    await page.waitForSelector('.klar .knapper', { timeout: 30_000 });
  };
  const faultless = async (page, name) => {
    const faults = await page.faults();
    check(name, !faults.length, faults);
  };
  return { newPage, open, faultless };
};

/** Runs the jobs three at a time; one that throws is a failed check under its own name. */
export const inLanes = async (jobs, check) => {
  const next = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift())
      await job[1]().catch(error => check(job[0], false, error.message.slice(0, 600)));
  };
  await Promise.all([next(), next(), next()]);
};

export const settled = page =>
  page.evaluate(async () => {
    const [{ map }] = await Promise.all([import('/kort/js/map/map.js')]);
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
      end = performance.now() + 15000;
    let calm = 0;
    while (calm < 3 && performance.now() < end) {
      calm = map.isMoving() || !map.areTilesLoaded() ? 0 : calm + 1;
      await wait(60);
    }
  });

export const textOf = (page, selector) => page.locator(selector).first().textContent();
export const answer = page => textOf(page, '.solbar-svar');
export const clock = page => textOf(page, '.solbar-ur');
export const isOn = page =>
  page.evaluate(() => document.documentElement.classList.contains('sol-paa'));

export const answers = (page, pattern, timeout = 12000) =>
  comesTrue(
    page.waitForFunction(
      source => new RegExp(source).test(document.querySelector('.solbar-svar')?.textContent),
      pattern.source,
      { timeout },
    ),
  );

export const until = async (page, test, arg, timeout = 12000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await page.evaluate(test, arg)) return true;
    await page.waitForTimeout(40);
  }
  return false;
};

export const answersIn = (page, timeout) =>
  Promise.race([
    page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve(true)))),
    new Promise(resolve => setTimeout(resolve, timeout, false)),
  ]);

export const viewIs = (page, view) =>
  until(
    page,
    name => import('/kort/js/core/state.js').then(({ state }) => state.view === name),
    view,
  );

export const arrived = page =>
  until(page, () =>
    import('/kort/js/sun/sun-clock.js').then(
      ({ sunClock }) => sunClock.on && (sunClock.live || sunClock.minutes === 720),
    ),
  );

export const turnOn = async page => {
  await page.click('#solside');
  await page.waitForSelector('.solbar.ind', { timeout: 8000 });
  await answers(page, /steder? i solen|Ingen steder|ikke med/);
  await settled(page);
};

export const facts = page =>
  page.evaluate(async () => {
    const [{ sunClock, shownTime }, { sunnySlugs, doorOf }, { map }, { steder }, { state }] =
      await Promise.all(
        [
          '/kort/js/sun/sun-clock.js',
          '/kort/js/sun/door-sun.js',
          '/kort/js/map/map.js',
          '/assets/js/places/place-data.js',
          '/kort/js/core/state.js',
        ].map(address => import(address)),
      );
    const sunny = sunnySlugs(shownTime()),
      lit = steder.filter(place => !place.lukket && sunny.has(place.slug));
    return {
      on: sunClock.on,
      live: sunClock.live,
      day: sunClock.day,
      minutes: sunClock.minutes,
      zoom: map.getZoom(),
      centre: map.getCenter().toArray(),
      sunny: lit.length,
      marked: steder.filter((_, id) => map.getFeatureState({ source: 'steder', id })?.sol === true)
        .length,
      doors: steder.filter(place => doorOf(place.slug)).length,
      view: state.view,
      place: state.activePlace,
      hash: location.hash,
      dark: document.documentElement.classList.contains('dark'),
      shade: map.getLayer('skygge') ? map.getLayoutProperty('sol-huse', 'visibility') : 'none',
    };
  });

export const setMinutes = (page, minutes) =>
  page.evaluate(value => {
    const slider = document.querySelector('.solbar-bane input');
    slider.value = value;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }, minutes);

export const chooseDay = async (page, name) => {
  await page.click('.solbar-dag');
  await page.waitForSelector('.solbar-dage.ind');
  await page.locator('.solbar-dage .hop-valg', { hasText: name }).click();
  await page.waitForSelector('.solbar-dage', { state: 'hidden' });
};

export const dragSun = async (page, share, { release = true } = {}) => {
  const track = await page.locator('.solbar-bane').boundingBox(),
    sun = await page.locator('.solbar-sol circle').last().boundingBox(),
    y = sun.y + sun.height / 2;
  await page.mouse.move(sun.x + sun.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width * share, y, { steps: 12 });
  if (release) await page.mouse.up();
};

export const overlaps = (a, b) =>
  a &&
  b &&
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

export const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) });

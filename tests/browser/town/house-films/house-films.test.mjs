import {
  BASE,
  CARDS,
  PAGES,
  PROFILES,
  check,
  clean,
  enter,
  freed,
  open,
  rest,
  run,
  started,
  toHouse,
} from './common.mjs';

// The longest film is 3.9 s. On a busy computer Firefox has needed twice that.
const pageLimit = label => (label.startsWith('firefox') ? 8500 : 6500);

const landing = async () => {
  const { art } = await import('/assets/js/doors/scenes/art/indeks.js');
  const middle = node => {
    const box = node.getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2];
  };
  // The tag rests on its goal for 80 ms, which a slow engine can miss. So its flight is set to
  // the end while it is measured, and set back before anything is drawn.
  const atItsEnd = (badge, measure) => {
    const flights = badge
      .closest('.hus-lag')
      .getAnimations({ subtree: true })
      .filter(one => one.effect.target.contains(badge));
    const times = flights.map(one => one.currentTime);
    for (const one of flights) one.currentTime = one.effect.getComputedTiming().endTime - 1;
    const answer = measure(badge);
    for (const [at, one] of flights.entries()) one.currentTime = times[at];
    return answer;
  };
  const look = () => {
    const badge = document.querySelector(`.hus-lag svg[viewBox="${art.skilt[0]}"]`);
    const goal = document.querySelector('.sticker');
    if (badge && goal) {
      const [here, there] = [atItsEnd(badge, middle), middle(goal)];
      window.__landed = Math.round(Math.hypot(here[0] - there[0], here[1] - there[1]));
    }
    if (badge || window.__landed === undefined) requestAnimationFrame(look);
  };
  look();
};

const lit = (page, house) =>
  page.evaluate(name => {
    const link = document.querySelector(name);
    const box = link.getBoundingClientRect();
    return (
      link.closest('li').classList.contains('taendt') && box.right > 0 && box.left < innerWidth
    );
  }, `.uk.h-${house}`);

const visitPage = house => async label => {
  const visit = await open(label.split(', ')[0]);
  const { page, touch } = visit;
  await toHouse(page, house);
  const clicked = Date.now();
  await enter(visit, house);
  check(`${label}: the film starts at the click`, await started(page));
  await page.waitForURL(BASE + PAGES[house], { waitUntil: 'commit', timeout: 9000 });
  await page.waitForFunction(() => window.__film?.start, null, { timeout: 5000 });
  if (house === 'indeks') await page.evaluate(landing);
  const open_ = await freed(page);
  const took = Date.now() - clicked;
  const film = await page.evaluate(() => window.__film);
  check(
    `${label}: the film goes along to the page`,
    film.start.layer && /fra-dor/.test(film.start.classes),
    film.start,
  );
  check(`${label}: the page does not slide in from the left`, !film.slid);
  check(
    `${label}: the page is free in time`,
    open_ && took > 2300 && took < pageLimit(label),
    `${took} ms`,
  );
  if (house === 'indeks') {
    const missed = await page.evaluate(() => window.__landed);
    check(`${label}: the price tag lands on the page’s own`, missed <= 3, `${missed} px`);
  }
  await page.waitForTimeout(700);
  await clean(`${label} in`, visit);
  const home = page.locator('a[href="/"]:visible').first();
  const left = Date.now();
  await (touch ? home.tap() : home.click());
  await page.waitForURL(`${BASE}/`, { waitUntil: 'commit', timeout: 9000 });
  await page.waitForFunction(() => window.__film?.start, null, { timeout: 5000 });
  const back = await page.evaluate(() => window.__film);
  check(
    `${label}: the film goes along home`,
    back.start.layer && /fra-hus-ud/.test(back.start.classes),
    back.start,
  );
  const town = await freed(page);
  const spent = Date.now() - left;
  check(
    `${label}: the town is free in time`,
    town && spent > 1300 && spent < pageLimit(label),
    `${spent} ms`,
  );
  check(`${label}: the town does not slide in`, !(await page.evaluate(() => window.__film.slid)));
  check(`${label}: you stand at the house again`, await lit(page, house));
  const odd = await rest(page);
  check(`${label}: nothing is left stuck in the town`, odd.length === 0, odd);
  await clean(`${label} home`, visit);
  await visit.context.close();
};

/** Watches the card from inside the page, so the times do not carry the way to the test. */
const watch = (page, house) =>
  page.evaluate(name => {
    const card = document.querySelector(name);
    const seen = (window.__card = {});
    const middle = box => [box.left + box.width / 2, box.top + box.height / 2];
    const look = () => {
      const box = card.getBoundingClientRect();
      if (box.width) {
        seen.first ??= middle(box);
        if (getComputedStyle(card).opacity === '1') {
          seen.took = Math.round(performance.now() - seen.at);
          seen.last = middle(box);
          return;
        }
      }
      requestAnimationFrame(look);
    };
    const begin = () => {
      seen.at = performance.now();
      look();
    };
    addEventListener('click', begin, { capture: true, once: true });
  }, CARDS[house]);

const cardState = (page, house) =>
  page.evaluate(
    ([name, link]) => {
      const card = document.querySelector(name);
      const behind = getComputedStyle(card, card.tagName === 'DIALOG' ? '::backdrop' : '::before');
      const active = document.activeElement;
      return {
        open: card.getBoundingClientRect().width > 200,
        inside: card.contains(active),
        atHouse: active === document.querySelector(link),
        nowhere: active === document.body,
        ring: getComputedStyle(active).outlineStyle !== 'none',
        onButton: active.tagName === 'BUTTON',
        blur: behind.backdropFilter || behind.webkitBackdropFilter || 'none',
      };
    },
    [CARDS[house], `.uk.h-${house}`],
  );

const opened = (page, house) =>
  page
    .waitForFunction(() => window.__card?.last, null, { timeout: 4000 })
    .then(() => cardState(page, house));

// The card closes by its own timer, which a busy Firefox is late for.
const closeLimit = label => (label.startsWith('firefox') ? 1000 : 600);

const closed = (page, house, label) =>
  page
    .waitForFunction(
      name => !document.querySelector(name).getBoundingClientRect().width,
      CARDS[house],
      { timeout: closeLimit(label), polling: 'raf' },
    )
    .then(
      () => true,
      () => false,
    );

const byPointer = async (label, visit, house) => {
  const { page, touch } = visit;
  await watch(page, house);
  await enter(visit, house);
  const state = await opened(page, house);
  const { took, first, last } = await page.evaluate(() => window.__card);
  check(`${label}: the card is up at once`, state.open && took < 600, `${took} ms`);
  check(
    `${label}: it comes up where it lies`,
    Math.abs(first[0] - last[0]) <= 2 && Math.abs(first[1] - last[1]) <= 20,
    { first, last },
  );
  check(`${label}: nothing behind it is blurred`, state.blur === 'none', state.blur);
  check(`${label}: focus is in the card`, state.inside, state);
  check(`${label}: a press leaves no ring`, !state.ring, state);
  await page.waitForTimeout(450);
  const shut = page.locator(`${CARDS[house]} .shut`).first();
  await (touch ? shut.tap() : shut.click());
  check(`${label}: it closes at once`, await closed(page, house, label));
  const after = await cardState(page, house);
  check(`${label}: no focus is left behind after a press`, after.nowhere || after.atHouse, after);
};

const byKeys = async (label, visit, house, from) => {
  const { page } = visit;
  await page.evaluate(
    ([name, focus]) =>
      focus
        ? document.querySelector(name).focus({ preventScroll: true })
        : document.activeElement.blur(),
    [`.uk.h-${house}`, from === 'the house'],
  );
  await watch(page, house);
  await page.keyboard.press('Enter');
  const state = await opened(page, house);
  check(`${label}, Enter from ${from}: focus is in the card`, state.open && state.inside, state);
  check(
    `${label}, Enter from ${from}: a card with buttons focuses one`,
    house === 'kiosk' || state.onButton,
    state,
  );
  await page.keyboard.press('Escape');
  check(`${label}, Enter from ${from}: Esc closes at once`, await closed(page, house, label));
  await page.waitForTimeout(100);
  const after = await cardState(page, house);
  check(`${label}, Enter from ${from}: the house gets focus`, after.atHouse, after);
};

const visitCard = (house, calm) => async label => {
  const extra = calm ? { reducedMotion: 'reduce' } : {};
  const visit = await open(label.split(', ')[0], extra);
  const { page } = visit;
  await toHouse(page, house);
  await byPointer(label, visit, house);
  await page.waitForTimeout(600);
  check(`${label}: you stand at the house`, await lit(page, house));
  for (const from of ['the house', 'the street']) await byKeys(label, visit, house, from);
  const film = await page.evaluate(() => window.__film.seen);
  check(`${label}: no film`, film === 0, film);
  const odd = await rest(page);
  check(`${label}: nothing is left stuck in the town`, odd.length === 0, odd);
  await clean(label, visit);
  await visit.context.close();
};

run(
  Object.keys(PROFILES).flatMap(name => [
    ...Object.keys(PAGES).map(house => [`${name}, ${house}`, visitPage(house)]),
    ...Object.keys(CARDS).map(house => [`${name}, ${house}`, visitCard(house)]),
    ...Object.keys(CARDS).map(house => [`${name}, ${house}, calm`, visitCard(house, true)]),
  ]),
);

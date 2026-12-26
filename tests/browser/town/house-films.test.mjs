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
} from './house-films-lib.mjs';

// The longest film is 3.9 s. On a busy computer Firefox has needed 5.5 s for it.
const cardLimit = label => (label.startsWith('firefox') ? 6500 : 5200);
const comesUp = (page, house) =>
  page
    .waitForFunction(
      name => getComputedStyle(document.querySelector(name)).opacity === '1',
      CARDS[house],
      { timeout: 1000 },
    )
    .catch(() => {});

const landing = async () => {
  const { art } = await import('/assets/js/doors/scenes/art/indeks.js');
  const middle = node => {
    const box = node.getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2, box.width];
  };
  const look = () => {
    const badge = document.querySelector(`.hus-lag svg[viewBox="${art.skilt[0]}"]`);
    const goal = document.querySelector('.sticker');
    if (badge && goal && Number(getComputedStyle(badge).opacity) > 0.1) {
      const [here, there] = [middle(badge), middle(goal)];
      window.__miss = Math.round(Math.hypot(here[0] - there[0], here[1] - there[1]));
      window.__landed = Math.min(window.__landed ?? Infinity, window.__miss);
    }
    if (badge || !window.__landed) requestAnimationFrame(look);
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
  check(`${label}: the page is free in time`, open_ && took > 2300 && took < 6500, `${took} ms`);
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
  check(`${label}: the town is free in time`, town && spent > 1300 && spent < 6500, `${spent} ms`);
  check(`${label}: the town does not slide in`, !(await page.evaluate(() => window.__film.slid)));
  check(`${label}: you stand at the house again`, await lit(page, house));
  const odd = await rest(page);
  check(`${label}: nothing is left stuck in the town`, odd.length === 0, odd);
  await clean(`${label} home`, visit);
  await visit.context.close();
};

const shown = (page, house) =>
  page.evaluate(name => {
    const card = document.querySelector(name);
    const box = card.getBoundingClientRect();
    return box.width > 200 && box.height > 200 && getComputedStyle(card).opacity === '1';
  }, CARDS[house]);
const visitCard = house => async label => {
  const visit = await open(label.split(', ')[0]);
  const { page, touch } = visit;
  await toHouse(page, house);
  const clicked = Date.now();
  await enter(visit, house);
  check(`${label}: the film starts at the click`, await started(page));
  check(`${label}: the card waits for the film`, !(await shown(page, house)));
  const open_ = await freed(page);
  const took = Date.now() - clicked;
  check(
    `${label}: the card is up in time`,
    open_ && took > 2300 && took < cardLimit(label),
    `${took} ms`,
  );
  await comesUp(page, house);
  check(`${label}: the card can be seen`, await shown(page, house));
  const shut = page.locator(`${CARDS[house]} .shut`).first();
  const left = Date.now();
  await (touch ? shut.tap() : shut.click());
  await page.waitForTimeout(120);
  check(`${label}: the film also plays on the way out`, await started(page));
  const town = await freed(page);
  const spent = Date.now() - left;
  check(
    `${label}: the town is free in time`,
    town && spent > 1300 && spent < cardLimit(label),
    `${spent} ms`,
  );
  check(`${label}: the card is closed`, !(await shown(page, house)));
  check(`${label}: you stand at the house again`, await lit(page, house));
  const odd = await rest(page);
  check(`${label}: nothing is left stuck in the town`, odd.length === 0, odd);
  await clean(label, visit);
  await visit.context.close();
};

run(
  Object.keys(PROFILES).flatMap(name => [
    ...Object.keys(PAGES).map(house => [`${name}, ${house}`, visitPage(house)]),
    ...Object.keys(CARDS).map(house => [`${name}, ${house}`, visitCard(house)]),
  ]),
);

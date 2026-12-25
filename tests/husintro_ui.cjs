const {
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
} = require('./husintro_lib.cjs');

const landing = async () => {
  const { art } = await import('/assets/js/door-scenes/art/indeks.js');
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
  check(`${label}: filmen går i gang ved trykket`, await started(page));
  await page.waitForURL(BASE + PAGES[house], { waitUntil: 'commit', timeout: 9000 });
  await page.waitForFunction(() => window.__film?.start, null, { timeout: 5000 });
  if (house === 'indeks') await page.evaluate(landing);
  const open_ = await freed(page);
  const took = Date.now() - clicked;
  const film = await page.evaluate(() => window.__film);
  check(
    `${label}: filmen følger med over på siden`,
    film.start.layer && /fra-dor/.test(film.start.classes),
    film.start,
  );
  check(`${label}: siden glider ikke ind fra venstre`, !film.slid);
  check(`${label}: siden er fri i tide`, open_ && took > 2300 && took < 6500, `${took} ms`);
  if (house === 'indeks') {
    const missed = await page.evaluate(() => window.__landed);
    check(`${label}: prisen lander på sidens egen`, missed <= 3, `${missed} px`);
  }
  await page.waitForTimeout(700);
  await clean(`${label} ind`, visit);
  const home = page.locator('a[href="/"]:visible').first();
  const left = Date.now();
  await (touch ? home.tap() : home.click());
  await page.waitForURL(`${BASE}/`, { waitUntil: 'commit', timeout: 9000 });
  await page.waitForFunction(() => window.__film?.start, null, { timeout: 5000 });
  const back = await page.evaluate(() => window.__film);
  check(
    `${label}: filmen følger med hjem`,
    back.start.layer && /fra-hus-ud/.test(back.start.classes),
    back.start,
  );
  const town = await freed(page);
  const spent = Date.now() - left;
  check(`${label}: byen er fri i tide`, town && spent > 1300 && spent < 6500, `${spent} ms`);
  check(`${label}: byen glider ikke ind`, !(await page.evaluate(() => window.__film.slid)));
  check(`${label}: man står ved huset igen`, await lit(page, house));
  const odd = await rest(page);
  check(`${label}: intet hænger fast i byen`, odd.length === 0, odd);
  await clean(`${label} hjem`, visit);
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
  check(`${label}: filmen går i gang ved trykket`, await started(page));
  check(`${label}: kortet venter på filmen`, !(await shown(page, house)));
  const open_ = await freed(page);
  const took = Date.now() - clicked;
  check(`${label}: kortet er fremme i tide`, open_ && took > 2300 && took < 5200, `${took} ms`);
  check(`${label}: kortet kan ses`, await shown(page, house));
  const shut = page.locator(`${CARDS[house]} .shut`).first();
  const left = Date.now();
  await (touch ? shut.tap() : shut.click());
  await page.waitForTimeout(120);
  check(`${label}: filmen spiller også ud`, await started(page));
  const town = await freed(page);
  const spent = Date.now() - left;
  check(`${label}: byen er fri i tide`, town && spent > 1300 && spent < 5200, `${spent} ms`);
  check(`${label}: kortet er lukket`, !(await shown(page, house)));
  check(`${label}: man står ved huset igen`, await lit(page, house));
  const odd = await rest(page);
  check(`${label}: intet hænger fast i byen`, odd.length === 0, odd);
  await clean(label, visit);
  await visit.context.close();
};

run(
  'husintro_ui',
  Object.keys(PROFILES).flatMap(name => [
    ...Object.keys(PAGES).map(house => [`${name}, ${house}`, visitPage(house)]),
    ...Object.keys(CARDS).map(house => [`${name}, ${house}`, visitCard(house)]),
  ]),
);

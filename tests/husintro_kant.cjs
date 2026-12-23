const {
  BASE,
  CARDS,
  GPU,
  PAGES,
  check,
  clean,
  doorOf,
  enter,
  freed,
  launch,
  open,
  rest,
  run,
  started,
  toHouse,
} = require('./husintro_lib.cjs');

const DESK = 'chromium computer';
const PHONE = 'chromium telefon';
const at = page => page.evaluate(() => location.pathname);
const wait = (page, ms) => page.waitForTimeout(ms);
const arrive = (page, house, timeout = 9000) =>
  page.waitForURL(BASE + PAGES[house], { waitUntil: 'commit', timeout }).then(
    () => true,
    () => false,
  );
const home = async (label, visit) => {
  const odd = await rest(visit.page);
  check(`${label}: byen står, som den plejer`, odd.length === 0, odd);
  await clean(label, visit);
  await visit.context.close();
};
const stand = async (profile, house, options) => {
  const visit = await open(profile, options);
  await toHouse(visit.page, house);
  return visit;
};

const hurry = profile => async label => {
  const visit = await stand(profile, 'boers');
  const { page, touch } = visit;
  const clicked = Date.now();
  await enter(visit, 'boers');
  await started(page);
  await wait(page, 700);
  await (touch ? page.touchscreen.tap(200, 90) : page.keyboard.press('x'));
  await arrive(page, 'boers');
  await freed(page);
  const took = Date.now() - clicked;
  check(`${label}: siden er fremme før tid`, took < 2500, `${took} ms`);
  await clean(label, visit);
  await visit.context.close();
};

const cancel = (house, ms) => async label => {
  const visit = await stand(DESK, house);
  const { page } = visit;
  await enter(visit, house);
  await started(page);
  await wait(page, ms);
  await page.keyboard.press('Escape');
  const free = await freed(page, 3000);
  await wait(page, 2500);
  check(`${label}: man bliver i byen`, free && (await at(page)) === '/');
  const open_ = await page.evaluate(name => {
    const card = document.querySelector(name);
    return !!card && card.getBoundingClientRect().width > 0;
  }, CARDS[house] ?? '#findes-ikke');
  check(`${label}: kortet kommer ikke`, !open_);
  await enter(visit, house);
  check(`${label}: man kan gå ind bagefter`, await started(page));
  await wait(page, 300);
  await page.keyboard.press('Escape');
  await freed(page, 3000);
  await home(label, visit);
};

const twice = async label => {
  const visit = await stand(DESK, 'boers');
  const { page } = visit;
  const before = await page.evaluate(() => history.length);
  const spot = await doorOf(page, 'boers');
  await page.mouse.dblclick(...spot);
  await arrive(page, 'boers');
  await freed(page);
  const after = await page.evaluate(() => history.length);
  check(`${label}: siden åbner kun én gang`, after === before + 1, `${before} ${after}`);
  await clean(label, visit);
  await visit.context.close();
};

const blind = async label => {
  const visit = await stand(PHONE, 'boers');
  const { page } = visit;
  await page.addInitScript(() => {
    window.__hits = [];
    for (const kind of ['toggle', 'close', 'submit'])
      addEventListener(kind, event => window.__hits.push(kind + event.target.id), true);
    document.addEventListener('click', event => window.__hits.push(event.target.tagName));
  });
  await enter(visit, 'boers');
  await arrive(page, 'boers');
  await page.waitForFunction(() => window.__film?.start);
  const targets = await page.evaluate(() =>
    ['a[href="/"]', '.sm-knap', 'main button', 'main a']
      .map(name => document.querySelector(name)?.getBoundingClientRect())
      .filter(box => box?.width && box.top < innerHeight)
      .map(box => [box.left + box.width / 2, box.top + box.height / 2]),
  );
  for (const target of targets) await page.touchscreen.tap(...target);
  const hits = await page.evaluate(() => window.__hits);
  check(`${label}: tryk på det skjulte tæller ikke`, targets.length > 2 && !hits.length, hits);
  await freed(page);
  check(`${label}: man er på siden`, (await at(page)) === PAGES.boers);
  await wait(page, 500);
  await page.touchscreen.tap(...targets[1]);
  await wait(page, 200);
  const late = await page.evaluate(() => window.__hits.length);
  check(`${label}: bagefter virker trykket`, late > 0);
  await clean(label, visit);
  await visit.context.close();
};

const slow = (ms, back) => async label => {
  const visit = await open(DESK, { delay: { '/horoskop/': ms } });
  const { page } = visit;
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } }),
  );
  await toHouse(page, 'horoskop');
  await page.evaluate(() => {
    const begin = performance.now();
    const covered = [];
    setInterval(() => {
      covered.push([Math.round(performance.now() - begin), !!document.querySelector('.hus-lag')]);
      sessionStorage.setItem('__covered', JSON.stringify(covered));
    }, 200);
  });
  await enter(visit, 'horoskop');
  check(`${label}: siden kommer`, await arrive(page, 'horoskop', ms + 5000));
  check(`${label}: siden er fri`, await freed(page));
  const covered = await page.evaluate(() => JSON.parse(sessionStorage.getItem('__covered')));
  const waiting = covered.filter(([time]) => time > 600 && time < Math.min(ms, 7500));
  check(
    `${label}: filmen holder billedet, mens siden hentes`,
    waiting.length > 8 && waiting.every(([, layer]) => layer),
    waiting.filter(([, layer]) => !layer).slice(0, 3),
  );
  const free = covered.find(([time, layer]) => time > 600 && !layer)?.[0];
  if (back)
    check(`${label}: byen kommer igen imens`, free > 7500 && free < 11500, `${free ?? 'nej'} ms`);
  await clean(label, visit);
  await visit.context.close();
};

const turn = async label => {
  const visit = await stand(PHONE, 'boers');
  const { page } = visit;
  await enter(visit, 'boers');
  await started(page);
  await wait(page, 500);
  await page.setViewportSize({ width: 844, height: 390 });
  check(`${label}: siden kommer`, await arrive(page, 'boers'));
  check(`${label}: siden er fri`, await freed(page));
  await page.locator('a[href="/"]:visible').first().tap();
  await page.waitForURL(`${BASE}/`, { waitUntil: 'commit' });
  check(`${label}: byen er fri`, await freed(page));
  await wait(page, 800);
  await home(label, visit);
};

const seen = (page, house) =>
  page.evaluate(name => {
    const link = document.querySelector(name);
    const box = link.getBoundingClientRect();
    return (
      link.closest('li').classList.contains('taendt') &&
      box.right > 40 &&
      box.left < innerWidth - 40
    );
  }, `.uk.h-${house}`);
const turnCard = async label => {
  const visit = await stand(PHONE, 'kasino');
  const { page } = visit;
  await enter(visit, 'kasino');
  await started(page);
  await wait(page, 700);
  await page.setViewportSize({ width: 844, height: 390 });
  check(`${label}: kortet kommer frem`, await freed(page));
  check(
    `${label}: kortet er åbent`,
    await page.evaluate(() => document.querySelector('#spil').open),
  );
  await page.keyboard.press('Escape');
  await freed(page);
  await wait(page, 700);
  check(`${label}: man står stadig ved huset`, await seen(page, 'kasino'));
  await home(label, visit);
};
const weak = async label => {
  const visit = await open(PHONE);
  const { page, context } = visit;
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await toHouse(page, 'taarnet');
  await enter(visit, 'taarnet');
  check(`${label}: siden kommer`, await arrive(page, 'taarnet', 12000));
  check(`${label}: siden er fri`, await freed(page, 15000));
  await page.evaluate(() => document.querySelector('a[href="/"]').click());
  await page.waitForURL(`${BASE}/`, { waitUntil: 'commit', timeout: 12000 });
  check(`${label}: byen er fri`, await freed(page, 15000));
  await page.waitForSelector('.gade.spil', { timeout: 9000 });
  await wait(page, 1200);
  check(`${label}: man står ved huset`, await seen(page, 'taarnet'));
  await home(label, visit);
};

const calm = house => async label => {
  const visit = await stand(DESK, house, { reducedMotion: 'reduce' });
  const { page } = visit;
  await page.evaluate(() => sessionStorage.setItem('__seen', '0'));
  await enter(visit, house);
  if (PAGES[house]) check(`${label}: siden åbner med det samme`, await arrive(page, house, 1500));
  else await wait(page, 700);
  const seen = await page.evaluate(() => window.__film.seen);
  check(`${label}: ingen film`, seen === 0);
  if (PAGES[house]) {
    await wait(page, 500);
    await page.locator('a[href="/"]:visible').first().click();
    await page.waitForURL(`${BASE}/`, { waitUntil: 'commit' });
    await wait(page, 1200);
    check(`${label}: heller ikke hjem`, (await page.evaluate(() => window.__film.seen)) === 0);
  }
  await home(label, visit);
};

const keys = async label => {
  const visit = await stand(DESK, 'boers');
  const { page } = visit;
  await page.evaluate(() => document.querySelector('.uk.h-boers').focus({ preventScroll: true }));
  await page.keyboard.press('Enter');
  await arrive(page, 'boers');
  await freed(page);
  const title = await page.evaluate(() => document.activeElement.tagName);
  check(`${label}: overskriften får fokus`, title === 'H1', title);
  await page.evaluate(() => document.querySelector('a[href="/"]').focus());
  await page.keyboard.press('Enter');
  await page.waitForURL(`${BASE}/`, { waitUntil: 'commit' });
  await freed(page);
  await wait(page, 200);
  const spot = await page.evaluate(() => document.activeElement.className);
  check(`${label}: huset får fokus igen`, /h-boers/.test(spot), spot);
  await home(label, visit);
};

const browserBack = ms => async label => {
  const visit = await stand(DESK, 'indeks');
  const { page } = visit;
  await enter(visit, 'indeks');
  await arrive(page, 'indeks');
  await wait(page, ms);
  await page.evaluate(() => history.back());
  await page.waitForURL(`${BASE}/`, { waitUntil: 'commit' });
  check(`${label}: byen er fri`, await freed(page));
  await wait(page, 800);
  await home(label, visit);
};

const missing = house => async label => {
  const visit = await open(DESK);
  const { page, context } = visit;
  await context.route(`**/door-scenes/${house}.js`, route => route.abort());
  await toHouse(page, house);
  await enter(visit, house);
  if (PAGES[house]) check(`${label}: siden åbner alligevel`, await arrive(page, house, 3000));
  else {
    await wait(page, 900);
    const shown = await page.evaluate(name => document.querySelector(name).open, CARDS[house]);
    check(`${label}: kortet åbner alligevel`, shown);
  }
  await freed(page);
  await clean(label, visit);
  await context.close();
};

const midway = async label => {
  const visit = await stand(DESK, 'kasino');
  const { page } = visit;
  await enter(visit, 'kasino');
  await page.waitForFunction(() => document.querySelector('#spil').open, null, { timeout: 6000 });
  await wait(page, 120);
  await page.keyboard.press('Escape');
  check(`${label}: byen er fri`, await freed(page));
  check(
    `${label}: kortet er lukket`,
    !(await page.evaluate(() => document.querySelector('#spil').open)),
  );
  await home(label, visit);
};

const cached = async label => {
  const probe = await fetch(`${BASE}/`);
  if (/no-store/.test(probe.headers.get('cache-control') ?? '')) return;
  const browser = await launch('chromium', {
    channel: 'chromium',
    args: GPU,
    ignoreDefaultArgs: ['--disable-back-forward-cache'],
  });
  for (const house of ['boers', 'bag', 'regnskab']) {
    const visit = await stand(DESK, house, { browser });
    const { page } = visit;
    await page.evaluate(() => (window.__kept = true));
    await enter(visit, house);
    await arrive(page, house);
    await freed(page);
    await page.evaluate(() => document.querySelector('a[href="/"]').click());
    await wait(page, 5000);
    check(`${label} ${house}: byen var husket`, await page.evaluate(() => window.__kept === true));
    check(`${label} ${house}: byen er fri`, await freed(page, 500));
    await home(`${label} ${house}`, visit);
  }
  await browser.close();
};

run('husintro_kant', [
  ['tryk undervejs på telefonen', hurry(PHONE)],
  ['tast undervejs på computeren', hurry(DESK)],
  ['Esc lige efter trykket', cancel('boers', 150)],
  ['Esc midt i filmen', cancel('taarnet', 900)],
  ['Esc midt i filmen til et kort', cancel('kasino', 1200)],
  ['dobbeltklik', twice],
  ['tryk mens siden er dækket', blind],
  ['siden er fire sekunder om det', slow(4000, false)],
  ['siden er tolv sekunder om det', slow(12000, true)],
  ['telefonen drejes undervejs, side', turn],
  ['telefonen drejes undervejs, kort', turnCard],
  ['en langsom telefon', weak],
  ['rolig bevægelse, side', calm('boers')],
  ['rolig bevægelse, kort', calm('kasino')],
  ['tastatur', keys],
  ['browserens tilbage midt i filmen', browserBack(400)],
  ['browserens tilbage lige efter', browserBack(1500)],
  ['scenen kan ikke hentes, side', missing('boers')],
  ['scenen kan ikke hentes, kort', missing('kasino')],
  ['Esc mens kortet er på vej frem', midway],
  ['byen er husket', cached],
]);

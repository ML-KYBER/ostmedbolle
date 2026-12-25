import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8796').replace(/\/+$/, '');
const ONLY = process.argv[3] || '';
const SHOTS = path.join(RESULTS, 'solsiden');
const AFTERNOON = new Date('2026-12-20T13:30:00+01:00');
const EVENING = new Date('2026-12-20T19:00:00+01:00');
const DUSK = new Date('2026-12-20T15:20:00+01:00');
const DAWN = new Date('2026-12-20T07:30:00+01:00');
const SUMMER = new Date('2027-06-21T13:00:00+02:00');
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const { defaultBrowserType: _, ...PHONE } = devices['iPhone 14'];
const GPU = { args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] };
const ENGINES = { Chromium: () => chromium.launch(GPU), WebKit: () => webkit.launch() };

let ok = 0,
  fail = 0;
const check = (name, pass, detail = '') => {
  if (pass) ok++;
  else {
    fail++;
    console.log('FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
};

const newPage = async (browser, options, time, stored = {}) => {
  const context = await browser.newContext({ serviceWorkers: 'block', ...options });
  await context.addInitScript(
    ({ tid, stored }) => {
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid }));
      for (const [key, value] of Object.entries(stored))
        if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
      document.addEventListener('securitypolicyviolation', e =>
        console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`),
      );
    },
    { tid: time.getTime(), stored },
  );
  const page = await context.newPage();
  page.problems = [];
  page.fetched = [];
  page.on('console', m => {
    if (m.type() === 'error' && !page.expectsTrouble && !/apply a stylesheet/.test(m.text()))
      page.problems.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => page.problems.push(e.message.slice(0, 200)));
  page.on('request', r => page.fetched.push(r.url()));
  await page.clock.setFixedTime(time);
  return page;
};

const open = async (page, hash = '') => {
  await page.goto(`${BASE}/kort/${hash}`);
  await page.waitForSelector('.klar .knapper', { timeout: 30000 });
};

const settled = page =>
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

const textOf = (page, selector) => page.locator(selector).first().textContent();
const answer = page => textOf(page, '.solbar-svar');
const clock = page => textOf(page, '.solbar-ur');
const isOn = page => page.evaluate(() => document.documentElement.classList.contains('sol-paa'));

const answers = (page, pattern, timeout = 12000) =>
  page
    .waitForFunction(
      source => new RegExp(source).test(document.querySelector('.solbar-svar')?.textContent),
      pattern.source,
      { timeout },
    )
    .then(
      () => true,
      () => false,
    );

const until = async (page, test, arg, timeout = 12000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await page.evaluate(test, arg)) return true;
    await page.waitForTimeout(40);
  }
  return false;
};

const answersIn = (page, timeout) =>
  Promise.race([
    page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve(true)))),
    new Promise(resolve => setTimeout(resolve, timeout, false)),
  ]);

const viewIs = (page, view) =>
  until(
    page,
    name => import('/kort/js/core/state.js').then(({ state }) => state.view === name),
    view,
  );

const arrived = page =>
  until(page, () =>
    import('/kort/js/sun/sun-clock.js').then(
      ({ sunClock }) => sunClock.on && (sunClock.live || sunClock.minutes === 720),
    ),
  );

const turnOn = async page => {
  await page.click('#solside');
  await page.waitForSelector('.solbar.ind', { timeout: 8000 });
  await answers(page, /steder? i solen|Ingen steder|ikke med/);
  await settled(page);
};

const facts = page =>
  page.evaluate(async () => {
    const [{ sunClock, shownTime }, { sunnySlugs, doorOf }, { map }, { steder }, { state }] =
      await Promise.all(
        ['sun/sun-clock', 'sun/door-sun', 'map/map', 'places/place-data', 'core/state'].map(
          name => import(`/kort/js/${name}.js`),
        ),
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

const setMinutes = (page, minutes) =>
  page.evaluate(value => {
    const slider = document.querySelector('.solbar-bane input');
    slider.value = value;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }, minutes);

const chooseDay = async (page, name) => {
  await page.click('.solbar-dag');
  await page.waitForSelector('.solbar-dage.ind');
  await page.locator('.solbar-dage .hop-valg', { hasText: name }).click();
  await page.waitForSelector('.solbar-dage', { state: 'hidden' });
};

const dragSun = async (page, share, { release = true } = {}) => {
  const track = await page.locator('.solbar-bane').boundingBox(),
    sun = await page.locator('.solbar-sol circle').last().boundingBox(),
    y = sun.y + sun.height / 2;
  await page.mouse.move(sun.x + sun.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width * share, y, { steps: 12 });
  if (release) await page.mouse.up();
};

const overlaps = (a, b) =>
  a &&
  b &&
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

const shot = async (page, name) => {
  page.expectsTrouble = true;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  page.expectsTrouble = false;
};

const basics = async (label, launch, options) => {
  const browser = await launch(),
    phone = options === PHONE,
    page = await newPage(browser, options, AFTERNOON);
  await open(page);
  const button = page.locator('#solside');
  check(
    `${label}: the button says Bolle i solskin and is off`,
    (await button.getAttribute('aria-label')) === 'Bolle i solskin' &&
      (await button.getAttribute('aria-pressed')) === 'false',
  );
  const dock = await page.locator('.dok button:visible').evaluateAll(all => all.map(b => b.id));
  check(
    `${label}: it sits before the moon`,
    dock.indexOf('solside') + 1 === dock.indexOf('tema'),
    dock,
  );
  const idleUntil = Date.now() + 8000;
  while (!page.fetched.some(url => url.includes('horisonter.js')) && Date.now() < idleUntil)
    await page.waitForTimeout(50);
  check(
    `${label}: the skylines come by themselves when the page is idle`,
    page.fetched.some(url => url.includes('horisonter.js')),
  );
  check(
    `${label}: nothing of the shadows is fetched before the tap`,
    !page.fetched.some(url => /skygge|sun-mode|shade-layer/.test(url)),
  );

  const started = performance.now();
  await button.click();
  await page.waitForSelector('.solbar.ind', { timeout: 8000 });
  check(`${label}: the bar is there within a second`, performance.now() - started < 1000);
  check(
    `${label}: it counts the places in the sun`,
    await answers(page, /^\d+ steder? i solen$/),
    await answer(page),
  );
  await settled(page);
  let now = await facts(page);
  check(
    `${label}: it opens at the hour of the day`,
    (await clock(page)) === '13.30' && now.live,
    now,
  );
  check(`${label}: the day is today`, (await textOf(page, '.solbar-dag')) === 'I dag');
  check(`${label}: the address is #sol`, now.hash === '#sol');
  check(`${label}: the map comes close enough for shadows`, now.zoom >= 13.7, now.zoom);
  check(
    `${label}: pins and answer agree`,
    now.sunny > 0 && now.sunny === now.marked && (await answer(page)).startsWith(`${now.sunny} `),
    now,
  );
  check(
    `${label}: the button is pressed in`,
    (await button.getAttribute('aria-pressed')) === 'true',
  );
  check(
    `${label}: Nu is away while it follows the clock`,
    await page.locator('.solbar-nu').isHidden(),
  );
  const [barBox, dockBox, creditsBox] = await Promise.all(
    ['.solbar', '.dok', '.kredit'].map(selector => page.locator(selector).first().boundingBox()),
  );
  check(
    `${label}: the bar covers neither dock nor credits`,
    !overlaps(barBox, dockBox) && !overlaps(barBox, creditsBox),
    { barBox, dockBox, creditsBox },
  );
  check(
    `${label}: × is for phones only`,
    (await page.locator('.solbar-luk').isVisible()) === phone,
  );
  await shot(page, `${phone ? 'telefon' : 'computer'}-${label.split(' ')[0].toLowerCase()}`);

  await dragSun(page, 0.3, { release: false });
  const dragged = await facts(page);
  await page.mouse.up();
  now = await facts(page);
  check(`${label}: the sun follows the finger`, dragged.minutes < 680 && !dragged.live, dragged);
  check(
    `${label}: it lands on five minutes`,
    now.minutes % 5 === 0 && Math.abs(now.minutes - dragged.minutes) < 3,
    now,
  );
  check(`${label}: pins follow the sun`, now.sunny === now.marked, now);
  check(`${label}: Nu comes forward`, await page.locator('.solbar-nu').isVisible());
  await page.click('.solbar-nu');
  now = await facts(page);
  check(`${label}: Nu goes back to the clock`, now.live && (await clock(page)) === '13.30', now);

  await chooseDay(page, '21. juni');
  const june = await facts(page);
  check(
    `${label}: 21 June has more sun`,
    june.sunny > now.sunny && june.day === '2027-06-21',
    june,
  );
  const [rise, set] = await page.locator('.solbar-bund span').allTextContents();
  check(
    `${label}: 21 June runs from before five to almost ten`,
    /^4\./.test(rise) && /^21\.5/.test(set),
    [rise, set],
  );
  await chooseDay(page, 'I dag');
  await page.click('.solbar-nu');

  await page.click('.solbar-spil');
  await page.waitForTimeout(700);
  const playing = await facts(page);
  check(
    `${label}: the day plays`,
    playing.minutes > now.minutes + 10 &&
      (await page.locator('.solbar-spil').getAttribute('aria-label')) === 'Stop',
    playing,
  );
  await page.click('.solbar-spil');
  const stopped = await facts(page);
  await page.waitForTimeout(250);
  check(`${label}: and stops`, (await facts(page)).minutes === stopped.minutes);
  await page.click('.solbar-nu');

  await page.locator('.solbar-svar').click();
  await page.waitForSelector('#sted.ind .liste');
  const rows = await page.locator('.alle li:not([hidden])').count();
  check(`${label}: the answer opens the list of them`, rows === now.sunny, { rows, now });
  check(
    `${label}: with the filter on`,
    (await page.locator('.chip', { hasText: 'I solen' }).getAttribute('aria-pressed')) === 'true',
  );
  check(
    `${label}: every row says for how long`,
    (await page.locator('.alle li:not([hidden]) small').allTextContents()).every(text =>
      /, sol (til )?kl\./.test(text),
    ),
  );
  if (phone) {
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector('.solbar')).visibility === 'hidden',
    );
    check(`${label}: the bar gives way to the list`, true);
  } else {
    await page.waitForTimeout(600);
    const [bar, sheet] = await Promise.all([
      page.locator('.solbar').boundingBox(),
      page.locator('#sted').boundingBox(),
    ]);
    check(
      `${label}: the bar stands beside the list`,
      !overlaps(bar, sheet) && bar.x + bar.width <= 1440,
      { bar, sheet },
    );
  }
  await page.locator('.alle li:not([hidden]) .rad').first().click();
  await page.waitForSelector(phone ? '#sted.ind .kort' : '#sted.ind .besog');
  await settled(page);
  const line = page.locator(phone ? '.kort-info .sol-linje' : 'header .sol-linje');
  const lineText = await line.textContent();
  check(
    `${label}: the card says until when`,
    /^Sol foran døren til kl\. \d/.test(lineText),
    lineText,
  );
  if (!phone) {
    check(
      `${label}: the sunny hours lie on the path`,
      (await page.locator('.solbar-lys').count()) > 0,
    );
    await shot(page, `computer-kort-${label.split(' ')[0].toLowerCase()}`);
  }
  await line.click();
  await settled(page);
  await page.waitForTimeout(1300);
  now = await facts(page);
  if (phone) {
    check(
      `${label}: a tap closes the card and the bar follows the place`,
      now.view === '' &&
        /: (ingen )?sol /.test(await answer(page)) &&
        (await page.locator('.solbar').isVisible()),
      { now, answer: await answer(page) },
    );
    check(
      `${label}: with its sunny hours on the path`,
      (await page.locator('.solbar-lys').count()) > 0,
    );
    await shot(page, 'telefon-sted');
    await page.locator('.solbar-svar').click();
    await page.waitForSelector('#sted.ind .kort');
    check(`${label}: and the name leads back to the card`, (await facts(page)).view === 'sted');
  } else
    check(`${label}: the card stays beside the bar`, now.view === 'sted' && now.zoom >= 16, now);

  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  now = await facts(page);
  check(`${label}: Esc closes the card first`, now.on && now.view === '', now);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  now = await facts(page);
  check(`${label}: and then Solsiden`, !now.on && now.hash === '' && now.shade === 'none', now);
  check(`${label}: the bar is gone`, await page.locator('.solbar').isHidden());
  check(
    `${label}: no focus ring is left`,
    await page.evaluate(() => !document.querySelector(':focus-visible')),
  );
  check(
    `${label}: the list is whole again`,
    await page.evaluate(() => !document.querySelector('#liste.filter')),
  );
  check(
    `${label}: the credits are the usual`,
    !(await textOf(page, '#kilder a[href="kilder.txt"]')).includes('Frederiksberg'),
  );
  check(`${label}: no errors`, !page.problems.length, page.problems);
  await browser.close();
};

const ways = async (label, launch, options) => {
  const browser = await launch(),
    phone = options === PHONE;
  let page = await newPage(browser, options, AFTERNOON);
  await open(page, '#sol');
  await page.waitForSelector('.solbar.ind', { timeout: 12000 });
  check(`${label}: #sol opens it`, (await facts(page)).on);
  await answers(page, /steder? i solen/);
  if (phone) {
    await page.click('.solbar-luk');
    await page.waitForSelector('.solbar', { state: 'hidden' });
    check(`${label}: × closes it`, !(await isOn(page)));
  } else {
    await page.click('#solside');
    await page.waitForSelector('.solbar', { state: 'hidden' });
    check(`${label}: the same button closes it`, !(await isOn(page)));
  }

  await page.click(phone ? '#merek-mobil' : '#merek');
  await page.waitForSelector('#sted.ind .mere-menu');
  await page.locator('.sol-ind').click();
  await page.waitForSelector('.solbar.ind');
  let now = await facts(page);
  check(`${label}: Udforsk opens it and leaves`, now.on && now.view === '', now);
  await arrived(page);

  const lit = await page.evaluate(async () => {
    const [{ sunnySlugs }, { shownTime }, { steder }] = await Promise.all(
      ['sun/door-sun', 'sun/sun-clock', 'places/place-data'].map(
        name => import(`/kort/js/${name}.js`),
      ),
    );
    return steder.flatMap((place, i) => (sunnySlugs(shownTime()).has(place.slug) ? [i] : []));
  });
  const picks = [];
  for (let i = 0; i < 4; i++) {
    await page.locator('#held').click();
    await until(
      page,
      last =>
        import('/kort/js/core/state.js').then(
          ({ state }) => state.activePlace >= 0 && state.activePlace !== last,
        ),
      picks.at(-1) ?? -1,
    );
    picks.push((await facts(page)).place);
  }
  check(
    `${label}: Overrask picks among those in the sun`,
    picks.every(i => lit.includes(i)),
    { picks, lit },
  );
  await page.keyboard.press('Escape');

  await page.evaluate(() => (location.hash = '#tidsmaskinen'));
  await page.waitForSelector('#sted.ind .tid');
  await page.waitForTimeout(400);
  now = await facts(page);
  check(`${label}: Tidsmaskinen turns it off`, !now.on && now.view === 'tid', now);
  await page.click('#solside');
  await page.waitForSelector('.solbar.ind');
  now = await facts(page);
  check(`${label}: and Solsiden leaves Tidsmaskinen`, now.on && now.view === '', now);

  await page.evaluate(() => (location.hash = '#rute/rondo+meyers+hart'));
  await page.waitForSelector('.rute .rute-stop, .rute-kort .rute-sted', {
    state: 'attached',
    timeout: 20000,
  });
  now = await facts(page);
  check(`${label}: Bolleruten keeps the sun`, now.on && now.view === 'rute', now);
  await settled(page);
  const order = await page.evaluate(async () => {
    const { map } = await import('/kort/js/map/map.js');
    return map.getStyle().layers.map(layer => layer.id);
  });
  check(
    `${label}: the route lies over the shadows`,
    order.indexOf('rute-kant') > order.indexOf('sol-huskant'),
    order.slice(-30),
  );
  await shot(page, `rute-${phone ? 'telefon' : label.split(' ')[0].toLowerCase()}`);
  await page.locator('.rute-flyv:visible').first().click();
  await viewIs(page, 'flyv');
  check(`${label}: flying the route turns it off`, !(await isOn(page)));
  check(`${label}: and the map keeps moving`, await answersIn(page, 8000));
  check(`${label}: no errors on the way`, !page.problems.length, page.problems);
  await page.context().close();

  page = await newPage(browser, options, AFTERNOON);
  await open(page, '#hart');
  const card = await page.waitForSelector(
    phone ? '.kort-info .sol-linje:not([hidden])' : 'header .sol-linje:not([hidden])',
    { timeout: 12000 },
  );
  check(
    `${label}: the card has the line without Solsiden`,
    /foran døren/.test(await card.textContent()),
    await card.textContent(),
  );
  await card.click();
  await page.waitForSelector('.solbar.ind');
  await settled(page);
  now = await facts(page);
  check(`${label}: a tap on it opens Solsiden right there`, now.on && now.zoom >= 16.5, now);
  await page.evaluate(() => {
    import('/kort/js/map/map.js').then(({ map }) => {
      map.jumpTo({ bearing: 90 });
      map.once('idle', () => map.jumpTo({ bearing: 0 }));
    });
  });
  await page.waitForTimeout(300);
  const canTurn = await answersIn(page, 8000);
  check(`${label}: the map can be turned a quarter with the sun on`, canTurn);
  if (!canTurn) return browser.close();
  await settled(page);
  if (phone)
    check(
      `${label}: with the place in the bar`,
      /^Hart/.test(await answer(page)),
      await answer(page),
    );
  check(`${label}: no errors from the card`, !page.problems.length, page.problems);
  await page.context().close();
  await browser.close();
};

const hours = async (label, launch, options) => {
  const browser = await launch();
  const at = async (time, stored) => {
    const page = await newPage(browser, options, time, stored);
    await open(page);
    await page.click('#solside');
    await page.waitForSelector('.solbar.ind');
    return page;
  };
  let page = await at(EVENING);
  check(
    `${label}: after sunset it says so`,
    (await answer(page)) === 'Solen er gået ned. Her er i morgen.',
    await answer(page),
  );
  await page.waitForTimeout(1300);
  let now = await facts(page);
  check(
    `${label}: and shows noon tomorrow`,
    now.day === '2026-12-21' &&
      now.minutes === 720 &&
      (await textOf(page, '.solbar-dag')) === 'I morgen',
    now,
  );
  check(`${label}: without Nu, since it is dark now`, await page.locator('.solbar-nu').isHidden());
  check(
    `${label}: and then the count`,
    await answers(page, /steder? i solen/, 9000),
    await answer(page),
  );
  await page.context().close();

  page = await at(DUSK);
  check(
    `${label}: just before sunset it says so`,
    (await answer(page)) === 'Solen er på vej ned. Her er i morgen.',
    await answer(page),
  );
  await page.context().close();

  page = await at(DAWN);
  check(
    `${label}: before sunrise it shows noon today`,
    /Her er kl\. 12\./.test(await answer(page)),
    await answer(page),
  );
  await page.waitForTimeout(1300);
  now = await facts(page);
  check(`${label}: today, that is`, now.day === '2026-12-20' && now.minutes === 720, now);
  await page.context().close();

  page = await at(SUMMER, { 'bmo-mode': 'dark' });
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'), null, {
    timeout: 5000,
  });
  check(`${label}: night people get daylight`, !(await facts(page)).dark);
  check(
    `${label}: and keep their choice`,
    (await page.evaluate(() => localStorage.getItem('bmo-mode'))) === 'dark',
  );
  await answers(page, /steder? i solen/);
  await settled(page);
  await shot(page, `juni-${options === PHONE ? 'telefon' : 'computer'}`);
  await page.click('#solside');
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'), null, {
    timeout: 5000,
  });
  check(`${label}: the night comes back after it`, true);
  await page.context().close();

  page = await at(SUMMER);
  await answers(page, /steder? i solen/);
  await page.click('#tema');
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'), null, {
    timeout: 5000,
  });
  now = await facts(page);
  check(`${label}: Nat turns Solsiden off`, !now.on && now.dark, now);
  check(`${label}: no errors at any hour`, !page.problems.length, page.problems);
  await browser.close();
};

const places = async (label, launch, options) => {
  const browser = await launch(),
    page = await newPage(browser, options, AFTERNOON),
    jump = (centre, zoom) =>
      page.evaluate(
        async ([centre, zoom]) => {
          const { map } = await import('/kort/js/map/map.js');
          map.jumpTo({ center: centre, zoom });
        },
        [centre, zoom],
      );
  await open(page);
  await turnOn(page);
  await jump([10.2039, 56.1629], 15);
  check(
    `${label}: Aarhus has no shadows and says so`,
    await answers(page, /^Kun København og Frederiksberg\. Hop dertil$/),
    await answer(page),
  );
  await page.locator('.solbar-svar').click();
  check(
    `${label}: and leads to Copenhagen`,
    await answers(page, /steder? i solen/),
    await answer(page),
  );
  await jump([12.57, 55.68], 11);
  check(
    `${label}: far out it asks for a closer look`,
    await answers(page, /^Zoom ind for at se skyggerne$/),
    await answer(page),
  );
  await page.locator('.solbar-svar').click();
  await settled(page);
  check(`${label}: and goes there`, (await facts(page)).zoom >= 15, await facts(page));
  const quarter = await page.evaluate(() =>
    import('/kort/js/sun/door-sun.js').then(({ rebuiltQuarters }) => rebuiltQuarters()[0]),
  );
  await jump([quarter.lon, quarter.lat], 16);
  check(
    `${label}: a rebuilt quarter says the newest houses are missing`,
    await answers(page, /^De nyeste huse her er ikke med$/),
    await answer(page),
  );

  const cards = await page.evaluate(async () => {
    const [{ steder }, { doorOf }, { state, actions }] = await Promise.all(
      ['places/place-data', 'sun/door-sun', 'core/state'].map(
        name => import(`/kort/js/${name}.js`),
      ),
    );
    const wrong = [],
      keep = history.replaceState;
    history.replaceState = () => {};
    for (let i = 0; i < steder.length; i++) {
      actions.openPlace(i, false);
      const lines = [...document.querySelectorAll('.sol-linje')].filter(line => !line.hidden),
        expected = !steder[i].lukket && doorOf(steder[i].slug) ? 2 : 0;
      if (
        lines.length !== expected ||
        lines.some(
          line => !/^(Sol|Ingen sol) foran døren |^Solen når aldrig/.test(line.textContent),
        )
      )
        wrong.push([steder[i].slug, lines.map(line => line.textContent)]);
    }
    actions.closePanel();
    history.replaceState = keep;
    return wrong;
  });
  check(`${label}: every place with a skyline has its line, the others none`, !cards.length, cards);
  check(`${label}: no errors across the map`, !page.problems.length, page.problems);
  await browser.close();
};

const picture = async (label, launch, options) => {
  const browser = await launch(),
    page = await newPage(browser, options, AFTERNOON);
  await open(page);
  await turnOn(page);
  await chooseDay(page, '21. marts');
  const tests = await page.evaluate(async () => {
    const [{ steder }, { sunRuns, sunnySlugs, doorOf }, { daylightOn, timeAt }, { map }] =
      await Promise.all(
        ['places/place-data', 'sun/door-sun', 'sun/sun', 'map/map'].map(
          name => import(`/kort/js/${name}.js`),
        ),
      );
    for (const { id, type } of map.getStyle().layers)
      if (type === 'symbol') map.setLayoutProperty(id, 'visibility', 'none');
    const day = '2027-03-21',
      { rise, set } = daylightOn(day),
      found = [];
    for (const { slug, lukket } of steder) {
      if (lukket || !doorOf(slug)) continue;
      const longest = sunRuns(slug, day).sort((a, b) => b[1] - b[0] - a[1] + a[0])[0];
      if (!longest || longest[1] - longest[0] < 90) continue;
      const steady = at =>
        [-15, 0, 15].every(extra => !sunnySlugs(timeAt(day, at + extra)).has(slug));
      let dark = 0;
      for (let at = rise + 75; at < set - 75 && !dark; at += 10) if (steady(at)) dark = at;
      if (dark)
        found.push({
          slug,
          light: Math.round((longest[0] + longest[1]) / 10) * 5,
          dark: Math.round(dark / 5) * 5,
          door: doorOf(slug),
        });
      if (found.length === 10) break;
    }
    return found;
  });
  const brightness = async ({ door }, minutes) => {
    await setMinutes(page, minutes);
    return page.evaluate(
      ({ lon, lat }) =>
        import('/kort/js/map/map.js').then(
          ({ map }) =>
            new Promise(resolve => {
              let frames = 0;
              const read = () => {
                if (++frames < 4 || !map.areTilesLoaded()) return map.triggerRepaint();
                map.off('render', read);
                const gl = map.getCanvas().getContext('webgl2'),
                  { x, y } = map.project([lon, lat]),
                  ratio = gl.drawingBufferWidth / map.getCanvas().clientWidth,
                  pixels = new Uint8Array(4 * 25);
                gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                gl.readPixels(
                  Math.round(x * ratio) - 2,
                  gl.drawingBufferHeight - Math.round(y * ratio) - 2,
                  5,
                  5,
                  gl.RGBA,
                  gl.UNSIGNED_BYTE,
                  pixels,
                );
                let sum = 0;
                for (let i = 0; i < pixels.length; i += 4)
                  sum += pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11;
                resolve(Math.round(sum / 25));
              };
              map.on('render', read);
              map.triggerRepaint();
            }),
        ),
      door,
    );
  };
  check(`${label}: there are doors to look at`, tests.length === 10, tests.length);
  const wrong = [];
  for (const test of tests) {
    await page.evaluate(
      ({ lon, lat }) =>
        import('/kort/js/map/map.js').then(({ map }) =>
          map.jumpTo({ center: [lon, lat], zoom: 18 }),
        ),
      test.door,
    );
    await until(page, () => import('/kort/js/map/map.js').then(({ map }) => map.areTilesLoaded()));
    await page.waitForTimeout(700);
    const light = await brightness(test, test.light),
      dark = await brightness(test, test.dark);
    if (light - dark < 25)
      wrong.push({ slug: test.slug, light, dark, at: [test.light, test.dark] });
  }
  check(
    `${label}: the street before the door is light and dark when the card says so`,
    !wrong.length,
    wrong,
  );
  await browser.close();
};

const trouble = async (label, launch, options) => {
  const browser = await launch();
  let page = await newPage(browser, options, AFTERNOON);
  await page.route('**/skygge.pmtiles*', route => route.abort());
  page.expectsTrouble = true;
  await open(page);
  await page.click('#solside');
  await page.waitForSelector('.solbar.ind');
  check(
    `${label}: missing shadows are said out loud`,
    await answers(page, /^Skyggerne kunne ikke hentes\. Prøv igen$/, 15000),
    await answer(page),
  );
  await page.unroute('**/skygge.pmtiles*');
  await page.locator('.solbar-svar').click();
  check(
    `${label}: and one tap tries again`,
    await answers(page, /steder? i solen/, 15000),
    await answer(page),
  );
  await page.context().close();

  page = await newPage(browser, options, AFTERNOON);
  await page.route('**/horisonter.js*', route => route.abort());
  page.expectsTrouble = true;
  await open(page);
  await page.click('#solside');
  await page.waitForTimeout(1200);
  check(
    `${label}: without skylines the button stays off and the map works`,
    !(await isOn(page)) &&
      (await page.locator('#solside').getAttribute('aria-pressed')) === 'false' &&
      !(await page.evaluate(() => document.querySelector('#solside').classList.contains('vent'))),
  );
  await page.unroute('**/horisonter.js*');
  await page.click('#solside');
  const second = await page.waitForSelector('.solbar.ind', { timeout: 6000 }).then(
    () => true,
    () => false,
  );
  check(`${label}: and the next tap works`, second);
  await page.context().close();

  page = await newPage(browser, options, AFTERNOON);
  await open(page);
  await turnOn(page);
  page.expectsTrouble = true;
  const restored = await page.evaluate(async () => {
    const { map } = await import('/kort/js/map/map.js');
    const canvas = map.getCanvas(),
      extension = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
    if (!extension) return 'no extension';
    const back = new Promise(resolve =>
      canvas.addEventListener('webglcontextrestored', resolve, { once: true }),
    );
    extension.loseContext();
    await new Promise(resolve => setTimeout(resolve, 400));
    extension.restoreContext();
    await back;
    return 'restored';
  });
  await page.waitForTimeout(1500);
  await settled(page);
  const after = await page.evaluate(async () => {
    const { map } = await import('/kort/js/map/map.js');
    const order = map.getStyle().layers.map(layer => layer.id);
    return {
      custom: Boolean(map.getLayer('skygge')),
      houses: order.includes('sol-huse'),
      error: map.getCanvas().getContext('webgl2').getError(),
    };
  });
  check(
    `${label}: a lost graphics context comes back with shadows`,
    restored === 'restored' && after.custom && after.houses && !after.error,
    { restored, after },
  );
  check(
    `${label}: and with the pins marked`,
    (await facts(page)).marked === (await facts(page)).sunny,
    await facts(page),
  );
  await shot(page, 'efter-tabt-grafik');
  await page.context().close();
  await browser.close();
};

const layout = async (label, launch) => {
  const browser = await launch();
  for (const [width, height, touch] of [
    [320, 568, true],
    [360, 740, true],
    [390, 844, true],
    [430, 932, true],
    [641, 900, true],
    [700, 900, true],
    [768, 1024, true],
    [844, 390, true],
    [1024, 768, false],
    [1280, 620, false],
    [1920, 1080, false],
  ]) {
    const page = await newPage(
        browser,
        { viewport: { width, height }, hasTouch: touch },
        AFTERNOON,
      ),
      size = `${label} ${width}×${height}`;
    await open(page);
    const before = await page.locator('.dok button:visible').evaluateAll(all =>
      all.map(button => ({
        id: button.id,
        width: button.getBoundingClientRect().width,
        cut: button.scrollWidth > button.clientWidth + 1,
      })),
    );
    if (width <= 640) {
      check(
        `${size}: seven buttons, none cut`,
        before.length === 7 && !before.some(button => button.cut),
        before,
      );
      check(
        `${size}: each wide enough for a thumb`,
        before.every(button => button.width >= (width < 352 ? 38 : 44)),
        before,
      );
    }
    await turnOn(page);
    const boxes = await page.evaluate(() => {
      const box = selector => {
        const element = [...document.querySelectorAll(selector)].find(
          one => one.getClientRects().length && getComputedStyle(one).visibility !== 'hidden',
        );
        if (!element) return null;
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x, y, width, height };
      };
      const bar = document.querySelector('.solbar');
      return {
        bar: box('.solbar'),
        docks: [...document.querySelectorAll('.dok')]
          .map(dock => dock.getBoundingClientRect())
          .map(({ x, y, width, height }) => ({ x, y, width, height })),
        credits: box('.kredit'),
        top: box('.top .hjem'),
        wide: document.documentElement.scrollWidth > innerWidth,
        cut: [...bar.querySelectorAll('button, b, span')]
          .filter(one => {
            if (!one.getClientRects().length) return false;
            const text = document.createRange();
            text.selectNodeContents(one);
            const inner = text.getBoundingClientRect(),
              outer = one.getBoundingClientRect();
            return inner.left < outer.left - 1 || inner.right > outer.right + 1;
          })
          .map(one => one.className || one.tagName),
      };
    });
    check(
      `${size}: the bar is whole and inside the screen`,
      boxes.bar &&
        boxes.bar.x >= 0 &&
        boxes.bar.x + boxes.bar.width <= width + 0.5 &&
        boxes.bar.y >= 0 &&
        !boxes.wide &&
        !boxes.cut.length,
      boxes,
    );
    check(
      `${size}: it covers neither dock, credits nor title`,
      !boxes.docks.some(dock => dock.width && overlaps(boxes.bar, dock)) &&
        !overlaps(boxes.bar, boxes.credits) &&
        !overlaps(boxes.bar, boxes.top),
      boxes,
    );
    await page
      .waitForFunction(
        () => {
          const sources = document.querySelector('#kilder');
          return (
            !sources.inert &&
            sources.scrollWidth <= sources.clientWidth &&
            getComputedStyle(sources).opacity === '1'
          );
        },
        null,
        { timeout: 3000 },
      )
      .catch(() => {});
    const sources = await page.evaluate(() => {
      const text = document.querySelector('#kilder'),
        box = text.getBoundingClientRect();
      return {
        open: !text.inert,
        cut: text.scrollWidth - text.clientWidth,
        inside: box.left >= 0 && box.right <= innerWidth,
        covers: [...document.querySelectorAll('.dok, .solbar, .top .hjem')]
          .map(one => one.getBoundingClientRect())
          .some(
            one =>
              one.width &&
              one.left < box.right &&
              one.right > box.left &&
              one.top < box.bottom &&
              one.bottom > box.top,
          ),
      };
    });
    check(
      `${size}: the sources are readable in full and cover nothing`,
      sources.open && sources.cut <= 0 && sources.inside && !sources.covers,
      sources,
    );
    await page.click('.solbar-dag');
    await page.waitForSelector('.solbar-dage.ind');
    await page.waitForTimeout(260);
    const menu = await page.locator('.solbar-dage').boundingBox();
    check(
      `${size}: the days are whole on the screen`,
      menu.x >= 0 && menu.y >= 0 && menu.x + menu.width <= width && menu.y + menu.height <= height,
      menu,
    );
    await page.keyboard.press('Escape');
    if ([320, 844, 768].includes(width)) await shot(page, `${width}x${height}`);
    check(`${size}: Esc closes the days, not the sun`, await isOn(page));
    check(`${size}: no errors`, !page.problems.length, page.problems);
    await page.context().close();
  }
  await browser.close();
};

const keyboard = async (label, launch) => {
  const browser = await launch();
  let page = await newPage(browser, DESKTOP, AFTERNOON);
  await open(page);
  await page.focus('#solside');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.solbar.ind');
  await page.waitForTimeout(1500);
  check(
    `${label}: from the keyboard the sun has focus`,
    await page.evaluate(() => document.activeElement.matches('.solbar-bane input')),
  );
  const before = await facts(page);
  await page.keyboard.press('ArrowRight');
  let now = await facts(page);
  check(`${label}: an arrow is five minutes`, now.minutes - before.minutes === 5, [
    before.minutes,
    now.minutes,
  ]);
  check(
    `${label}: and is read as a time`,
    (await page.locator('.solbar-bane input').getAttribute('aria-valuetext')) === 'kl. 13.35',
  );
  await page.keyboard.press('Home');
  now = await facts(page);
  check(`${label}: Home is sunrise`, now.minutes < 530, now.minutes);
  await page.focus('.solbar-dag');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.solbar-dage.ind');
  check(
    `${label}: the days open on the chosen one`,
    await page.evaluate(() => document.activeElement.matches('.solbar-dage [aria-pressed="true"]')),
  );
  await page.keyboard.press('Escape');
  check(
    `${label}: and give focus back`,
    await page.evaluate(() => document.activeElement.matches('.solbar-dag')),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  check(
    `${label}: Esc leaves and focus goes to the button`,
    !(await isOn(page)) && (await page.evaluate(() => document.activeElement.id === 'solside')),
  );
  await page.context().close();

  page = await newPage(browser, { ...DESKTOP, reducedMotion: 'reduce' }, AFTERNOON);
  await open(page);
  await page.click('#solside');
  await page.waitForSelector('.solbar.ind');
  now = await facts(page);
  check(`${label}: calm people get the hour at once`, now.minutes === 810, now.minutes);
  check(`${label}: and no play button`, await page.locator('.solbar-spil').isHidden());
  await page.click('#solside');
  await page.waitForTimeout(60);
  check(`${label}: and it is off at once`, await page.locator('.solbar').isHidden());
  check(`${label}: no errors by keyboard`, !page.problems.length, page.problems);
  await browser.close();
};

const labels = async (label, launch) => {
  const browser = await launch(),
    page = await newPage(browser, DESKTOP, AFTERNOON),
    shows = (selector, opacity) =>
      until(
        page,
        ([selector, opacity]) =>
          getComputedStyle(document.querySelector(selector), '::after').opacity === opacity,
        [selector, opacity],
      );
  await open(page);
  await page.hover('#solside');
  check(`${label}: the sun button has its label`, await shows('#solside', '1'));
  await turnOn(page);
  check(`${label}: pressed, the label is gone`, await shows('#solside', '0'));
  const [buttons, bar, card] = await page.evaluate(() =>
    ['.knapper', '.solbar', '#sted'].map(s => +getComputedStyle(document.querySelector(s)).zIndex),
  );
  check(
    `${label}: the other labels lie in front of the bar, behind a card`,
    buttons > bar && buttons <= card,
    [buttons, bar, card],
  );
  await page.hover('#tema');
  check(`${label}: and they still show`, await shows('#tema', '1'));
  await shot(page, 'navne-paa-knapper');
  check(`${label}: no errors with the labels`, !page.problems.length, page.problems);
  await browser.close();
};

(async () => {
  const { Chromium, WebKit } = ENGINES;
  const jobs = [
    ['basics Chromium', () => basics('Chromium', Chromium, DESKTOP)],
    ['basics WebKit', () => basics('WebKit', WebKit, DESKTOP)],
    ['basics iPhone', () => basics('iPhone', WebKit, PHONE)],
    ['ways Chromium', () => ways('Chromium', Chromium, DESKTOP)],
    ['ways iPhone', () => ways('iPhone', WebKit, PHONE)],
    ['hours Chromium', () => hours('Chromium', Chromium, DESKTOP)],
    ['hours iPhone', () => hours('iPhone', WebKit, PHONE)],
    ['places Chromium', () => places('Chromium', Chromium, DESKTOP)],
    ['places iPhone', () => places('iPhone', WebKit, PHONE)],
    ['picture Chromium', () => picture('Chromium', Chromium, DESKTOP)],
    ['picture iPhone', () => picture('iPhone', WebKit, PHONE)],
    ['trouble Chromium', () => trouble('Chromium', Chromium, DESKTOP)],
    ['trouble iPhone', () => trouble('iPhone', WebKit, PHONE)],
    ['layout Chromium', () => layout('Chromium', Chromium)],
    ['keyboard Chromium', () => keyboard('Chromium', Chromium)],
    ['labels Chromium', () => labels('Chromium', Chromium)],
    ['labels WebKit', () => labels('WebKit', WebKit)],
  ].filter(([name]) => name.includes(ONLY));
  const next = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift())
      await job[1]().catch(error => check(job[0], false, error.message.slice(0, 600)));
  };
  await Promise.all([next(), next(), next()]);
  console.log(`${ok} ok, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();

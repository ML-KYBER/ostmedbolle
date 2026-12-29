import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { overlaps, rectOf } from '../../support/geometry.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite, wanted } from '../../support/suite.mjs';
import { comesTrue, until } from '../../support/comes-true.mjs';
import * as sun from '../../support/map/sun-page.mjs';

const address = await siteAddress();
const AFTERNOON = new Date('2026-12-20T13:30:00+01:00');
const EVENING = new Date('2026-12-20T19:00:00+01:00');
const DUSK = new Date('2026-12-20T15:20:00+01:00');
const DAWN = new Date('2026-12-20T07:30:00+01:00');
const SUMMER = new Date('2027-06-21T13:00:00+02:00');
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = devices['iPhone 14'];
const ENGINES = { Chromium: () => chromium.launch(), WebKit: () => webkit.launch() };

const { check, finish } = createSuite();
const { newPage, open, faultless } = sun.sunVisits(address, check);

const atRest = async (page, label) => {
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
};

const firstTap = async (page, label, phone) => {
  const button = page.locator('#solside');
  const started = performance.now();
  await button.click();
  await page.waitForSelector('.solbar.ind', { timeout: 8000 });
  check(`${label}: the bar is there within a second`, performance.now() - started < 1000);
  check(
    `${label}: it counts the places in the sun`,
    await sun.answers(page, /^\d+ steder? i solen$/),
    await sun.answer(page),
  );
  await sun.settled(page);
  const now = await sun.facts(page);
  check(
    `${label}: it opens at the hour of the day`,
    (await sun.clock(page)) === '13.30' && now.live,
    now,
  );
  check(`${label}: the day is today`, (await sun.textOf(page, '.solbar-dag')) === 'I dag');
  check(`${label}: the address is #sol`, now.hash === '#sol');
  check(`${label}: the map comes close enough for shadows`, now.zoom >= 13.7, now.zoom);
  check(
    `${label}: pins and answer agree`,
    now.sunny > 0 &&
      now.others > 0 &&
      now.sunny === now.marked &&
      (await sun.answer(page)).startsWith(`${now.sunny + now.others} `),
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
    ['.solbar', '.dok', '.kredit'].map(selector => rectOf(page, selector)),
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
  await sun.shot(page, `${phone ? 'telefon' : 'computer'}-${label.split(' ')[0].toLowerCase()}`);
};

const theSlider = async (page, label) => {
  await sun.dragSun(page, 0.3, { release: false });
  const dragged = await sun.facts(page);
  await page.mouse.up();
  let now = await sun.facts(page);
  check(`${label}: the sun follows the finger`, dragged.minutes < 680 && !dragged.live, dragged);
  check(
    `${label}: it lands on five minutes`,
    now.minutes % 5 === 0 && Math.abs(now.minutes - dragged.minutes) < 3,
    now,
  );
  check(`${label}: pins follow the sun`, now.sunny === now.marked, now);
  check(`${label}: Nu comes forward`, await page.locator('.solbar-nu').isVisible());
  await page.click('.solbar-nu');
  now = await sun.facts(page);
  check(
    `${label}: Nu goes back to the clock`,
    now.live && (await sun.clock(page)) === '13.30',
    now,
  );
};

const anotherDay = async (page, label) => {
  const now = await sun.facts(page);
  await sun.chooseDay(page, '21. juni');
  const june = await sun.facts(page);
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
  await sun.chooseDay(page, 'I dag');
  await page.click('.solbar-nu');

  await page.click('.solbar-spil');
  await page.waitForTimeout(700);
  const playing = await sun.facts(page);
  check(
    `${label}: the day plays`,
    playing.minutes > now.minutes + 10 &&
      (await page.locator('.solbar-spil').getAttribute('aria-label')) === 'Stop',
    playing,
  );
  await page.click('.solbar-spil');
  const stopped = await sun.facts(page);
  await page.waitForTimeout(250);
  check(`${label}: and stops`, (await sun.facts(page)).minutes === stopped.minutes);
  await page.click('.solbar-nu');
};

const theList = async (page, label, phone) => {
  const now = await sun.facts(page);
  await page.locator('.solbar-svar').click();
  await page.waitForSelector('#sted.ind .liste');
  const rows = await page.locator('.alle li:not([hidden])').count();
  check(`${label}: the answer opens the list of them`, rows === now.sunny + now.others, {
    rows,
    now,
  });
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
    check(
      `${label}: the bar gives way to the list`,
      await comesTrue(
        page.waitForFunction(
          () => getComputedStyle(document.querySelector('.solbar')).visibility === 'hidden',
        ),
      ),
    );
  } else {
    await page.waitForTimeout(600);
    const [bar, sheet] = await Promise.all([rectOf(page, '.solbar'), rectOf(page, '#sted')]);
    check(`${label}: the bar stands beside the list`, !overlaps(bar, sheet) && bar.right <= 1440, {
      bar,
      sheet,
    });
  }
};

const theCard = async (page, label, phone) => {
  await page.locator('.alle li:not([hidden]) .rad').first().click();
  await page.waitForSelector(phone ? '#sted.ind .kort' : '#sted.ind .besog');
  await sun.settled(page);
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
    await sun.shot(page, `computer-kort-${label.split(' ')[0].toLowerCase()}`);
  }
  await line.click();
  await sun.settled(page);
  await page.waitForTimeout(1300);
  const now = await sun.facts(page);
  if (phone) {
    check(
      `${label}: a tap closes the card and the bar follows the place`,
      now.view === '' &&
        /: (ingen )?sol /.test(await sun.answer(page)) &&
        (await page.locator('.solbar').isVisible()),
      { now, answer: await sun.answer(page) },
    );
    check(
      `${label}: with its sunny hours on the path`,
      (await page.locator('.solbar-lys').count()) > 0,
    );
    await sun.shot(page, 'telefon-sted');
    await page.locator('.solbar-svar').click();
    await page.waitForSelector('#sted.ind .kort');
    check(`${label}: and the name leads back to the card`, (await sun.facts(page)).view === 'sted');
  } else
    check(`${label}: the card stays beside the bar`, now.view === 'sted' && now.zoom >= 16, now);
};

const leaving = async (page, label) => {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  let now = await sun.facts(page);
  check(`${label}: Esc closes the card first`, now.on && now.view === '', now);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  now = await sun.facts(page);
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
    !(await sun.textOf(page, '#kilder a[href="kilder.txt"]')).includes('Frederiksberg'),
  );
};

const basics = async (label, launch, options) => {
  const browser = await launch();
  const phone = options === PHONE;
  const page = await newPage(browser, options, AFTERNOON);
  await open(page);
  await atRest(page, label);
  await firstTap(page, label, phone);
  await theSlider(page, label);
  await anotherDay(page, label);
  await theList(page, label, phone);
  await theCard(page, label, phone);
  await leaving(page, label);
  await faultless(page, `${label}: no errors`);
  await browser.close();
};

const ways = async (label, launch, options) => {
  const browser = await launch();
  const phone = options === PHONE;
  let page = await newPage(browser, options, AFTERNOON);
  await open(page, '#sol');
  await page.waitForSelector('.solbar.ind', { timeout: 12000 });
  check(`${label}: #sol opens it`, (await sun.facts(page)).on);
  await sun.answers(page, /steder? i solen/);
  if (phone) {
    await page.click('.solbar-luk');
    await page.waitForSelector('.solbar', { state: 'hidden' });
    check(`${label}: × closes it`, !(await sun.isOn(page)));
  } else {
    await page.click('#solside');
    await page.waitForSelector('.solbar', { state: 'hidden' });
    check(`${label}: the same button closes it`, !(await sun.isOn(page)));
  }

  await page.click(phone ? '#merek-mobil' : '#merek');
  await page.waitForSelector('#sted.ind .mere-menu');
  await page.locator('.sol-ind').click();
  await page.waitForSelector('.solbar.ind');
  let now = await sun.facts(page);
  check(`${label}: Udforsk opens it and leaves`, now.on && now.view === '', now);
  await sun.arrived(page);

  const lit = await page.evaluate(async () => {
    const [{ sunnySlugs }, { shownTime }, { steder }] = await Promise.all(
      [
        '/kort/js/sun/door-sun.js',
        '/kort/js/sun/sun-clock.js',
        '/assets/js/places/place-data.js',
      ].map(address => import(address)),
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
    picks.push((await sun.facts(page)).place);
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
  now = await sun.facts(page);
  check(`${label}: Tidsmaskinen turns it off`, !now.on && now.view === 'tid', now);
  await page.click('#solside');
  await page.waitForSelector('.solbar.ind');
  now = await sun.facts(page);
  check(`${label}: and Solsiden leaves Tidsmaskinen`, now.on && now.view === '', now);

  await page.evaluate(() => (location.hash = '#rute/rondo+meyers+hart'));
  await page.waitForSelector('.rute .rute-stop, .rute-kort .rute-sted', {
    state: 'attached',
    timeout: 20000,
  });
  now = await sun.facts(page);
  check(`${label}: Bolleruten keeps the sun`, now.on && now.view === 'rute', now);
  await sun.settled(page);
  const order = await page.evaluate(async () => {
    const { map } = await import('/kort/js/map/map.js');
    return map.getStyle().layers.map(layer => layer.id);
  });
  check(
    `${label}: the route lies over the shadows`,
    order.indexOf('rute-kant') > order.indexOf('sol-huskant'),
    order.slice(-30),
  );
  await sun.shot(page, `rute-${phone ? 'telefon' : label.split(' ')[0].toLowerCase()}`);
  await page.locator('.rute-flyv:visible').first().click();
  await sun.viewIs(page, 'flyv');
  check(`${label}: flying the route turns it off`, !(await sun.isOn(page)));
  check(`${label}: and the map keeps moving`, await sun.answersIn(page, 8000));
  await faultless(page, `${label}: no errors on the way`);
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
  await sun.settled(page);
  now = await sun.facts(page);
  check(`${label}: a tap on it opens Solsiden right there`, now.on && now.zoom >= 16.5, now);
  await page.evaluate(() => {
    import('/kort/js/map/map.js').then(({ map }) => {
      map.jumpTo({ bearing: 90 });
      map.once('idle', () => map.jumpTo({ bearing: 0 }));
    });
  });
  await page.waitForTimeout(300);
  const canTurn = await sun.answersIn(page, 8000);
  check(`${label}: the map can be turned a quarter with the sun on`, canTurn);
  if (!canTurn) return browser.close();
  await sun.settled(page);
  if (phone)
    check(
      `${label}: with the place in the bar`,
      /^Hart/.test(await sun.answer(page)),
      await sun.answer(page),
    );
  await faultless(page, `${label}: no errors from the card`);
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
    (await sun.answer(page)) === 'Solen er gået ned. Her er i morgen.',
    await sun.answer(page),
  );
  await page.waitForTimeout(1300);
  let now = await sun.facts(page);
  check(
    `${label}: and shows noon tomorrow`,
    now.day === '2026-12-21' &&
      now.minutes === 720 &&
      (await sun.textOf(page, '.solbar-dag')) === 'I morgen',
    now,
  );
  check(`${label}: without Nu, since it is dark now`, await page.locator('.solbar-nu').isHidden());
  check(
    `${label}: and then the count`,
    await sun.answers(page, /steder? i solen/, 9000),
    await sun.answer(page),
  );
  await page.context().close();

  page = await at(DUSK);
  check(
    `${label}: just before sunset it says so`,
    (await sun.answer(page)) === 'Solen er på vej ned. Her er i morgen.',
    await sun.answer(page),
  );
  await page.context().close();

  page = await at(DAWN);
  check(
    `${label}: before sunrise it shows noon today`,
    /Her er kl\. 12\./.test(await sun.answer(page)),
    await sun.answer(page),
  );
  await page.waitForTimeout(1300);
  now = await sun.facts(page);
  check(`${label}: today, that is`, now.day === '2026-12-20' && now.minutes === 720, now);
  await page.context().close();

  page = await at(SUMMER, { 'bmo-mode': 'dark' });
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'), null, {
    timeout: 5000,
  });
  check(`${label}: night people get daylight`, !(await sun.facts(page)).dark);
  check(
    `${label}: and keep their choice`,
    (await page.evaluate(() => localStorage.getItem('bmo-mode'))) === 'dark',
  );
  await sun.answers(page, /steder? i solen/);
  await sun.settled(page);
  await sun.shot(page, `juni-${options === PHONE ? 'telefon' : 'computer'}`);
  await page.click('#solside');
  check(
    `${label}: the night comes back after it`,
    await comesTrue(
      page.waitForFunction(() => document.documentElement.classList.contains('dark'), null, {
        timeout: 5000,
      }),
    ),
  );
  await page.context().close();

  page = await at(SUMMER);
  await sun.answers(page, /steder? i solen/);
  await page.click('#tema');
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'), null, {
    timeout: 5000,
  });
  now = await sun.facts(page);
  check(`${label}: Nat turns Solsiden off`, !now.on && now.dark, now);
  await faultless(page, `${label}: no errors at any hour`);
  await browser.close();
};

const places = async (label, launch, options) => {
  const browser = await launch();
  const page = await newPage(browser, options, AFTERNOON);
  const jump = (centre, zoom) =>
    page.evaluate(
      async ([centre, zoom]) => {
        const { map } = await import('/kort/js/map/map.js');
        map.jumpTo({ center: centre, zoom });
      },
      [centre, zoom],
    );
  await open(page);
  await sun.turnOn(page);
  await jump([10.2039, 56.1629], 15);
  check(
    `${label}: Aarhus has no shadows and says so`,
    await sun.answers(page, /^Kun København og Frederiksberg\. Hop dertil$/),
    await sun.answer(page),
  );
  await page.locator('.solbar-svar').click();
  check(
    `${label}: and leads to Copenhagen`,
    await sun.answers(page, /steder? i solen/),
    await sun.answer(page),
  );
  await jump([12.57, 55.68], 11);
  check(
    `${label}: far out it asks for a closer look`,
    await sun.answers(page, /^Zoom ind for at se skyggerne$/),
    await sun.answer(page),
  );
  await page.locator('.solbar-svar').click();
  await sun.settled(page);
  check(`${label}: and goes there`, (await sun.facts(page)).zoom >= 15, await sun.facts(page));
  const quarter = await page.evaluate(() =>
    import('/kort/js/sun/door-sun.js').then(({ rebuiltQuarters }) => rebuiltQuarters()[0]),
  );
  await jump([quarter.lon, quarter.lat], 16);
  check(
    `${label}: a rebuilt quarter says the newest houses are missing`,
    await sun.answers(page, /^De nyeste huse her er ikke med$/),
    await sun.answer(page),
  );

  const cards = await page.evaluate(async () => {
    const [{ steder }, { doorOf }, { actions }] = await Promise.all(
      ['/assets/js/places/place-data.js', '/kort/js/sun/door-sun.js', '/kort/js/core/state.js'].map(
        address => import(address),
      ),
    );
    const wrong = [];
    const keep = history.replaceState;
    history.replaceState = () => {};
    for (let i = 0; i < steder.length; i++) {
      actions.openPlace(i, false);
      const lines = [...document.querySelectorAll('.sol-linje')].filter(line => !line.hidden);
      const expected = !steder[i].lukket && doorOf(steder[i].slug) ? 2 : 0;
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
  await faultless(page, `${label}: no errors across the map`);
  await browser.close();
};

const picture = async (label, launch, options) => {
  const browser = await launch();
  const page = await newPage(browser, options, AFTERNOON);
  await open(page);
  await sun.turnOn(page);
  await sun.chooseDay(page, '21. marts');
  const tests = await page.evaluate(async () => {
    const [{ steder }, { sunRuns, sunnySlugs, doorOf }, { daylightOn, timeAt }, { map }] =
      await Promise.all(
        [
          '/assets/js/places/place-data.js',
          '/kort/js/sun/door-sun.js',
          '/kort/js/sun/sun.js',
          '/kort/js/map/map.js',
        ].map(address => import(address)),
      );
    for (const { id, type } of map.getStyle().layers)
      if (type === 'symbol') map.setLayoutProperty(id, 'visibility', 'none');
    const day = '2027-03-21';
    const { rise, set } = daylightOn(day);
    const found = [];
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
    await sun.setMinutes(page, minutes);
    return page.evaluate(
      ({ lon, lat }) =>
        import('/kort/js/map/map.js').then(
          ({ map }) =>
            new Promise(resolve => {
              let frames = 0;
              const read = () => {
                if (++frames < 4 || !map.areTilesLoaded()) return map.triggerRepaint();
                map.off('render', read);
                const gl = map.getCanvas().getContext('webgl2');
                const { x, y } = map.project([lon, lat]);
                const ratio = gl.drawingBufferWidth / map.getCanvas().clientWidth;
                const pixels = new Uint8Array(4 * 25);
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
    const light = await brightness(test, test.light);
    const dark = await brightness(test, test.dark);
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
  await open(page);
  await page.click('#solside');
  await page.waitForSelector('.solbar.ind');
  check(
    `${label}: missing shadows are said out loud`,
    await sun.answers(page, /^Skyggerne kunne ikke hentes\. Prøv igen$/, 15000),
    await sun.answer(page),
  );
  await page.unroute('**/skygge.pmtiles*');
  await page.locator('.solbar-svar').click();
  check(
    `${label}: and one tap tries again`,
    await sun.answers(page, /steder? i solen/, 15000),
    await sun.answer(page),
  );
  await page.context().close();

  page = await newPage(browser, options, AFTERNOON);
  await page.route('**/horisonter.js*', route => route.abort());
  await open(page);
  await page.click('#solside');
  await page.waitForTimeout(1200);
  check(
    `${label}: without skylines the button stays off and the map works`,
    !(await sun.isOn(page)) &&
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
  await sun.turnOn(page);
  const restored = await page.evaluate(async () => {
    const { map } = await import('/kort/js/map/map.js');
    const canvas = map.getCanvas();
    const extension = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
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
  await sun.settled(page);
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
    (await sun.facts(page)).marked === (await sun.facts(page)).sunny,
    await sun.facts(page),
  );
  await sun.shot(page, 'efter-tabt-grafik');
  await page.context().close();
  await browser.close();
};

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
].filter(([name]) => wanted(name));
await sun.inLanes(jobs, check);
finish();

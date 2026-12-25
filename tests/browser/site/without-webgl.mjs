import fs from 'node:fs';
import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8791').replace(/\/+$/, '');
const ONLY = process.argv[3] || '';
const AT_ONCE = 3;
const AXE = fs.readFileSync(
  'axe-core/axe.min.js',
  'utf8',
);
const { defaultBrowserType: _, ...PHONE } = devices['iPhone 13'];
const touch = (width, height) => ({
  viewport: { width, height },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const DESK = { viewport: { width: 1440, height: 900 } };
const ENGINES = {
  Chromium: {
    launch: () => chromium.launch({ args: ['--headless=new', '--disable-3d-apis'] }),
    flow: DESK,
    sizes: { desk: DESK, 768: { viewport: { width: 768, height: 1024 } } },
  },
  WebKit: {
    launch: () => webkit.launch(),
    flow: PHONE,
    sizes: { iPhone: PHONE, 320: touch(320, 568), sideways: touch(844, 390) },
  },
};
const SUMMER_NOON = new Date('2026-06-15T12:00:00+02:00');
const LINKS = {
  '#hart': 'Hart',
  '#find-din-bolle': 'Find din bolle',
  '#gaet-bollen': 'Gæt bollen',
  '#spoerg=billig%20bolle': 'Spørg bollen',
  '#rute/hart+juno': 'Bolleruten',
  '#stem': 'Folkets næste bolle',
  '#tidsmaskinen': 'Tidsmaskinen',
  '#smagsprofil': 'Din smagsprofil',
};

let ok = 0,
  fail = 0;
const check = (name, passed, detail = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
};

const seed = answered => {
  localStorage.setItem('bmo-rum', '1');
  localStorage.setItem('bmo-by', '1');
  localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: answered }));
  document.addEventListener('securitypolicyviolation', e =>
    console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`),
  );
  const { getContext } = HTMLCanvasElement.prototype;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    return /webgl/.test(kind) ? null : getContext.call(this, kind, ...rest);
  };
};

const open = async (browser, options, address, { time = null, missing = '' } = {}) => {
  const context = await browser.newContext({
    serviceWorkers: 'block',
    locale: 'da-DK',
    timezoneId: 'Europe/Copenhagen',
    ...options,
  });
  await context.addInitScript(seed, (time ?? new Date()).getTime());
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.problems = [];
  page.fetched = [];
  page.on('console', m => {
    if (m.type() === 'error' && !/apply a stylesheet/.test(m.text()))
      page.problems.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => page.problems.push(e.message.slice(0, 200)));
  page.on('request', r => page.fetched.push(r.url()));
  if (time) await page.clock.setFixedTime(time);
  if (missing) await page.route(missing, route => route.abort());
  await page.goto(BASE + address);
  return page;
};

const openMap = async (browser, options, hash = '', time = null) => {
  const page = await open(browser, options, `/kort/${hash}`, { time });
  await page.waitForSelector('html.klar', { timeout: 20000 }).catch(() => {});
  await page.waitForSelector('#sted.ind').catch(() => {});
  await page.waitForTimeout(700);
  return page;
};

const viewIs = (page, wanted) =>
  page
    .waitForFunction(
      async wanted => (await import('/kort/js/core/state.js')).state.view === wanted,
      wanted,
      { timeout: 5000 },
    )
    .then(
      () => page.waitForTimeout(500),
      () => {},
    );

const facts = page =>
  page.evaluate(async () => {
    const [{ steder }, { state }, { PLACES_BY_SCORE }] = await Promise.all(
      ['places/place-data', 'core/state', 'places/places'].map(
        name => import(`/kort/js/${name}.js`),
      ),
    );
    const box = selector => {
      const { left, top, right, bottom } = document.querySelector(selector).getBoundingClientRect();
      return { left, top, right, bottom };
    };
    const seen = selector => document.querySelector(selector).getClientRects().length > 0;
    const rows = [...document.querySelectorAll('#sted .liste .rad')].filter(
      row => row.getClientRects().length,
    );
    return {
      ready: document.documentElement.className,
      view: state.view,
      hash: location.hash,
      count: document.querySelector('.tal').textContent,
      reviews: steder.reduce((sum, place) => sum + place.besog.length, 0),
      places: steder.length,
      names: rows.map(row => row.querySelector('b').textContent),
      expected: PLACES_BY_SCORE.map(i => steder[i].navn),
      note: document.querySelector('.uden-kort-besked')?.textContent ?? '',
      status: document.querySelector('.antal')?.textContent ?? '',
      buttons: ['#verden', '#ud', '#ind', '#solside', '#sted .x'].filter(seen),
      sheet: box('#sted'),
      credit: box('.kredit'),
      dock: box('.knapper'),
      top: box('.top'),
      wide: document.documentElement.scrollWidth - innerWidth,
      picture: getComputedStyle(document.querySelector('#kort')).backgroundImage,
      focus: document.activeElement.id || document.activeElement.className,
      heading: document.querySelector('#sted .indhold h2')?.textContent ?? '',
    };
  });

const apart = (a, b) =>
  a.bottom <= b.top + 1 || a.top >= b.bottom - 1 || a.right <= b.left + 1 || a.left >= b.right - 1;

const listSuite = async (browser, label, options) => {
  const page = await openMap(browser, options);
  const now = await facts(page);
  check(`${label} the page gets ready`, /\bklar\b/.test(now.ready), now.ready);
  check(
    `${label} the title counts the places and the reviews`,
    now.count === `${now.places} steder, ${now.reviews} anmeldelser`,
    now.count,
  );
  check(
    `${label} the note says why there is no map`,
    now.note ===
      'Kortet kræver WebGL 2Din browser kan ikke tegne det. Her står alle stederne i stedet.',
    now.note,
  );
  check(
    `${label} every place has a row, the best first`,
    now.places > 100 && now.names.join('|') === now.expected.join('|'),
    `${now.names.length} of ${now.places}`,
  );
  check(`${label} no buttons that need the map`, !now.buttons.length, now.buttons.join());
  check(
    `${label} the sheet, the dock, the title and the credit line are apart`,
    apart(now.sheet, now.dock) &&
      apart(now.sheet, now.top) &&
      apart(now.sheet, now.credit) &&
      apart(now.dock, now.credit),
    now,
  );
  check(`${label} no sideways scroll`, now.wide <= 0, now.wide);
  check(`${label} the picture of the map lies behind`, /stille-dag\.webp/.test(now.picture));
  check(
    `${label} no map tiles are fetched`,
    !page.fetched.some(url => /pmtiles|\.pbf/.test(url)),
    page.fetched.filter(url => /pmtiles|\.pbf/.test(url)).slice(0, 2),
  );
  await page.locator('#tema:visible').click();
  await page.waitForSelector('html.dark', { timeout: 6000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.sky'), null, { timeout: 8000 });
  const night = await facts(page);
  check(
    `${label} at night the picture is the dark one`,
    /stille-nat\.webp/.test(night.picture),
    night.picture,
  );
  await page.evaluate(AXE);
  const faults = await page.evaluate(async () => {
    const { violations } = await window.axe.run(document, { resultTypes: ['violations'] });
    return violations.flatMap(({ id, nodes }) =>
      nodes.slice(0, 2).map(node => `${id} ${node.target.join(' ')}`),
    );
  });
  check(`${label} axe finds nothing`, !faults.length, faults.slice(0, 4).join(' | '));
  check(`${label} no errors`, !page.problems.length, page.problems.slice(0, 3).join(' | '));
  await page.context().close();
};

const keySuite = async (browser, label, options) => {
  const page = await openMap(browser, options);
  const row = page.locator('#sted .liste .rad').nth(2);
  await row.focus();
  await page.keyboard.press('Enter');
  await viewIs(page, 'sted');
  const card = await facts(page);
  check(
    `${label} Enter on a row opens its card and names it in the address`,
    card.view === 'sted' && card.hash.length > 1 && card.buttons.includes('#sted .x'),
    card,
  );
  await page.keyboard.press('Escape');
  await viewIs(page, 'liste');
  const back = await facts(page);
  check(
    `${label} Escape goes back to the list with focus on the same row`,
    back.view === 'liste' &&
      back.hash === '' &&
      (await row.evaluate(node => node === document.activeElement)),
    back.focus,
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check(`${label} Escape never closes the list`, (await facts(page)).view === 'liste');
  await row.click();
  await viewIs(page, 'sted');
  await page.locator('#sted .x').click();
  await viewIs(page, 'liste');
  check(`${label} the close button goes back to the list`, (await facts(page)).view === 'liste');
  await page.locator('#liste').click();
  await page.waitForTimeout(300);
  const again = await facts(page);
  check(
    `${label} the list button keeps the list open`,
    again.view === 'liste' && again.names.length === again.places,
    again.view,
  );
  await page.locator('.soeg input').fill('østerbro');
  const found = await facts(page);
  check(
    `${label} the search narrows the list`,
    found.names.length > 5 &&
      found.names.length < found.places &&
      found.status === `${found.names.length} steder`,
    `${found.names.length} ${found.status}`,
  );
  await page.locator('.soeg input').press('Enter');
  await viewIs(page, 'sted');
  const first = await facts(page);
  check(
    `${label} Enter in the search opens the first and leaves it open`,
    first.view === 'sted' && first.heading === found.names[0],
    `${first.view} ${first.heading}`,
  );
  check(`${label} keys: no errors`, !page.problems.length, page.problems.slice(0, 3).join(' | '));
  await page.context().close();
};

const toolSuite = async (browser, label, options) => {
  const page = await openMap(browser, options, '', SUMMER_NOON);
  const change = page.locator('.liste [role="switch"]');
  await change.click();
  await page.waitForFunction(
    () => document.querySelectorAll('.flere-gruppe .rad').length > 20,
    null,
    { timeout: 8000 },
  );
  const more = await facts(page);
  check(
    `${label} the switch adds the places without a score`,
    more.names.length > more.places + 20 &&
      (await change.getAttribute('aria-checked')) === 'true' &&
      (await page.evaluate(() => localStorage.getItem('bmo-kort-lag'))) === '"flere"',
    more.names.length,
  );
  await change.click();
  await page.waitForTimeout(300);
  check(
    `${label} the switch takes them away again`,
    (await facts(page)).names.length === more.places,
  );
  await page.locator('#merek:visible, #merek-mobil:visible').first().click();
  await page.locator('.sol-ind').click();
  await page.waitForFunction(() => document.querySelector('.chip[aria-pressed="true"]'));
  await page.waitForTimeout(400);
  const sun = await facts(page);
  check(
    `${label} the sun entry lists the places in the sun`,
    sun.view === 'liste' && sun.names.length > 3 && sun.names.length < sun.places,
    `${sun.names.length} ${sun.status}`,
  );
  await page.locator('.ryd').click();
  await page.locator('#held').click();
  await page.waitForTimeout(700);
  check(`${label} the dice open a place`, (await facts(page)).view === 'sted');
  const line = page.locator('#sted .sol-linje:visible');
  if (await line.count())
    check(`${label} the sun line on the card is plain text`, await line.first().isDisabled());
  await page.locator('#merek:visible, #merek-mobil:visible').first().click();
  await page.locator('.rute-ind').click();
  await page.getByRole('button', { name: 'Midt i København' }).click();
  await page.locator('.rute-find').click();
  await page.waitForSelector('.rute-stop, .rute-kort', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(500);
  const route = await facts(page);
  check(
    `${label} a route is found from the middle of Copenhagen`,
    /^#rute\/[a-z0-9-]+\+/.test(route.hash) && (await page.locator('.rute-flyv').count()) === 0,
    route.hash,
  );
  check(`${label} tools: no errors`, !page.problems.length, page.problems.slice(0, 3).join(' | '));
  await page.context().close();
};

const linkSuite = async (browser, label, options) => {
  for (const [hash, heading] of Object.entries(LINKS)) {
    const page = await openMap(browser, options, hash);
    const now = await facts(page);
    check(
      `${label} ${hash} opens`,
      now.heading === heading && now.hash === hash && now.buttons.includes('#sted .x'),
      `${now.heading} ${now.hash}`,
    );
    check(`${label} ${hash}: no errors`, !page.problems.length, page.problems.slice(0, 2));
    await page.context().close();
  }
  const page = await openMap(browser, options, '#findes-ikke');
  const now = await facts(page);
  check(
    `${label} an unknown address gives the list`,
    now.view === 'liste' && now.hash === '',
    now.hash,
  );
  await page.context().close();
};

const frameSuite = async (browser, label, options) => {
  const page = await open(browser, options, '/');
  await page.waitForSelector('.gade .uk');
  await page.waitForTimeout(1500);
  const start = Date.now();
  await page.locator('a[href="kort/"]').first().click();
  await page.waitForSelector('.kortlag.vis', { timeout: 15000 });
  const took = Date.now() - start;
  check(`${label} from the front page: the map layer does not wait in vain`, took < 5000, took);
  const frame = page.frameLocator('.kortlag iframe');
  await frame
    .locator('.liste .rad')
    .first()
    .waitFor({ timeout: 8000 })
    .catch(() => {});
  check(
    `${label} from the front page: the list is inside`,
    (await frame.locator('.liste .rad').count()) > 100 &&
      (await frame.locator('.uden-kort-besked').isVisible()),
  );
  await page.waitForTimeout(1500);
  await frame.locator('.hjem').click();
  const home = await page
    .waitForFunction(() => !document.querySelector('.kortlag').classList.contains('vis'), null, {
      timeout: 8000,
    })
    .then(
      () => true,
      () => false,
    );
  check(`${label} from the front page: the way home works`, home);
  check(`${label} front page: no errors`, !page.problems.length, page.problems.slice(0, 3));
  await page.context().close();
};

const brokenSuite = async (browser, label, options) => {
  for (const file of ['kort/kort.js', 'kort/lib/maplibre-gl.mjs', 'kort/js/core/panel.js']) {
    const missing = `**/${file}*`;
    const page = await open(browser, options, '/kort/', { missing });
    const again = page.locator('.tal .ryd');
    await again.waitFor();
    check(
      `${label} without ${file} the page says so`,
      (await page.locator('.tal').textContent()) === 'Kunne ikke hentes. Prøv igen',
    );
    await page.unroute(missing);
    await again.click();
    await page.waitForSelector('html.klar #sted.ind', { timeout: 15000 }).catch(() => {});
    check(
      `${label} without ${file} a new try opens the list`,
      (await page.locator('#sted .liste .rad').count()) > 100,
    );
    await page.context().close();
  }
};

const doorSuite = async (browser, label, options) => {
  const bag = await open(browser, options, '/bag/');
  await bag.waitForSelector('[data-lage]', { timeout: 15000 });
  check(
    `${label} the baking page draws the bun by hand`,
    (await bag.locator('[data-lage]').getAttribute('data-lage')) === 'svg' &&
      !bag.fetched.some(url => /three\.module|\/bag\/stage\/stage\.js/.test(url)),
    bag.fetched.filter(url => /three|stage/.test(url)).slice(0, 3),
  );
  check(`${label} baking page: no errors`, !bag.problems.length, bag.problems.slice(0, 3));
  await bag.context().close();
  const sea = await open(browser, options, '/havet/');
  await sea.waitForSelector('#kajen:not([hidden])', { timeout: 15000 });
  await sea.waitForTimeout(1200);
  check(
    `${label} the sea page stays on the quay without three.js`,
    !sea.fetched.some(url => /three\.module|\/havet\/sea\//.test(url)),
    sea.fetched.filter(url => /three|\/sea\//.test(url)).slice(0, 3),
  );
  check(`${label} sea page: no errors`, !sea.problems.length, sea.problems.slice(0, 3));
  await sea.context().close();
};

(async () => {
  await Promise.all(
    Object.entries(ENGINES).map(async ([name, { launch, flow, sizes }]) => {
      const browser = await launch();
      const jobs = [
        ...Object.entries(sizes).map(([size, options]) => [
          `${name} ${size}`,
          label => listSuite(browser, label, options),
        ]),
        ...Object.entries({
          keySuite,
          toolSuite,
          linkSuite,
          frameSuite,
          brokenSuite,
          doorSuite,
        }).map(([suiteName, suite]) => [`${name} ${suiteName}`, () => suite(browser, name, flow)]),
      ].filter(([label]) => label.includes(ONLY));
      await Promise.all(
        Array.from({ length: AT_ONCE }, async () => {
          while (jobs.length) {
            const [label, run] = jobs.shift();
            await run(label).catch(error =>
              check(
                `${label} ran to the end`,
                false,
                error.message.split('\n').slice(0, 4).join(' '),
              ),
            );
          }
        }),
      );
      await browser.close();
    }),
  );
  console.log(`${ok} ok, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require(
  path.join(process.env.HOME, '.local/share/playwright/node_modules/playwright'),
);

const BASE = (process.argv[2] || 'http://127.0.0.1:8791/').replace(/\/?$/, '/');
const MAP = `${BASE}kort/`;
const MORNING = new Date('2026-12-10T10:30:00+01:00');
const EVENING = new Date('2026-12-10T19:30:00+01:00');
const NORREBRO = { latitude: 55.6905, longitude: 12.5535 };
let ok = 0,
  fail = 0;
const check = (name, pass, detail = '') => {
  if (pass) ok++;
  else {
    fail++;
    console.log('FAIL', name, detail);
  }
};

const open = async (browser, { phone, time, hash = '', geo }) => {
  const context = await browser.newContext({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    deviceScaleFactor: phone ? 2 : 1,
    isMobile:
      phone &&
      browser.browserType().name() !== 'firefox' &&
      browser.browserType().name() !== 'webkit',
    hasTouch: phone,
    geolocation: geo,
    permissions: geo ? ['geolocation'] : [],
  });
  const page = await context.newPage();
  page.problems = [];
  page.on('console', m => {
    if (m.type() === 'error') page.problems.push(m.text());
  });
  page.on('pageerror', e => page.problems.push(e.message));
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', e =>
      console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`),
    ),
  );
  await page.clock.setFixedTime(time);
  await page.goto(MAP + hash);
  await page.waitForSelector('html.klar', { timeout: 30000 });
  await page
    .getByRole('button', { name: 'Nej tak' })
    .click({ timeout: 3000 })
    .catch(() => {});
  return page;
};

const stopNames = page => page.locator('.rute .rute-sted b').allTextContents();

const desktopFlow = async (browser, engine) => {
  const page = await open(browser, { phone: false, time: MORNING });
  await page.click('#merek');
  await page.getByRole('button', { name: /^Bolleruten/ }).click();
  await page.waitForSelector('.rute-forslag');
  check(
    `${engine} desk: empty route shows the suggestion form`,
    await page.locator('.rute-forslag h3').isVisible(),
  );
  check(`${engine} desk: pill hidden without stops`, await page.locator('.rute-pille').isHidden());
  await page.getByRole('button', { name: 'Kortets midte' }).click();
  await page.getByRole('button', { name: 'Find en rute' }).click();
  await page.waitForSelector('.rute .rute-stop', { timeout: 20000 });
  const first = await stopNames(page);
  check(`${engine} desk: a suggestion has two stops`, first.length === 2, first.join());
  const summary = (await page.locator('.rute .rute-sum').textContent()).replace(/\u00a0/g, ' ');
  check(
    `${engine} desk: summary`,
    /^2 boller, [\d,]+ (km|m), \d+ min gang$/.test(summary),
    summary,
  );
  check(
    `${engine} desk: hash names the stops`,
    /^#rute\/[a-z0-9-]+\+[a-z0-9-]+$/.test(await page.evaluate(() => location.hash)),
  );
  const links = await page.locator('.rute .rute-knapper a').evaluateAll(a => a.map(x => x.href));
  check(
    `${engine} desk: hand-off link walks`,
    links.length >= 1 && links.every(href => /mode=walking|travelmode=walking/.test(href)),
    links.join(' '),
  );
  check(
    `${engine} desk: kun åbne steder means open on arrival`,
    (await page.locator('.rute .rute-tid.lukket, .rute .rute-tid.lukker').count()) === 0,
  );
  await page.getByRole('button', { name: 'Prøv en anden rute' }).click();
  await page.waitForFunction(
    before =>
      [...document.querySelectorAll('.rute .rute-sted b')].map(b => b.textContent).join() !==
      before,
    first.join(),
    { timeout: 10000 },
  );
  const second = await stopNames(page);
  check(
    `${engine} desk: another try gives another route`,
    second.join() !== first.join(),
    second.join(),
  );
  const total = async () => page.locator('.rute-top .sub').nth(1).textContent();
  const before = await total();
  await page.getByRole('button', { name: '30 min' }).click();
  await page.waitForFunction(
    text => document.querySelectorAll('.rute-top .sub')[1]?.textContent !== text,
    before,
  );
  check(
    `${engine} desk: stay of 30 min is pressed`,
    (await page.getByRole('button', { name: '30 min' }).getAttribute('aria-pressed')) === 'true',
  );
  check(
    `${engine} desk: stay changes the total`,
    (await total()).includes('med 30 min'),
    await total(),
  );
  await page.getByRole('button', { name: 'Nærmeste station' }).click();
  await page.waitForSelector('.rute-liste .rute-start >> text=/^Slut ved /');
  check(`${engine} desk: station end row`, true);
  const [a, b] = await stopNames(page);
  await page.getByRole('button', { name: `Flyt ${a} ned` }).click();
  await page.waitForFunction(
    name => document.querySelector('.rute .rute-sted b')?.textContent === name,
    b,
  );
  check(`${engine} desk: moving a stop down swaps the order`, (await stopNames(page))[0] === b);
  await page.locator('.rute .rute-sted').first().click();
  await page.waitForSelector('.tilbage >> text=Bolleruten');
  check(`${engine} desk: a stop opens its card with a way back`, true);
  check(
    `${engine} desk: the card offers removal`,
    (await page.locator('.handlinger .rute-plus').textContent()).includes('Fjern fra ruten'),
  );
  await page.locator('.tilbage >> text=Bolleruten').click();
  await page.waitForSelector('.rute .rute-stop');
  await page
    .context()
    .grantPermissions(['clipboard-read', 'clipboard-write'])
    .catch(() => {});
  await page.getByRole('button', { name: 'Del ruten' }).click();
  await page.waitForTimeout(400);
  if (engine === 'chromium') {
    const copied = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    check(
      `${engine} desk: share copies the route link`,
      /\/kort\/#rute\/[a-z0-9-]+\+[a-z0-9-]+$/.test(copied),
      copied,
    );
  }
  await page.getByRole('button', { name: 'Ryd ruten' }).click();
  await page.waitForSelector('.rute-forslag');
  check(
    `${engine} desk: clearing brings back the form`,
    (await page.locator('.rute .rute-stop').count()) === 0,
  );
  check(
    `${engine} desk: cleared route is saved`,
    (await page.evaluate(() => JSON.parse(localStorage.getItem('bmo-rute')).stops.length)) === 0,
  );
  await page.keyboard.press('Escape');
  await page.click('#merek');
  const entry = page.getByRole('button', { name: /^Bolleruten/ });
  await entry.focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.rute-forslag');
  check(
    `${engine} desk: keyboard opening focuses the heading`,
    await page.evaluate(
      () =>
        document.activeElement?.tagName === 'H2' &&
        document.activeElement.textContent === 'Bolleruten',
    ),
  );
  check(
    `${engine} desk: opened from Udforsk, the back button leads to Udforsk`,
    (await page.locator('#sted .tilbage').first().textContent()) === 'Udforsk',
  );
  const unnamed = await page.evaluate(
    () =>
      [...document.querySelectorAll('#sted button, #sted a')].filter(
        el => !(el.getAttribute('aria-label') || el.textContent).trim(),
      ).length,
  );
  check(`${engine} desk: every control has a name`, unnamed === 0, unnamed);
  check(`${engine} desk: no console errors`, page.problems.length === 0, page.problems.join(' | '));
  await page.context().close();
};

const phoneFlow = async (browser, engine) => {
  const page = await open(browser, { phone: true, time: EVENING, geo: NORREBRO });
  await page.click('#merek-mobil');
  await page.getByRole('button', { name: /^Bolleruten/ }).click();
  await page.waitForSelector('.rute-forslag');
  await page.getByRole('button', { name: 'Find en rute' }).click();
  await page.waitForSelector('.rute-kort .rute-sted', { timeout: 20000 });
  const note = (await page.locator('.rute-kort .rute-note').allTextContents()).map(t =>
    t.replace(/\u00a0/g, ' '),
  );
  check(
    `${engine} phone: evening falls back to tomorrow morning`,
    note.some(t => t.includes('i morgen kl. 10')),
    note.join(),
  );
  check(
    `${engine} phone: route starts at the location`,
    (await page.evaluate(() => JSON.parse(localStorage.getItem('bmo-rute')).start)) === 'mig',
  );
  check(`${engine} phone: short card shown`, await page.locator('.rute-kort').isVisible());
  check(`${engine} phone: full plan hidden`, await page.locator('.rute .rute-liste').isHidden());
  await page.waitForTimeout(700);
  const box = await page.locator('#sted').boundingBox();
  check(`${engine} phone: short card leaves the map visible`, box.y > 844 * 0.45, box.y);
  await page.getByRole('button', { name: 'Se planen' }).click();
  await page.waitForSelector('.rute .rute-liste', { state: 'visible' });
  check(
    `${engine} phone: plan starts at the location`,
    (await page.locator('.rute-liste .rute-start').first().textContent()) ===
      'Start ved din placering',
  );
  check(
    `${engine} phone: open on arrival tomorrow`,
    (await page.locator('.rute .rute-tid.lukket, .rute .rute-tid.lukker').count()) === 0,
  );
  await page.locator('#sted .x').click();
  await page.waitForTimeout(700);
  check(
    `${engine} phone: pill shows the route`,
    /^Din rute: 2 boller$/.test(await page.locator('.rute-pille').textContent()),
  );
  await page.reload();
  await page.waitForSelector('html.klar', { timeout: 30000 });
  check(
    `${engine} phone: route survives a reload`,
    /^Din rute: 2 boller$/.test(await page.locator('.rute-pille').textContent()),
  );
  check(
    `${engine} phone: no console errors`,
    page.problems.length === 0,
    page.problems.join(' | '),
  );
  await page.context().close();
};

const linkFlow = async (browser, engine, outside) => {
  const page = await open(browser, { phone: true, time: MORNING, hash: '#rute/rondo+meyers+hart' });
  await page.waitForSelector('.rute-kort .rute-sted', { timeout: 20000 });
  check(
    `${engine} link: three stops in the given order`,
    (await page.locator('.rute-kort .rute-sted b').allTextContents()).join() ===
      'Rondo,Meyers,Hart',
  );
  await page.getByRole('button', { name: 'Se planen' }).click();
  await page.getByRole('button', { name: 'Find bedste rækkefølge' }).click();
  await page.waitForFunction(() => !document.querySelector('.rute-bedst'));
  check(
    `${engine} link: best order leaves manual order`,
    (await page.evaluate(() => JSON.parse(localStorage.getItem('bmo-rute')).manual)) === false,
  );
  await page.evaluate(() => (location.hash = '#juno'));
  await page.waitForSelector('.kort-top .rute-plus');
  const toggle = page.locator('.kort-top .rute-plus');
  check(
    `${engine} link: card offers adding`,
    (await toggle.getAttribute('aria-label')) === 'Tilføj til ruten',
  );
  await toggle.click();
  await page.waitForFunction(
    () =>
      document.querySelector('.kort-top .rute-plus')?.getAttribute('aria-label') ===
      'Fjern fra ruten',
  );
  check(
    `${engine} link: pill counts the new stop`,
    (await page.locator('.rute-pille').textContent()) === 'Din rute: 4 boller',
  );
  await page.evaluate(() => (location.hash = '#rute/rondo+meyers+hart+juno+lille-bakery'));
  await page.waitForSelector('.rute-kort .rute-sted');
  await page.evaluate(() => (location.hash = '#hart'));
  await page.waitForSelector('.kort-top');
  await page.evaluate(() => (location.hash = '#benji'));
  await page.waitForSelector('.kort-top .rute-plus');
  check(
    `${engine} link: a full route can't take a sixth`,
    await page.locator('.kort-top .rute-plus').isDisabled(),
  );
  check(
    `${engine} link: full route says so`,
    (await page.locator('.kort-top .rute-plus').getAttribute('aria-label')) === 'Ruten er fuld',
  );
  await page.evaluate(slug => (location.hash = `#${slug}`), outside);
  await page.waitForSelector('.kort-top');
  await page.waitForTimeout(300);
  check(
    `${engine} link: a place outside Copenhagen has no route button`,
    (await page.locator('.kort-top .rute-plus').count()) === 0,
    outside,
  );
  check(`${engine} link: no console errors`, page.problems.length === 0, page.problems.join(' | '));
  await page.context().close();
};

(async () => {
  const { steder } = await import(
    pathToFileURL(path.join(__dirname, '..', 'coming-soon', 'kort', 'steder.js'))
  );
  const outside = steder.find(
    p => !p.lukket && (p.lat > 55.74 || p.lon < 12.45 || p.lon > 12.68 || p.lat < 55.6),
  ).slug;
  for (const [engine, type] of [
    ['chromium', chromium],
    ['webkit', webkit],
  ]) {
    const browser = await type.launch();
    try {
      await desktopFlow(browser, engine);
      await phoneFlow(browser, engine);
      await linkFlow(browser, engine, outside);
    } catch (error) {
      fail++;
      console.log('FAIL', engine, error.message.split('\n')[0]);
    }
    await browser.close();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

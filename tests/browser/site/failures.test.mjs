import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { comesTrue } from '../../support/comes-true.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite, wanted } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();
const { part, finish } = createSuite();
const DESK = { viewport: { width: 1440, height: 900 } };

/** An address that cannot be decoded, and what stands on the page all the same. */
const BROKEN_ADDRESSES = [
  ['/galaksen/#%', '#galakse[data-planeter]'],
  ['/kort/#%', 'html.klar'],
  ['/kort/#rute/%', '#sted.ind .rute'],
  ['/kort/#stem/%', '#sted.ind .stem'],
  ['/kort/#spoerg=%', '#sted.ind'],
  ['/taarnet/#%', 'main'],
  ['/bag/#d=%', '[data-lage]'],
];

const brokenAddress = async (browser, check) => {
  for (const [address, selector] of BROKEN_ADDRESSES) {
    const { page, troubles, close } = await openVisitor(browser, BASE, { device: DESK });
    await page.goto(BASE + address);
    check(
      `${address} opens`,
      await comesTrue(page.locator(selector).first().waitFor({ timeout: 20_000 })),
    );
    await page.waitForTimeout(1200);
    if (address.startsWith('/galaksen/'))
      check(`${address} says nothing of lost graphics`, !(await page.locator('#tabt').isVisible()));
    check(`${address} breaks nothing`, !troubles.length, troubles);
    await close();
  }
};

const text = async (route, change) => {
  const answer = await route.fetch();
  await route.fulfill({ response: answer, body: change(await answer.text()) });
};

const missing = route => route.fulfill({ status: 404, body: '' });

const throwing = name => route =>
  text(route, body => body.replace(`function ${name}() {`, `$&\n  throw new Error('broken');`));

/** What can go wrong with one part of the front page. */
const BROKEN_PARTS = [
  ['the logo is missing', 'front/logo', missing],
  ['the logo throws', 'front/logo', throwing('setupLogo')],
  ['the title is missing', 'front/title-letters', missing],
  ['the newsletter throws', 'front/newsletter', throwing('setupNewsletter')],
  ['the drawing loop throws', 'canvas/frame-loop', throwing('startFrameLoop')],
];

const brokenPart = async (browser, check, device) => {
  for (const [name, file, answer] of BROKEN_PARTS) {
    const { context, page, troubles, close } = await openVisitor(browser, BASE, { device });
    await context.route(`**/assets/js/${file}.js`, answer);
    await page.goto(`${BASE}/`);
    check(
      `${name}: the street starts`,
      await comesTrue(page.waitForSelector('.gade.spil[data-stop]', { timeout: 20_000 })),
    );
    check(`${name}: the fault is told in the console`, troubles.length > 0);
    await page.evaluate(() => document.querySelector('.h-kasino').click());
    check(
      `${name}: the games open`,
      await comesTrue(page.waitForSelector('#spil .shut', { timeout: 8000 })),
    );
    await page.evaluate(() => document.querySelector('#spil .shut').click());
    await page.waitForTimeout(700);
    await page.evaluate(() => document.querySelector('.pol').click());
    check(
      `${name}: the privacy text opens`,
      await comesTrue(page.waitForSelector('.privat-lag .privat:visible', { timeout: 5000 })),
    );
    await close();
  }
};

const brokenIntro = async (browser, check, device) => {
  for (const [name, answer] of [
    ['missing', missing],
    ['throws', throwing('setupSpaceIntro')],
  ]) {
    const { context, page, close } = await openVisitor(browser, BASE, {
      device,
      store: { 'bmo-rum': '0' },
    });
    await context.route('**/assets/js/intro/space-intro.js', answer);
    await page.goto(`${BASE}/`);
    const starts = comesTrue(page.waitForSelector('.gade.spil', { timeout: 20_000 }));
    check(`${name}: the street starts`, await starts);
    check(`${name}: the sky is gone`, !(await page.locator('.space').isVisible()));
    await close();
  }
};

/** The pages of numbers, and what stands on each once it has its list of places. */
const NUMBER_PAGES = {
  '/indeks/': '#spaend b',
  '/boersen/': '#tavle tbody tr',
  '/regnskab/': 'main h1, main h2',
  '/bydel/': '#tavle tbody tr',
  '/horoskop/': '#horo > *',
};

const hangingList = async (browser, check, device) => {
  for (const [address, content] of Object.entries(NUMBER_PAGES)) {
    const { context, page, troubles, close } = await openVisitor(browser, BASE, { device });
    const asked = Promise.withResolvers();
    const held = Promise.withResolvers();
    await context.route('**/api/steder.php', async route => {
      asked.resolve();
      await held.promise;
      await route.abort().catch(() => {});
    });
    await page.goto(BASE + address, { waitUntil: 'commit' });
    await asked.promise;
    const shown = comesTrue(
      page.locator(content).first().waitFor({ state: 'attached', timeout: 3000 }),
    );
    if (await page.locator('.sm-knap').count())
      check(
        `${address} the menu works before the list is there`,
        await page.evaluate(selector => {
          document.querySelector('.sm-knap').click();
          return (
            document.querySelector('#sidemenu')?.hidden === false &&
            !document.querySelector(selector)
          );
        }, content),
      );
    check(`${address} opens with the list it has`, await shown);
    check(`${address} breaks nothing`, !troubles.length, troubles);
    held.resolve();
    await close();
  }
};

const brokenGame = async (browser, check, device) => {
  const { context, page, close } = await openVisitor(browser, BASE, { device });
  const view = '**/assets/js/games/views/slange.js';
  const line = page.locator('.gm[data-spil="slange"] small');
  const choose = () => page.click('.gm[data-spil="slange"]');
  const says = words =>
    comesTrue(
      page.waitForFunction(
        text => document.querySelector('.gm[data-spil="slange"] small').textContent === text,
        words,
        { timeout: 5000 },
      ),
    );
  await context.route(view, route => route.abort());
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade.spil', { timeout: 20_000 });
  await page.evaluate(() => document.querySelector('.h-kasino').click());
  await page.waitForSelector('#spil .shut', { timeout: 8000 });
  await page.waitForTimeout(1500);
  const about = await line.textContent();
  await choose();
  check('the row says so', await says('Kunne ikke hentes. Prøv igen'));
  check(
    'and has the focus, so it is read aloud',
    await page.evaluate(() => document.activeElement.dataset.spil === 'slange'),
  );
  await choose();
  check('a second time as well', await says('Kunne ikke hentes. Genindlæs siden'));
  await Promise.all([page.waitForEvent('load'), choose()]);
  await context.unroute(view);
  await context.route(view, route => route.abort(), { times: 1 });
  await page.reload();
  await page.waitForSelector('.gade.spil', { timeout: 20_000 });
  await page.evaluate(() => document.querySelector('.h-kasino').click());
  await page.waitForSelector('#spil .shut', { timeout: 8000 });
  await page.waitForTimeout(1500);
  await choose();
  await says('Kunne ikke hentes. Prøv igen');
  // Safari keeps the answer it got, see arcade.js.
  if (browser.browserType().name() === 'chromium') {
    await choose();
    check(
      'a new try starts the game',
      await comesTrue(page.waitForSelector('html.playing .hud:not([hidden])', { timeout: 8000 })),
    );
    check('and the row has its own words again', (await line.textContent()) === about);
  }
  await close();
};

const PARTS = { brokenAddress, brokenPart, brokenIntro, hangingList, brokenGame };
const ENGINES = {
  chromium: [chromium, DESK],
  webkit: [webkit, devices['iPhone 13']],
};

for (const [name, [engine, device]] of Object.entries(ENGINES)) {
  const browser = await engine.launch();
  for (const [title, run] of Object.entries(PARTS))
    if (wanted(`${name} ${title}`)) await run(browser, part(`${name} ${title}`), device);
  await browser.close();
}
finish();

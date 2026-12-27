import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { comesTrue } from '../../support/comes-true.mjs';
import { openMap } from '../../support/map/visit.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const address = await siteAddress();
const { part, finish } = createSuite();

const CARDS = [
  ['kort/#sol', '#solside[aria-pressed="true"]'],
  ['kort/#gaet-bollen', '#sted .gaet'],
  ['kort/#smagsprofil', '#sted .smag'],
];

// Safari's words for map tiles, and the pictures the map makes of them, that were still on their
// way when the visitor left the map.
const CUT_OFF = /(\.pmtiles\S*|\/[0-9a-f-]{36}) due to access control checks/;

const MODES = [
  { name: 'light' },
  { name: 'dark', dark: true },
  { name: 'reduced motion', reduced: true },
];

const whereAmI = page => page.evaluate(() => location.pathname + location.hash);

const flyOut = async (page, check, href, selector) => {
  await page.locator(`.univers-kort a[href="${href}"]`).click();
  await page.waitForTimeout(500);
  const during = {
    plane: await page.evaluate(() => Boolean(document.querySelector('.dyk .fly'))),
    address: await whereAmI(page),
  };
  check('the plane flies', during.plane, during);
  check('address', during.address === `/${href}`, during.address);
  await page.waitForSelector('.kortlag.vis', { timeout: 15_000 });
  const feature = page.frameLocator('.kortlag iframe').locator(selector).first();
  check('the feature opens in the layer', await comesTrue(feature.waitFor({ timeout: 15_000 })));
  check(
    'the universe is inert under the map',
    await page.evaluate(() => document.querySelector('main').inert),
  );
  await page.waitForTimeout(2600);
  check('film cleaned up after the dive', (await page.locator('.dyk').count()) === 0);
};

const flyBack = async (visitor, check) => {
  const { page } = visitor;
  await page.goBack();
  await page.waitForTimeout(600);
  check('the plane flies back', (await page.locator('.dyk .fly').count()) === 1);
  await page.waitForFunction(
    () => !document.querySelector('.kortlag').classList.contains('vis'),
    null,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(2600);
  const after = await page.evaluate(() => ({
    address: location.pathname + location.hash,
    film: document.querySelectorAll('.dyk').length,
    inert: document.querySelector('main').inert,
  }));
  check('back on the front page', after.address === '/' && after.film === 0 && !after.inert, after);
  const violations = await visitor.violations();
  check('no CSP violations', !violations.length, violations);
  check('no errors', !visitor.troubles.length, visitor.troubles);
};

const cards = async (browser, label, device) => {
  for (const [href, selector] of CARDS) {
    const check = part(`${label} ${href}`);
    const visitor = await openVisitor(browser, address, {
      device: { ...device, reducedMotion: 'no-preference' },
    });
    const { page } = visitor;
    await page.goto(`${address}/`);
    await page.waitForSelector('.gade .uk');
    // The street's own entrance has to be over before a card can be clicked.
    await page.waitForTimeout(3000);
    await flyOut(page, check, href, selector);
    await flyBack(visitor, check);
    await visitor.close();
  }
};

const skyColour = page =>
  page.evaluate(() => {
    const portal = document.querySelector('.portal');
    return (
      portal && {
        colour: getComputedStyle(portal).backgroundColor,
        dark: portal.classList.contains('mork'),
      }
    );
  });

// Watches the front page for four seconds, from the first frame it has.
const watchLanding = page =>
  page.evaluate(
    () =>
      new Promise(resolve => {
        const root = document.documentElement;
        const seen = {
          fraKort: root.classList.contains('fra-kort'),
          plane: false,
          clouds: 0,
          orange: false,
        };
        const portal = document.querySelector('.portal');
        const look = () => {
          if (document.querySelector('.dyk .fly')) seen.plane = true;
          const clouds = document.querySelectorAll('.dyk svg:not(.fly)').length;
          seen.clouds = Math.max(seen.clouds, clouds);
          const image = getComputedStyle(portal).backgroundImage;
          if (root.classList.contains('fra-kort') && image && image !== 'none') seen.orange = true;
        };
        const timer = setInterval(look, 50);
        setTimeout(() => {
          clearInterval(timer);
          look();
          seen.after = {
            fraKort: root.classList.contains('fra-kort'),
            film: document.querySelectorAll('.dyk').length,
            portal: getComputedStyle(portal).display,
            mainOpacity: getComputedStyle(document.querySelector('main')).opacity,
          };
          resolve(seen);
        }, 4000);
      }),
  );

const landed = (landing, check, reduced) => {
  if (reduced) check('no plane under reduced motion', !landing.plane, landing);
  else {
    check('the landing starts covered', landing.fraKort, landing);
    check('the plane flies in on the front page', landing.plane, landing);
    check('the clouds close in on the button', landing.clouds > 0, landing.clouds);
    check('no orange portal', !landing.orange, landing);
  }
  const { after } = landing;
  check(
    'the front page is back and clean',
    !after.fraKort && after.film === 0 && after.portal === 'none' && after.mainOpacity === '1',
    after,
  );
};

const home = async (browser, label, device, { name, dark = false, reduced = false }) => {
  const check = part(`${label} ${name}`);
  const visitor = await openMap(browser, address, {
    device: { ...device, reducedMotion: reduced ? 'reduce' : 'no-preference' },
    dark,
  });
  const { page } = visitor;
  await page.waitForTimeout(800);
  const navigated = page.waitForURL(`${address}/`, { timeout: 15_000 });
  await page.locator('.hjem').click();
  if (!reduced) {
    await page.waitForTimeout(250);
    const sky = await skyColour(page);
    const wanted = dark ? 'rgb(20, 27, 47)' : 'rgb(249, 243, 232)';
    check('the map lifts into the sky colour', sky?.colour === wanted && sky.dark === dark, sky);
  }
  await navigated;
  landed(await watchLanding(page), check, reduced);
  const violations = await visitor.violations();
  check('no CSP violations', !violations.length, violations);
  const errors = visitor.troubles.filter(text => !CUT_OFF.test(text));
  check('no errors', !errors.length, errors);
  await visitor.close();
};

for (const [label, engine, device] of [
  ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
  ['webkit iPhone', webkit, devices['iPhone 13']],
]) {
  const browser = await engine.launch();
  await cards(browser, label, device);
  for (const mode of MODES) await home(browser, label, device, mode);
  await browser.close();
}
finish();

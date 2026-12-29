import { chromium } from '../../../support/browsers.mjs';
import { comesTrue } from '../../../support/comes-true.mjs';
import {
  BASE,
  DESK,
  PHONE,
  asked,
  choose,
  done,
  finish,
  has,
  inTown,
  open,
  part,
  press,
  shoot,
  sideBySide,
  speaks,
  stored,
  townStands,
  visit,
} from './common.mjs';

const there = (page, selector) => page.locator(selector).count();

const gone = (page, selector) =>
  comesTrue(page.waitForSelector(selector, { state: 'detached', timeout: 8000 }));

const mapOpens = page =>
  comesTrue(
    page.waitForFunction(() => document.documentElement.classList.contains('kort'), null, {
      timeout: 8000,
    }),
  );

const answered = async (browser, answer) => {
  const page = await open(browser, DESK);
  await visit(page);
  await asked(page);
  if (answer === 'escape') await page.keyboard.press('Escape');
  else await choose(page, answer);
  await inTown(page);
  await speaks(page, 'Herolden');
  return page;
};

const afterNo = async (browser, name) => {
  const check = part(name);
  const page = await answered(browser, 'nej');
  await choose(page, 'sale');
  const lit = page.waitForFunction(
    () => document.querySelectorAll('.borg .uk.vist').length === 3,
    null,
    { timeout: 8000 },
  );
  check('"Se byen" lights the rooms of the castle', await comesTrue(lit));
  check('the box is closed', await gone(page, '.dialogue'));
  await page.reload();
  await page.waitForTimeout(2700);
  check('the second visit starts in the town', !(await has(page, 'velkomst')));
  check('the herald asks once', !(await there(page, '.dialogue')));
  await page.click('.by-herold');
  check('and again on a tap', await comesTrue(page.waitForSelector('.dialogue-knap')));
  await choose(page, 'kort');
  check('"Til kortet" opens the map', await mapOpens(page));
  await done(page, check);
};

const afterEscape = async (browser, name) => {
  const check = part(name);
  const page = await answered(browser, 'escape');
  check('Tælleren is still by the gate', await there(page, '.by-taeller'));
  await choose(page, 'sale');
  await page.waitForTimeout(3500);
  check('nothing asks again by itself', !(await there(page, '.dialogue')));
  await page.click('.by-taeller');
  await asked(page);
  const words = await page.locator('.dialogue').textContent();
  check('a tap opens the question', words.includes('Må vi tælle med'), words);
  await choose(page, 'ja');
  check('Tælleren leaves', await gone(page, '.by-taeller'));
  const saved = await stored(page, 'bmo-samtykke');
  check('the later answer is kept', saved?.includes('"valg":"ja"'), saved);
  await done(page, check);
};

const SIGNALS = {
  globalPrivacyControl: true,
  doNotTrack: '1',
};

const withASignal = async (browser, name, signal) => {
  const check = part(name);
  const page = await open(browser, DESK);
  await page.addInitScript(
    ([signal, value]) =>
      Object.defineProperty(Navigator.prototype, signal, { get: () => value, configurable: true }),
    [signal, SIGNALS[signal]],
  );
  await page.addInitScript(() => {
    window.questions = 0;
    new MutationObserver(() => {
      if (document.querySelector('.dialogue-knap[data-valg=nej]')) window.questions++;
    }).observe(document, { childList: true, subtree: true });
  });
  await visit(page);
  const lifted = page.waitForSelector('.velk-kaj.aaben', { state: 'attached', timeout: 5000 });
  check('the barrier is up when he comes', await comesTrue(lifted));
  check('he walks into the town', await inTown(page));
  check('the herald speaks', await speaks(page, 'Herolden'));
  check('nobody asked', (await page.evaluate(() => window.questions)) === 0);
  check('no Tælleren by the gate', !(await there(page, '.by-taeller')));
  check('nothing is sent', page.counted.length === 0, page.counted);
  await done(page, check);
};

const keyboardOnly = async (browser, name) => {
  const check = part(name);
  const page = await open(browser, DESK);
  await visit(page);
  await asked(page);
  const names = [];
  for (let i = 0; i < 6 && !names.includes('nej'); i++) {
    await page.keyboard.press('Tab');
    names.push(await page.evaluate(() => document.activeElement.dataset.valg ?? ''));
  }
  check('Tab reaches both answers', names.includes('ja') && names.includes('nej'), names);
  await page.keyboard.press('Enter');
  check('Enter answers', await inTown(page));
  check('the herald speaks', await speaks(page, 'Herolden'));
  await asked(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  check('and leads to the map', await mapOpens(page));
  await done(page, check);
};

const townAtOnce = async (browser, name, address, options, setup) => {
  const check = part(name);
  const page = await open(browser, DESK, setup);
  await visit(page, address, options);
  await page.waitForTimeout(800);
  const strip = await page.evaluate(
    () => getComputedStyle(document.querySelector('.gade-strip')).visibility,
  );
  check('the town at once', !(await has(page, 'velkomst')) && strip === 'visible', strip);
  check('no quay is built', !(await there(page, '[class^="velk-"]')));
  await done(page, check);
};

/** The yes could not be saved: the herald waits until the visitor has closed what Tælleren says. */
const lostYes = async (browser, name) => {
  const check = part(name);
  const page = await open(browser, { viewport: PHONE.viewport }, { reduced: true });
  await visit(page);
  await page.evaluate(() => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (...given) {
      if (this === localStorage) throw new DOMException('no', 'QuotaExceededError');
      return setItem.apply(this, given);
    };
  });
  await asked(page);
  await choose(page, 'ja');
  await page.waitForTimeout(5000);
  const said = await page.locator('.dialogue').innerText();
  check('Tælleren is not cut off', /^Tælleren\s+Jeg tæller dig ikke med/.test(said), said);
  await shoot(page, name);
  await press(page, '.dialogue-knap[data-valg=luk]');
  check('and then the herald speaks', await speaks(page, 'Herolden', 6000));
  await done(page, check);
};

/** Known answer and reduced motion: there is nothing to walk for and nothing to ask. */
const nothingToShow = async (browser, name) => {
  const check = part(name);
  const page = await open(browser, DESK, { reduced: true, consent: true });
  await visit(page);
  check('the town at once', await inTown(page, 3000));
  check('the herald speaks', await speaks(page, 'Herolden', 4000));
  const town = await townStands(page);
  check('the town stands as on any other day', town.right, town);
  await done(page, check);
};

const chrome = await chromium.launch();
await sideBySide(
  [
    [afterNo, 'after-no'],
    [afterEscape, 'after-escape'],
    [withASignal, 'signal-gpc', 'globalPrivacyControl'],
    [withASignal, 'signal-dnt', 'doNotTrack'],
    [keyboardOnly, 'keyboard'],
    [lostYes, 'lost-yes'],
    [nothingToShow, 'known-reduced'],
    [townAtOnce, 'cookies', '/#cookies'],
    [townAtOnce, 'privacy', '/#privatliv'],
    [townAtOnce, 'from-a-section', '/', { referer: `${BASE}/kort/` }],
    [townAtOnce, 'second-visit', '/', {}, { entered: true }],
  ].filter(([, name]) => !process.env.ONLY || process.env.ONLY.split(',').includes(name)),
  (run, ...args) => run(chrome, ...args),
);
finish();

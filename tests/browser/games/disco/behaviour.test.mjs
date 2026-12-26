import { comesTrue } from '../../../support/comes-true.mjs';
import { filmOver } from '../../../support/town/house-film.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  DEVICES,
  atSecond,
  ended,
  openTown,
  started,
  traces,
  typeBmo,
  walkTo,
} from '../../../support/games/disco-page.mjs';

const BASE = await siteAddress();
// The page loads the switch and its numbers; the scene itself waits until somebody asks.
const SCENE_FILES = /\/disco\/(?!(disco|settings)\.js$)|disco\.css/;
const { check, begin, finish } = createSuite();

const nothingLeft = async (page, name) => {
  const left = await traces(page);
  check(name, !left.length, left);
};

const tapTheLogo = async (page, kind) => {
  const tap = kind === 'pc' ? () => page.click('.logo') : () => page.tap('.logo');
  for (let i = 0; i < 5; i++) await tap();
};

const fiveAndTenTaps = async (page, kind) => {
  await tapTheLogo(page, kind);
  check(
    'five taps fetch the scene',
    await comesTrue(
      page.waitForFunction(() =>
        [...document.styleSheets].some(sheet => (sheet.href || '').includes('disco.css')),
      ),
    ),
  );
  check('five taps do not start it', !(await traces(page)).includes('root.disco'));
  await tapTheLogo(page, kind);
  check('ten taps start it', await comesTrue(started(page)));
};

const theScene = () => {
  const layer = name => +getComputedStyle(document.querySelector(name)).zIndex;
  return {
    ball: layer('.disko-top') > layer('.gade-strip') && layer('.disko-top') > layer('.bollenaut'),
    light:
      document
        .querySelector('.gade-strip')
        .compareDocumentPosition(document.querySelector('.disko-lys')) ===
        Node.DOCUMENT_POSITION_FOLLOWING && layer('.disko-lys') >= layer('.gade-strip'),
    dancers: document
      .getAnimations()
      .filter(a => a.effect.getTiming().duration === 10000 && a.playState === 'running').length,
  };
};

const oneEvening = async (page, began) => {
  await atSecond(page, 2);
  const scene = await page.evaluate(theScene);
  check('the ball hangs in front of the town', scene.ball);
  check('the light falls on the houses', scene.light);
  check('they dance', scene.dancers >= 8, scene.dancers);
  await ended(page);
  const lasted = (Date.now() - began) / 1000;
  check('ten seconds', lasted > 9.3 && lasted < 11, lasted);
  await nothingLeft(page, 'nothing left behind');
};

/** Starts the disco, does `action` in the middle of it and looks at what is left afterwards. */
const during = async (page, name, action, { stops = false } = {}) => {
  await typeBmo(page);
  await started(page);
  await atSecond(page, 1.2);
  await action();
  if (!stops) await ended(page);
  await nothingLeft(page, name);
};

const resize = async page => {
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.width - 40, height: size.height - 60 });
  await page.waitForTimeout(300);
  const fits = await page.evaluate(() => {
    const top = document.querySelector('.disko-top');
    return Math.abs(top.width / top.clientWidth - top.height / top.clientHeight) < 0.02;
  });
  check('the canvas follows the window', fits);
  await page.setViewportSize({ width: size.height, height: size.width });
  await page.waitForTimeout(300);
  await page.setViewportSize(size);
};

const openSongs = async page => {
  await page.evaluate(() => document.querySelector('.h-tek').click());
  await page.waitForSelector('#sange[open]');
  await filmOver(page);
};

const openPrivacy = async page => {
  await page.evaluate(() => document.querySelector('.pol').click());
  await page.waitForFunction(() => document.documentElement.classList.contains('privat-ind'));
};

const hideThePage = () => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  document.dispatchEvent(new Event('visibilitychange'));
  delete document.hidden;
};

const startAChase = async () => {
  document.documentElement.classList.add('jagt');
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
};

const startAGame = async () => {
  const { state } = await import('/assets/js/front/state.js');
  document.querySelector('[data-spil="fang"]').click();
  for (let i = 0; i < 200 && state.mode === 'idle'; i++)
    await new Promise(resolve => setTimeout(resolve, 50));
};

const interruptions = async page => {
  await during(page, 'a second run works, and walking in it', () =>
    page.evaluate(() => import('/assets/js/street/street.js').then(m => m.walkTo(7))),
  );
  await during(page, 'a resized window', () => resize(page));
  await during(page, 'day and night switched in the middle', () =>
    page.evaluate(() => document.querySelector('.mode').click()),
  );
  await page.waitForTimeout(3500);
  await during(page, 'the song card open', () => openSongs(page));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#sange').open);
  await filmOver(page);
  await during(page, 'the privacy sheet open', () => openPrivacy(page));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.documentElement.classList.contains('privat-ind'));
  await during(page, 'a hidden page', () => page.evaluate(hideThePage), { stops: true });
  await during(page, 'a chase', () => page.evaluate(startAChase), { stops: true });
  await typeBmo(page);
  await page.waitForTimeout(400);
  check('it does not start in a chase', !(await traces(page)).length);
  await page.evaluate(() => document.documentElement.classList.remove('jagt'));
  await during(page, 'a game', () => page.evaluate(startAGame), { stops: true });
};

const behaves = async (browser, kind) => {
  begin(kind);
  const { page, files, troubles, violations, close } = await openTown(browser, BASE, kind);
  await walkTo(page, 4);
  const early = files.filter(file => SCENE_FILES.test(file));
  check('the scene is not in the first load', !early.length, early);
  await fiveAndTenTaps(page, kind);
  await oneEvening(page, Date.now());
  await interruptions(page);
  const refused = await violations();
  check('no CSP violation', !refused.length, refused);
  check('no errors', !troubles.length, troubles);
  await close();
};

for (const engine of new Set(Object.values(DEVICES).map(device => device.engine))) {
  const browser = await engine.launch();
  for (const kind of Object.keys(DEVICES).filter(name => DEVICES[name].engine === engine))
    await behaves(browser, kind);
  await browser.close();
}
finish();

import { chromium, webkit } from '../../../support/browsers.mjs';
import {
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
  sideBySide,
  speaks,
  stored,
  visit,
} from './common.mjs';

const GIVES_UP_MS = 9600;

const state = page =>
  page.evaluate(() => {
    const box = document.querySelector('.gade .uk').getBoundingClientRect();
    const x = Math.min(Math.max(box.left + box.width / 2, 4), innerWidth - 4);
    const y = Math.min(Math.max(box.top + box.height / 2, 4), innerHeight - 4);
    return {
      welcome: document.documentElement.classList.contains('velkomst'),
      stops: document.querySelectorAll('.gade .uk').length,
      reachable: Boolean(document.elementFromPoint(x, y)?.closest('.uk')),
    };
  });

const withoutTheScript = async (browser, name, device) => {
  const check = part(`${name} without the script`);
  const page = await open(browser, device);
  await page.route(/assets\/js\/main\.js/, route => route.abort());
  await visit(page, '/', { waitUntil: 'domcontentloaded' });
  const early = await state(page);
  check('the first frame shows no town yet', early.welcome && !early.reachable, early);
  await page.waitForTimeout(GIVES_UP_MS);
  const late = await state(page);
  check('the town comes all the same', !late.welcome && late.reachable && late.stops > 11, late);
  await page.context().close();
};

const waitsForTheVisitor = async (browser, name, device) => {
  const check = part(`${name} with the script`);
  const page = await open(browser, device);
  await visit(page);
  await page.waitForTimeout(GIVES_UP_MS);
  await asked(page);
  check('he waits at the gate for an answer', await has(page, 'velkomst'));
  await done(page, check);
};

const LOST = {
  missing: route => route.abort(),
  hanging: () => {},
};

/** The quay is a gift, and without it the visitor still gets the town, the question and the herald. */
const withoutAFile = async (browser, name, device, file, how) => {
  const check = part(`${name} with ${file} ${how}`);
  const page = await open(browser, device);
  await page.route(`**/${file}*`, LOST[how]);
  await visit(page, '/', { waitUntil: 'domcontentloaded' });
  check('the town comes', await inTown(page, 7000));
  check('the herald speaks', await speaks(page, 'Herolden', 5000));
  check('Tælleren stands by the gate', await page.locator('.by-taeller').count());
  check('no part of the quay is left', !(await page.locator('[class^="velk-"]').count()));
  const seen = await state(page);
  check('the town can be used', !seen.welcome && seen.reachable, seen);
  await page.context().close();
};

/** Without the script for the walk he stands in the town, and Tælleren asks there. */
const withoutTheWalk = async (browser, name, device) => {
  const check = part(`${name} without the walk`);
  const page = await open(browser, device);
  await page.route('**/arrival/stage.js*', LOST.missing);
  await visit(page);
  check('the town comes', await inTown(page, 4000));
  check('Tælleren asks in the town', await speaks(page, 'Tælleren'));
  await asked(page);
  await choose(page, 'nej');
  const saved = await stored(page, 'bmo-samtykke');
  check('the answer is kept', saved?.includes('"valg":"nej"'), saved);
  await page.context().close();
};

const chrome = await chromium.launch();
const safari = await webkit.launch();
await sideBySide(
  [
    [withoutTheScript, chrome, 'desk', DESK],
    [withoutTheScript, safari, 'iphone', PHONE],
    [waitsForTheVisitor, chrome, 'desk', DESK],
    [waitsForTheVisitor, safari, 'iphone', PHONE],
    [withoutAFile, chrome, 'desk', DESK, 'ankomst.svg', 'missing'],
    [withoutAFile, safari, 'iphone', PHONE, 'ankomst.svg', 'hanging'],
    [withoutAFile, chrome, 'desk', DESK, 'arrival.css', 'missing'],
    [withoutAFile, safari, 'iphone', PHONE, 'arrival.css', 'missing'],
    [withoutTheWalk, chrome, 'desk', DESK],
  ],
  (run, ...args) => run(...args),
);
finish();

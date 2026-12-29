import { chromium, webkit } from '../../../support/browsers.mjs';
import { comesTrue } from '../../../support/comes-true.mjs';
import {
  DESK,
  PHONE,
  choose,
  done,
  finish,
  has,
  inTown,
  open,
  part,
  phoneOf,
  shoot,
  sideBySide,
  speaks,
  stored,
  townStands,
  visit,
} from './common.mjs';
import { asksAtTheGate } from './gate.mjs';

const soon = (page, name, options) =>
  comesTrue(page.waitForSelector(name, { timeout: 5000, ...options }));

const answered = async (page, check, answer) => {
  if (answer === 'escape') await page.keyboard.press('Escape');
  else await choose(page, answer);
  if (!page.calm)
    check('the barrier lifts', await soon(page, '.velk-kaj.aaben', { state: 'attached' }));
  const saved = await stored(page, 'bmo-samtykke');
  if (answer === 'escape') check('closing the box is no answer', saved === null, saved);
  else check('the answer is kept', saved?.includes(`"valg":"${answer}"`), saved);
};

const arrives = async (page, check) => {
  check('he walks on into the town', await inTown(page));
  const town = await townStands(page);
  check('the town stands as on any other day', town.right, town);
  const arrows = await page.evaluate(() =>
    [...document.querySelectorAll('.gade-pil')].map(arrow =>
      Math.max(0, ...arrow.getAnimations().map(({ effect }) => effect.getTiming().delay)),
    ),
  );
  check('both arrows come up together', arrows.length === 2 && arrows[0] === arrows[1], arrows);
  check('the herald asks', (await speaks(page, 'Herolden')) && (await stored(page, 'bmo-herold')));
};

const firstVisit = async (browser, name, device, setup, answer) => {
  const check = part(name);
  const page = await open(browser, device, setup);
  await visit(page);
  check('the first visit has its class', await has(page, 'velkomst'));
  if (!page.calm) check('he comes in by himself', await soon(page, '.bollenaut.gaar'));
  await asksAtTheGate(page, check);
  await shoot(page, name);
  await answered(page, check, answer);
  await arrives(page, check);
  if (answer !== 'ja') check('nothing is sent', page.counted.length === 0, page.counted);
  await done(page, check);
};

const chrome = await chromium.launch();
const safari = await webkit.launch();
await sideBySide(
  [
    [chrome, 'desk', DESK, {}, 'nej'],
    [safari, 'iphone', PHONE, {}, 'nej'],
    [chrome, 'desk-yes', DESK, {}, 'ja'],
    [safari, 'iphone-night', PHONE, { dark: true }, 'nej'],
    [chrome, 'desk-escape', DESK, {}, 'escape'],
    [safari, 'iphone-375', phoneOf(375, 667), {}, 'ja'],
    [chrome, 'desk-night', DESK, { dark: true }, 'nej'],
    [safari, 'iphone-375-short', phoneOf(375, 553), {}, 'nej'],
    [chrome, 'laptop-low', { viewport: { width: 1288, height: 666 } }, {}, 'nej'],
    [safari, 'iphone-320', phoneOf(320, 568), {}, 'nej'],
    [chrome, 'screen-wide', { viewport: { width: 2560, height: 1300 } }, {}, 'nej'],
    [safari, 'tablet', { viewport: { width: 820, height: 1180 }, hasTouch: true }, {}, 'nej'],
    [safari, 'iphone-on-its-side', phoneOf(750, 342), {}, 'nej'],
    [safari, 'safari-desk', DESK, {}, 'nej'],
    [chrome, 'reduced', DESK, { reduced: true }, 'nej'],
    [safari, 'iphone-reduced', PHONE, { reduced: true }, 'escape'],
  ].filter(([, name]) => !process.env.ONLY || process.env.ONLY.split(',').includes(name)),
  firstVisit,
);
finish();

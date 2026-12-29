import { chromium, devices, webkit } from '../../../support/browsers.mjs';
import {
  DESK,
  PHONE,
  asked,
  choose,
  done,
  finish,
  inTown,
  open,
  part,
  phoneOf,
  sideBySide,
  speaks,
  townStands,
  visit,
} from './common.mjs';
import { asksAtTheGate } from './gate.mjs';
import { record, recorded, staysOnThePath, walksCalmly } from './recorder.mjs';

const LAPTOP = { viewport: { width: 1280, height: 720 } };
const ANDROID = { ...devices['Pixel 7'] };

const walking = page => page.waitForSelector('.bollenaut.gaar', { timeout: 10_000 });

const start = async (browser, device, setup) => {
  const page = await open(browser, device, setup);
  await record(page);
  await visit(page);
  return page;
};

/** Waits until he has stood in the town for a while, and gives the frames and where he stands. */
const theEnd = async (page, check) => {
  check('he comes into the town', await inTown(page));
  check('the herald speaks', await speaks(page, 'Herolden'));
  const run = await recorded(page);
  const town = await townStands(page);
  check('the town stands as on any other day', town.right, town);
  staysOnThePath(run, check);
  return { run, town };
};

const walk = async (browser, name, device, setup = {}) => {
  const check = part(name);
  const page = await start(browser, device, setup);
  if (!setup.consent) {
    await asked(page);
    await choose(page, 'nej');
  }
  const { run } = await theEnd(page, check);
  walksCalmly(run, check);
  if (setup.consent) check('nobody asks again', !run.frames.some(frame => frame.asked));
  await done(page, check);
};

const HURRIES = {
  key: page => page.keyboard.press('x'),
  // Right on the castle's gate, which must not open from it.
  tap: async (page, { spot, feet }) => {
    if (page.phone) await page.touchscreen.tap(spot, feet - 40);
    else await page.mouse.click(spot, feet - 40);
  },
  wheel: page => page.mouse.wheel(0, 300),
};

const inHaste = async (browser, name, device, how) => {
  const check = part(`${name} in haste by ${how}`);
  const page = await start(browser, device, {});
  const press = async () => HURRIES[how](page, await townStands(page));
  await walking(page);
  await press();
  await page.waitForTimeout(250);
  if (how !== 'wheel') await press();
  await asked(page);
  const { frames } = await recorded(page);
  const first = frames.find(frame => frame.walks);
  const there = frames.find(frame => frame.asked);
  const seconds = (there.time - first.time) / 1000;
  check('he is at the gate sooner', seconds < 4, seconds);
  await choose(page, 'nej');
  await walking(page);
  await press();
  await page.waitForTimeout(150);
  if (how !== 'wheel') await press();
  const { town } = await theEnd(page, check);
  check('nothing opens and nothing scrolls', await page.evaluate(() => !scrollY && !location.hash));
  await done(page, check);
  return [name, town];
};

/** However he got there, he stands in the same place. */
const endsTheSame = towns => {
  for (const [name, { spot, feet }] of towns) {
    const [, same] = towns.find(([other]) => other === name);
    const apart = Math.max(Math.abs(spot - same.spot), Math.abs(feet - same.feet));
    part(name)('every hurry ends in the same place', apart <= 1, apart);
  }
};

const resized = async (browser, name, device, sizes) => {
  const check = part(name);
  const page = await start(browser, device, {});
  await asked(page);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(700);
    await asksAtTheGate(page, part(`${name} ${width}x${height}`));
  }
  await choose(page, 'nej');
  check('he comes into the town', await inTown(page));
  await page.waitForTimeout(300);
  const town = await townStands(page);
  check('the town stands as on any other day', town.right, town);
  await done(page, check);
};

const chrome = await chromium.launch();
const safari = await webkit.launch();
const towns = [];
const hurry = async (...args) => towns.push(await inHaste(...args));
await sideBySide(
  [
    [walk, chrome, 'desk', DESK],
    [walk, safari, 'iphone', PHONE],
    [walk, chrome, 'laptop', LAPTOP],
    [walk, safari, 'iphone-375', phoneOf(375, 667)],
    [walk, chrome, 'android', ANDROID],
    [walk, safari, 'safari-desk', DESK],
    [walk, chrome, 'desk-known', DESK, { consent: true }],
    [walk, safari, 'iphone-known', PHONE, { consent: true }],
    [hurry, chrome, 'desk', DESK, 'key'],
    [hurry, safari, 'iphone', PHONE, 'tap'],
    [hurry, chrome, 'desk', DESK, 'tap'],
    [hurry, safari, 'iphone', PHONE, 'key'],
    [hurry, chrome, 'desk', DESK, 'wheel'],
    [
      resized,
      safari,
      'iphone-turned',
      PHONE,
      [
        [750, 342],
        [390, 664],
      ],
    ],
    [
      resized,
      chrome,
      'window',
      DESK,
      [
        [1000, 700],
        [1700, 950],
      ],
    ],
  ].filter(([, , name]) => !process.env.ONLY || process.env.ONLY.split(',').includes(name)),
  (run, ...args) => run(...args),
);
endsTheSame(towns);
finish();

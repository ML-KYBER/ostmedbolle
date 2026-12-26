import { setTimeout as sleep } from 'node:timers/promises';
import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  openGestures,
  gotoStep,
  sceneShot,
  strip,
  project,
  bakeOf,
  pressed,
  nextEnabled,
  hintText,
  objectVisible,
  cancelPointer,
  startBudget,
  budgetRead,
  idleCheck,
} from '../../../support/bakery/gestures.mjs';
import { drag } from '../../../support/bakery/pointer.mjs';
import { picture, quietCheck, tag } from '../../../support/bakery/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const pepperAndSalt = async (page, name, { label, still, frames, c, pick, count }) => {
  await pick(1);
  check(`${name} topping: pepper hint`, /peber/.test(await hintText(page)), await hintText(page));
  check(`${name} topping: nothing set by choosing`, (await bakeOf(page, 'topping')).topping === 0);
  await page.mouse.click(c.x - c.r * 0.2, c.y);
  await page.mouse.click(c.x + c.r * 0.3, c.y - c.r * 0.2);
  if (!still) frames.push(await sceneShot(page));
  await sleep(still ? 200 : 1500);
  check(`${name} topping: pepper set`, (await bakeOf(page, 'topping')).topping === 1);
  check(`${name} topping: pepper chip follows`, (await pressed(page, 'topping')) === 1);
  check(`${name} topping: grains stay`, (await count()) >= 20, String(await count()));
  check(`${name} topping: next opens`, await nextEnabled(page));
  await picture(page, `topping-pepper-${tag(label)}${still ? '-still' : ''}`);

  await pick(2);
  check(
    `${name} topping: another clears the first`,
    (await bakeOf(page, 'topping')).topping === 0 && (await count()) === 0,
  );
  await drag(
    page,
    { x: c.x - c.r * 0.6, y: c.y - c.r * 0.1 },
    { x: c.x + c.r * 0.6, y: c.y + c.r * 0.2 },
    { steps: 20 },
  );
  await sleep(still ? 200 : 1300);
  check(
    `${name} topping: salt set`,
    (await bakeOf(page, 'topping')).topping === 2 && (await count()) >= 8,
    String(await count()),
  );
  await picture(page, `topping-salt-${tag(label)}${still ? '-still' : ''}`);
};

const honeyAndJam = async (page, name, { label, still, frames, c, pick, count }) => {
  await pick(3);
  await page.mouse.move(c.x - c.r * 0.6, c.y - c.r * 0.3);
  await page.mouse.down();
  for (let i = 1; i <= 16; i++) {
    await page.mouse.move(
      c.x - c.r * 0.6 + c.r * 1.0 * (i / 16),
      c.y - c.r * 0.3 + c.r * 0.5 * Math.sin(i / 3),
    );
    await sleep(16);
  }
  if (!still) frames.push(await sceneShot(page));
  await page.mouse.up();
  await sleep(still ? 200 : 1300);
  check(
    `${name} topping: honey line`,
    (await bakeOf(page, 'topping')).topping === 3 && (await count()) > 6,
    String(await count()),
  );
  if (!still) frames.push(await sceneShot(page));
  await picture(page, `topping-honey-${tag(label)}${still ? '-still' : ''}`);

  await pick(4);
  check(
    `${name} topping: honey cleared for jam`,
    (await bakeOf(page, 'topping')).topping === 0 && (await count()) === 0,
  );
  await page.mouse.click(c.x - c.r * 0.1, c.y - c.r * 0.1);
  await sleep(still ? 200 : 700);
  await page.mouse.click(c.x + c.r * 0.35, c.y + c.r * 0.2);
  await sleep(still ? 200 : 800);
  check(
    `${name} topping: jam drops`,
    (await bakeOf(page, 'topping')).topping === 4 && (await count()) === 2,
    String(await count()),
  );
  if (!still) frames.push(await sceneShot(page));
  await picture(page, `topping-jam-${tag(label)}${still ? '-still' : ''}`);
};

const theEnd = async (browser, page, name, { label, still, frames, c, shelf, pick }) => {
  if (!still) {
    const peak = await budgetRead(page, 'topping');
    console.log(`${name} topping: peak ${peak.calls} calls, ${peak.triangles} triangles`);
    check(`${name} topping: draw calls`, peak.calls <= 60, String(peak.calls));
    check(`${name} topping: triangles`, peak.triangles <= 40000, String(peak.triangles));
    await strip(browser, frames, `topping-strip-${tag(label)}`);
  }

  await pick(0);
  check(
    `${name} topping: none stays none`,
    (await bakeOf(page, 'topping')).topping === 0 && (await pressed(page, 'topping')) === 0,
  );
  await picture(page, `topping-none-${tag(label)}${still ? '-still' : ''}`);
  if (!still) await idleCheck(check, page, 'topping', `${name} topping`);

  await page.click('.chip[data-field="topping"][data-value="3"]');
  await sleep(500);
  check(
    `${name} topping: chip first, scene follows`,
    (await objectVisible(page, 'topping', 'tool-ring')) === true &&
      /Tegn/.test(await hintText(page)),
    await hintText(page),
  );
  await pick(1);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await cancelPointer(page);
  await page.mouse.up();
  await sleep(500);
  const cancelled = await bakeOf(page, 'topping');
  check(
    `${name} topping: pointercancel keeps the pepper from the press`,
    cancelled.topping === 1,
    JSON.stringify(cancelled),
  );

  await page.mouse.move(shelf[3].x, shelf[3].y);
  await pick(3);
  await page.mouse.move(c.x - c.r * 0.4, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x, c.y + 10, { steps: 4 });
  await page.evaluate(() => document.querySelector('#naeste').click());
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom', null, {
    timeout: 15000,
  });
  await page.mouse.up();
  check(
    `${name} topping: next in the middle of a stroke`,
    (await page.evaluate(() => window.__undone)).includes('topping'),
  );
};

const toppingSuite = async (browser, label, contextOptions, { still = false } = {}) => {
  const name = `${label}${still ? ' still' : ''}`;
  const { context, page } = await openGestures(browser, BASE, contextOptions, { still });
  await gotoStep(page, BASE, 'topping');
  check(`${name} topping: hint set`, (await hintText(page)).length > 8);
  check(
    `${name} topping: pulse before touch`,
    (await objectVisible(page, 'topping', 'pulse')) === true,
  );
  const c = await project(page, 'topping', 'face');
  const shelf = await project(page, 'topping', 'shelf');
  const count = () =>
    page.evaluate(() => window.__ctx.topping.stage.bun.userData.parts.topping.userData.hand.count);
  const pick = async i => {
    await page.mouse.click(shelf[i].x, shelf[i].y);
    await sleep(250);
  };
  const frames = [];
  if (!still) frames.push(await sceneShot(page));
  await startBudget(page, 'topping');

  const tools = { label, still, frames, c, pick, count };
  await pepperAndSalt(page, name, tools);
  await honeyAndJam(page, name, tools);
  await theEnd(browser, page, name, { ...tools, shelf });
  await quiet(page, `${name} topping`);
  await context.close();
};

await onBothScreens(async (browser, label, device) => {
  await toppingSuite(browser, label, device);
  await toppingSuite(browser, label, device, { still: true });
});
finish();

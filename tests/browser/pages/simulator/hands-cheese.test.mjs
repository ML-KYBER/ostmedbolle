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
  sliderValue,
  nextEnabled,
  hintText,
  tagText,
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

const sliceBy = async (page, ruler, mm, pull) => {
  await page.mouse.move(ruler[4].x, ruler[4].y);
  await page.mouse.down();
  await page.mouse.move(ruler[mm].x, ruler[mm].y, { steps: 8 });
  await page.mouse.move(ruler[mm].x, ruler[mm].y - pull, { steps: 10 });
  await page.mouse.up();
};

const choosing = async (page, name, still) => {
  check(`${name} ost: hint set`, (await hintText(page)).length > 8);
  check(
    `${name} ost: cheese waits for the slice`,
    (await objectVisible(page, 'ost', 'cheese')) === false,
  );
  check(
    `${name} ost: name tag`,
    (await tagText(page, 'navn')) === 'Mild',
    await tagText(page, 'navn'),
  );
  check(`${name} ost: pulse before touch`, (await objectVisible(page, 'ost', 'pulse')) === true);
  const frames = [];
  if (!still) frames.push(await sceneShot(page));
  const row = await project(page, 'ost', 'row');
  await startBudget(page, 'ost');
  await drag(
    page,
    { x: row[2].x + 30, y: row[2].y },
    { x: row[2].x - 40, y: row[2].y },
    { steps: 8 },
  );
  await sleep(500);
  check(
    `${name} ost: a swipe moves on`,
    (await tagText(page, 'navn')) === 'Lagret',
    await tagText(page, 'navn'),
  );
  if (!still) frames.push(await sceneShot(page));
  await drag(
    page,
    { x: row[2].x - 30, y: row[2].y },
    { x: row[2].x + 90, y: row[2].y },
    { steps: 10 },
  );
  await sleep(400);
  check(
    `${name} ost: swipe back`,
    ['Mild', 'Lagret'].includes(await tagText(page, 'navn')),
    await tagText(page, 'navn'),
  );
  check(
    `${name} ost: nothing set by browsing`,
    (await bakeOf(page, 'ost')).cheese === 0 && !(await nextEnabled(page)),
  );
  await page.mouse.click(row[3].x, row[3].y);
  await sleep(700);
  check(
    `${name} ost: a tap takes the cheese`,
    (await tagText(page, 'mm')) === '4 mm',
    await tagText(page, 'mm'),
  );
  check(`${name} ost: hint changes`, /skærer/.test(await hintText(page)), await hintText(page));
  if (!still) frames.push(await sceneShot(page));
  return frames;
};

const slicing = async (browser, page, name, { label, still, frames }) => {
  const ruler = await project(page, 'ost', 'ruler');
  const zscale = await project(page, 'ost', 'zscale');
  await page.mouse.move(ruler[4].x, ruler[4].y);
  await page.mouse.down();
  await page.mouse.move(ruler[8].x, ruler[8].y, { steps: 8 });
  check(
    `${name} ost: the number follows`,
    (await tagText(page, 'mm')) === '8 mm',
    await tagText(page, 'mm'),
  );
  await page.mouse.move(ruler[8].x, ruler[8].y - 0.4 * zscale, { steps: 6 });
  if (!still) frames.push(await sceneShot(page));
  await page.mouse.move(ruler[8].x, ruler[8].y - 0.7 * zscale, { steps: 8 });
  await page.mouse.up();
  await sleep(still ? 300 : 250);
  if (!still) frames.push(await sceneShot(page));
  await sleep(still ? 100 : 1100);
  const bake = await bakeOf(page, 'ost');
  check(
    `${name} ost: eight mm slice`,
    bake.thickness === 8 && bake.cheese === 3,
    JSON.stringify(bake),
  );
  check(`${name} ost: chip follows`, (await pressed(page, 'cheese')) === 3);
  check(`${name} ost: slider follows`, (await sliderValue(page)) === 8);
  check(`${name} ost: next opens`, await nextEnabled(page));
  check(`${name} ost: cheese on the bun`, (await objectVisible(page, 'ost', 'cheese')) === true);
  await picture(page, `ost-8mm-${tag(label)}${still ? '-still' : ''}`);
  if (!still) {
    const peak = await budgetRead(page, 'ost');
    console.log(`${name} ost: peak ${peak.calls} calls, ${peak.triangles} triangles`);
    check(`${name} ost: draw calls`, peak.calls <= 60, String(peak.calls));
    check(`${name} ost: triangles`, peak.triangles <= 40000, String(peak.triangles));
    await strip(browser, frames, `ost-strip-${tag(label)}`);
  }
  return { ruler, zscale };
};

const afterTheSlice = async (page, name, { label, still, ruler, zscale }) => {
  await sliceBy(page, ruler, 1, 0.7 * zscale);
  await sleep(still ? 300 : 1300);
  let bake = await bakeOf(page, 'ost');
  check(`${name} ost: one mm slice`, bake.thickness === 1, JSON.stringify(bake));
  await picture(page, `ost-1mm-${tag(label)}${still ? '-still' : ''}`);

  await page.evaluate(() => {
    const input = document.querySelector('input[data-field="thickness"]');
    input.value = '5';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(300);
  check(
    `${name} ost: slider first, the number follows`,
    (await tagText(page, 'mm')) === '5 mm',
    await tagText(page, 'mm'),
  );
  await page.click('.chip[data-field="cheese"][data-value="1"]');
  await sleep(300);
  bake = await bakeOf(page, 'ost');
  check(
    `${name} ost: chip first, scene follows`,
    bake.cheese === 1 && bake.thickness === 5,
    JSON.stringify(bake),
  );

  await page.mouse.move(ruler[4].x, ruler[4].y);
  await page.mouse.down();
  await page.mouse.move(ruler[4].x, ruler[4].y - 0.5 * zscale, { steps: 6 });
  await cancelPointer(page);
  await page.mouse.up();
  await sleep(500);
  const afterCancel = await bakeOf(page, 'ost');
  check(
    `${name} ost: pointercancel stops the pull`,
    afterCancel.cheese === 1 && afterCancel.thickness === 4,
    JSON.stringify(afterCancel),
  );
  if (!still) await idleCheck(check, page, 'ost', `${name} ost`);

  await page.mouse.move(ruler[4].x, ruler[4].y);
  await page.mouse.down();
  await page.mouse.move(ruler[4].x, ruler[4].y - 0.4 * zscale, { steps: 5 });
  await page.evaluate(() => document.querySelector('#naeste').click());
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'topping');
  await page.mouse.up();
  check(
    `${name} ost: next in the middle of a pull`,
    (await page.evaluate(() => window.__undone)).includes('ost'),
  );
};

const ostSuite = async (browser, label, contextOptions, { still = false } = {}) => {
  const name = `${label}${still ? ' still' : ''}`;
  const { context, page } = await openGestures(browser, BASE, contextOptions, { still });
  await gotoStep(page, BASE, 'ost');
  const frames = await choosing(page, name, still);
  const { ruler, zscale } = await slicing(browser, page, name, { label, still, frames });
  await afterTheSlice(page, name, { label, still, ruler, zscale });
  await quiet(page, `${name} ost`);
  await context.close();
};

const doubleTapSuite = async (browser, label, contextOptions) => {
  const { context, page } = await openGestures(browser, BASE, contextOptions);
  await gotoStep(page, BASE, 'ost');
  const row = await project(page, 'ost', 'row');
  await page.mouse.click(row[2].x, row[2].y);
  await sleep(100);
  await page.mouse.click(row[2].x, row[2].y);
  await sleep(900);
  check(
    `${label} ost: a double tap takes the cheese once`,
    (await tagText(page, 'mm')) === '4 mm',
    await tagText(page, 'mm'),
  );
  const ruler = await project(page, 'ost', 'ruler');
  const zscale = await project(page, 'ost', 'zscale');
  await sliceBy(page, ruler, 6, 0.7 * zscale);
  await sleep(1300);
  const bake = await bakeOf(page, 'ost');
  check(`${label} ost: slicing works after it`, bake.thickness === 6, JSON.stringify(bake));
  await quiet(page, `${label} ost after a double tap`);
  await context.close();
};

await onBothScreens(async (browser, label, device) => {
  await ostSuite(browser, label, device);
  await doubleTapSuite(browser, label, device);
  await ostSuite(browser, label, device, { still: true });
});
finish();

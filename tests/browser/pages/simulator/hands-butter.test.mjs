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
  bend,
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

const butterStrokes = async (browser, page, name, { label, still }) => {
  check(`${name} smoer: hint set`, (await hintText(page)).length > 8, await hintText(page));
  check(`${name} smoer: next waits`, !(await nextEnabled(page)));
  check(
    `${name} smoer: pulse before touch`,
    (await objectVisible(page, 'smoer', 'pulse')) === true,
  );
  const frames = [];
  if (!still) frames.push(await sceneShot(page));
  const c = await project(page, 'smoer', 'face');
  const knife = await project(page, 'smoer', 'knife');
  const row = k => [
    { x: c.x - c.r * 0.72, y: c.y + (k - 1) * c.r * 0.48 },
    { x: c.x + c.r * 0.62, y: c.y + (k - 1) * c.r * 0.48 },
  ];
  await startBudget(page, 'smoer');
  await page.mouse.move(knife.x, knife.y);
  await page.mouse.down();
  check(
    `${name} smoer: pulse gone on touch`,
    (await objectVisible(page, 'smoer', 'pulse')) === false,
  );
  await page.mouse.up();
  await sleep(450);
  const tiny = [c.x, c.y];
  await drag(page, { x: tiny[0], y: tiny[1] }, { x: tiny[0] + 6, y: tiny[1] }, { steps: 3 });
  await sleep(200);
  check(`${name} smoer: a scribble does not count`, (await bakeOf(page, 'smoer')).butter === 0);
  await drag(page, row(0)[0], row(0)[1]);
  await sleep(500);
  check(`${name} smoer: one stroke is thin`, (await bakeOf(page, 'smoer')).butter === 1);
  check(`${name} smoer: thin chip follows`, (await pressed(page, 'butter')) === 1);
  check(`${name} smoer: next opens`, await nextEnabled(page));
  if (!still) frames.push(await sceneShot(page));
  await bend(page, row(1)[0], row(1)[1], c.r * 0.3);
  await sleep(450);
  check(`${name} smoer: two strokes still thin`, (await bakeOf(page, 'smoer')).butter === 1);
  if (!still) frames.push(await sceneShot(page));
  await drag(page, row(2)[0], row(2)[1], { hold: true });
  if (!still) frames.push(await sceneShot(page));
  await page.mouse.up();
  await sleep(1000);
  check(`${name} smoer: three strokes are thick`, (await bakeOf(page, 'smoer')).butter === 2);
  check(`${name} smoer: thick chip follows`, (await pressed(page, 'butter')) === 2);
  if (!still) {
    frames.push(await sceneShot(page));
    await strip(browser, frames, `smoer-strip-${tag(label)}`);
  }
  await picture(page, `smoer-thick-${tag(label)}${still ? '-still' : ''}`);
  return row;
};

const butterControls = async (page, name, { label, still, row }) => {
  await page.click('.chip[data-field="butter"][data-value="0"]');
  await sleep(500);
  const wiped = await page.evaluate(() => {
    const hand = window.__ctx.smoer.stage.bun.userData.parts.butter.userData.hand;
    return { strokes: hand.paint.strokes, visible: hand.paint.mesh.visible };
  });
  check(
    `${name} smoer: Nej wipes the paint`,
    wiped.strokes === 0 && !wiped.visible,
    JSON.stringify(wiped),
  );
  await picture(page, `smoer-none-${tag(label)}${still ? '-still' : ''}`);

  await page.click('.chip[data-field="butter"][data-value="1"]');
  await drag(page, row(1)[0], row(1)[1]);
  await sleep(400);
  const kept = await bakeOf(page, 'smoer');
  check(
    `${name} smoer: control first, then a stroke adds`,
    kept.butter === 1,
    JSON.stringify(kept),
  );

  const pot = await project(page, 'smoer', 'pot');
  await page.mouse.click(pot.x, pot.y);
  await sleep(still ? 300 : 1900);
  check(`${name} smoer: pot pours melted butter`, (await bakeOf(page, 'smoer')).butter === 3);
  check(`${name} smoer: melted chip follows`, (await pressed(page, 'butter')) === 3);
  if (!still) {
    const peak = await budgetRead(page, 'smoer');
    console.log(`${name} smoer: peak ${peak.calls} calls, ${peak.triangles} triangles`);
    check(`${name} smoer: draw calls`, peak.calls <= 60, String(peak.calls));
    check(`${name} smoer: triangles`, peak.triangles <= 40000, String(peak.triangles));
  }
  await picture(page, `smoer-melted-${tag(label)}${still ? '-still' : ''}`);
  if (!still) await idleCheck(check, page, 'smoer', `${name} smoer`);
};

const butterInterrupted = async (page, name, row) => {
  const stroke = () =>
    page.evaluate(() => {
      const { hand } = window.__ctx.smoer.stage.bun.userData.parts.butter.userData;
      return { live: hand.paint.live, bake: window.__ctx.smoer.bake.butter };
    });
  await drag(page, row(0)[0], row(0)[1], { hold: true });
  const drawn = await stroke();
  check(`${name} smoer: stroke over melted starts afresh`, drawn.live, JSON.stringify(drawn));
  await cancelPointer(page);
  await sleep(300);
  const cancelled = await stroke();
  check(
    `${name} smoer: pointercancel ends the stroke`,
    !cancelled.live && cancelled.bake === 3,
    JSON.stringify(cancelled),
  );
  await page.mouse.up();

  await drag(page, row(1)[0], row(1)[1], { hold: true });
  await page.evaluate(() => document.querySelector('#naeste').click());
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'ost');
  check(
    `${name} smoer: next in the middle of a stroke`,
    (await page.evaluate(() => window.__undone)).includes('smoer'),
  );
  await page.mouse.up();
  await sleep(300);
  const leftover = await page.evaluate(() => {
    const hand = window.__ctx.smoer.stage.bun.userData.parts.butter.userData.hand;
    return {
      live: hand.paint.live,
      knife: Boolean(window.__ctx.smoer.stage.three.scene.getObjectByName('butter-knife')),
    };
  });
  check(
    `${name} smoer: teardown leaves nothing`,
    !leftover.live && !leftover.knife,
    JSON.stringify(leftover),
  );
};

const smoerSuite = async (browser, label, contextOptions, { still = false } = {}) => {
  const name = `${label}${still ? ' still' : ''}`;
  const { context, page } = await openGestures(browser, BASE, contextOptions, { still });
  await gotoStep(page, BASE, 'smoer');
  const row = await butterStrokes(browser, page, name, { label, still });
  await butterControls(page, name, { label, still, row });
  await butterInterrupted(page, name, row);
  await quiet(page, `${name} smoer`);
  await context.close();
};

const toastedButter = async (browser, label, contextOptions) => {
  const { context, page } = await openGestures(browser, BASE, contextOptions);
  await gotoStep(page, BASE, 'smoer', { cut: 2, butter: 0 });
  const pot = await project(page, 'smoer', 'pot');
  await page.mouse.click(pot.x, pot.y);
  await sleep(2200);
  await picture(page, `smoer-melted-toasted-${tag(label)}`);
  await page.click('.chip[data-field="butter"][data-value="1"]');
  const c = await project(page, 'smoer', 'face');
  await drag(page, { x: c.x - c.r * 0.7, y: c.y }, { x: c.x + c.r * 0.6, y: c.y });
  await sleep(500);
  await picture(page, `smoer-thin-toasted-${tag(label)}`);
  await quiet(page, `${label} smoer toasted`);
  await context.close();
};

await onBothScreens(async (browser, label, device) => {
  await smoerSuite(browser, label, device);
  await toastedButter(browser, label, device);
  await smoerSuite(browser, label, device, { still: true });
});
finish();

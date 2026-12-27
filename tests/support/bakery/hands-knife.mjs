import { setTimeout as sleep } from 'node:timers/promises';
import { drag } from './pointer.mjs';
import { screen, chipState, sceneHas, cancelPointer, PROBE, budget, quietAfter } from './stage.mjs';
import { stepIs } from './steps.mjs';
import { picture, tag } from './visit.mjs';

/** What steams: a puff that is over lies far below the floor. */
const steaming = page =>
  page.evaluate(() => {
    const from = [];
    window.__stage.three.scene.traverse(item => {
      if (item.name !== 'steam') return;
      const heights = item.instanceMatrix.array.filter((_, i) => i % 16 === 13);
      if (heights.some(height => height > -900)) from.push(item.parent.name);
    });
    return from;
  });

export const skaeringSteps = async (check, page, label, still) => {
  await stepIs(page, 'skaering');
  await sleep(1400);
  check(
    `${label}: skaering bun is whole`,
    !(await page.evaluate(() => window.__stage.bun.userData.parts.lidPivot.visible)),
  );
  check(`${label}: skaering next waits`, !(await page.locator('#naeste').isEnabled()));
  check(`${label}: skaering knife shown`, await sceneHas(page, 'bread-knife'));
  const box = await screen(page, 'bun');
  const y = box.y + box.height / 2;
  await drag(
    page,
    { x: box.x + box.width * 0.4, y },
    { x: box.x + box.width * 0.6, y },
    { steps: 4, wait: 16, hold: true },
  );
  await cancelPointer(page);
  await sleep(500);
  await page.mouse.up();
  check(`${label}: a short stroke does not cut`, !(await chipState(page)).some(Boolean));
  const knife = await page.evaluate(() => {
    let found = null;
    window.__stage.three.scene.traverse(item => {
      if (item.name === 'bread-knife') found = item.position.x;
    });
    return found;
  });
  check(`${label}: knife went home after cancel`, knife < -0.3, knife);
  await drag(
    page,
    { x: box.x - 30, y: y + 8 },
    { x: box.x + box.width + 30, y: y - 6 },
    { steps: 14, wait: 16, hold: true },
  );
  await sleep(100);
  check(`${label}: crossing cuts at once`, (await chipState(page))[1]);
  await picture(page, `test-skaering-${tag(label)}`);
  await page.mouse.up();
  await sleep(still ? 300 : 800);
  check(
    `${label}: halves open`,
    await page.evaluate(() => window.__stage.bun.userData.parts.lidPivot.visible),
  );
  check(`${label}: next lit after the cut`, await page.locator('#naeste').isEnabled());
  const pan = await page.evaluate(() => {
    const zone = window.__stage.screenOf('pan');
    const bounds = document.querySelector('#scene').getBoundingClientRect();
    return {
      x: Math.min(zone.x + zone.width / 2, bounds.right - 30),
      y: Math.min(zone.y + zone.height / 2, bounds.bottom - 25),
    };
  });
  await page.mouse.click(pan.x, pan.y);
  await sleep(500);
  check(`${label}: pan tap toasts`, (await chipState(page))[2]);
  const clouds = await steaming(page);
  if (!still)
    check(
      `${label}: the pan and the bun both steam`,
      clouds.includes('pan') && clouds.includes('carrier'),
      clouds.join(),
    );
  if (!still) await budget(check, page, `${label}: skaering toast`, 500);
  await picture(page, `test-ristet-${tag(label)}`);
  await page.mouse.click(pan.x, pan.y);
  await sleep(400);
  check(`${label}: second tap takes the halves off`, (await chipState(page))[1]);
  const panBox = await page.evaluate(() => {
    const zone = window.__stage.screenOf('pan');
    const bounds = document.querySelector('#scene').getBoundingClientRect();
    const left = Math.max(zone.x, bounds.left);
    const top = Math.max(zone.y, bounds.top);
    const right = Math.min(zone.x + zone.width, bounds.right);
    const bottom = Math.min(zone.y + zone.height, bounds.bottom);
    return {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      bounds: { right: bounds.right, bottom: bounds.bottom },
    };
  });
  for (const [dx, dy] of [
    [-PROBE, 0],
    [PROBE, 0],
    [0, -PROBE],
    [0, PROBE],
  ]) {
    const spot = {
      x: Math.min(panBox.x + dx, panBox.bounds.right - 2),
      y: Math.min(panBox.y + dy, panBox.bounds.bottom - 2),
    };
    await page.mouse.click(spot.x, spot.y);
    await sleep(300);
    check(`${label}: pan hit at ${dx},${dy}`, (await chipState(page))[2]);
    await page.mouse.click(panBox.x, panBox.y);
    await sleep(300);
  }
  await page.click('.chip[data-value="0"]');
  await sleep(2200);
  check(
    `${label}: chip first, the bun closes`,
    !(await page.evaluate(() => window.__stage.bun.userData.parts.lidPivot.visible)),
  );
  await page.click('.chip[data-value="2"]');
  await sleep(500);
  check(`${label}: chip toast`, (await chipState(page))[2]);
  await quietAfter(check, page, `${label}: skaering`, 6500);
  await drag(
    page,
    { x: box.x - 30, y },
    { x: box.x + box.width * 0.5, y },
    { steps: 6, wait: 16, hold: true },
  );
  await page.evaluate(() => document.querySelector('#naeste').click());
  await sleep(500);
  await page.mouse.up();
  await sleep(400);
  check(`${label}: skaering teardown leaves no knife`, !(await sceneHas(page, 'bread-knife')));
};

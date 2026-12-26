import { setTimeout as sleep } from 'node:timers/promises';
import { drag } from './pointer.mjs';
import {
  screen,
  chipState,
  sliderValue,
  outputText,
  readout,
  sceneHas,
  objectState,
  bunOffset,
  cancelPointer,
  labelSize,
  probes,
  hintText,
  centre,
  budget,
  quietAfter,
} from './stage.mjs';
import { setSlider, stepIs } from './steps.mjs';
import { picture, tag } from './visit.mjs';

export const dejSteps = async (check, page, label, still) => {
  await stepIs(page, 'dej');
  await sleep(1200);
  check(`${label}: dej hint names the move`, /Stryg/.test(await hintText(page)));
  check(`${label}: dej next waits`, !(await page.locator('#naeste').isEnabled()));
  check(`${label}: dej carousel shown`, (await objectState(page, 'dough-balls')).visible);
  check(`${label}: dej plain bun hidden`, !(await page.evaluate(() => window.__stage.bun.visible)));
  const box = await screen(page, 'bun');
  const middle = centre(box);
  await drag(
    page,
    middle,
    { x: middle.x - 130, y: middle.y + 6 },
    { steps: 8, wait: 90, hold: true },
  );
  await page.mouse.up();
  await sleep(500);
  await page.mouse.click(middle.x, middle.y);
  await sleep(still ? 200 : 900);
  const chips = await chipState(page);
  check(
    `${label}: dej swipe then tap picks the second dough`,
    chips[1] && chips.filter(Boolean).length === 1,
    chips,
  );
  check(`${label}: dej next lit`, await page.locator('#naeste').isEnabled());
  check(`${label}: dej bun on the table`, await page.evaluate(() => window.__stage.bun.visible));
  check(`${label}: dej carousel gone`, !(await objectState(page, 'dough-balls')).visible);
  check(`${label}: dej bun landed`, (await bunOffset(page)) < 0.01);
  await page.click('.chip[data-value="3"]');
  await sleep(still ? 200 : 900);
  check(
    `${label}: dej chip first, scene follows`,
    (await chipState(page))[3] && (await page.evaluate(() => window.__stage.bun.visible)),
  );
  await drag(page, middle, { x: middle.x + 100, y: middle.y }, { steps: 6, wait: 40, hold: true });
  const browsing = await objectState(page, 'dough-balls');
  check(`${label}: dej swipe brings the carousel back`, browsing.visible);
  await cancelPointer(page);
  await sleep(500);
  await page.mouse.up();
  await page.mouse.click(middle.x, middle.y);
  await sleep(still ? 200 : 900);
  check(
    `${label}: dej picked again after cancel`,
    (await chipState(page)).filter(Boolean).length === 1,
  );
  if (!still) await budget(check, page, `${label}: dej`, 400);
  await picture(page, `test-dej-${tag(label)}`);
  await quietAfter(check, page, `${label}: dej`);
  await page.click('#naeste');
};

export const haevningSteps = async (check, page, label, still) => {
  await stepIs(page, 'haevning');
  await sleep(1300);
  check(`${label}: haevning cloth on the dough`, await sceneHas(page, 'bake-cloth'));
  check(`${label}: haevning next open`, await page.locator('#naeste').isEnabled());
  const box = await screen(page, 'bun');
  const middle = centre(box);
  const nightBefore = await page.evaluate(() =>
    document.querySelector('.bageri').style.getPropertyValue('--nat'),
  );
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await sleep(1500);
  const held = await sliderValue(page, 'proof');
  check(`${label}: hold raises the proof (${held})`, held >= 6, held);
  const shown = await readout(page, 'timer');
  check(`${label}: hours shown in the scene`, shown === (await outputText(page, 'proof')), shown);
  await page.mouse.up();
  await sleep(500);
  const stopped = await sliderValue(page, 'proof');
  await sleep(600);
  check(`${label}: letting go stops the clock`, (await sliderValue(page, 'proof')) === stopped);
  const night = await page.evaluate(() =>
    document.querySelector('.bageri').style.getPropertyValue('--nat'),
  );
  check(
    `${label}: window light moved with the hours`,
    night !== nightBefore,
    `${nightBefore} ${night}`,
  );
  await setSlider(page, 'proof', 0);
  await sleep(400);
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await sleep(700);
  const again = await sliderValue(page, 'proof');
  await cancelPointer(page);
  await sleep(500);
  const afterCancel = await sliderValue(page, 'proof');
  await sleep(500);
  check(`${label}: second hold goes on`, again > 0, again);
  check(
    `${label}: pointercancel ends the hold`,
    (await sliderValue(page, 'proof')) === afterCancel,
    afterCancel,
  );
  await page.mouse.up();
  for (const spot of probes(middle)) {
    await setSlider(page, 'proof', 0);
    await sleep(300);
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await sleep(500);
    await page.mouse.up();
    check(
      `${label}: haevning hit at ${spot.x - middle.x},${spot.y - middle.y}`,
      (await sliderValue(page, 'proof')) > 0,
    );
  }
  check(`${label}: hours label is 12 px or more`, (await labelSize(page, 'timer')) >= 12);
  await setSlider(page, 'proof', 10);
  await sleep(400);
  check(
    `${label}: slider first, scene follows (number)`,
    (await readout(page, 'timer')) === '10 timer',
  );
  if (!still) await budget(check, page, `${label}: haevning`, 500);
  await picture(page, `test-haevning-${tag(label)}`);
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await sleep(300);
  await page.evaluate(() => document.querySelector('#naeste').click());
  await stepIs(page, 'ovn');
  await sleep(400);
  const proof = await sliderValue(page, 'proof').catch(() => null);
  check(
    `${label}: next in the middle of a hold leaves the cloth`,
    !(await sceneHas(page, 'bake-cloth')),
  );
  await page.mouse.up();
  check(
    `${label}: haevning teardown leaves no readout`,
    (await readout(page, 'timer')) === '',
    proof,
  );
};

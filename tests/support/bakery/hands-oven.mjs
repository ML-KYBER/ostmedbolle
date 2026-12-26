import { setTimeout as sleep } from 'node:timers/promises';
import { drag } from './pointer.mjs';
import {
  screen,
  sliderValue,
  outputText,
  readout,
  sceneHas,
  objectState,
  bunOffset,
  cancelPointer,
  labelSize,
  probes,
  frames,
  hintText,
  centre,
  budget,
} from './stage.mjs';
import { setSlider, stepIs } from './steps.mjs';
import { picture, tag } from './visit.mjs';

const theDial = async (check, page, label) => {
  await stepIs(page, 'ovn');
  await sleep(1300);
  const door = await objectState(page, 'oven-door');
  check(`${label}: ovn starts with the door open`, door.rotation > 1);
  check(`${label}: ovn tray out`, (await bunOffset(page)) > 0.8, await bunOffset(page));
  check(`${label}: ovn hint names the move`, /knappen/.test(await hintText(page)));
  const dial = centre(await screen(page, 'dial'));
  const reach = 40;
  const dialBox = await screen(page, 'dial');
  for (const spot of probes(dial)) {
    await setSlider(page, 'temp', 200);
    await sleep(100);
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await sleep(60);
    await page.mouse.up();
    check(
      `${label}: dial hit at ${spot.x - dial.x},${spot.y - dial.y}`,
      (await sliderValue(page, 'temp')) !== 200,
    );
  }
  await setSlider(page, 'temp', 200);
  check(`${label}: dial box ${Math.round(dialBox.width)} px`, dialBox.width >= 40);
  await page.mouse.move(dial.x, dial.y - reach);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) {
    const angle = (i * 10 * Math.PI) / 180;
    await page.mouse.move(dial.x + Math.sin(angle) * reach, dial.y - Math.cos(angle) * reach);
    await sleep(20);
  }
  await sleep(100);
  const temp = await sliderValue(page, 'temp');
  check(`${label}: dial sets the temperature (${temp})`, temp >= 225 && temp <= 240, temp);
  const heat = await page.evaluate(() =>
    Number(document.querySelector('.bageri').style.getPropertyValue('--varme')),
  );
  check(`${label}: dial mark follows`, Math.abs(heat - (temp - 150) / 110) < 0.02, heat);
  check(
    `${label}: number follows the dial`,
    (await readout(page, 'varme')) === `${temp} °C`,
    await readout(page, 'varme'),
  );
  await page.mouse.up();
  return { dial, reach };
};

const ovenDoor = async (check, page, label, still) => {
  const bun = await screen(page, 'bun');
  const start = { x: bun.x + bun.width / 2, y: bun.y + bun.height / 2 };
  await drag(page, start, { x: start.x, y: start.y - 140 }, { steps: 8, wait: 18, hold: true });
  await page.mouse.up();
  await sleep(still ? 300 : 900);
  check(`${label}: flick puts the tray in`, (await bunOffset(page)) < 0.02, await bunOffset(page));
  check(`${label}: door closed`, (await objectState(page, 'oven-door')).rotation < 0.05);
  check(`${label}: hold hint`, /Hold/.test(await hintText(page)));
  const glass = centre(await screen(page, 'glass'));
  await page.mouse.move(glass.x, glass.y);
  await page.mouse.down();
  await sleep(1500);
  const minutes = await sliderValue(page, 'minutes');
  check(`${label}: hold runs the minutes (${minutes})`, minutes >= 9 && minutes <= 16, minutes);
  check(
    `${label}: minutes shown in the scene`,
    (await readout(page, 'tid')) === (await outputText(page, 'minutes')),
  );
  await cancelPointer(page);
  await sleep(1200);
  check(
    `${label}: cancel opens the door and the tray comes out`,
    (await bunOffset(page)) > 0.8 && (await objectState(page, 'oven-door')).rotation > 1,
  );
  const kept = await sliderValue(page, 'minutes');
  await sleep(500);
  check(`${label}: minutes stay after cancel`, (await sliderValue(page, 'minutes')) === kept);
  await page.mouse.up();
  await page.mouse.click(start.x, start.y);
  await sleep(still ? 300 : 900);
  check(`${label}: tap on the tray pushes it in`, (await bunOffset(page)) < 0.02);
  return glass;
};

const longBake = async (check, page, label, still, { dial, reach, glass }) => {
  await setSlider(page, 'temp', 260);
  await sleep(200);
  await page.mouse.move(glass.x, glass.y);
  await page.mouse.down();
  await sleep(3000);
  const burnt = await sliderValue(page, 'minutes');
  if (!still) await budget(check, page, `${label}: ovn busiest`, 900);
  const before = await frames(page);
  await sleep(1500);
  if (!still) {
    const fps = ((await frames(page)) - before) / 1.5;
    check(
      `${label}: ovn frames a second while held ${fps.toFixed(0)}`,
      fps >= 40 || label.startsWith('chromium'),
      fps,
    );
  }
  await picture(page, `test-ovn-${tag(label)}`);
  await page.mouse.up();
  await sleep(1200);
  check(`${label}: let go opens the door`, (await bunOffset(page)) > 0.8);
  check(`${label}: long hold reached the limit`, burnt >= 20, burnt);
  await setSlider(page, 'minutes', 12);
  await sleep(900);
  check(`${label}: slider first, the tray goes in`, (await bunOffset(page)) < 0.02);
  check(
    `${label}: slider and scene share the value`,
    (await outputText(page, 'minutes')) === '12 min.',
  );
  const ovenCentre = centre(await screen(page, 'oven'));
  for (const spot of probes(ovenCentre)) {
    await setSlider(page, 'minutes', 12);
    await sleep(900);
    const before = await sliderValue(page, 'minutes');
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.down();
    await sleep(600);
    await page.mouse.up();
    check(
      `${label}: oven hit at ${spot.x - ovenCentre.x},${spot.y - ovenCentre.y}`,
      (await sliderValue(page, 'minutes')) > before,
    );
    await sleep(900);
  }
  check(`${label}: degrees label is 12 px or more`, (await labelSize(page, 'varme')) >= 12);
  check(`${label}: minutes label is 12 px or more`, (await labelSize(page, 'tid')) >= 12);
  await setSlider(page, 'minutes', 12);
  await sleep(900);
  await page.mouse.move(dial.x, dial.y + reach);
  await page.mouse.down();
  await sleep(100);
  await page.mouse.move(dial.x + reach, dial.y);
  await page.evaluate(() => document.querySelector('#naeste').click());
  await stepIs(page, 'skaering');
  await sleep(300);
  await page.mouse.up();
  check(
    `${label}: ovn teardown puts bun and door right`,
    !(await sceneHas(page, 'oven-door')) && (await bunOffset(page)) < 0.01,
  );
};

export const ovnSteps = async (check, page, label, still) => {
  const { dial, reach } = await theDial(check, page, label);
  const glass = await ovenDoor(check, page, label, still);
  await longBake(check, page, label, still, { dial, reach, glass });
};

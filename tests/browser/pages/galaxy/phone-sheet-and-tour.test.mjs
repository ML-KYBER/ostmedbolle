import { setTimeout as sleep } from 'node:timers/promises';
import { overlaps, rectOf } from '../../../support/geometry.mjs';
import { comesTrue } from '../../../support/comes-true.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  onGalaxyScreens,
  isPhone,
  openGalaxy,
  ready,
  selected,
  pickHart,
  settled,
  visibleLabels,
  labelCheck,
  loopStops,
} from '../../../support/galaxy/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const labelsClear = labelCheck(check);

const touchDrag = async (client, fingers, steps, dx, dy) => {
  const send = (type, points) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((point, id) => ({ x: point.x, y: point.y, id })),
    });
  await send('touchStart', fingers);
  for (let i = 1; i <= steps; i++)
    await send(
      'touchMove',
      fingers.map(point => ({ x: point.x + (dx * i) / steps, y: point.y + (dy * i) / steps })),
    );
  await send('touchEnd', []);
};

const touchPinch = async (client, centre, from, to, steps) => {
  const send = (type, points) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((point, id) => ({ x: point.x, y: point.y, id })),
    });
  const pair = gap => [
    { x: centre.x - gap / 2, y: centre.y },
    { x: centre.x + gap / 2, y: centre.y },
  ];
  await send('touchStart', pair(from));
  for (let i = 1; i <= steps; i++) await send('touchMove', pair(from + ((to - from) * i) / steps));
  await send('touchEnd', []);
};

const planetSheet = async (page, label, { height }) => {
  await pickHart(page);
  check(label + ' phone: a search result selects the planet', (await selected(page)) === 'hart');
  check(
    label + ' phone: search collapses after a result',
    !(await page.locator('#sog-felt').isVisible()),
  );
  check(label + ' phone: the HUD sheet is open', await page.locator('#sted').isVisible());
  await settled(page);
  await page.waitForTimeout(500);
  const sheet = await rectOf(page, '#sted');
  const mark = (await visibleLabels(page)).find(item => item.selected);
  check(
    label + ' phone: HUD sheet at the bottom',
    sheet.bottom <= height + 0.5 && sheet.height <= height * 0.45 + 1,
    JSON.stringify(sheet),
  );
  check(label + ' phone: the label shows the price', /kr\.$/.test(mark.text), mark.text);
  const columns = await page.evaluate(() => {
    const tops = sel =>
      [...document.querySelectorAll(sel)].map(node => Math.round(node.getBoundingClientRect().top));
    return {
      labels: tops('#sted dt'),
      values: tops('#sted dd'),
      tilt: getComputedStyle(document.querySelector('#sted')).transform,
    };
  });
  check(
    label + ' phone: Pris, Ost and Besøgt sit on one line',
    new Set(columns.labels).size === 1 &&
      new Set(columns.values).size === 1 &&
      columns.tilt === 'none',
    JSON.stringify(columns),
  );
  const topbarBottom = (await rectOf(page, '#topbar')).bottom;
  check(
    label + ' phone: the label clears the header',
    mark.top >= topbarBottom,
    `${mark.top} ${topbarBottom}`,
  );
  check(
    label + ' phone: the planet label is in the free area above the sheet',
    mark.bottom < sheet.top,
    `${mark.bottom} ${sheet.top}`,
  );
  await labelsClear(page, label, 'planet selected');
  const buttons = await rectOf(page, '.knapper');
  check(
    label + ' phone: bottom buttons stay under the sheet',
    buttons.top >= sheet.bottom - 1 && !overlaps(mark, buttons),
  );
  check(
    label + ' phone: the HUD gives way to the legend',
    await (async () => {
      await page.click('#forklaring-knap');
      return (
        (await selected(page)) === '' &&
        !(await page.locator('#sted').isVisible()) &&
        (await page.locator('#forklaring').isVisible())
      );
    })(),
  );
  await page.click('#forklaring-knap');
};

const closingTheSheet = async (page, label) => {
  await pickHart(page);
  await settled(page);
  const free = await page.evaluate(() => innerWidth - 12);
  await page.mouse.click(free, 160);
  await page.waitForTimeout(300);
  check(
    label + ' phone: a tap on empty space deselects',
    (await selected(page)) === '' && !(await page.locator('#sted').isVisible()),
    await selected(page),
  );
  await pickHart(page);
  await settled(page);
  await page.keyboard.press('Escape');
  check(label + ' phone: HUD closes with Escape', (await selected(page)) === '');
  await pickHart(page);
  await settled(page);
  const handle = await rectOf(page, '#sted .greb');
  await page.mouse.move(handle.left + handle.width / 2, handle.top + 10);
  await page.mouse.down();
  await page.mouse.move(handle.left + handle.width / 2, handle.top + 110, { steps: 6 });
  await page.mouse.up();
  check(
    label + ' phone: HUD closes on a swipe down',
    (await selected(page)) === '' && !(await page.locator('#sted').isVisible()),
  );
  check(
    label + ' phone: no page scroll',
    await page.evaluate(() => scrollY === 0 && document.scrollingElement.scrollTop === 0),
  );
};

const touchAndTour = async (page, label, { width, height }) => {
  await page.click('#til-solen');
  await page.waitForTimeout(2500);
  await page.touchscreen.tap(width / 2, height * 0.45);
  await page.waitForTimeout(400);
  check(label + ' phone: a touch tap on nothing keeps the overview', (await selected(page)) === '');

  await page.click('#rundtur');
  await page.waitForFunction(() => document.querySelector('#galakse').dataset.valgt !== '', null, {
    timeout: 8000,
  });
  const stop = await selected(page);
  await page.mouse.move(width / 2, 140);
  await page.mouse.down();
  await page.mouse.move(width / 2 + 40, 160, { steps: 4 });
  await page.mouse.up();
  check(
    label + ' phone: a touch pauses the tour',
    (await page.locator('#rundtur').textContent()) === 'Fortsæt',
  );
  await sleep(7000);
  check(label + ' phone: a paused tour stays put', (await selected(page)) === stop);
  await page.click('#rundtur');
  check(
    label + ' phone: the button resumes the tour',
    (await page.locator('#rundtur').textContent()) === 'Stop',
  );
  let next = await selected(page);
  for (let i = 0; i < 16 && next === stop; i++) {
    await sleep(500);
    next = await selected(page);
  }
  check(label + ' phone: the resumed tour moves on', next !== stop, `${stop} ${next}`);
  await page.click('#rundtur');
  await page.click('#til-solen');
};

const fingers = async (context, page, label, { width, height }) => {
  const client = await context.newCDPSession(page);
  await page.waitForTimeout(2500);
  const sun = () => page.evaluate(() => document.querySelector('.ring-navn.sol').style.transform);
  const rings = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.ring-navn')].map(n => n.style.transform).join('|'),
    );
  const before = await rings();
  await touchDrag(client, [{ x: width / 2, y: height * 0.35 }], 8, 0, 120);
  await page.waitForTimeout(800);
  check(label + ' touch: one finger orbits', (await rings()) !== before);
  check(
    label + ' touch: a drag leaves the page where it is',
    await page.evaluate(() => scrollY === 0 && document.scrollingElement.scrollTop === 0),
  );
  await page.click('#til-solen');
  await page.waitForTimeout(2500);
  const near = Number(await page.locator('#galakse').getAttribute('data-afstand'));
  await touchPinch(client, { x: width / 2, y: height * 0.4 }, 80, 240, 8);
  await page.waitForTimeout(2500);
  const closer = Number(await page.locator('#galakse').getAttribute('data-afstand'));
  check(
    label + ' touch: spreading two fingers zooms in',
    closer < near * 0.85,
    `${near} ${closer}`,
  );
  await page.click('#til-solen');
  await page.waitForTimeout(2500);
  const panFrom = await sun();
  await touchDrag(
    client,
    [
      { x: width / 2 - 40, y: height * 0.4 },
      { x: width / 2 + 40, y: height * 0.4 },
    ],
    8,
    70,
    0,
  );
  await page.waitForTimeout(800);
  const panTo = await sun();
  const x = text => Number(/translate\(([-\d.]+)px/.exec(text)[1]);
  check(
    label + ' touch: two fingers pan',
    Math.abs(x(panTo) - x(panFrom)) > 15,
    `${panFrom} ${panTo}`,
  );
  await page.click('#til-solen');
  await page.waitForTimeout(1500);
};

const idleLoop = async (page, label, { width }) => {
  await page.waitForTimeout(500);
  check(label + ' phone: the idle loop stops by itself', await comesTrue(loopStops(page, 30000)));
  const frozen = await page.locator('#galakse').getAttribute('data-billeder');
  await sleep(1500);
  check(
    label + ' phone: no frames while idle',
    (await page.locator('#galakse').getAttribute('data-billeder')) === frozen,
    frozen,
  );
  check(
    label + ' phone: nothing is drawn after a quiet stop',
    (await page.locator('#galakse').getAttribute('data-loeb')) === 'nej',
  );
  await page.mouse.move(width / 2, 200);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(400);
  check(
    label + ' phone: input restarts the loop',
    (await page.locator('#galakse').getAttribute('data-loeb')) === 'ja' ||
      Number(await page.locator('#galakse').getAttribute('data-billeder')) > Number(frozen),
  );
};

const phoneSuite = async (browser, label, options) => {
  const { context, page, errors } = await openGalaxy(browser, BASE, options);
  await ready(page, BASE);
  await page.waitForTimeout(3500);
  await planetSheet(page, label, options.viewport);
  await closingTheSheet(page, label);
  await touchAndTour(page, label, options.viewport);
  if (label.includes('Pixel')) await fingers(context, page, label, options.viewport);
  await idleLoop(page, label, options.viewport);
  check(
    label + ' phone: no content policy violations',
    (await page.evaluate(() => window.__violations)).length === 0,
    JSON.stringify(await page.evaluate(() => window.__violations)),
  );
  check(label + ' phone: no page errors', errors.length === 0, errors.join(' / '));
  await context.close();
};

await onGalaxyScreens(async (browser, label, options) => {
  if (isPhone(label)) await phoneSuite(browser, label, options);
});
finish();

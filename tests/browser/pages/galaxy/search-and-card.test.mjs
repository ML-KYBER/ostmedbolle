import { setTimeout as sleep } from 'node:timers/promises';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  onGalaxyScreens,
  isPhone,
  picture,
  openGalaxy,
  ready,
  selected,
  expectedPlanets,
  openSearch,
  pickHart,
  settled,
  ringReport,
} from '../../../support/galaxy/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();

const markerPositions = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.ring-navn')]
      .filter(n => Number(n.style.opacity) > 0.05)
      .map(n => {
        const box = n.getBoundingClientRect();
        return [n.textContent, Math.round(box.left + box.width / 2), Math.round(box.top)];
      }),
  );

const sameView = (before, now) => {
  const shared = before.filter(m => now.some(n => n[0] === m[0]));
  return (
    shared.length >= 3 &&
    shared.every(m => {
      const n = now.find(x => x[0] === m[0]);
      return Math.abs(n[1] - m[1]) <= 6 && Math.abs(n[2] - m[2]) <= 6;
    })
  );
};

const waitForView = async (page, before) => {
  for (let i = 0; i < 50; i++) {
    if (sameView(before, await markerPositions(page))) return true;
    await page.waitForTimeout(500);
  }
  return false;
};

const stableMarkers = async page => {
  let last = await markerPositions(page);
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(500);
    const now = await markerPositions(page);
    if (sameView(last, now) && now.length === last.length) return now;
    last = now;
  }
  return last;
};

const planetsAndLegend = async (page, label, suffix) => {
  const phone = isPhone(label);
  await page.waitForTimeout(3500);
  const count = Number(await page.locator('#galakse').getAttribute('data-planeter'));
  check(label + ' planet count', count === (await expectedPlanets(page)) && count > 100, count);
  check(label + ' legend exists', (await page.locator('#forklaring p').count()) === 3);
  if (phone) {
    check(label + ' legend closed on phone', !(await page.locator('#forklaring').isVisible()));
    await picture(page, `${suffix}-start`);
    await page.click('#forklaring-knap');
  }
  check(label + ' legend visible', await page.locator('#forklaring').isVisible());
  check(
    label + ' legend button state',
    (await page.locator('#forklaring-knap').getAttribute('aria-expanded')) === 'true',
  );
  const names = await page.evaluate(() =>
    [...document.querySelectorAll('.ring-navn')].map(n => n.textContent),
  );
  check(
    label + ' ring labels',
    names.includes('Resten af Danmark') && names.includes('Verden') && names.includes('Nørrebro'),
    names.join(),
  );
  if (!phone) {
    const report = await ringReport(page);
    check(
      label + ' every ring label survives in the overview',
      report.total > 5 && report.missing.length === 0,
      JSON.stringify(report),
    );
    check(label + ' place labels stay readable', report.faint.length === 0, report.faint.join());
  }
  await picture(page, `${suffix}-overview`);
  if (phone) await page.click('#forklaring-knap');
};

const escapeFromSearch = async (page, label) => {
  const overviewBefore = await stableMarkers(page);
  await pickHart(page);
  check(label + ' search selects hart', (await selected(page)) === 'hart');
  check(
    label + ' focus is on the card after a search pick',
    await page.evaluate(() => document.activeElement === document.querySelector('#sted')),
  );
  check(
    label + ' one main landmark holds the card',
    (await page.locator('main').count()) === 1 &&
      (await page.locator('main #sted').count()) === 1 &&
      (await page.locator('header main, main header').count()) === 0,
  );
  await page.keyboard.press('Escape');
  check(label + ' Escape closes the card', (await selected(page)) === '');
  check(
    label + ' a click pick then Escape leaves no focus on the search',
    await page.evaluate(
      () => !['sog-felt', 'sog-knap'].includes(document.activeElement && document.activeElement.id),
    ),
  );
  check(
    label + ' Escape empties the search field',
    (await page.locator('#sog-felt').inputValue()) === '',
  );
  check(
    label + ' Escape takes the camera back to the view from before',
    await waitForView(page, overviewBefore),
  );
};

const escapeByKeyboard = async (page, label) => {
  await openSearch(page);
  await page.fill('#sog-felt', 'Hart');
  await page.waitForSelector('#forslag button[data-slug="hart"]');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#galakse').dataset.valgt === 'hart');
  await page.keyboard.press('Escape');
  check(label + ' keyboard pick then Escape closes the card', (await selected(page)) === '');
  check(
    label + ' keyboard pick then Escape returns focus to the search',
    await page.evaluate(() =>
      ['sog-felt', 'sog-knap'].includes(document.activeElement && document.activeElement.id),
    ),
    await page.evaluate(() => document.activeElement && document.activeElement.id),
  );
};

const theCard = async (page, label) => {
  await pickHart(page);
  check(label + ' search selects hart again', (await selected(page)) === 'hart');
  check(label + ' card name', (await page.locator('#k-navn').textContent()) === 'Hart');
  check(
    label + ' card score text',
    /^BMO-score \d,\d$/.test(await page.locator('#k-score').textContent()),
    await page.locator('#k-score').textContent(),
  );
  check(
    label + ' card price',
    /^\d+(,\d)? kr\.$/.test(await page.locator('#k-pris').textContent()),
  );
  check(
    label + ' map link',
    ((await page.locator('#k-kort').getAttribute('href')) || '').endsWith('/kort/#hart'),
  );
  check(label + ' map link text', (await page.locator('#k-kort').textContent()) === 'Se på kortet');
  check(
    label + ' review link',
    ((await page.locator('#k-anmeldelse').getAttribute('href')) || '').includes('instagram.com'),
  );
};

const closingAndTapping = async (page, label, suffix, options) => {
  const phone = isPhone(label);
  await settled(page);
  await page.waitForTimeout(400);
  await picture(page, `${suffix}-planet`);
  if (phone) {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(500);
    await picture(page, `${suffix}-320`);
    await page.setViewportSize(options.viewport);
  }
  await page.click('#luk');
  check(label + ' close empties selection', (await selected(page)) === '');
  check(label + ' close hides card', !(await page.locator('#sted').isVisible()));

  await pickHart(page);
  await settled(page);
  await page.mouse.click(12, 200);
  await page.waitForFunction(() => document.querySelector('#galakse').dataset.valgt === '');
  const aim = await page.locator('.maerke[data-slug="hart"]').boundingBox();
  await page.mouse.click(aim.x + aim.width / 2, aim.y + aim.height + 30);
  await page.waitForTimeout(300);
  check(
    label + ' tap on planet selects it',
    (await selected(page)) === 'hart',
    await selected(page),
  );
};

const dragAndSun = async (page, label) => {
  const phone = isPhone(label);
  await page.click('#til-solen');
  check(label + ' til solen empties selection', (await selected(page)) === '');
  check(
    label + ' til solen view',
    (await page.locator('#galakse').getAttribute('data-visning')) === 'overblik',
  );
  await page.waitForTimeout(2500);
  await page.mouse.move(300, 300);
  if (!phone) await page.mouse.wheel(0, 400);
  await page.mouse.down();
  await page.mouse.move(400, 340, { steps: 5 });
  await page.mouse.up();
  check(label + ' drag does not select', (await selected(page)) === '');
};

const theTour = async (page, label) => {
  await page.click('#rundtur');
  await page.waitForFunction(() => document.querySelector('#galakse').dataset.valgt !== '', null, {
    timeout: 8000,
  });
  const first = await selected(page);
  check(
    label + ' tour starts',
    first.length > 0 && (await page.locator('#rundtur').textContent()) === 'Stop',
  );
  let second = first;
  for (let i = 0; i < 16 && second === first; i++) {
    await sleep(500);
    second = await selected(page);
  }
  check(
    label + ' tour changes selection within eight seconds',
    second !== first,
    `${first} ${second}`,
  );
  const drawsPerFrame = await page.evaluate(async () => {
    const { dataset } = document.querySelector('#galakse');
    const before = Number(dataset.billeder);
    let frames = 0;
    await new Promise(resolve => {
      const count = () => (++frames < 90 ? requestAnimationFrame(count) : resolve());
      requestAnimationFrame(count);
    });
    return (Number(dataset.billeder) - before) / frames;
  });
  check(label + ' tour draws each frame once', drawsPerFrame < 1.4, String(drawsPerFrame));
  await page.click('#rundtur');
  check(label + ' stop label', (await page.locator('#rundtur').textContent()) === 'Rundtur');
  const frozen = await selected(page);
  await sleep(7500);
  check(label + ' stop ends tour', (await selected(page)) === frozen);
};

const overviewSuite = async (browser, label, options) => {
  let suffix = 'desk';
  if (isPhone(label)) suffix = label.includes('Pixel') ? 'pixel' : 'iphone';
  const { context, page, errors, violations } = await openGalaxy(browser, BASE, options);
  if (await ready(page, BASE)) {
    await planetsAndLegend(page, label, suffix);
    await escapeFromSearch(page, label);
    await escapeByKeyboard(page, label);
    await theCard(page, label);
    await closingAndTapping(page, label, suffix, options);
    await dragAndSun(page, label);
    await theTour(page, label);
    const broken = await violations();
    check(label + ' no content policy violations', broken.length === 0, JSON.stringify(broken));
  } else check(label + ' WebGL is available', !label.startsWith('chromium'), 'fallback shown');
  check(label + ' no page errors', errors.length === 0, errors.join(' / '));
  await context.close();
};

await onGalaxyScreens(overviewSuite);
finish();

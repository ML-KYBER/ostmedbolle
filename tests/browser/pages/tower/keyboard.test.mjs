import { comesTrue } from '../../../support/comes-true.mjs';
import { rideState } from '../../../support/tower/ride.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { data } from '../../../support/tower/data.mjs';
import {
  openTower,
  ready,
  attr,
  toTop,
  quietCheck,
  onBothScreens,
  HAT,
} from '../../../support/tower/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const walkByKeys = async (page, label, niches) => {
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Tab');
  let id = await page.evaluate(() => document.activeElement.id);
  for (let i = 0; i < 4 && id !== 'laerred'; i++) {
    await page.keyboard.press('Tab');
    id = await page.evaluate(() => document.activeElement.id);
  }
  check(label + ' Tab reaches the tower', id === 'laerred', id);
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(1200);
  }
  const slug = await attr(page, 'fokus');
  check(label + ' arrows walk him up', slug === niches[1].slug, slug);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(1500);
  check(label + ' an arrow back walks him down', (await attr(page, 'fokus')) === niches[0].slug);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  check(label + ' Enter opens the card', await page.locator('#sted').isVisible());
  check(
    label + ' the card takes the focus',
    await page.evaluate(() => document.activeElement.id === 'sted'),
  );
};

const cardByKeys = async (page, shot, label) => {
  await page.keyboard.press('Tab');
  check(
    label + ' Tab goes to the share button in the card',
    (await page.evaluate(() => document.activeElement.id)) === 'k-del',
  );
  await page.keyboard.press('Tab');
  check(
    label + ' the next Tab goes to the first link in the card',
    (await page.evaluate(() => document.activeElement.id)) === 'k-kort',
  );
  await shot(page, 'tastatur-kort');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check(label + ' Esc closes the card', !(await page.locator('#sted').isVisible()));
  check(
    label + ' the focus goes back to the tower',
    (await page.evaluate(() => document.activeElement.id)) === 'laerred',
  );
};

const barByKeys = async (page, label) => {
  await page.keyboard.press('End');
  await page.waitForTimeout(500);
  const bar = [];
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press('Tab');
    bar.push(
      await page.evaluate(() => document.activeElement.id || document.activeElement.className),
    );
  }
  check(
    label + ' Tab reaches the buttons',
    ['trin-ned', 'plade', 'trin-op', 'rundtur', 'til-toppen', 'forklaring-knap'].every(name =>
      bar.includes(name),
    ),
    bar.join(','),
  );
  await page.focus('#forklaring-knap');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  check(label + ' Enter opens the legend', await page.locator('#forklaring').isVisible());
  await page.keyboard.press('Escape');
  check(label + ' Esc closes it', !(await page.locator('#forklaring').isVisible()));
};

const searchByKeys = async (page, label) => {
  await page.focus('#sog-knap').catch(() => {});
  if (await page.locator('#sog-knap').isVisible()) {
    await page.keyboard.press('Enter');
    await page.keyboard.type('hart');
    await page.keyboard.press('ArrowDown');
    check(
      label + ' arrow keys move through the hits',
      await page.evaluate(() => document.activeElement.closest('#forslag') !== null),
    );
    const before = await attr(page, 'slot');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(600);
    check(label + ' arrow keys in the list do not walk him', (await attr(page, 'slot')) === before);
    await page.keyboard.press('Escape');
  }
};

const keyboardSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const { context, page } = await openTower(browser, BASE, { device: options });
  await ready(page, BASE);
  await walkByKeys(page, label, niches);
  if (label.includes('webkit')) await page.keyboard.press('Escape');
  else {
    await cardByKeys(page, shot, label);
    await barByKeys(page, label);
    await searchByKeys(page, label);
  }
  await quiet(page, label + ' keyboard');
  await context.close();
};

const keyboardRideSuite = async (browser, label, options) => {
  const { context, page } = await openTower(browser, BASE, { device: options, seeds: HAT });
  await ready(page, BASE);
  await toTop(page);
  let found = '';
  if (label.includes('webkit')) {
    await page.focus('#kikkert');
    found = await page.evaluate(() => document.activeElement.id);
  } else {
    await page.focus('#laerred');
    for (let i = 0; i < 30 && found !== 'kikkert'; i++) {
      await page.keyboard.press('Tab');
      found = await page.evaluate(() => document.activeElement.id);
    }
  }
  check(`${label} keyboard: the telescope link takes the focus`, found === 'kikkert', found);
  check(
    `${label} keyboard: it is a link with a visible focus ring`,
    await page.evaluate(() => {
      const node = document.activeElement;
      return node.tagName === 'A' && getComputedStyle(node).outlineStyle !== 'none';
    }),
  );
  await page.focus('#tril-ned');
  await page.keyboard.press('Enter');
  check(
    `${label} keyboard: Enter on Tril ned starts the ride`,
    await comesTrue(
      page.waitForFunction(() => document.body.dataset.rejse === 'ja', null, { timeout: 4000 }),
    ),
  );
  await page.waitForFunction(() => window.bolletaarn.page.ride.state.time > 3, null, {
    timeout: 30000,
  });
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(900);
  const left = (await rideState(page)).across;
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('d');
  await page.waitForTimeout(1500);
  const right = (await rideState(page)).across;
  await page.keyboard.up('d');
  check(
    `${label} keyboard: the arrow keys and a or d steer`,
    left < -0.2 && right > left + 0.3,
    `${left} ${right}`,
  );
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.bolletaarn.page.ride.active, null, { timeout: 5000 });
  await page.waitForTimeout(1800);
  check(
    `${label} keyboard: after Esc the focus is on the canvas`,
    (await page.evaluate(() => document.activeElement.id)) === 'laerred',
  );
  check(
    `${label} keyboard: Esc ends the ride and the page is back`,
    await page.evaluate(
      () => !document.body.dataset.rejse && !document.querySelector('#knapper').hidden,
    ),
  );
  await quiet(page, `${label} keyboard ride`);
  await context.close();
};

await onBothScreens(async (browser, label, options, shot) => {
  await keyboardSuite(browser, label, options, shot, data);
  await keyboardRideSuite(browser, label, options, shot);
});
finish();

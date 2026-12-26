import { rectOf } from '../../../support/geometry.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  onGalaxyScreens,
  isPhone,
  picture,
  openGalaxy,
  ready,
  hudBoxes,
  labelCheck,
  lastLineWords,
  ringReport,
} from '../../../support/galaxy/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const labelsClear = labelCheck(check);

const phoneStart = async (page, label, width) => {
  check(
    label + ' phone: legend collapsed on load',
    !(await page.locator('#forklaring').isVisible()),
  );
  check(
    label + ' phone: legend pill is the Forklaring button',
    (await page.locator('#forklaring-knap').textContent()) === 'Forklaring',
  );
  check(
    label + ' phone: search field collapsed to an icon',
    !(await page.locator('#sog-felt').isVisible()) && (await page.locator('#sog-knap').isVisible()),
  );
  const icon = await rectOf(page, '#sog-knap');
  check(
    label + ' phone: search icon is a touch target',
    icon.width >= 40 && icon.height >= 40,
    JSON.stringify(icon),
  );
  const pixels = await page.evaluate(() => {
    const canvas = document.querySelector('#laerred');
    return canvas.width / canvas.clientWidth;
  });
  check(label + ' phone: pixel ratio capped at 2', pixels <= 2.01 && pixels >= 1, pixels);
  check(
    label + ' phone: canvas blocks page gestures',
    (await page.evaluate(
      () => getComputedStyle(document.querySelector('#laerred')).touchAction,
    )) === 'none',
  );
  const header = await hudBoxes(page);
  check(
    label + ' phone: header fits the width',
    header
      .filter(box => box.sel.startsWith('#topbar'))
      .every(box => box.right <= width + 0.5 && box.left >= -0.5),
    JSON.stringify(header.filter(box => box.right > width)),
  );
  await labelsClear(page, label, 'overview');
  const rings390 = await ringReport(page);
  check(
    label + ' phone: every ring label survives in the overview',
    rings390.missing.length === 0,
    JSON.stringify(rings390),
  );
  const sunBefore = await page.evaluate(
    () => document.querySelector('.ring-navn.sol').style.opacity,
  );
  check(label + ' phone: the sun is labelled', Number(sunBefore) > 0.5, sunBefore);
};

const legendSheet = async (page, label, { width, height }) => {
  await page.click('#forklaring-knap');
  await page.waitForTimeout(500);
  const legend = await rectOf(page, '#forklaring');
  check(
    label + ' phone: legend sheet at most 45 percent of the height',
    legend.height <= height * 0.45 + 1,
    `${legend.height} of ${height}`,
  );
  check(
    label + ' phone: legend sheet sits at the bottom',
    legend.bottom <= height + 0.5 && legend.top > height * 0.4,
  );
  check(
    label + ' phone: legend button open state',
    (await page.locator('#forklaring-knap').getAttribute('aria-expanded')) === 'true',
  );
  await labelsClear(page, label, 'legend open');
  check(
    label + ' phone: legend lines do not end on a lone word',
    (await lastLineWords(page)).every(count => count >= 2),
    JSON.stringify(await lastLineWords(page)),
  );
  check(
    label + ' phone: legend explains the price tag',
    (await page.locator('#forklaring').textContent()).includes('Prisen står også ved navnet'),
  );
  await page.click('#forklaring-knap');
  check(
    label + ' phone: legend closes with its button',
    !(await page.locator('#forklaring').isVisible()),
  );
  await page.click('#forklaring-knap');
  await page.keyboard.press('Escape');
  check(
    label + ' phone: legend closes with Escape',
    !(await page.locator('#forklaring').isVisible()),
  );
  await page.click('#forklaring-knap');
  await page.mouse.click(width / 2, 150);
  await page.waitForTimeout(200);
  check(
    label + ' phone: legend closes on a tap outside',
    !(await page.locator('#forklaring').isVisible()),
  );
  await page.click('#forklaring-knap');
  const grab = await rectOf(page, '#forklaring .greb');
  await page.mouse.move(grab.left + grab.width / 2, grab.top + 10);
  await page.mouse.down();
  await page.mouse.move(grab.left + grab.width / 2, grab.top + 110, { steps: 6 });
  await page.mouse.up();
  check(
    label + ' phone: legend closes on a swipe down',
    !(await page.locator('#forklaring').isVisible()),
  );
};

const searchIcon = async (page, label, { width, height }) => {
  await page.click('#sog-knap');
  await page.waitForTimeout(300);
  check(label + ' phone: search expands on tap', await page.locator('#sog-felt').isVisible());
  check(
    label + ' phone: search state',
    (await page.locator('#sog-knap').getAttribute('aria-expanded')) === 'true',
  );
  await page.fill('#sog-felt', 'ha');
  await page.waitForSelector('#forslag button');
  await page.waitForTimeout(200);
  const list = await rectOf(page, '#forslag');
  const bar = await rectOf(page, '#topbar .sog');
  check(
    label + ' phone: results sit under the field',
    list.top >= bar.bottom - 1 && list.right <= width + 0.5 && list.left >= -0.5,
    JSON.stringify(list),
  );
  check(
    label + ' phone: results are a short list',
    (await page.locator('#forslag button').count()) <= 6 && list.height < height * 0.5,
  );
  await labelsClear(page, label, 'search open');
  await picture(page, 'iphone-search');
  await page.keyboard.press('Escape');
  check(
    label + ' phone: search collapses on Escape',
    !(await page.locator('#sog-felt').isVisible()),
  );
  await page.click('#sog-knap');
  await page.mouse.click(width / 2, height * 0.45);
  await page.waitForTimeout(250);
  check(
    label + ' phone: search collapses on a tap outside',
    !(await page.locator('#sog-felt').isVisible()),
  );
};

const phoneSuite = async (browser, label, options) => {
  const { context, page, errors } = await openGalaxy(browser, BASE, options);
  await ready(page, BASE);
  await page.waitForTimeout(3500);
  const { width } = options.viewport;
  await phoneStart(page, label, width);
  await legendSheet(page, label, options.viewport);
  await searchIcon(page, label, options.viewport);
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

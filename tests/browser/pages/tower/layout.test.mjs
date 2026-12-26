import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { data } from '../../../support/tower/data.mjs';
import {
  openTower,
  ready,
  jump,
  quietCheck,
  onBothScreens,
} from '../../../support/tower/visit.mjs';
import { loneWords, smallTargets } from '../../../support/tower/measure.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const WIDTHS = [
  [320, 640],
  [393, 852],
  [768, 1024],
  [1440, 900],
];

const targetsAreBigEnough = async (page, label, phone) => {
  await jump(page, 3);
  check(
    label + ' default state: 44 px targets',
    (await smallTargets(page)).length === 0,
    (await smallTargets(page)).join(' / '),
  );
  await page.evaluate(() => window.bolletaarn.page.openCard(window.bolletaarn.page.focusIndex));
  await page.waitForTimeout(500);
  check(
    label + ' card open: 44 px targets',
    (await smallTargets(page)).length === 0,
    (await smallTargets(page)).join(' / '),
  );
  await page.evaluate(() => window.bolletaarn.page.closeCard());
  await page.click('#forklaring-knap');
  await page.waitForTimeout(300);
  check(
    label + ' legend open: 44 px targets',
    (await smallTargets(page)).length === 0,
    (await smallTargets(page)).join(' / '),
  );
  await page.click('#forklaring-knap');
  if (phone) await page.click('#sog-knap');
  await page.fill('#sog-felt', 'ha');
  await page.waitForSelector('#forslag button');
  check(
    label + ' search open: 44 px targets',
    (await smallTargets(page)).length === 0,
    (await smallTargets(page)).join(' / '),
  );
  await page.keyboard.press('Escape');
};

const theMenuOpens = async (page, shot, label) => {
  await page.click('.sm-knap');
  await page.waitForTimeout(300);
  check(label + ' the menu opens over the page', (await page.locator('.sm-kort a').count()) >= 5);
  await shot(page, 'menu');
  await page.keyboard.press('Escape');
};

const loneOnNiches = async (page, niches) => {
  const lone = [];
  for (const niche of niches) {
    await page.evaluate(i => {
      window.bolletaarn.page.plate.show(window.bolletaarn.tower.niches[i]);
      window.bolletaarn.page.openCard(i);
    }, niche.index);
    lone.push(
      ...(await loneWords(page, '#k-navn, #k-by, #k-ost, #k-dato, #k-tidligere li, .links .knap')),
    );
    await page.evaluate(() => window.bolletaarn.page.closeCard());
    await page.evaluate(
      i => window.bolletaarn.page.plate.show(window.bolletaarn.tower.niches[i]),
      niche.index,
    );
    lone.push(...(await loneWords(page, '.plade-navn')));
  }
  return lone;
};

const everyWidth = async (page, shot, label, data) => {
  const { niches } = data;
  const size = page.viewportSize();
  for (const [width, height] of WIDTHS) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    const lone = [];
    lone.push(...(await loneOnNiches(page, niches)));
    await page.evaluate(() => (document.querySelector('#tur-linje').hidden = false));
    const tourLines = [];
    for (const stop of data.stops) {
      await page.evaluate(s => {
        document.querySelector('#tur-navn').textContent = s.label;
        document.querySelector('#tur-tekst').textContent = s.line;
      }, stop);
      tourLines.push(...(await loneWords(page, '#tur-navn, #tur-tekst')));
    }
    await page.evaluate(() => (document.querySelector('#tur-linje').hidden = true));
    await page.click('#forklaring-knap');
    await page.waitForTimeout(250);
    lone.push(...(await loneWords(page, '#forklaring h2, #forklaring strong, #forklaring p')));
    await page.click('#forklaring-knap');
    await page.evaluate(() => window.bolletaarn.page.closeCard());
    await page.evaluate(() => window.bolletaarn.page.plate.show(null));
    check(
      `${label} no word alone on a line at ${width}`,
      lone.length === 0 && tourLines.length === 0,
      [...lone, ...tourLines].slice(0, 6).join(' / '),
    );
    check(
      `${label} the page has no sideways overflow at ${width}`,
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    );
    await shot(page, `bredde-${width}`);
  }
  await page.setViewportSize(size);

  await page.setViewportSize(size);
};

const theLock = async (page, label) => {
  await page.evaluate(() => window.bolletaarn.page.lock(true));
  await page.waitForTimeout(300);
  check(
    label + ' lock hides the page controls',
    !(await page.locator('#knapper').isVisible()) && !(await page.locator('#sog').isVisible()),
  );
  await page.evaluate(() => window.bolletaarn.page.lock(false));
  await page.waitForTimeout(300);
  check(label + ' unlock brings them back', await page.locator('#knapper').isVisible());
};

const layoutSuite = async (browser, label, options, shot, data) => {
  const { context, page } = await openTower(browser, BASE, { device: options });
  await ready(page, BASE);
  await targetsAreBigEnough(page, label, options.isMobile || false);
  await theMenuOpens(page, shot, label);
  await everyWidth(page, shot, label, data);
  await theLock(page, label);
  await quiet(page, label + ' details');
  await context.close();
};

const themeSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const { context, page } = await openTower(browser, BASE, { device: options });
  await ready(page, BASE);
  check(
    label + ' light is day',
    await page.evaluate(
      () =>
        !document.documentElement.classList.contains('dark') &&
        window.bolletaarn.scene.night === false,
    ),
  );
  const dayCard = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--card-bg').trim(),
  );
  const other = await context.newPage();
  await other.goto(`${BASE}/taarnet/`);
  await other.evaluate(() => localStorage.setItem('bmo-mode', 'dark'));
  await page
    .waitForFunction(() => document.documentElement.classList.contains('dark'), null, {
      timeout: 5000,
    })
    .catch(() => {});
  await page.waitForTimeout(500);
  check(
    label + ' the page follows a change made in another tab',
    await page.evaluate(() => document.documentElement.classList.contains('dark')),
  );
  check(
    label + ' dark is night on the stage',
    await page.evaluate(() => window.bolletaarn.scene.night === true),
  );
  check(
    label + ' the menu button goes to its night look',
    await page.evaluate(() => document.querySelector('.sm').classList.contains('sm-nat')),
  );
  await jump(page, niches[Math.floor(niches.length / 2)].index);
  await shot(page, 'nat-plade');
  await page.evaluate(() => window.bolletaarn.page.openCard(window.bolletaarn.page.focusIndex));
  await page.waitForTimeout(700);
  const nightCard = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--card-bg').trim(),
  );
  check(
    label + ' the card changes colour at night',
    nightCard !== dayCard &&
      (await page.evaluate(
        () => getComputedStyle(document.querySelector('#sted')).backgroundColor,
      )) !== 'rgb(255, 249, 238)',
  );
  await shot(page, 'nat-kort');
  await page.click('#forklaring-knap');
  await page.waitForTimeout(300);
  await shot(page, 'nat-forklaring');
  await other.evaluate(() => localStorage.setItem('bmo-mode', 'light'));
  await page
    .waitForFunction(() => !document.documentElement.classList.contains('dark'), null, {
      timeout: 5000,
    })
    .catch(() => {});
  await page.waitForTimeout(400);
  check(
    label + ' and back to day',
    await page.evaluate(
      () =>
        window.bolletaarn.scene.night === false &&
        !document.querySelector('.sm').classList.contains('sm-nat'),
    ),
  );
  await other.close();
  await quiet(page, label + ' theme');
  await context.close();
};

await onBothScreens(async (browser, label, options, shot) => {
  await layoutSuite(browser, label, options, shot, data);
  await themeSuite(browser, label, options, shot, data);
});
finish();

import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, devices, webkit } from '../../support/browsers.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();
const DESK = { viewport: { width: 1440, height: 900 } };

const { check, finish } = createSuite();

const inTown = async (browser, device) => {
  const visit = await openVisitor(browser, BASE, { device });
  await visit.page.goto(`${BASE}/`);
  await visit.page.waitForSelector('.gade .uk');
  await sleep(1600);
  return visit;
};

const tooltip = async browser => {
  const { context, page } = await inTown(browser, DESK);
  const mode = page.locator('.mini .mode').first();
  const read = () =>
    page.evaluate(() => {
      const button = document.querySelector('.mini .mode');
      const tip = getComputedStyle(button, '::after');
      const line = document.querySelector('footer .motto');
      const [box, place] = [button, line].map(node => node.getBoundingClientRect());
      const foot = box.bottom - button.clientTop - parseFloat(tip.bottom);
      const top = ['height', 'paddingTop', 'paddingBottom'].reduce(
        (edge, name) => edge - parseFloat(tip[name]),
        foot,
      );
      return {
        text: tip.content,
        shown: [Number(tip.opacity), Number(getComputedStyle(line).opacity)],
        gap: box.top - foot,
        off: (top + foot - place.top - place.bottom) / 2,
      };
    });
  const before = await read();
  await mode.hover();
  await sleep(900);
  const during = await read();
  await page.mouse.move(700, 300);
  await sleep(900);
  const after = await read();
  await mode.click();
  await sleep(2600);
  const night = await read();
  check(
    `desk: the mode tooltip names the mode it switches to`,
    /Mørk/.test(before.text) && /Lys/.test(night.text),
    `${before.text} ${night.text}`,
  );
  check(
    `desk: the tooltip takes the motto's place, close to its button`,
    during.shown.join() === '1,0' && Math.abs(during.off) <= 2 && during.gap > 0 && during.gap < 12,
    JSON.stringify(during),
  );
  check(
    `desk: the motto comes back when the mouse has gone`,
    [before, after].every(({ shown }) => shown.join() === '0,1'),
    JSON.stringify([before.shown, after.shown]),
  );
  await context.close();
};

const touchTargets = async browser => {
  const { context, page } = await inTown(browser, devices['iPhone 13']);
  const hit = await page.evaluate(() =>
    [...document.querySelectorAll('.mini .mode')].map(mode => {
      const s = getComputedStyle(mode, '::before');
      return [parseFloat(s.width), parseFloat(s.height)];
    }),
  );
  check(
    `iphone: mini menu buttons reach a 44 px tap area`,
    hit.every(([w, h]) => w >= 44 && h >= 44),
    JSON.stringify(hit),
  );
  await context.close();
};

const REPOSITORY = 'https://github.com/ML-KYBER/ostmedbolle';

const codeLink = async browser => {
  const { context, page } = await inTown(browser, DESK);
  await context.route('https://github.com/**', route => route.fulfill({ body: 'GitHub' }));
  const code = page.locator('.mini .kode');
  const colors = () =>
    page.evaluate(() =>
      ['.kode', '.brev'].map(name => {
        const button = document.querySelector(`.mini ${name}`);
        const { fill, stroke } = getComputedStyle(button.querySelector('svg'));
        return [getComputedStyle(button).backgroundColor, fill, stroke].join(' ');
      }),
    );
  const day = await colors();
  await page.locator('.mini .mode').first().click();
  await page.waitForSelector('html.dark');
  const night = await colors();
  check(
    `desk: GitHub's cat has the colours of the envelope beside it, by day and by night`,
    day[0] === day[1] && night[0] === night[1] && day[0] !== night[0],
    JSON.stringify([day, night]),
  );
  const [opened] = await Promise.all([context.waitForEvent('page'), code.click()]);
  await opened.waitForURL(REPOSITORY);
  check(
    `desk: the GitHub button opens the repository beside the town`,
    opened.url() === REPOSITORY && page.url() === `${BASE}/`,
    `${opened.url()} ${page.url()}`,
  );
  await context.close();
};

const [chrome, safari] = await Promise.all([chromium.launch(), webkit.launch()]);
await Promise.all([tooltip(chrome), touchTargets(safari), codeLink(safari)]);
await Promise.all([chrome.close(), safari.close()]);
finish();

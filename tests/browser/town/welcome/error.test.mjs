import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openVisitor } from '../../../support/visitor.mjs';

const BASE = await siteAddress();

const { check, finish } = createSuite();

const state = page =>
  page.evaluate(() => {
    const first = document.querySelector('.gade .uk');
    const box = first.getBoundingClientRect();
    const x = Math.min(Math.max(box.left + box.width / 2, 4), innerWidth - 4);
    const y = Math.min(Math.max(box.top + box.height / 2, 4), innerHeight - 4);
    const top = document.elementFromPoint(x, y);
    return {
      welcome: document.documentElement.classList.contains('velkomst'),
      ready: document.documentElement.classList.contains('by-klar'),
      stops: document.querySelectorAll('.gade .uk').length,
      reachable: Boolean(top && top.closest('.uk')),
      top: top ? top.className.toString().slice(0, 40) || top.tagName : '',
    };
  });

const cases = [
  ['chromium', chromium, { viewport: { width: 1440, height: 900 } }],
  ['webkit', webkit, { ...devices['iPhone 13'] }],
];
for (const [name, engine, options] of cases) {
  const browser = await engine.launch();

  const broken = await openVisitor(browser, BASE, { device: options, first: true });
  await broken.context.route(/assets\/js\/main\.js/, route => route.abort());
  const lost = broken.page;
  await lost.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  const early = await state(lost);
  check(
    `${name}: without the script the first frame is the welcome`,
    early.welcome && !early.ready && !early.reachable,
    JSON.stringify(early),
  );
  await sleep(9600);
  const late = await state(lost);
  check(
    `${name}: without the script the welcome gives way to the town`,
    !late.welcome && late.reachable && late.stops >= 12,
    JSON.stringify(late),
  );
  await broken.close();

  const working = await openVisitor(browser, BASE, { device: options, first: true });
  const { page } = working;
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.classList.contains('by-klar'));
  await sleep(9600);
  const still = await state(page);
  check(
    `${name}: with the script the welcome waits for the visitor`,
    still.welcome && still.ready,
    JSON.stringify(still),
  );
  await working.close();

  await browser.close();
}
finish();

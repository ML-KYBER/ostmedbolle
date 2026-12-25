import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/$/, '');
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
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

(async () => {
  const cases = [
    ['chromium', chromium, { viewport: { width: 1440, height: 900 } }],
    ['webkit', webkit, { ...devices['iPhone 13'] }],
  ];
  for (const [name, engine, options] of cases) {
    const browser = await engine.launch();

    const broken = await browser.newContext(options);
    await broken.route(/assets\/js\/main\.js/, route => route.abort());
    const lost = await broken.newPage();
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

    const working = await browser.newContext(options);
    const page = await working.newPage();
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
  console.log(`velkomst_fejl: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

import { chromium, webkit } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openVisitor } from '../../../support/visitor.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();

const colours = page =>
  page.evaluate(() => ({
    body: getComputedStyle(document.body).backgroundImage,
    story: getComputedStyle(document.querySelector('#story')).backgroundColor,
  }));

const opened = async (browser, { started }) => {
  const visitor = await openVisitor(browser, BASE, {
    device: { viewport: { width: 1440, height: 900 } },
  });
  if (!started)
    await visitor.context.route(/\/regnskab\/wrapped\.js/, route =>
      route.fulfill({ contentType: 'text/javascript', body: '' }),
    );
  await visitor.page.goto(`${BASE}/regnskab/`);
  if (started) {
    await visitor.page.waitForSelector('.slide.aktiv');
    await visitor.page.waitForTimeout(1200);
  }
  const seen = await colours(visitor.page);
  const slides = await visitor.page.locator('.slide.aktiv').count();
  await visitor.close();
  return { ...seen, slides };
};

for (const [engine, browserType] of [
  ['chromium', chromium],
  ['webkit', webkit],
]) {
  const browser = await browserType.launch();
  const before = await opened(browser, { started: false });
  const after = await opened(browser, { started: true });
  check(`${engine} the held page has not started`, before.slides === 0 && after.slides === 1);
  for (const part of ['body', 'story'])
    check(
      `${engine} ${part} opens in the first slide's colour`,
      before[part] === after[part],
      `${before[part]} | ${after[part]}`,
    );
  await browser.close();
}
finish();

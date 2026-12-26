import { chromium, webkit, devices } from '../../support/browsers.mjs';
import {
  canvasOf,
  check,
  dataOf,
  eventually,
  expectedCaption,
  isBlue,
  openCard,
  openContext,
  pickPhoto,
  pixel,
  step,
} from './common.mjs';
import { heightsCheck } from './the-card-fits.mjs';
import {
  networkClean,
  noExtraRequests,
  objectUrlsClean,
  outputs,
  shareAndCopy,
} from './making-and-sharing-the-card.mjs';

export async function touchSuite(engine, server, visit, red) {
  const browser = await (engine === 'chromium' ? chromium : webkit).launch();
  try {
    const options =
      engine === 'webkit'
        ? { ...devices['iPhone 13'], acceptDownloads: true }
        : {
            viewport: { width: 390, height: 844 },
            hasTouch: true,
            isMobile: true,
            acceptDownloads: true,
          };
    const { context, page, log } = await openContext(browser, server, options);
    if (engine === 'chromium')
      await context.grantPermissions(['clipboard-write'], { origin: server.base });
    const label = `${engine} phone`;
    await step(`${label}: touch drag`, async () => {
      await openCard(page, server, `#instagram/${visit.id}`);
      await heightsCheck(label, page);
      await pickPhoto(page, red);
      const before = await dataOf(page);
      check(
        `${label}: touch-action is none on the canvas`,
        before.touchAction === 'none',
        before.touchAction,
      );
      const mark = log.requests.length;
      const box = await canvasOf(page).boundingBox();
      const y = box.y + box.height / 3;
      const from = box.x + box.width * 0.75;
      const to = box.x + box.width * 0.25;
      const scrolled = await page.evaluate(() => window.scrollY);
      if (engine === 'chromium') {
        const cdp = await context.newCDPSession(page);
        const send = (type, x) =>
          cdp.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
          });
        await send('touchStart', from);
        for (let step = 1; step <= 6; step += 1)
          await send('touchMove', from + ((to - from) * step) / 6);
        await send('touchEnd', to);
      } else {
        await page.evaluate(
          ([x0, x1, py]) => {
            const canvas = document.querySelector('canvas');
            const fire = (type, x) =>
              canvas.dispatchEvent(
                new PointerEvent(type, {
                  pointerId: 41,
                  pointerType: 'touch',
                  isPrimary: true,
                  bubbles: true,
                  cancelable: true,
                  clientX: x,
                  clientY: py,
                  button: 0,
                  buttons: type === 'pointerup' ? 0 : 1,
                }),
              );
            fire('pointerdown', x0);
            for (let step = 1; step <= 6; step += 1)
              fire('pointermove', x0 + ((x1 - x0) * step) / 6);
            fire('pointerup', x1);
          },
          [from, to, y],
        );
      }
      const moved = await eventually(async () => {
        const now = await dataOf(page);
        return now.x < -0.3 ? now : null;
      });
      check(
        `${label}: a touch drag moves the photo`,
        moved !== null && moved !== undefined,
        JSON.stringify(await dataOf(page)),
      );
      check(
        `${label}: the page does not scroll under the finger`,
        (await page.evaluate(() => window.scrollY)) === scrolled,
      );
      check(
        `${label}: dragging left shows more of the blue half`,
        isBlue(await pixel(page, 600, 600)),
        JSON.stringify(await pixel(page, 600, 600)),
      );
      await noExtraRequests(label, log, mark);
    });
    await step(`${label}: outputs and caption`, async () => {
      await outputs(label, page);
      await shareAndCopy(label, page, expectedCaption(visit.place, visit), null);
    });
    await networkClean(label, server, log);
    const violations = await page.evaluate(() => window.violations);
    check(`${label}: no content policy violation`, violations.length === 0, violations.join(' | '));
    check(`${label}: no console errors`, log.problems.length === 0, log.problems.join(' | '));
    await objectUrlsClean(label, page);
    await context.close();
  } finally {
    await browser.close();
  }
}

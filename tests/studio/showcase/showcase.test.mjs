import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { startSignedIn } from '../../support/studio/server.mjs';
import { checkPair, checkWords } from './both-windows-and-the-words.mjs';
import { checkFlow } from './walking-through-the-scenes.mjs';
import { checkCalm } from './calm-and-trouble.mjs';
import { checkProtection } from './nothing-leaks.mjs';
import { checkEdges } from './edges-of-a-phone.mjs';
import { check, finish } from './common.mjs';

async function run() {
  const server = await startSignedIn();
  const base = `${server.base}/`;
  try {
    const desk = await chromium.launch();
    for (const [width, height] of [
      [1280, 800],
      [1920, 1080],
    ]) {
      await checkPair(desk, base, `chromium ${width}`, { viewport: { width, height } });
    }
    for (const scheme of ['light', 'dark']) {
      await checkFlow(
        desk,
        base,
        `chromium 1440 ${scheme}`,
        { viewport: { width: 1440, height: 900 }, colorScheme: scheme },
        { phone: false },
      );
    }
    await checkCalm(desk, base, 'chromium calm', { viewport: { width: 1440, height: 900 } });
    await checkWords(desk, base, 'chromium');
    await checkProtection(desk, base, 'chromium 800', {
      viewport: { width: 800, height: 800 },
    });
    await desk.close();

    const phone = await webkit.launch();
    const iphone = devices['iPhone 14'];
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [768, 1024],
    ]) {
      await checkPair(phone, base, `webkit ${width}`, {
        ...iphone,
        viewport: { width, height },
      });
    }
    for (const scheme of ['light', 'dark']) {
      await checkFlow(
        phone,
        base,
        `webkit iphone ${scheme}`,
        { ...iphone, viewport: { width: 390, height: 844 }, colorScheme: scheme },
        { phone: true },
      );
    }
    await checkCalm(phone, base, 'webkit calm', {
      ...iphone,
      viewport: { width: 390, height: 844 },
    });
    await checkEdges(phone, base, iphone, server.token);
    await checkWords(phone, base, 'webkit');
    await checkProtection(phone, base, 'webkit iphone', iphone);
    await phone.close();
  } finally {
    server.stop();
  }
  finish();
}

run().catch(error => {
  check('the suite runs to the end', false, error.stack);
  finish();
});

import { trouble } from './calm-and-trouble.mjs';
import { SCENES, check, openByClick, openPage } from './common.mjs';

export async function checkEdges(phone, base, iphone, token) {
  for (const [what, blocked, opens] of [
    ['showcase.js', ['/assets/js/showcase/showcase.js'], false],
    ['showcase.css', ['/assets/css/showcase.css'], false],
    ['card pictures', ['/assets/art/bmo-logo.webp', '/assets/art/bun-1.svg'], true],
  ])
    await trouble(
      phone,
      base,
      `webkit failed ${what}`,
      { ...iphone, viewport: { width: 390, height: 844 } },
      blocked,
      opens,
    );

  {
    const { context, page, issues } = await openPage(phone, base, {
      ...iphone,
      viewport: { width: 390, height: 844 },
    });
    await page.dblclick('#fremvis-knap');
    await page.waitForSelector('#fremvis[open] .fremvis-scene.aktiv', { timeout: 6000 });
    await page.waitForTimeout(600);
    check(
      'webkit double click: opens once',
      (await page.locator('#fremvis .fremvis-scene').count()) === SCENES &&
        (await page.locator('dialog:modal').count()) === 1,
    );
    const said = await page.evaluate(async () => {
      const status = document.querySelector('.fremvis-status');
      const texts = [];
      const watch = new MutationObserver(() => texts.push(status.textContent));
      watch.observe(status, { childList: true, characterData: true, subtree: true });
      document.querySelectorAll('.fremvis-prikker button')[12].click();
      await new Promise(resolve => setTimeout(resolve, 1600));
      watch.disconnect();
      return texts;
    });
    check(
      'webkit phone: a jump to the last scene is said once',
      said.length === 1 && said[0] === 'Hjemmeskærm og nat, 13 af 13',
      JSON.stringify(said),
    );
    check('webkit double click: no errors', issues.length === 0, issues.join(' | '));
    await context.close();
  }

  for (const early of [false, true]) {
    const name = `webkit sign-in with the showcase ${early ? 'still loading' : 'open'}`;
    const context = await phone.newContext({ ...iphone, viewport: { width: 390, height: 844 } });
    await context.addCookies([{ name: 'studio', value: token, url: base }]);
    let release;
    const held = new Promise(resolve => {
      release = resolve;
    });
    let deliver;
    const slow = new Promise(resolve => {
      deliver = resolve;
    });
    if (early) {
      await context.route('**/assets/js/showcase/showcase-screens.js', async route => {
        await slow;
        await route.continue();
      });
    }
    await context.route(
      url => new URL(url).pathname === '/api.php' && new URL(url).searchParams.get('h') === 'mig',
      async route => {
        await held;
        await route.continue();
      },
    );
    const page = await context.newPage();
    const thrown = [];
    page.on('pageerror', error => thrown.push(error.message));
    await page.goto(base);
    await page.waitForSelector('#fremvis-knap', { state: 'visible', timeout: 8000 });
    await page.click('#fremvis-knap');
    if (!early)
      await page.waitForSelector('#fremvis[open] .fremvis-scene.aktiv', { timeout: 6000 });
    release();
    await page.waitForSelector('body[data-vis="app"]', { timeout: 8000 });
    deliver();
    await page.waitForTimeout(early ? 1500 : 600);
    const after = await page.evaluate(() => ({
      showcase: document.getElementById('fremvis').open,
      modal: document.querySelectorAll('dialog:modal').length,
      inert: !!document.querySelector('#app [inert], #app[inert]'),
    }));
    check(`${name}: no dialog left`, !after.showcase && after.modal === 0, JSON.stringify(after));
    await page.click('.faner a[href="#steder"]');
    const moved = await page
      .waitForSelector('[data-skaerm="steder"]', { timeout: 6000 })
      .then(() => true)
      .catch(() => false);
    check(`${name}: the app is usable`, moved && !after.inert);
    check(`${name}: no uncaught error`, thrown.length === 0, thrown);
    await context.close();
  }

  for (const [width, height] of [
    [932, 430],
    [844, 390],
  ]) {
    const { context, page, issues } = await openPage(phone, base, {
      ...iphone,
      viewport: { width, height },
    });
    await openByClick(page);
    const out = await page.evaluate(() => {
      const parts = [
        ...document.querySelectorAll(
          '#fremvis .fremvis-pil, #fremvis .fremvis-luk, #fremvis-titel, #fremvis .fremvis-prikker button',
        ),
      ];
      return parts
        .filter(part => {
          const box = part.getBoundingClientRect();
          return (
            !part.checkVisibility() ||
            box.width < 1 ||
            box.left < 0 ||
            box.top < 0 ||
            box.right > innerWidth ||
            box.bottom > innerHeight
          );
        })
        .map(part => part.className || part.id);
    });
    check(
      `webkit landscape ${width}x${height}: arrows, title, dots and close inside the window`,
      out.length === 0,
      out.join(','),
    );
    const stage = await page.evaluate(() => {
      const box = document.querySelector('.fremvis-scene.aktiv .fv-ramme').getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight;
    });
    check(`webkit landscape ${width}x${height}: the screen fits in height`, stage);
    check(
      `webkit landscape ${width}x${height}: no errors`,
      issues.length === 0,
      issues.join(' | '),
    );
    await context.close();
  }
}

import { SCENES, check, openByClick, openPage } from './common.mjs';

export async function checkCalm(browser, base, label, options) {
  const { context, page, issues } = await openPage(browser, base, {
    ...options,
    reducedMotion: 'reduce',
  });
  try {
    await openByClick(page);
    const all = await page.evaluate(() =>
      [...document.querySelectorAll('.fremvis-scene')].every(scene =>
        scene.classList.contains('spil'),
      ),
    );
    check(`${label}: every scene stands finished`, all);
    await page.locator('.fremvis-prikker button').nth(10).click();
    await page.waitForTimeout(200);
    const running = await page.evaluate(() => {
      const dialog = document.getElementById('fremvis');
      return document
        .getAnimations()
        .filter(
          animation =>
            dialog.contains(animation.effect?.target) && animation.playState === 'running',
        )
        .map(
          animation =>
            `${animation.animationName || animation.transitionProperty} on ${animation.effect.target.className}`,
        )
        .join(', ');
    });
    check(`${label}: no running animation`, running === '', running);
    const counter = await page.locator('.fv-fortryd .ned').textContent();
    await page.waitForTimeout(1200);
    check(
      `${label}: the undo counter stands still`,
      (await page.locator('.fv-fortryd .ned').textContent()) === counter,
    );
    const hidden = await page.evaluate(
      () =>
        [...document.querySelectorAll('.fremvis-scene.aktiv .fv-ramme *')].filter(
          node =>
            getComputedStyle(node).opacity === '0' && !node.closest('.fv-konfetti, .fv-faceid'),
        ).length,
    );
    check(`${label}: nothing waits hidden`, hidden === 0, hidden);
    check(`${label}: no errors`, issues.length === 0, issues.join(' | '));
  } finally {
    await context.close();
  }
}

export async function trouble(browser, base, label, options, blocked, opens) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const thrown = [];
  page.on('pageerror', error => thrown.push(error.message));
  await context.route(
    url => blocked.includes(new URL(url).pathname),
    route => route.abort(),
  );
  await page.goto(base);
  await page.waitForSelector('body[data-klar]');
  await page.click('#fremvis-knap');
  await page.waitForFunction(
    () =>
      document.getElementById('fremvis').open ||
      document.getElementById('ind-besked').textContent !== '',
    null,
    { timeout: 6000 },
  );
  await page.waitForTimeout(300);
  const state = await page.evaluate(() => ({
    open: document.getElementById('fremvis').open,
    busy: document.getElementById('fremvis-knap').hasAttribute('aria-busy'),
    note: document.getElementById('ind-besked').textContent,
    scenes: document.querySelectorAll('#fremvis .fremvis-scene').length,
  }));
  if (opens) {
    check(`${label}: opens without them`, state.open && state.scenes === SCENES, state);
    check(`${label}: no message`, state.note === '', state.note);
  } else {
    check(`${label}: stays shut`, !state.open, state);
    check(
      `${label}: says so in one line`,
      state.note === 'Fremvisningen kunne ikke hentes. Genindlæs siden og prøv igen.',
      state.note,
    );
  }
  check(`${label}: the button is free again`, !state.busy);
  check(`${label}: no uncaught error`, thrown.length === 0, thrown.join(' | '));
  if (!opens) {
    await context.unrouteAll();
    await page.click('#fremvis-knap');
    const again = await page
      .waitForSelector('#fremvis[open] .fremvis-scene.aktiv', { timeout: 6000 })
      .then(() => true)
      .catch(() => false);
    if (blocked[0].endsWith('.css'))
      check(
        `${label}: the next tap loads it`,
        again &&
          (await page.evaluate(
            () => getComputedStyle(document.getElementById('fremvis')).display === 'grid',
          )),
      );
  }
  await context.close();
}

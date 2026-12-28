import { chromium } from '../../../support/browsers.mjs';
import { TEXTS } from '../../../support/year-report/texts.mjs';
import { SIZES, active, openReport, walk } from '../../../support/year-report/visit.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();

const browser = await chromium.launch();
const run = await openReport(browser, BASE, SIZES[0][2]);
const p = run.page;
const spoken = () => p.locator('[role="status"]#oplaest').innerText();
check('start slide', (await active(p)) === 0);
check('nothing is read aloud before the start', (await spoken()) === '');
await p.keyboard.press('Space');
await p.waitForTimeout(400);
check('space starts', (await active(p)) === 1);
const first = await spoken();
check('the slide is read aloud', first.startsWith('Det hele startede'), first);
for (let k = 2; k < 14; k++) {
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(120);
}
check('forward to 14', (await active(p)) === 13);
const last = await spoken();
check('and so is each one after it', /Bolleregnskabet/.test(last) && !/startede/.test(last), last);
await p.keyboard.press('ArrowLeft');
await p.waitForTimeout(150);
check('back one', (await active(p)) === 12);
await p.click('#hoejre');
await p.click('#venstre');
await p.waitForTimeout(150);
check('arrows', (await active(p)) === 12);
await p.keyboard.press('ArrowRight');
await p.click('.slide.aktiv >> text=Se igen');
await p.waitForTimeout(200);
check('se igen', (await active(p)) === 1);
await p.click('#pause');
const paused = await p.evaluate(() =>
  document
    .querySelector('.bars .koer i')
    .getAnimations()
    .every(a => a.playState === 'paused'),
);
check('pause holds the bar', paused && (await p.getAttribute('#pause', 'aria-pressed')) === 'true');
await p.keyboard.press('Space');
const running = await p.evaluate(() =>
  document
    .querySelector('.bars .koer i')
    .getAnimations()
    .some(a => a.playState === 'running'),
);
check('resume', running && (await p.getAttribute('#pause', 'aria-pressed')) === 'false');
for (let k = 0; k < 3; k++) {
  await p.click('#lyd');
  await p.waitForTimeout(250);
}
await p.waitForTimeout(1800);
check('sound toggles, fades', (await p.getAttribute('#lyd', 'aria-pressed')) === 'false');
const vol = await p.evaluate(() => document.getElementById('musik').volume);
check('volume in range', vol >= 0 && vol <= 1, String(vol));
check('run errors', !run.troubles.length, run.troubles.join(' | '));
check('run policy', !(await run.violations()).length);
await run.context.close();
await browser.close();

for (const [size, browserType, options] of [SIZES[0], SIZES[3]]) {
  const b = await browserType.launch();
  const { context, page, troubles } = await openReport(b, BASE, options, { reduced: true });
  await walk(check, page, `${size} reduced`, (i, r) => {
    check(
      `${size} reduced ${i} all texts shown`,
      !r.hidden.length && JSON.stringify(r.texts) === JSON.stringify(TEXTS[i]),
      r.hidden.join(' | '),
    );
  });
  check(`${size} reduced errors`, !troubles.length, troubles.join(' | '));
  await context.close();
  await b.close();
}
finish();

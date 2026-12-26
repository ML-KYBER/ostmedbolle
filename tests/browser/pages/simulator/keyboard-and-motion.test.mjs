import { comesTrue } from '../../../support/comes-true.mjs';
import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  STEP_IDS,
  CHIP_FIELDS,
  PLAN,
  SCORE_LIKE,
  ready,
  phase,
  dialogueButton,
  answer,
  setSlider,
  doStep,
  bakeAll,
} from '../../../support/bakery/steps.mjs';
import { quietCheck, openBakery } from '../../../support/bakery/visit.mjs';
import { tileValues } from '../../../support/bakery/verdict.mjs';
import { encodeSeed } from '../../../../site/bag/bake/seed.js';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const motionSuite = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, {
    device: { ...contextOptions, reducedMotion: 'reduce' },
  });
  await ready(page, BASE);
  await answer(page, 'start');
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    await page.click('#naeste');
  }
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  await page.waitForSelector(dialogueButton('videre'), { timeout: 6000 });
  const values = await tileValues(page);
  check(
    `${label}: reduced motion shows all points`,
    Object.values(values).every(v => SCORE_LIKE.test(v)),
    JSON.stringify(values),
  );
  const moving = await page.evaluate(() => document.querySelector('.bageri').dataset.loop);
  check(`${label}: reduced motion stage rests`, moving === 'idle', moving);
  await quiet(page, label);
  await context.close();
};

const keyboardSuite = async (browser, label, contextOptions) => {
  const TAB = /webkit/.test(label) ? 'Alt+Tab' : 'Tab';
  const { context, page } = await openBakery(browser, BASE, { device: contextOptions });
  await ready(page, BASE);
  await page.waitForSelector(dialogueButton('start'));
  await page.keyboard.press(TAB);
  const onStart = await page.evaluate(() => document.activeElement.dataset.valg);
  check(`${label}: Tab reaches Start`, onStart === 'start', String(onStart));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'dej');
  let ring = true;
  for (const id of STEP_IDS) {
    await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
    check(
      `${label}: ${id} title holds focus`,
      await page.evaluate(() => document.activeElement.id === 'trin-titel'),
    );
    if (CHIP_FIELDS[id]) {
      await page.keyboard.press(TAB);
      const info = await page.evaluate(() => ({
        chip: document.activeElement.classList.contains('chip'),
        outline: getComputedStyle(document.activeElement).outlineStyle,
      }));
      check(`${label}: ${id} first chip by Tab`, info.chip, JSON.stringify(info));
      if (info.outline === 'none') ring = false;
      await page.keyboard.press('Enter');
    } else {
      await page.keyboard.press(TAB);
      const input = await page.evaluate(() => document.activeElement.type);
      check(`${label}: ${id} slider by Tab`, input === 'range', input);
      await page.keyboard.press('ArrowRight');
    }
    let guard = 0;
    while (!(await page.evaluate(() => document.activeElement.id === 'naeste')) && guard++ < 12)
      await page.keyboard.press(TAB);
    check(`${label}: ${id} Næste by Tab`, guard < 12);
    await page.keyboard.press('Enter');
  }
  check(`${label}: focus ring on keyboard use`, ring);
  await page.waitForSelector(dialogueButton('videre'), { timeout: 20000 });
  await page.keyboard.press(TAB);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  const values = await tileValues(page);
  check(
    `${label}: keyboard bake reaches the verdict`,
    Object.values(values).every(v => SCORE_LIKE.test(v)),
    JSON.stringify(values),
  );
  await context.close();

  const mouse = await openBakery(browser, BASE, { device: contextOptions });
  await ready(mouse.page, BASE);
  await answer(mouse.page, 'start');
  await mouse.page.click('.chip[data-value="1"]');
  const quietRing = await mouse.page.evaluate(() =>
    document.activeElement.matches(':focus-visible'),
  );
  check(`${label}: no focus ring after a tap`, !quietRing);
  await mouse.context.close();
};

const routesSuite = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, { device: contextOptions });
  await ready(page, BASE);
  const TAB = /webkit/.test(label) ? 'Alt+Tab' : 'Tab';
  check(
    `${label}: scene is hidden from screen readers`,
    (await page.locator('#scene').getAttribute('aria-hidden')) === 'true',
  );
  check(
    `${label}: bun description is text`,
    /^Bageriet|^Bollen:/.test(await page.locator('#bolle-tekst').textContent()),
  );
  await page.waitForSelector(dialogueButton('start'));
  await page.keyboard.press('Escape');
  check(
    `${label}: Esc closes the typed box`,
    await comesTrue(page.waitForSelector('.dialogue', { state: 'detached' })),
  );
  await page.waitForSelector('#start:not([hidden])');
  await page.keyboard.press(TAB);
  await page.keyboard.press(TAB);
  const order = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press(TAB);
    order.push(
      await page.evaluate(
        () =>
          document.activeElement.id ||
          document.activeElement.className.split(' ')[0] ||
          document.activeElement.tagName,
      ),
    );
  }
  check(`${label}: keyboard order reaches the sound button`, order.includes('lyd'), order.join());
  await page.focus('#lyd');
  await page.keyboard.press(TAB);
  await page.keyboard.press('Shift+' + TAB);
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  check(`${label}: sound button has a visible focus`, ring !== 'none', ring);
  await page.focus('#lyd');
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => document.querySelector('#lyd').getAttribute('aria-pressed') === 'true',
    null,
    { timeout: 8000 },
  );
  await page.keyboard.press('Space');
  check(
    `${label}: sound button by Enter and Space`,
    await comesTrue(
      page.waitForFunction(
        () => document.querySelector('#lyd').getAttribute('aria-pressed') === 'false',
        null,
        { timeout: 8000 },
      ),
    ),
  );
  await page.click('#start');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'dej');
  const liveCount = await page.evaluate(() =>
    [...document.querySelectorAll('[role=status],[aria-live],output')]
      .filter(n => n.getAttribute('aria-hidden') !== 'true' && !n.hidden)
      .map(n => n.id || n.tagName),
  );
  check(
    `${label}: live regions are the step, the baker and the message`,
    [...liveCount].sort().join() === 'besked,skorpe-sr,trin-taeller',
    liveCount.join(),
  );
  await page.click('.chip[data-value="1"]');
  await page.click('#naeste');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'haevning');
  const slider = await page.evaluate(() => ({
    text: document.querySelector('input[data-field="proof"]').getAttribute('aria-valuetext'),
    output: document.querySelector('output').getAttribute('aria-hidden'),
  }));
  check(
    `${label}: slider says its value once`,
    slider.text === '3 timer' && slider.output === 'true',
    JSON.stringify(slider),
  );
  await setSlider(page, 'proof', 5);
  check(
    `${label}: slider value follows`,
    (await page.locator('input[data-field="proof"]').getAttribute('aria-valuetext')) === '5 timer',
  );
  const nameOnce = await page.locator('#trin-taeller').textContent();
  check(`${label}: step name and number`, nameOnce === 'Hævning, trin 2 af 7', nameOnce);
  await quiet(page, label);
  await context.close();

  const shown = await openBakery(browser, BASE, { device: contextOptions });
  await ready(shown.page, BASE, `#${encodeSeed(PLAN)}`);
  await shown.page.waitForFunction(() => !document.querySelector('#dom-efter').hidden, null, {
    timeout: 15000,
  });
  const reading = await shown.page.evaluate(() => {
    const tiles = [...document.querySelectorAll('#point .flise')].map(
      t => t.querySelector('dt').textContent + ' ' + t.querySelector('dd').textContent,
    );
    return {
      tiles,
      status: document.querySelector('#dom-tekst').getAttribute('role'),
      faceHidden: [...document.querySelectorAll('#point dd')].filter(
        d => d.getAttribute('aria-hidden') === 'true',
      ).length,
    };
  });
  check(
    `${label}: verdict reads in order and the line is not live`,
    reading.tiles.length === 4 && reading.status === null && reading.faceHidden === 0,
    JSON.stringify(reading),
  );
  await shown.context.close();

  const store = { 'bmo-bag': encodeSeed(PLAN) };
  const stored = await openBakery(browser, BASE, { device: contextOptions, store });
  await ready(stored.page, BASE);
  await stored.page.waitForSelector(dialogueButton('start'));
  check(`${label}: a stored bake leaves the opening alone`, (await phase(stored.page)) === 'aaben');
  await stored.context.close();
};

const focusSuite = async (browser, label, contextOptions) => {
  let run = await openBakery(browser, BASE, { device: contextOptions });
  await ready(run.page, BASE);
  await bakeAll(run.page);
  await answer(run.page, 'videre');
  await run.page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  const mouse = await run.page.evaluate(() => ({
    id: document.activeElement.id,
    tab: document.querySelector('#dom-tekst').getAttribute('tabindex'),
    quiet: document.querySelector('#dom-tekst').classList.contains('stille'),
  }));
  check(
    `${label}: focus: after Videre it is on the verdict's text`,
    mouse.id === 'dom-tekst' && mouse.tab === '-1',
    JSON.stringify(mouse),
  );
  check(`${label}: focus: a tap leaves no ring`, mouse.quiet, JSON.stringify(mouse));
  await run.context.close();

  run = await openBakery(browser, BASE, { device: contextOptions });
  await ready(run.page, BASE);
  await bakeAll(run.page);
  await run.page.focus(dialogueButton('videre'));
  await run.page.keyboard.press('Enter');
  await run.page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  const keys = await run.page.evaluate(() => ({
    id: document.activeElement.id,
    visible: document.activeElement.matches(':focus-visible'),
  }));
  check(
    `${label}: focus: by the keyboard it is on the text with a ring`,
    keys.id === 'dom-tekst' && keys.visible,
    JSON.stringify(keys),
  );
  await run.context.close();
};

await onBothScreens(async (browser, label, device) => {
  await motionSuite(browser, label, device);
  await keyboardSuite(browser, label, device);
  await routesSuite(browser, label, device);
  await focusSuite(browser, label, device);
});
finish();

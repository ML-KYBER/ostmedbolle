import { noWebGL } from '../../../support/no-webgl.mjs';
import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  STEP_IDS,
  PLAN,
  ready,
  dialogueButton,
  answer,
  doStep,
  bakeAll,
} from '../../../support/bakery/steps.mjs';
import { quietCheck, openBakery, picture, tag } from '../../../support/bakery/visit.mjs';
import { tileValues, fmt } from '../../../support/bakery/verdict.mjs';
import { score } from '../../../../site/bag/bake/rules.js';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const fallbackSuite = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, {
    device: contextOptions,
    init: noWebGL,
  });
  const lage = await ready(page, BASE);
  check(`${label}: drawn bun without WebGL`, lage === 'svg', lage);
  check(`${label}: drawn bun in place`, (await page.locator('#scene svg.bolle-svg').count()) === 1);
  await bakeAll(page);
  const values = await tileValues(page);
  const expected = score(PLAN);
  check(
    `${label}: same points without WebGL`,
    values.total === fmt(expected.total) && values.bolle === fmt(expected.bolle),
    JSON.stringify(values),
  );
  await picture(page, `uden-webgl-${tag(label)}`);
  await page.click(dialogueButton('videre'));
  await page.waitForSelector('.sted-kort');
  await quiet(page, label);
  await context.close();
};

const FAIL_RENDERER = () => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attributes) {
    if (/webgl/.test(String(type)) && attributes) return null;
    return original.call(this, type, attributes);
  };
};

const loseContext = page =>
  page.evaluate(() =>
    document
      .querySelector('.bageri-laerred')
      .getContext('webgl2')
      .getExtension('WEBGL_lose_context')
      .loseContext(),
  );

const drawnBunVisible = page =>
  page.evaluate(() => {
    const svg = document.querySelector('.svg-vaerten svg');
    if (!svg) return false;
    const box = svg.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return Boolean(hit?.closest('.svg-vaerten'));
  });

const verdictComplete = async (page, label, tag) => {
  await page.waitForSelector(dialogueButton('videre'), { timeout: 25000 });
  const values = await tileValues(page);
  const expected = score(PLAN);
  check(
    `${label}: ${tag}: four numbers equal the rules`,
    values.bolle === fmt(expected.bolle) &&
      values.smor === fmt(expected.smor) &&
      values.ost === fmt(expected.ost) &&
      values.total === fmt(expected.total),
    JSON.stringify(values),
  );
  await answer(page, 'videre');
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  const buttons = await page.evaluate(() =>
    ['del', 'bag-igen', 'til-bestilling'].map(id => {
      const node = document.getElementById(id);
      return node && !node.hidden;
    }),
  );
  check(
    `${label}: ${tag}: the verdict's buttons are there`,
    buttons[0] && buttons[1],
    buttons.join(),
  );
};

const failSuite = async (browser, label, contextOptions) => {
  const { context, page, troubles } = await openBakery(browser, BASE, {
    device: contextOptions,
    init: FAIL_RENDERER,
  });
  const lage = await ready(page, BASE);
  check(`${label}: renderer fails: page is in drawn mode`, lage === 'svg', lage);
  const left = await page.evaluate(() => ({
    canvas: document.querySelectorAll('.bageri-laerred').length,
    stage: document.querySelector('#scene').classList.contains('bageri'),
    folk: document.querySelectorAll('.bageri-folk').length,
  }));
  check(
    `${label}: renderer fails: nothing of the stage is left in the page`,
    left.canvas === 0 && !left.stage && left.folk === 0,
    JSON.stringify(left),
  );
  check(`${label}: renderer fails: the drawn bun is in view`, await drawnBunVisible(page));
  await picture(page, `fejl-renderer-${tag(label)}`);
  await bakeAll(page);
  await verdictComplete(page, label, 'renderer fails');
  const expected = troubles.filter(text => /Error creating WebGL context/.test(text));
  for (const text of expected) troubles.splice(troubles.indexOf(text), 1);
  await quiet(page, label);
  await context.close();
};

const lostSuite = async (browser, label, contextOptions) => {
  let run = await openBakery(browser, BASE, { device: contextOptions });
  let page = run.page;
  await ready(page, BASE);
  await answer(page, 'start');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'dej');
  await page.waitForTimeout(900);
  await loseContext(page);
  await page.waitForFunction(() => document.querySelector('#spil').dataset.lage === 'svg', null, {
    timeout: 8000,
  });
  check(`${label}: lost in a step: the drawn bun takes over`, await drawnBunVisible(page));
  check(
    `${label}: lost in a step: the stage is gone`,
    (await page.locator('.bageri-laerred').count()) === 0,
  );
  await picture(page, `tabt-trin-${tag(label)}`);
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    await page.click('#naeste');
  }
  await verdictComplete(page, label, 'lost in a step');
  await picture(page, `tabt-dom-${tag(label)}`);
  await run.context.close();

  run = await openBakery(browser, BASE, { device: contextOptions });
  page = run.page;
  await ready(page, BASE);
  await answer(page, 'start');
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    if (id === 'topping') {
      await page.click('#naeste');
      await page.waitForTimeout(150);
      await loseContext(page);
    } else await page.click('#naeste');
  }
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  await verdictComplete(page, label, 'lost at the verdict');
  check(`${label}: lost at the verdict: the drawn bun is in view`, await drawnBunVisible(page));
  await picture(page, `tabt-ved-dom-${tag(label)}`);
  await run.context.close();
};

const deadSuite = async (browser, label, contextOptions) => {
  let run = await openBakery(browser, BASE, { device: contextOptions });
  await ready(run.page, BASE);
  check(
    `${label}: dead page: the line is gone once the page runs`,
    (await run.page.locator('#fejl').count()) === 0,
  );
  await run.context.close();
  run = await openBakery(browser, BASE, { device: contextOptions });
  await run.context.route(/\/bag\/bag\.js/, route => route.abort());
  await run.page.goto(`${BASE}/bag/`);
  await run.page.waitForTimeout(2500);
  const early = await run.page.evaluate(
    () => getComputedStyle(document.querySelector('#fejl')).visibility,
  );
  check(`${label}: dead page: the line waits six seconds`, early === 'hidden', early);
  await run.page.waitForTimeout(4300);
  const late = await run.page.evaluate(() => {
    const line = document.querySelector('#fejl');
    const link = line.querySelector('a');
    return {
      visibility: getComputedStyle(line).visibility,
      text: line.textContent,
      href: link?.getAttribute('href'),
      linkText: link?.textContent,
    };
  });
  check(
    `${label}: dead page: the line shows with its link`,
    late.visibility === 'visible' &&
      late.text === 'Bageriet åbnede ikke. Genindlæs siden.' &&
      late.href === './' &&
      late.linkText === 'Genindlæs siden',
    JSON.stringify(late),
  );
  await picture(run.page, `doed-side-${tag(label)}`);
  await run.context.close();
};

await onBothScreens(async (browser, label, device) => {
  await fallbackSuite(browser, label, device);
  await deadSuite(browser, label, device);
  await failSuite(browser, label, device);
  await lostSuite(browser, label, device);
});
finish();

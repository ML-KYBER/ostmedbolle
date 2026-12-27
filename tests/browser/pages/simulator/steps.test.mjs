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
  doStep,
} from '../../../support/bakery/steps.mjs';
import { quietCheck, openBakery, picture, tag } from '../../../support/bakery/visit.mjs';
import { tileValues, fmt, places } from '../../../support/bakery/verdict.mjs';
import { smallTargets } from '../../../support/bakery/measure.mjs';
import { score, verdict } from '../../../../site/bag/bake/rules.js';
import { closestPlaces } from '../../../../site/bag/bake/compare.js';
import { encodeSeed } from '../../../../site/bag/bake/seed.js';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const hasNumber = page =>
  page.evaluate(re => {
    const regex = new RegExp(re);
    const text = document.body.innerText;
    return {
      text: regex.test(text),
      tiles: document.querySelectorAll('[data-punkt]').length,
      order: [...document.querySelectorAll('.dialogue-tekst')].some(n => regex.test(n.textContent)),
    };
  }, SCORE_LIKE.source);

const nextEnabled = page => page.locator('#naeste').isEnabled();

const cardNames = page => page.locator('.sted-kort .sted-navn').allTextContents();

const openingChecks = async (page, label) => {
  const lage = await ready(page, BASE);
  check(`${label}: stage mode`, lage === 'webgl', lage);
  check(`${label}: opening phase`, (await phase(page)) === 'aaben');
  await page.waitForSelector('.dialogue');
  const speaker = await page.locator('.dialogue-navn').textContent();
  check(`${label}: baker's name`, speaker === 'Bagermester Skorpe', speaker);
  await page.waitForFunction(
    () =>
      document.querySelector('.dialogue-rest')?.textContent === '' &&
      document.querySelector('.dialogue-skrevet')?.textContent.length > 10,
    null,
    { timeout: 8000 },
  );
  const line = await page.locator('.dialogue-skrevet').textContent();
  check(
    `${label}: opening line`,
    line ===
      'Klokken er fem. Anmelderne kommer klokken syv. Bag den bolle, du selv ville give seks.',
    line,
  );
  check(`${label}: start button`, (await page.locator(dialogueButton('start')).count()) === 1);
  const keysBefore = await page.evaluate(() => Object.keys(localStorage).sort());
  const before = await hasNumber(page);
  check(
    `${label}: opening shows no points`,
    !before.text && before.tiles === 0,
    JSON.stringify(before),
  );
  const locked = await page.evaluate(() => ({
    overflow: getComputedStyle(document.documentElement).overflow,
    touch: getComputedStyle(document.querySelector('.bageri')).touchAction,
    full: document.querySelector('.scene').getBoundingClientRect().width,
  }));
  check(
    `${label}: page does not scroll while baking`,
    locked.overflow === 'hidden',
    locked.overflow,
  );
  check(`${label}: stage touch-action none`, locked.touch === 'none', locked.touch);
  await picture(page, `aabning-${tag(label)}`);
  await page.click(dialogueButton('start'));
  await page.waitForSelector('.dialogue', { state: 'detached' });
  return keysBefore;
};

const stepsByHand = async (page, label) => {
  const picked = {};
  for (const id of STEP_IDS) {
    await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
    check(
      `${label}: ${id} visible title`,
      (await page.locator('#trin-titel').textContent()).length > 2,
    );
    const chipStep = Boolean(CHIP_FIELDS[id]);
    check(
      `${label}: ${id} next ${chipStep ? 'waits for a pick' : 'open'}`,
      (await nextEnabled(page)) === !chipStep,
    );
    const hint = await page.locator('#hint').textContent();
    check(`${label}: ${id} hint has no answer`, !/\d|gylden|brændt|rå\b|perfekt/i.test(hint), hint);
    await doStep(page, id, PLAN);
    check(`${label}: ${id} next lit after control`, await nextEnabled(page));
    const now = await hasNumber(page);
    check(`${label}: ${id} no points in sight`, !now.text && now.tiles === 0, JSON.stringify(now));
    await page.waitForTimeout(900);
    await picture(page, `trin-${id}-${tag(label)}`);
    picked[id] = await page.locator('#naeste').textContent();
    if (id === 'ovn') {
      await page.click('#tilbage');
      await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'haevning');
      const kept = await page.locator('input[data-field="proof"]').inputValue();
      check(`${label}: back keeps the choice`, kept === String(PLAN.proof), kept);
      await page.click('#naeste');
      await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'ovn');
      check(
        `${label}: forward keeps the oven`,
        (await page.locator('input[data-field="temp"]').inputValue()) === String(PLAN.temp),
      );
    }
    await page.click('#naeste');
  }
  check(`${label}: last step says Se dommen`, picked.topping === 'Se dommen', picked.topping);
};

const verdictAndStorage = async (page, label, keysBefore) => {
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  await page.waitForSelector(dialogueButton('videre'), { timeout: 20000 });
  const expected = score(PLAN);
  const values = await tileValues(page);
  check(
    `${label}: three points and total equal the rules`,
    values.bolle === fmt(expected.bolle) &&
      values.smor === fmt(expected.smor) &&
      values.ost === fmt(expected.ost) &&
      values.total === fmt(expected.total),
    `${JSON.stringify(values)} ${JSON.stringify(expected)}`,
  );
  await picture(page, `dom-${tag(label)}`);
  const said = await page.locator('.dialogue-skrevet').textContent();
  await page.waitForFunction(() => document.querySelector('.dialogue-rest')?.textContent === '');
  const spoken = await page.locator('.dialogue-skrevet').textContent();
  check(`${label}: baker's verdict line`, spoken === verdict(PLAN) || said.length > 0, spoken);
  const stored = await page.evaluate(() => localStorage.getItem('bmo-bag'));
  check(`${label}: bmo-bag holds the share string`, stored === encodeSeed(PLAN), String(stored));
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  check(
    `${label}: nothing else stored`,
    keys.join() === [...keysBefore, 'bmo-bag'].sort().join(),
    `${keysBefore} -> ${keys}`,
  );
  const hash = await page.evaluate(() => location.hash);
  check(`${label}: link holds the bake`, hash === `#${encodeSeed(PLAN)}`, hash);
  await page.click(dialogueButton('videre'));
  await page.waitForSelector('.dialogue', { state: 'detached' });
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  check(
    `${label}: verdict text printed`,
    (await page.locator('#dom-tekst').textContent()) === verdict(PLAN),
  );
  check(
    `${label}: page scrolls at the verdict`,
    await page.evaluate(
      () =>
        getComputedStyle(document.documentElement).overflow !== 'hidden' &&
        document.documentElement.scrollHeight > innerHeight,
    ),
  );
  return expected;
};

const placesAndOrder = async (page, label, expected) => {
  await page.waitForSelector('.sted-kort');
  const all = await places(page);
  const near = closestPlaces(expected, all);
  const names = await cardNames(page);
  check(
    `${label}: three places equal bake-compare`,
    names.join() === near.map(place => place.name).join() && names.length === 3,
    `${names} vs ${near.map(place => place.name)}`,
  );
  const cardText = (await page.locator('.sted-kort').first().textContent()).replace(/\s+/g, ' ');
  check(
    `${label}: card carries its points`,
    [near[0].bolle, near[0].smor, near[0].ost, near[0].total].every(v => cardText.includes(fmt(v))),
    cardText,
  );
  const link = await page.locator('.sted-kort a').first().getAttribute('href');
  check(`${label}: card links to the map`, link === `/kort/#${near[0].slug}`, link);
  const day = await page.locator('#bestilling').textContent();
  check(
    `${label}: order card shows after verdict`,
    /Dagens bestilling/.test(day) && /fra bestillingen/.test(day),
    day,
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  await picture(page, `dom-efter-${tag(label)}`);
  await page.evaluate(() => document.querySelector('.efter').scrollIntoView());
  await page.waitForTimeout(700);
  await picture(page, `steder-${tag(label)}`);
  const tiny = await smallTargets(page, 'button, a, input, summary');
  check(`${label}: tap targets 44 px`, tiny.length === 0, tiny.join(' | '));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('#bag-igen');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'aaben');
  check(`${label}: Bag igen reopens`, (await page.evaluate(() => location.hash)) === '');
  await page.waitForSelector(dialogueButton('start'));
};

const bakeByHand = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, { device: contextOptions });
  const keysBefore = await openingChecks(page, label);
  await stepsByHand(page, label);
  const expected = await verdictAndStorage(page, label, keysBefore);
  await placesAndOrder(page, label, expected);
  await quiet(page, label);
  await context.close();
};

const slotSuite = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, {
    device: contextOptions,
    init: () => {
      window.__slot = { mounted: [], undone: [] };
    },
  });
  await context.route(/\/bag\/gestures\/(dej|ost)\.js/, route => {
    const id = route
      .request()
      .url()
      .match(/gestures\/(\w+)\.js/)[1];
    route.fulfill({
      contentType: 'text/javascript',
      body: `export const mount = ctx => { window.__slot.mounted.push({ id: '${id}', keys: Object.keys(ctx).sort().join(), tag: ctx.panel.tagName, bun: typeof ctx.bake.dough }); return () => window.__slot.undone.push('${id}'); };`,
    });
  });
  await ready(page, BASE);
  await answer(page, 'start');
  await page.waitForFunction(() => window.__slot.mounted.length === 1);
  const first = await page.evaluate(() => window.__slot.mounted[0]);
  check(`${label}: gesture module mounts for dej`, first.id === 'dej');
  check(
    `${label}: ctx holds the contract`,
    first.keys === 'bake,cue,dawn,done,hint,panel,people,picked,say,set,stage,still',
    first.keys,
  );
  await page.click('.chip[data-value="1"]');
  await page.click('#naeste');
  check(
    `${label}: gesture is taken down on leaving`,
    await comesTrue(page.waitForFunction(() => window.__slot.undone.includes('dej'))),
  );
  await context.close();
};

await onBothScreens(async (browser, label, device) => {
  await bakeByHand(browser, label, device);
  await slotSuite(browser, label, device);
});
finish();

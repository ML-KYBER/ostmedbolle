import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  STEP_IDS,
  CHIP_FIELDS,
  PLAN,
  ready,
  phase,
  dialogueButton,
  answer,
  bakeAll,
} from '../../../support/bakery/steps.mjs';
import { quietCheck, openBakery, picture, tag } from '../../../support/bakery/visit.mjs';
import { tileValues, fmt } from '../../../support/bakery/verdict.mjs';
import { score, verdict } from '../../../../site/bag/bake/rules.js';
import { encodeSeed } from '../../../../site/bag/bake/seed.js';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const oldLink = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, { device: contextOptions });
  const bake = {
    dough: 3,
    proof: 4,
    temp: 190,
    minutes: 17,
    cut: 1,
    butter: 1,
    cheese: 3,
    thickness: 3,
    topping: 3,
  };
  await ready(page, BASE, `#${encodeSeed(bake)}`);
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden, null, {
    timeout: 15000,
  });
  check(`${label}: old link goes to the plate`, (await phase(page)) === 'dom');
  const expected = score(bake);
  const values = await tileValues(page);
  check(
    `${label}: old link points`,
    values.bolle === fmt(expected.bolle) &&
      values.total === fmt(expected.total) &&
      values.ost === fmt(expected.ost),
    JSON.stringify(values),
  );
  check(
    `${label}: old link says Bag din egen`,
    (await page.locator('#bag-igen').textContent()) === 'Bag din egen',
  );
  check(
    `${label}: old link line`,
    (await page.locator('#dom-tekst').textContent()) === verdict(bake),
  );
  check(
    `${label}: old link stores nothing`,
    (await page.evaluate(() => localStorage.getItem('bmo-bag'))) === null,
  );
  check(`${label}: no dialogue on old link`, (await page.locator('.dialogue').count()) === 0);
  await page.waitForSelector('.sted-kort');
  await picture(page, `gammelt-link-${tag(label)}`);
  await page.click('#bag-igen');
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'aaben');
  check(
    `${label}: Bag din egen opens the baking`,
    (await page.evaluate(() => location.hash)) === '',
  );
  await page.waitForSelector(dialogueButton('start'));
  await quiet(page, `${label} old link`);
  await context.close();
};

const COUNT_GL = () => {
  window.__gl = { buffers: 0, textures: 0 };
  for (const proto of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) {
    for (const [make, drop, key] of [
      ['createBuffer', 'deleteBuffer', 'buffers'],
      ['createTexture', 'deleteTexture', 'textures'],
    ]) {
      const created = proto[make];
      const deleted = proto[drop];
      proto[make] = function (...args) {
        window.__gl[key]++;
        return created.apply(this, args);
      };
      proto[drop] = function (item, ...args) {
        if (item) window.__gl[key]--;
        return deleted.call(this, item, ...args);
      };
    }
  }
};

const leakSuite = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, {
    device: contextOptions,
    init: COUNT_GL,
  });
  await ready(page, BASE);
  const counts = () => page.evaluate(() => ({ ...window.__gl }));
  await bakeAll(page);
  await answer(page, 'videre');
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  await page.waitForTimeout(600);
  const first = await counts();
  await page.click('#bag-igen');
  await bakeAll(page);
  await answer(page, 'videre');
  await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden);
  await page.waitForTimeout(600);
  const second = await counts();
  check(
    `${label}: leaks: the second bake leaves few buffers behind`,
    second.buffers - first.buffers <= 4,
    `${first.buffers} ${second.buffers}`,
  );
  check(
    `${label}: leaks: the second bake leaves few textures behind`,
    second.textures - first.textures <= 4,
    `${first.textures} ${second.textures}`,
  );
  await quiet(page, label);
  await context.close();
};

const resumeSuite = async (browser, label, contextOptions) => {
  const store = { 'bmo-bag': encodeSeed(PLAN) };
  let run = await openBakery(browser, BASE, { device: contextOptions });
  await ready(run.page, BASE);
  await run.page.waitForSelector(dialogueButton('start'));
  check(
    `${label}: resume: no choice without a stored bake`,
    (await run.page.locator(dialogueButton('bag-videre')).count()) === 0,
  );
  await run.context.close();

  run = await openBakery(browser, BASE, { device: contextOptions, store });
  const { page } = run;
  await ready(page, BASE);
  await page.waitForSelector(dialogueButton('bag-videre'));
  const order = await page.evaluate(() =>
    [...document.querySelectorAll('.dialogue .dialogue-knap')].map(b => b.textContent),
  );
  check(
    `${label}: resume: Start first, Bag videre second`,
    order.join() === 'Start,Bag videre',
    order.join(),
  );
  await picture(page, `videre-aabning-${tag(label)}`);
  await page.click(dialogueButton('bag-videre'));
  const bad = [];
  for (const id of STEP_IDS) {
    await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
    await page.waitForTimeout(500);
    const info = await page.evaluate(() => ({
      pressed: [...document.querySelectorAll('.chip[aria-pressed="true"]')].map(
        c => `${c.dataset.field}=${c.dataset.value}`,
      ),
      sliders: [...document.querySelectorAll('input[data-field]')].map(
        i => `${i.dataset.field}=${i.value}`,
      ),
      next: !document.querySelector('#naeste').disabled,
    }));
    const want = [];
    if (CHIP_FIELDS[id]) want.push(`${CHIP_FIELDS[id]}=${PLAN[CHIP_FIELDS[id]]}`);
    const sliders = [];
    if (id === 'haevning') sliders.push(`proof=${PLAN.proof}`);
    if (id === 'ovn') sliders.push(`temp=${PLAN.temp}`, `minutes=${PLAN.minutes}`);
    if (id === 'ost') sliders.push(`thickness=${PLAN.thickness}`);
    if (info.pressed.join() !== want.join() || info.sliders.join() !== sliders.join() || !info.next)
      bad.push(`${id} ${JSON.stringify(info)}`);
    if (id === 'dej' || id === 'ost') await picture(page, `videre-${id}-${tag(label)}`);
    if (id === 'dej') {
      await page.click('.chip[data-field="dough"][data-value="0"]');
      const changed = await page.locator('.chip[aria-pressed="true"]').getAttribute('data-value');
      check(`${label}: resume: a stored value can still be changed`, changed === '0', changed);
      await page.click(`.chip[data-field="dough"][data-value="${PLAN.dough}"]`);
    }
    await page.click('#naeste');
  }
  check(
    `${label}: resume: every step opens with its stored value`,
    bad.length === 0,
    bad.join(' | '),
  );
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  const values = await (async () => {
    await page.waitForSelector(dialogueButton('videre'), { timeout: 25000 });
    return tileValues(page);
  })();
  const expected = score(PLAN);
  check(
    `${label}: resume: an unchanged bake gives the stored verdict`,
    values.bolle === fmt(expected.bolle) &&
      values.smor === fmt(expected.smor) &&
      values.ost === fmt(expected.ost) &&
      values.total === fmt(expected.total),
    JSON.stringify(values),
  );
  await quiet(page, label);
  await run.context.close();

  run = await openBakery(browser, BASE, { device: contextOptions, store });
  await ready(run.page, BASE);
  await run.page.waitForSelector(dialogueButton('start'));
  await run.page.click(dialogueButton('start'));
  await run.page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'dej');
  const defaults = await run.page.locator('.chip[aria-pressed="true"]').count();
  check(`${label}: resume: Start begins from the defaults`, defaults === 0, String(defaults));
  await run.context.close();

  run = await openBakery(browser, BASE, { device: contextOptions });
  await ready(run.page, BASE, `#${encodeSeed(PLAN)}`);
  await run.page.waitForFunction(() => !document.querySelector('#dom-efter').hidden, null, {
    timeout: 15000,
  });
  check(
    `${label}: resume: a shared link stores nothing`,
    (await run.page.evaluate(() => localStorage.getItem('bmo-bag'))) === null,
  );
  await run.context.close();
};

await onBothScreens(async (browser, label, device) => {
  await oldLink(browser, label, device);
  await leakSuite(browser, label, device);
  await resumeSuite(browser, label, device);
});
finish();

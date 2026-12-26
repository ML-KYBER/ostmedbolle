import { comesTrue } from '../../../support/comes-true.mjs';
import { webkit, devices } from '../../../support/browsers.mjs';
import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  STEP_IDS,
  PLAN,
  ready,
  answer,
  setSlider,
  doStep,
} from '../../../support/bakery/steps.mjs';
import { quietCheck, openBakery } from '../../../support/bakery/visit.mjs';
import { stubGestures, waitLine } from '../../../support/bakery/baker.mjs';
import { STEP_LINES, HAT_LINES, REACTION_LINES } from '../../../../site/bag/baker/lines.js';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const tiny = {
  ...devices['iPhone SE'],
  viewport: { width: 320, height: 640 },
  screen: { width: 320, height: 640 },
};

const stepLines = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, { device: contextOptions });
  await stubGestures(context);
  await ready(page, BASE);
  await answer(page, 'start');
  const covers = () =>
    page.evaluate(() => {
      const line = document.querySelector('#skorpe').getBoundingClientRect();
      const found = [];
      for (const node of document.querySelectorAll(
        '#panel button, #panel input, .bag-bar a, .bag-bar button',
      )) {
        const r = node.getBoundingClientRect();
        if (
          r.width &&
          r.left < line.right &&
          r.right > line.left &&
          r.top < line.bottom &&
          r.bottom > line.top
        )
          found.push(node.id || node.className);
      }
      const scene = document.querySelector('#scene').getBoundingClientRect();
      return {
        found,
        inside:
          line.left >= scene.left - 1 &&
          line.right <= scene.right + 1 &&
          line.bottom <= scene.bottom + 1 &&
          line.top >= scene.top - 1,
        text: document.querySelector('#skorpe-tekst').getBoundingClientRect().height,
      };
    });
  const seen = [];
  for (const id of STEP_IDS) {
    await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
    await waitLine(page, STEP_LINES[id]);
    const info = await covers();
    check(
      `${label}: ${id} line covers no control`,
      info.found.length === 0 && info.inside,
      JSON.stringify(info),
    );
    check(`${label}: ${id} line is at most two lines`, info.text < 52, String(info.text));
    seen.push(id);
    check(
      `${label}: ${id} no typed box for a step line`,
      (await page.locator('.dialogue').count()) === 0,
    );
    const live = await page.locator('#skorpe-sr').textContent();
    check(
      `${label}: ${id} line is read once with the baker's name`,
      live === `Bagermester Skorpe: ${STEP_LINES[id]}`,
      live,
    );
    await doStep(page, id, PLAN);
    if (id === 'ost') {
      await setSlider(page, 'thickness', 8);
      check(
        `${label}: eight millimetres gets its line`,
        await comesTrue(waitLine(page, REACTION_LINES.thick, 4000)),
      );
    }
    await page.click('#naeste');
  }
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  check(`${label}: all seven steps spoke`, seen.length === 7);
  await context.close();
};

const reactionLines = async (browser, label, contextOptions) => {
  const again = await openBakery(browser, BASE, { device: contextOptions });
  await stubGestures(again.context);
  await ready(again.page, BASE);
  await answer(again.page, 'start');
  const p = again.page;
  await waitLine(p, STEP_LINES.dej);
  await p.click('.chip[data-value="1"]');
  await p.click('#naeste');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'haevning');
  await waitLine(p, STEP_LINES.haevning);
  await setSlider(p, 'proof', 10);
  check(
    `${label}: a sunken dough gets its line`,
    await comesTrue(waitLine(p, REACTION_LINES.sunken, 4000)),
  );
  await p.click('#tilbage');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'dej');
  await p.waitForTimeout(2200);
  const again2 = await p.evaluate(
    () =>
      document.querySelector('#skorpe').hidden ||
      document.querySelector('#skorpe-tekst').textContent,
  );
  check(
    `${label}: a line is never said twice`,
    again2 === true || again2 !== STEP_LINES.dej,
    String(again2),
  );
  await p.click('#naeste');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'haevning');
  await setSlider(p, 'proof', 9);
  await p.waitForTimeout(1200);
  await setSlider(p, 'proof', 10);
  await p.waitForTimeout(1500);
  check(
    `${label}: the reaction is not repeated`,
    await p.evaluate(
      sunken =>
        document.querySelector('#skorpe').hidden ||
        document.querySelector('#skorpe-tekst').textContent !== sunken,
      REACTION_LINES.sunken,
    ),
  );
  await p.click('#naeste');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'ovn');
  await setSlider(p, 'temp', 260);
  await setSlider(p, 'minutes', 40);
  check(
    `${label}: a black bun gets its line`,
    await comesTrue(waitLine(p, REACTION_LINES.black, 4000)),
  );
  await p.click('#naeste');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'skaering');
  await p.click('.chip[data-value="2"]');
  await p.click('#naeste');
  await p.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'smoer');
  await p.click('.chip[data-value="3"]');
  check(
    `${label}: melted butter on a toasted bun gets its line`,
    await comesTrue(waitLine(p, REACTION_LINES.melted, 4000)),
  );
  await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7 })));
  await p.evaluate(() => document.querySelector('.chip[data-value="0"]').click());
  await p.waitForTimeout(1300);
  const heldBack = await p.evaluate(
    () =>
      document.querySelector('#skorpe').hidden ||
      document.querySelector('#skorpe-tekst').textContent,
  );
  check(
    `${label}: no line while a thumb is down`,
    heldBack === true || heldBack !== REACTION_LINES.nobutter,
    String(heldBack),
  );
  await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7 })));
  check(
    `${label}: the waiting line comes when the thumb is up`,
    await comesTrue(waitLine(p, REACTION_LINES.nobutter, 4000)),
  );
  await p.evaluate(() => window.__ctx.smoer.say('Prøve'));
  await waitLine(p, 'Prøve', 1500);
  check(`${label}: ctx.say shows in the bubble`, (await p.locator('.dialogue').count()) === 0);
  await quiet(p, label);
  await again.context.close();
};

const hatLines = async (browser, label, contextOptions) => {
  for (const hat of Object.keys(HAT_LINES)) {
    const store = { 'bmo-hatte': [hat], 'bmo-hat': hat };
    const hatted = await openBakery(browser, BASE, { device: contextOptions, store });
    await ready(hatted.page, BASE);
    check(
      `${label}: ${hat} hat line at the opening`,
      await comesTrue(waitLine(hatted.page, HAT_LINES[hat], 8000)),
    );
    await hatted.context.close();
  }
  const bare = await openBakery(browser, BASE, { device: contextOptions });
  await ready(bare.page, BASE);
  await bare.page.waitForTimeout(2600);
  check(
    `${label}: no hat, no hat line`,
    await bare.page.evaluate(() => document.querySelector('#skorpe').hidden),
  );
  await bare.context.close();
};

const linesSuite = async (browser, label, contextOptions) => {
  await stepLines(browser, label, contextOptions);
  await reactionLines(browser, label, contextOptions);
  await hatLines(browser, label, contextOptions);
};

await onBothScreens(async (browser, label, device, engine) => {
  await linesSuite(browser, label, device);
  if (engine === webkit) await linesSuite(browser, `${label} 320`, tiny);
});
finish();

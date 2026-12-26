import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  STEP_IDS,
  PLAN,
  SCORE_LIKE,
  ready,
  dialogueButton,
  doStep,
} from '../../../support/bakery/steps.mjs';
import { openBakery } from '../../../support/bakery/visit.mjs';
import { fmt, places } from '../../../support/bakery/verdict.mjs';
import { score } from '../../../../site/bag/bake/rules.js';
import { closestPlaces } from '../../../../site/bag/bake/compare.js';
import { encodeSeed } from '../../../../site/bag/bake/seed.js';
import { orderOfTheDay } from '../../../../site/bag/order.js';

const BASE = await siteAddress();
const { check, finish } = createSuite();

const orderSuite = async (browser, label, contextOptions) => {
  const names = [];
  for (let run = 0; run < 2; run++) {
    const { context, page } = await openBakery(browser, BASE, { device: contextOptions });
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00+01:00'));
    await ready(page, BASE, `#${encodeSeed(PLAN)}`);
    await page.waitForSelector('#bestilling .bestilling-sted', { timeout: 15000 });
    names.push(await page.locator('#bestilling .bestilling-sted').textContent());
    if (run === 0) {
      const all = await places(page);
      const day = Math.floor(Date.UTC(2026, 11, 24) / 86400000);
      const today = orderOfTheDay(all, day);
      check(
        `${label}: order is the hashed place`,
        names[0] === `${today.name}, ${today.area}`,
        `${names[0]} ${today.name}`,
      );
      const text = (await page.locator('#bestilling').textContent()).replace(/\s+/g, ' ');
      check(
        `${label}: order shows its three points`,
        [today.bolle, today.smor, today.ost, today.total].every(v => text.includes(fmt(v))),
        text,
      );
      const distance = closestPlaces(score(PLAN), [today.place], 1)[0].distance;
      check(
        `${label}: order distance as bake-compare`,
        text.includes(`${fmt(distance)} fra bestillingen`),
        text,
      );
      const spread = new Set();
      for (let d = day; d < day + 30; d++) spread.add(orderOfTheDay(all, d).slug);
      check(`${label}: order changes with the day`, spread.size > 5, String(spread.size));
      check(
        `${label}: order has all three points`,
        [today.bolle, today.smor, today.ost].every(Number.isFinite),
      );
    }
    await context.close();
  }
  check(`${label}: same place twice`, names[0] === names[1], names.join(' / '));
  const { context, page } = await openBakery(browser, BASE, { device: contextOptions });
  await ready(page, BASE);
  await page.waitForSelector('#bestilling-aaben .bestilling-sted', { timeout: 15000 });
  const opening = await page.locator('#bestilling-aaben').textContent();
  check(
    `${label}: opening order card names the place, no points`,
    /Dagens bestilling/.test(opening) && !SCORE_LIKE.test(opening),
    opening,
  );
  await context.close();
};

const gatesSuite = async (browser, label, contextOptions) => {
  const { context, page } = await openBakery(browser, BASE, { device: contextOptions });
  await ready(page, BASE);
  await page.waitForSelector('.dialogue');
  const centre = await page.evaluate(() => {
    const d = document.querySelector('.dialogue').getBoundingClientRect();
    const s = document.querySelector('#scene').getBoundingClientRect();
    return {
      box: (d.left + d.right) / 2,
      scene: (s.left + s.right) / 2,
      left: d.left,
      right: d.right,
      sceneRight: s.right,
    };
  });
  check(
    `${label}: typed box centred on the stage`,
    Math.abs(centre.box - centre.scene) <= 2 && centre.right <= centre.sceneRight,
    JSON.stringify(centre),
  );
  await page.click(dialogueButton('start'));
  for (const id of STEP_IDS) {
    await doStep(page, id, PLAN);
    if (id === 'topping') {
      const nav = await page.evaluate(() => {
        const n = document.querySelector('#naeste');
        const range = document.createRange();
        range.selectNodeContents(n);
        const lines = new Set([...range.getClientRects()].map(r => Math.round(r.top))).size;
        const prik = [...document.querySelectorAll('.prik')].map(x => x.getBoundingClientRect());
        const t = document.querySelector('#tilbage').getBoundingClientRect();
        const b = n.getBoundingClientRect();
        return {
          text: n.textContent,
          lines,
          prikOk: prik.every(r => r.left >= t.right - 0.5 && r.right <= b.left + 0.5),
          right: b.right,
          panel: document.querySelector('#panel').getBoundingClientRect().right,
        };
      });
      check(
        `${label}: Se dommen on one line`,
        nav.text === 'Se dommen' && nav.lines === 1 && nav.prikOk && nav.right <= nav.panel + 0.5,
        JSON.stringify(nav),
      );
    }
    await page.click('#naeste');
  }
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  await page.evaluate(() => {
    window.__tiles = [];
    const t0 = performance.now();
    const tick = () => {
      const tiles = [...document.querySelectorAll('#point .flise')];
      window.__tiles.push(
        tiles.map(t => [
          t.offsetWidth,
          t.getBoundingClientRect().width,
          t.classList.contains('i-alt'),
        ]),
      );
      if (performance.now() - t0 < 9000) requestAnimationFrame(tick);
    };
    tick();
  });
  await page.waitForTimeout(9300);
  const samples = await page.evaluate(() => window.__tiles);
  const widths = samples.map(row => row.map(c => c[0]));
  check(
    `${label}: tiles keep their width while turning`,
    widths.every(row => row.length === 4 && new Set(row).size === 1),
    JSON.stringify(widths.find(row => new Set(row).size > 1)),
  );
  const dips = index => {
    let count = 0;
    let below = false;
    const full = Math.max(...samples.map(r => r[index][1]));
    for (const row of samples) {
      const w = row[index][1];
      if (w < full * 0.15 && !below) {
        count++;
        below = true;
      }
      if (w > full * 0.9) below = false;
    }
    return count;
  };
  const turned = [0, 1, 2, 3].map(dips);
  check(
    `${label}: each tile turns over once`,
    turned.every(n => n === 1),
    turned.join(),
  );
  const total = samples.at(-1)[3];
  check(
    `${label}: the total tile ends as wide as the others`,
    Math.abs(total[1] - samples.at(-1)[0][1]) < 1.5,
    JSON.stringify(samples.at(-1)),
  );
  await context.close();
};

await onBothScreens(async (browser, label, device) => {
  await orderSuite(browser, label, device);
  await gatesSuite(browser, label, device);
});
finish();

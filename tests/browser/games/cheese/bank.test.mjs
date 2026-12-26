import { chromium } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { FLOORS, MAX_STAKE, TIERS, targetsFor } from '../../../../site/assets/js/cheese/targets.js';
import {
  DESK,
  chipNumber,
  eaten,
  events,
  loadTown,
  openSaver,
  read,
} from '../../../support/games/cheese-page.mjs';

const BASE = await siteAddress();
const violations = page => page.evaluate(() => window.__violations);
const { check, begin, finish } = createSuite();

const pureTargets = async () => {
  begin('targets');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const spaced = Array.from({ length: 20 }, (_, i) => (i + 1) * 10).reverse();
  check('targets: 20 known scores', same(targetsFor('slange', spaced), [100, 160, 180]));
  check(
    'targets: 3 scores give the floors',
    same(targetsFor('slange', [500, 600, 700]), FLOORS.slange),
  );
  check(
    'targets: 4 scores give the floors',
    same(targetsFor('fang', [900, 900, 900, 900]), FLOORS.fang),
  );
  check('targets: no scores give the floors', same(targetsFor('brud', []), FLOORS.brud));
  check(
    'targets: ties rise strictly',
    same(targetsFor('slange', Array(20).fill(50)), [50, 51, 52]),
  );
  check('targets: below the floors', same(targetsFor('slange', Array(20).fill(1)), FLOORS.slange));
  check(
    'targets: 5 scores use the percentiles',
    same(targetsFor('slange', [30, 40, 50, 60, 70]), [50, 60, 70]),
  );
  check(
    'targets: median at ceil(n/2)-1 for 7 scores',
    same(targetsFor('slange', [10, 20, 30, 40, 50, 60, 70]), [40, 60, 70]),
  );
  let bad = 0;
  for (let run = 0; run < 400; run++) {
    const id = Object.keys(FLOORS)[run % 5];
    const list = Array.from({ length: (run * 7) % 25 }, (_, i) => (i * 37 + run * 11) % 300);
    const t = targetsFor(id, list);
    if (!t.every((value, i) => value >= FLOORS[id][i] && (i === 0 || value > t[i - 1]))) bad++;
  }
  check('targets: always at least the floor and strictly rising', bad === 0, bad);
  check('targets: tiers pay 2x, 5x, 10x', TIERS.map(t => t.factor).join() === '2,5,10');
  check('targets: the stake limit is 20', MAX_STAKE === 20);
  for (const id of Object.keys(FLOORS)) {
    const f = FLOORS[id];
    check(`floors rise strictly: ${id}`, f[0] < f[1] && f[1] < f[2], f);
  }
};

const bankApi = async page => {
  const run = async act => {
    const module = await page.evaluateHandle(() => import('/assets/js/cheese/bank.js'));
    return module.evaluate(act);
  };
  check('module: fresh visitor starts at 0', (await run(bank => bank.cheeseBank())) === 0);
  check('module: the start is stored', (await read(page, 'bmo-ostebank')) === '0');
  check('addCheese: returns the bank', (await run(bank => bank.addCheese(5, 'test'))) === 5);
  const detail = (await events(page, 'cheese:change')).at(-1).detail;
  check(
    'event: detail',
    detail.bank === 5 && detail.change === 5 && detail.source === 'test',
    JSON.stringify(detail),
  );
  check(
    'addCheese ignores fractions, zero and negatives',
    (await run(bank => {
      bank.addCheese(2.5);
      bank.addCheese(-3);
      bank.addCheese(0);
      bank.addCheese('4');
      return bank.cheeseBank();
    })) === 5,
  );
  const before = (await events(page, 'cheese:change')).length;
  check('spend: refuses an overdraft', (await run(bank => bank.spendCheese(6))) === false);
  check(
    'spend: the bank is unchanged after a refusal',
    (await run(bank => bank.cheeseBank())) === 5,
  );
  check('spend: no event after a refusal', (await events(page, 'cheese:change')).length === before);
  check(
    'spend: refuses zero, fractions, negatives',
    (await run(bank =>
      [bank.spendCheese(0), bank.spendCheese(1.5), bank.spendCheese(-1)].join(),
    )) === 'false,false,false',
  );
  check(
    'spend: takes some',
    (await run(bank => [bank.spendCheese(2), bank.cheeseBank()].join())) === 'true,3',
  );
  const spendDetail = (await events(page, 'cheese:change')).at(-1).detail;
  check(
    'spend: event says bank 3, change -2',
    spendDetail.bank === 3 && spendDetail.change === -2,
    JSON.stringify(spendDetail),
  );
  check(
    'spend: takes the last',
    (await run(bank => [bank.spendCheese(3), bank.cheeseBank()].join())) === 'true,0',
  );
  for (const bad of ['abc', '-3', '2.5', '', '1e3', ' 4', 'NaN', '99999999999', '0x10']) {
    await page.evaluate(v => localStorage.setItem('bmo-ostebank', v), bad);
    check(
      `bad stored bank "${bad}" reads as the street start (0)`,
      (await run(bank => bank.cheeseBank())) === 0,
    );
  }
  await page.evaluate(() => {
    localStorage.setItem('bmo-by-ost', '["gate","g0","g1"]');
    localStorage.setItem('bmo-ostebank', 'junk');
  });
  check(
    'bad stored bank reads as the 3 eaten slices',
    (await run(bank => bank.cheeseBank())) === 3,
  );
  check(
    'a bad bank takes cheese on top of the start',
    (await run(bank => bank.addCheese(1))) === 4,
  );
};

const secondTab = async (context, page) => {
  const other = await context.newPage();
  await other.goto(`${BASE}/`);
  const count = (await events(page, 'cheese:change')).length;
  await other.evaluate(() => localStorage.setItem('bmo-ostebank', '42'));
  await page.waitForTimeout(400);
  const last = (await events(page, 'cheese:change')).at(-1);
  check(
    'second tab: the first tab hears it',
    (await events(page, 'cheese:change')).length > count && last.detail.bank === 42,
    JSON.stringify(last),
  );
};

const migration = async browser => {
  for (const n of [0, 3, 14]) {
    const run2 = await openSaver(
      browser,
      BASE,
      { viewport: { width: 1440, height: 900 } },
      { store: { 'bmo-by-ost': eaten(n) } },
    );
    await loadTown(run2.page, BASE);
    check(
      `migration: ${n} eaten slices start the bank at ${n}`,
      (await read(run2.page, 'bmo-ostebank')) === String(n),
      await read(run2.page, 'bmo-ostebank'),
    );
    check(`migration: the chip shows ${n}`, (await chipNumber(run2.page)) === String(n));
    check(
      `migration: the street list is untouched (${n})`,
      (await read(run2.page, 'bmo-by-ost')) === eaten(n),
    );
    await run2.page.reload();
    await run2.page.waitForSelector('.gade.spil .by-chip');
    await run2.page.waitForTimeout(700);
    check(`migration: ${n} stays ${n} after a reload`, (await chipNumber(run2.page)) === String(n));
    await run2.context.close();
  }
};

const streetSlice = async browser => {
  const street = await openSaver(browser, BASE, { viewport: { width: 1440, height: 900 } });
  await loadTown(street.page, BASE);
  await street.page.keyboard.down('Space');
  await street.page.waitForTimeout(90);
  await street.page.keyboard.up('Space');
  await street.page.waitForTimeout(900);
  check(
    'street: the gate slice adds 1 to the bank',
    (await read(street.page, 'bmo-ostebank')) === '1',
    await read(street.page, 'bmo-ostebank'),
  );
  check(
    'street: the list holds the gate slice',
    (await read(street.page, 'bmo-by-ost')) === '["gate"]',
  );
  check('street: the chip shows 1', (await chipNumber(street.page)) === '1');
  const grew = (await events(street.page, 'cheese:change')).at(-1);
  check(
    'street: event source',
    grew.detail.source === 'gade' && grew.detail.change === 1,
    JSON.stringify(grew),
  );
  await street.page.waitForTimeout(1500);
  await street.page.keyboard.down('Space');
  await street.page.waitForTimeout(90);
  await street.page.keyboard.up('Space');
  await street.page.waitForTimeout(900);
  check(
    'street: the same slice is not counted twice',
    (await read(street.page, 'bmo-ostebank')) === '1',
  );
  check(
    'street: no violations or errors',
    (await violations(street.page)).length === 0 && street.troubles.length === 0,
    street.troubles.join('\n'),
  );
  await street.context.close();
};

const bankModule = async browser => {
  begin('cheese/bank.js');
  const {
    context,
    page,
    troubles: errors,
  } = await openSaver(browser, BASE, { viewport: { width: 1440, height: 900 } });
  await loadTown(page, BASE);
  await bankApi(page);
  await secondTab(context, page);
  check('no policy violations in the module run', (await violations(page)).length === 0);
  check('no page errors in the module run', errors.length === 0, errors.join('\n'));
  await context.close();

  await migration(browser);
  await streetSlice(browser);
};

const firstSlice = async (browser, options) => {
  begin('first slice');
  const {
    context,
    page,
    troubles: errors,
  } = await openSaver(browser, BASE, options, {
    store: { 'bmo-by-ost': JSON.stringify(['g0', 'g1', 'g2']) },
  });
  await loadTown(page, BASE);
  check('start fixed before any slice: 3', (await read(page, 'bmo-ostebank')) === '3');
  await page.keyboard.down('Space');
  await page.waitForTimeout(90);
  await page.keyboard.up('Space');
  await page.waitForTimeout(900);
  check(
    'the first new slice counts once: 4',
    (await read(page, 'bmo-ostebank')) === '4',
    await read(page, 'bmo-ostebank'),
  );
  check('the chip shows 4', (await chipNumber(page)) === '4');
  check('first slice: no errors', errors.length === 0, errors.join('\n'));
  await context.close();
};

await pureTargets();
const browser = await chromium.launch();
await bankModule(browser);
await firstSlice(browser, DESK);
await browser.close();
finish();

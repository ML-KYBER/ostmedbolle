const { check, finish, launch, open, clean, seaTools, words } = require('./hav_lib.cjs');

let lines;

const dayBefore = back => {
  const date = new Date(Date.now() - back * 86400000);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, i) => String(part).padStart(i ? 2 : 4, '0'))
    .join('-');
};
const stored = (extra = {}) => ({
  'bmo-hav': {
    trips: 1,
    met: true,
    found: ['havn', 'fyr', 'ost', 'sael', 'storm'],
    told: ['styr', 'radio-foerst'],
    ...extra,
  },
});

const run = async (browser, name, options, plan) => {
  if (process.env.ONLY && !name.startsWith(process.env.ONLY)) return;
  const session = await open(browser, { size: [390, 844], ...options });
  const { page } = session;
  const tools = {
    ...seaTools(page),
    page,
    session,
    said: () => page.evaluate(() => document.querySelector('#radio-status').textContent),
    talk: async () => {
      await page.locator('.stop-kaptajn').dispatchEvent('click');
      await page.waitForSelector('.dialogue-valg button');
      return page.evaluate(() => document.querySelector('.dialogue').textContent);
    },
    night: () => page.evaluate(() => document.documentElement.classList.contains('dark')),
  };
  try {
    await plan(tools);
  } catch (error) {
    check(`${name}: ran to the end`, false, error.message.split('\n').slice(0, 3).join(' / '));
  }
  await session.context.close();
};

const swinging = browser =>
  run(browser, 'back while swinging', { store: stored() }, async t => {
    const { page, cast, dock, pick, run: js, sim } = t;
    await cast();
    await dock('fyr');
    await pick('land');
    await sim(0.5);
    await page.locator('#knap-hjem').dispatchEvent('click');
    check(
      'back button is ignored while the camera swings',
      (await page.evaluate(() => document.body.dataset.sted)) === 'hav',
    );
    await sim(3, `document.body.dataset.sted === 'land'`);
    check('and the landing goes on', await page.waitForSelector('#land .fl-tilbage'));
    await clean('back while swinging', t.session);
    await js('1');
  });

const locked = browser =>
  run(browser, 'island that will not load', { store: stored({ done: { fyr: {} } }) }, async t => {
    const { page, cast, dock, pick, sim, said } = t;
    await t.session.context.route('**/havet/flat/ost/**', route => route.abort());
    await cast();
    for (let i = 1; i <= 2; i++) {
      await page.waitForSelector('#land', { state: 'hidden' });
      await dock('ost');
      await pick('land');
      await sim(4, `document.body.dataset.sted === 'land'`);
      await page.waitForSelector('body[data-sted="hav"]');
      const heard = await sim(
        6,
        `document.querySelector('#radio-status').textContent.includes(${JSON.stringify(lines.LAND.locked)})`,
      );
      check(`locked island (${i}): back at sea, captain says so`, heard, await said());
      check(
        `locked island (${i}): "Havet gik ud" ${i === 1 ? 'not yet' : 'shows'}`,
        (await page.locator('#tabt').isVisible()) === (i === 2),
      );
    }
  });

const course = browser =>
  run(browser, 'a course past a mission', { store: stored({ done: { fyr: {} } }) }, async t => {
    const { cast, put, run: js, sim } = t;
    await cast();
    await js('(v.stop(), 1)');
    await put(2, -200, 0, 0);
    await js(`(v.courseTo({ id: 'vrag', name: 'Vraget', ...v.places.get('vrag') }), 1)`);
    check('course: the place is held', (await js('v.bound')) === 'vrag', await js('v.bound'));
    const other = await sim(12, `v.missions.id === 'sael'`);
    check('course: another mission on the way does not start', !other);
    await js('(v.takeOver(), 1)');
    await put(2, -240, 0, 0);
    await sim(6, `v.missions.id === 'sael'`);
    const started = await t.page
      .waitForFunction(() => window.havet.voyage().missions.id === 'sael', null, { timeout: 8000 })
      .then(() => true)
      .catch(() => false);
    check('course: and does once the visitor steers', started);
    await clean('course', t.session);
  });

const bumps = browser =>
  run(browser, 'bumps', { store: stored({ done: { fyr: {} } }) }, async t => {
    const { cast, put, run: js, sim, said } = t;
    await cast();
    await put(60, -240, 0, 0);
    await sim(1);
    await js(`(window.heard = new Set(), 1)`);
    for (let i = 0; i < 6; i++) {
      await js('(v.stall.put({ x: at.x, z: at.z - 1 }), at.speed = 6, v.radio?.clear(), 1)');
      await sim(
        1.5,
        `(window.heard.add(document.querySelector('#radio-status').textContent), false)`,
      );
    }
    const heard = await t.page.evaluate(() => [...window.heard]);
    check(
      'bumping the stall says a knock line, not a land line',
      heard.some(text => lines.RADIO.knock.some(line => text.includes(line))) &&
        !heard.some(text => lines.RADIO.bump.some(line => text.includes(line))),
      heard.join(' | ') || (await said()),
    );
  });

const cheeseShip = async browser => {
  for (const [label, back, expected] of [
    ['the same day', 0, false],
    ['the day after', 1, true],
  ]) {
    const store = stored({ done: { fyr: {}, ost: { day: dayBefore(back) } } });
    await run(browser, `cheese ship, ${label}`, { store }, async ({ talk }) => {
      const text = await talk();
      check(
        `"Osteskibet" ${expected ? 'comes' : 'is silent'} ${label}`,
        text.includes(lines.QUAY.dailyCheese) === expected,
        text,
      );
    });
  }
};

const quayTalk = browser =>
  run(browser, 'captain from the sea', { store: stored({ trips: 0 }) }, async t => {
    const { page, cast, talk } = t;
    for (let trip = 1; trip <= 3; trip++) {
      await cast();
      await page.click('#knap-hjem');
      await page.waitForSelector('body[data-sted="kaj"]');
      await page.waitForFunction(() => !document.querySelector('.dialogue:not(.ud)'));
      const text = await talk();
      if (trip === 1) check('captain: welcome home', text.includes(lines.QUAY.home), text);
      if (trip === 2)
        check('captain: night tip after two trips', text.includes(lines.QUAY.nightTip), text);
      if (trip === 2) {
        await page.waitForTimeout(1500);
        const box = await page.locator('.kaj-himmellys').boundingBox();
        check(
          'the captain says press the sun: the sun is inside the phone window',
          box.x >= 0 && box.x + box.width <= 390,
          `sun from ${Math.round(box.x)} to ${Math.round(box.x + box.width)} of 390`,
        );
      }
      if (trip === 3)
        check('captain: the night tip only once', !text.includes(lines.QUAY.nightTip), text);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.dialogue:not(.ud)'));
    }
  });

const sky = browser =>
  run(browser, 'sun and moon', { store: stored({ done: { fyr: {} } }) }, async t => {
    const { page, night, cast, run: js } = t;
    const button = page.locator('.kaj-himmellys');
    const box = await button.boundingBox();
    check('sun button: at least 44 px', box.width >= 44 && box.height >= 44, JSON.stringify(box));
    await button.dispatchEvent('click');
    check(
      'sun button: night',
      (await night()) && (await button.getAttribute('aria-label')) === lines.QUAY.toDay,
    );
    await button.dispatchEvent('click');
    check('moon button: day again', !(await night()));
    await cast();
    await page.click('#maal');
    const second = page.locator('dialog[open] button', { hasText: lines.WHAT_NOW.nightOff });
    await second.click();
    check('"Hvad nu?": night switch', (await night()) && (await js('v.night')));
    await clean('sun and moon', t.session);
  });

const quayChart = browser =>
  run(browser, 'chart on the quay', { store: stored({ done: { fyr: {} } }) }, async t => {
    const { page, run: js, stop } = t;
    await page.waitForSelector('.kaj-stop button');
    await page.locator('.stop-tavle').dispatchEvent('click');
    await page.locator('dialog[open] button', { hasText: lines.CHART.title }).click();
    await page.waitForSelector('dialog[open] .kort-raekke');
    check('board: "Søkortet" opens the chart', true);
    await page.locator('dialog[open] .kort-raekke', { hasText: 'Fyret' }).click();
    await page.locator('dialog[open] .kort-valg button').first().click();
    await page.waitForSelector('body[data-sted="hav"]', { timeout: 40000 });
    check(
      'chart on the quay: casts off with that course',
      await js(`v.pilot.active && v.bound === 'fyr'`),
      await js('v.bound'),
    );
    await clean('chart on the quay', t.session);
  });

const ending = browser => {
  const done = { fyr: {}, ost: {}, smoer: {}, hvede: {} };
  return run(browser, 'ending without WebGL', { noGl: true, store: stored({ done }) }, async t => {
    const { page, saved } = t;
    await page.locator('.stop-jolle').dispatchEvent('click');
    await page.waitForSelector('dialog[open] .kort-raekke');
    await page.locator('dialog[open] .sted-seks.kort-sted').dispatchEvent('click');
    await page.locator('dialog[open] .kort-valg button').first().click();
    await page.locator('dialog[open] button', { hasText: lines.PAGE.tellMe }).click();
    await page.locator('dialog[open] button', { hasText: lines.CARD.title }).click();
    await page.waitForSelector('dialog[open] canvas, dialog[open] img, dialog[open] svg');
    check(
      'no WebGL: the ending is told and the postcard opens',
      Boolean((await saved()).done.seks),
    );
    await clean('ending without WebGL', t.session);
  });
};

(async () => {
  lines = await words();
  const browser = await launch(),
    lane = async list => {
      for (const test of list) await test(browser);
    };
  await Promise.all([
    lane([swinging, locked]),
    lane([course, bumps, cheeseShip]),
    lane([quayTalk, sky]),
    lane([quayChart, ending]),
  ]);
  await browser.close();
  finish();
})();

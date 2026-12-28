import { comesTrue } from '../../support/comes-true.mjs';
import { wanted } from '../../support/suite.mjs';
import { begin, check, finish, launch, open, clean, seaTools, lines } from './common.mjs';
import { keyboard, noDepth, strict } from './access.mjs';
import { calls } from './calls.mjs';
import { islandsPopUp } from './film.mjs';
import { gullOnMast } from './gull.mjs';

const PHONE = [390, 844];

const state = extra => ({
  trips: 1,
  met: true,
  found: ['havn', 'fyr', 'ost'],
  told: ['styr', 'radio-foerst'],
  ...extra,
});

const stored = (extra, cheese = 0) => ({ 'bmo-hav': state(extra), 'bmo-ostebank': String(cheese) });

const tools = session => ({
  ...seaTools(session.page),
  page: session.page,
  text: selector =>
    session.page.evaluate(
      query => document.querySelector(query)?.textContent.replace(/\s+/g, ' ') ?? '',
      selector,
    ),
  stop: id => session.page.locator(`.stop-${id}`).dispatchEvent('click'),
  shut: async () => {
    await session.page.keyboard.press('Escape');
    await session.page.waitForSelector('dialog[open]', { state: 'detached' });
  },
  card: () => session.page.waitForSelector('dialog[open]'),
});

const run = async (browser, name, options, plan) => {
  if (!wanted(name)) return;
  const session = await open(browser, options);
  try {
    await plan(tools(session), session);
    await clean(name, session);
  } catch (error) {
    check(`${name}: ran to the end`, false, error.message.split('\n').slice(0, 4).join(' / '));
  }
  await session.context.close();
};

const captain = async browser => {
  const cases = [
    ['a new visitor', {}, lines.QUAY.hello, { met: false }],
    [
      'cheese for the shop',
      { done: { fyr: {} } },
      lines.QUAY.shopWithin(lines.SHOP.goods['vimpel-stribet'][0], 75),
      {},
      75,
    ],
    ['freight to take', { done: { fyr: {}, hvede: {} } }, lines.QUAY.freightLoad, {}],
    [
      'after the story',
      { done: { fyr: {}, ost: {}, smoer: {}, hvede: {}, seks: {} }, freight: null },
      lines.QUAY.afterStory,
      {},
    ],
    ['later trips', { done: {} }, lines.QUAY.again, {}],
  ];
  for (const [label, hav, wanted, extra, cheese] of cases) {
    const today = new Date();
    const day = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
      .map((part, i) => String(part).padStart(i ? 2 : 4, '0'))
      .join('-');
    const done =
      label === 'after the story'
        ? { freight: { day, step: 'leveret' }, told: [`ost-${day}`] }
        : {};
    await run(
      browser,
      `captain, ${label}`,
      { size: PHONE, store: stored({ ...hav, ...extra, ...done }, cheese) },
      async ({ page, stop }) => {
        await page.waitForSelector('.kaj-stop button');
        await stop('kaptajn');
        await page.waitForSelector('.dialogue-valg button');
        const said = await page.evaluate(() => document.querySelector('.dialogue').textContent);
        check(`captain, ${label}: words`, said.includes(wanted), said.slice(0, 160));
      },
    );
  }
};

const quay = async browser => {
  await run(browser, 'quay', { size: PHONE, store: stored({ done: { fyr: {} } }, 75) }, async t => {
    const { page, stop, shut, card, text } = t;
    await page.waitForSelector('.kaj-stop button');
    check(
      'quay: five stops',
      (await page.locator('.kaj-stop button:not(.kaj-himmellys)').count()) === 5,
    );
    for (const [id, title] of [
      ['tavle', lines.BOARD.title],
      ['baadhus', lines.SHOP.title],
    ]) {
      await stop(id);
      await card();
      check(
        `quay: ${id} opens`,
        (await text('dialog[open] h2')).includes(title),
        await text('dialog[open] h2'),
      );
      if (id === 'tavle') {
        await page.locator('dialog[open] button', { hasText: lines.BOARD.book }).click();
        check(
          'board: opens the logbook',
          await comesTrue(
            page.waitForFunction(() =>
              document.querySelector('dialog[open] h2')?.textContent.includes('Log'),
            ),
          ),
        );
      } else {
        await page
          .locator('dialog[open] button', { hasText: lines.SHOP.buy ? lines.SHOP.buy(10) : '10' })
          .first()
          .click();
        check(
          'shop on the quay: buys',
          (await t.saved()).owned.includes('vimpel-stribet') && (await t.bank()) === 65,
        );
      }
      await shut();
    }
    const sound = page.locator('#knap-lyd');
    await sound.click();
    check('sound button: on', (await sound.getAttribute('aria-pressed')) === 'true');
    await sound.click();
    check('sound button: off', (await sound.getAttribute('aria-pressed')) === 'false');
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    check('night switch: the quay turns', await comesTrue(page.waitForSelector('.kaj.nat')));
    await page.evaluate(() => document.documentElement.classList.remove('dark'));
    await page.waitForSelector('.kaj:not(.nat)');
    await page.click('#knap-hjem');
    check('back to town', await comesTrue(page.waitForURL(url => url.pathname === '/')));
  });
  await run(
    browser,
    'quay, no shop before the light',
    { size: PHONE, store: stored({}) },
    async ({ page, stop }) => {
      await stop('baadhus');
      await page.waitForSelector('.dialogue-valg button');
      check(
        'boathouse is shut before Fyret',
        (await page.locator('dialog.blad[open]').count()) === 0,
      );
    },
  );
};

const firstTrip = async browser => {
  await run(
    browser,
    'first trip',
    { size: PHONE, store: {} },
    async ({ page, stop, run: js, sim }) => {
      await stop('kaptajn');
      for (const answer of [lines.QUAY.whatHappened, lines.QUAY.whatNow])
        await page.locator('.dialogue:not(.ud) .dialogue-knap', { hasText: answer }).click();
      await page.locator('.dialogue-knap[data-valg="los"]').click();
      check(
        'film: can be skipped',
        await comesTrue(page.waitForSelector('.film-spring', { timeout: 30000 })),
      );
      await islandsPopUp(page);
      await page.locator('.film-spring').dispatchEvent('click');
      await page.waitForSelector('body[data-sted="hav"]', { timeout: 30000 });
      await sim(1);
      const before = await js('[at.x, at.z]');
      await js('v.start(), 1');
      await page.evaluate(() => {
        const canvas = document.querySelector('#laerred');
        const x = innerWidth / 2;
        const y = innerHeight * 0.75;
        const send = (type, dy) =>
          canvas.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 7,
              pointerType: 'touch',
              clientX: x,
              clientY: y + dy,
              bubbles: true,
            }),
          );
        send('pointerdown', 0);
        for (let i = 1; i <= 8; i++) send('pointermove', -10 * i);
      });
      check(
        'first trip: a finger drag sails',
        await comesTrue(
          page.waitForFunction(
            ([x, z]) =>
              Math.hypot(window.havet.voyage().at.x - x, window.havet.voyage().at.z - z) > 3,
            before,
          ),
        ),
      );
    },
  );
};

const atSea = async browser => {
  const store = stored({ done: { fyr: {} }, found: ['havn', 'fyr', 'ost', 'sael'] }, 75);
  await run(browser, 'at sea', { size: PHONE, store }, async t => {
    const { page, cast, run: js, sim, put, dock, pick, offered, card, shut, text, prompt } = t;
    await cast();
    await put(0, -60, 0, 0);
    await sim(1);
    await page.click('#knap-kort');
    await card();
    await page.locator('dialog[open] .kort-raekke', { hasText: 'Fyret' }).click();
    await page.locator('dialog[open] .kort-valg button').first().click();
    await page.waitForSelector('dialog[open]', { state: 'detached' });
    const far = `Math.hypot(at.x - v.places.get('fyr').dock.x, at.z - v.places.get('fyr').dock.z)`;
    check('autopilot: reaches Fyret', await sim(60, `${far} < 14`), await js(far));
    check('landing prompt at Fyret', await offered('land'), await prompt());
    await put(0, -90, 0, 0);
    await sim(1);
    await page.click('#maal');
    await card();
    check(
      '"Hvad nu?" opens with a course button',
      (await text('dialog[open]')).includes(lines.WHAT_NOW.course),
    );
    await page.locator('dialog[open] button', { hasText: lines.WHAT_NOW.course }).click();
    await page.waitForSelector('dialog[open]', { state: 'detached' });
    check('"Sæt kurs" sails by itself', await js('v.pilot.active'));
    await js('v.takeOver(), 1');
    await put(0, -90, 0, 0);
    await js(`(window.said = new Set(), v.help.event(), 1)`);
    const listen = `(window.said.add(document.querySelector('#radio-status').textContent), [...window.said].some(s => s.includes(${JSON.stringify(lines.STUCK.gull)})))`;
    check('help: the gull after a while', await sim(100, listen));
    check('help: then "Vis vej"', await offered('vis', 100), await prompt());
    await pick('vis');
    check('help: "Vis vej" sails there', await js('v.pilot.active'));
    await js('v.takeOver(), 1');
    await page.locator('#knap-kikkert').dispatchEvent('click');
    check('binoculars: on', await js('v.glasses.on'));
    await page.locator('#knap-kikkert').dispatchEvent('click');
    check('binoculars: off', !(await js('v.glasses.on')));
    await page.click('#ost-chip');
    await card();
    check('board at sea', (await text('dialog[open] h2')).includes(lines.BOARD.title));
    await shut();
    await put(60, -240, 0, 0);
    await js('(v.stall.put({ x: 60, z: -252 }), 1)');
    check('stall: offered', await pick('varer'), await prompt());
    await card();
    check('stall: shop opens', (await text('dialog[open]')).includes('oste'));
    await shut();
    await js(`(v.onCard('flaske', v.sixes.visits[0]), 1)`);
    await card();
    check(
      'bottle: letter with a link to Bollekortet',
      (await page.locator('dialog[open] a[href*="/kort/#"]').count()) > 0,
    );
    await shut();
    await js(`(v.onCard('postkort'), 1)`);
    await card();
    check('postcard: opens with buttons', (await page.locator('dialog[open] button').count()) > 1);
    const drawn = () => js('v.ocean.stage.renderer.info.render.frame');
    await page.waitForTimeout(300);
    const before = await drawn();
    await page.waitForTimeout(300);
    const resting = await drawn();
    await page.setViewportSize({ width: 1000, height: 700 });
    await page.waitForTimeout(300);
    const after = await drawn();
    check(
      'behind a card the sea rests, and is drawn once more in a new size',
      before === resting && after > resting,
      { before, resting, after },
    );
    await shut();
    await page.click('#knap-hjem');
    await page.waitForSelector('body[data-sted="kaj"]');
    check('back to the quay', await page.locator('.kaj').isVisible());
    await dock('havn');
  });
  await run(
    browser,
    'reduced motion',
    { size: PHONE, still: true, store: stored({}) },
    async ({ page, run: js, cast }) => {
      check('reduced motion: the quay is calm', (await page.locator('.kaj.ro').count()) === 1);
      await cast();
      check('reduced motion: the sea starts', await js('v.at !== null'));
      check('reduced motion: no card film left', !(await page.locator('.film-spring').count()));
    },
  );
  await run(
    browser,
    'night at sea',
    { size: PHONE, night: true, store: stored({}) },
    async ({ page, run: js, cast }) => {
      await cast();
      check('night: the sea starts at night', await js('v.night === true'));
      await page.evaluate(() => document.documentElement.classList.remove('dark'));
      check(
        'night switch at sea',
        await comesTrue(page.waitForFunction(() => window.havet.voyage().night === false)),
      );
    },
  );
};

for (const engine of ['chromium', 'webkit']) {
  begin(engine);
  const browser = await launch(engine);
  await Promise.all([
    strict(browser),
    captain(browser),
    quay(browser).then(() => firstTrip(browser)),
    atSea(browser),
  ]);
  if (engine === 'chromium') await Promise.all([keyboard(browser, run), noDepth(browser, run)]);
  await calls(browser);
  await run(browser, 'gull on the mast', { size: PHONE, store: stored({}) }, gullOnMast);
  await browser.close();
}
finish();

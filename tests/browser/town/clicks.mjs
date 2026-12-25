import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8795').replace(/\/$/, '');
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, typeof info === 'string' ? info : JSON.stringify(info));
  }
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const fresh = async (browser, options, { met = true, dark = false } = {}) => {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(
    ({ met, dark }) => {
      localStorage.setItem('bmo-rum', '1');
      if (dark) localStorage.setItem('bmo-mode', 'dark');
      if (sessionStorage.getItem('proeve')) return;
      sessionStorage.setItem('proeve', '1');
      for (const key of ['bmo-by', 'bmo-holger-hej', 'bmo-herold']) localStorage.setItem(key, '1');
      if (met) for (const key of ['bmo-lulu', 'bmo-vogter']) localStorage.setItem(key, '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      sessionStorage.setItem('bmo-nyhed-vist', '1');
    },
    { met, dark },
  );
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message.slice(0, 160)));
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await sleep(1500);
  return { context, page };
};

const settle = page =>
  page.evaluate(
    () =>
      new Promise(resolve => {
        const strip = document.querySelector('.gade-strip');
        const walker = document.querySelector('.bollenaut');
        const limit = performance.now() + 9000;
        let seen = '',
          since = performance.now();
        const timer = setInterval(() => {
          const now = performance.now();
          const state = `${Math.round(strip.scrollLeft)} ${Math.round(walker.getBoundingClientRect().left)}`;
          if (state !== seen) {
            seen = state;
            since = now;
          }
          if (now - since > 600 || now > limit) {
            clearInterval(timer);
            resolve();
          }
        }, 50);
      }),
  );

const stand = async (page, selector) => {
  await page.evaluate(selector => {
    const stops = [...document.querySelectorAll('.univers-kort .uk')];
    const index = stops.indexOf(document.querySelector(selector));
    return import('/assets/js/street/street.js').then(module => module.walkTo(index));
  }, selector);
  await settle(page);
};

const speech = page =>
  page.evaluate(() => {
    const box = document.querySelector('.dialogue');
    return box ? box.textContent.replace(/\s+/g, ' ').trim() : '';
  });

const ring = page =>
  page.evaluate(() => {
    const element = document.activeElement;
    const style = getComputedStyle(element);
    return {
      on: element.className || element.tagName,
      ring: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
    };
  });

const press = (page, phone, x, y) => (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));

const middleOf = (page, selector, down) =>
  page.evaluate(
    ({ selector, down }) => {
      const strip = document.querySelector('.gade-strip');
      const box = () => document.querySelector(selector).getBoundingClientRect();
      const middle = () => box().left + box().width / 2;
      if (middle() < 30 || middle() > innerWidth - 30)
        strip.scrollLeft += middle() - innerWidth / 2;
      return new Promise(resolve =>
        setTimeout(() => resolve([middle(), box().top + box().height * down, innerWidth]), 700),
      );
    },
    { selector, down },
  );

const cave = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options);
  await page.keyboard.press('End');
  await settle(page);
  const [x, y, width] = await page.evaluate(() => {
    const strip = document.querySelector('.gade-strip');
    const arch = [...document.querySelectorAll('.afgrund use')].find(use =>
      use.getAttribute('href').endsWith('#tp-afgrund-hule'),
    );
    const box = () => arch.getBoundingClientRect();
    if (box().left + box().width / 2 > innerWidth - 20)
      strip.scrollLeft += box().left + box().width / 2 - innerWidth / 2;
    return new Promise(resolve =>
      setTimeout(
        () => resolve([box().left + box().width / 2, box().top + box().height * 0.6, innerWidth]),
        700,
      ),
    );
  });
  check(`${tag} cave: in view from the gate`, x > 0 && x < width, { x, width });
  const target = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.closest('a, button')?.className ?? 'none',
    [x, y],
  );
  check(`${tag} cave: its middle is a way in`, target.includes('flugt-skilt'), target);
  await press(page, phone, x, y);
  const started = await page
    .waitForFunction(
      () => ['playing', 'flugt'].every(name => document.documentElement.classList.contains(name)),
      null,
      { timeout: 10000 },
    )
    .then(
      () => true,
      () => false,
    );
  check(`${tag} cave: a click on it starts the game`, started);
  check(`${tag} cave: no errors`, page.errors.length === 0, page.errors.join('|'));
  await context.close();
};

const keepers = async (browser, options, tag, phone) => {
  for (const met of [false, true]) {
    const name = met ? 'met before' : 'first time';
    const { context, page } = await fresh(browser, options, { met });
    await stand(page, '.h-tek');
    if ((await speech(page)) !== '') {
      await page.keyboard.press('Escape');
      await sleep(600);
    }
    const [lx, ly] = await middleOf(page, '.lulu use', 0.6);
    for (const turn of ['a click', 'the next click']) {
      await press(page, phone, lx, ly);
      await sleep(900);
      const said = await speech(page);
      check(`${tag} Lulu, ${name}: ${turn} opens the talk`, said.startsWith('Lulu'), said);
      if (turn === 'a click') {
        await page.keyboard.press('Escape');
        await sleep(600);
        check(`${tag} Lulu, ${name}: Escape closes it`, (await speech(page)) === '');
        check(`${tag} Lulu, ${name}: no ring after a click`, !(await ring(page)).ring);
      }
    }
    await page.evaluate(() =>
      import('/assets/js/street/street.js').then(module => module.walkTo(module.currentStop() + 2)),
    );
    await settle(page);
    check(`${tag} Lulu, ${name}: walking on closes it`, (await speech(page)) === '');
    await stand(page, '.h-kiosk');
    const [vx, vy, width] = await middleOf(page, '.vogter use', 0.6);
    check(`${tag} Vogteren, ${name}: in view`, vx > 0 && vx < width, { vx, width });
    for (const turn of ['a click', 'the next click']) {
      await press(page, phone, vx, vy);
      await sleep(900);
      const said = await speech(page);
      check(`${tag} Vogteren, ${name}: ${turn} opens the talk`, said.startsWith('Vogteren'), said);
      await page.keyboard.press('Escape');
      await sleep(600);
    }
    check(`${tag} keepers, ${name}: no errors`, page.errors.length === 0, page.errors.join('|'));
    await context.close();
  }
};

const ownWords = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options, { met: false });
  await stand(page, '.h-tek');
  await page.waitForSelector('.dialogue', { timeout: 6000 }).catch(() => {});
  await sleep(900);
  check(`${tag} Lulu speaks first on the first visit`, (await speech(page)).startsWith('Lulu'));
  const [x, y] = await middleOf(page, '.lulu use', 0.6);
  await press(page, phone, x, y);
  await sleep(500);
  check(
    `${tag} Lulu: a click while she talks keeps the talk`,
    (await speech(page)).startsWith('Lulu'),
  );
  await page.keyboard.press('Escape');
  await sleep(700);
  const after = await ring(page);
  check(`${tag} Lulu: no ring when that talk closes`, !after.ring && after.on === 'BODY', after);
  check(`${tag} Lulu: no errors`, page.errors.length === 0, page.errors.join('|'));
  await context.close();
};

const gameCards = async (browser, options, tag, dark) => {
  const { context, page } = await fresh(browser, options, { dark });
  await page.evaluate(async () => {
    const { loadGame } = await import('/assets/js/games/loader.js');
    const { startGame } = await import('/assets/js/games/session.js');
    const { loadedGames } = await import('/assets/js/core/state.js');
    await loadGame('flugt');
    await loadedGames.flugt.ready;
    startGame('flugt');
  });
  await sleep(500);
  await page.keyboard.press('Space');
  await sleep(300);
  await page.keyboard.press('Escape');
  await sleep(500);
  const paused = await ring(page);
  check(`${tag} pause: the button has focus`, paused.on.includes('go-on'), paused);
  check(`${tag} pause: no ring after playing with keys`, !paused.ring, paused);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('.over').hidden, null, {
    timeout: 45000,
  });
  for (const key of ['ArrowUp', 'ArrowRight']) {
    await page.keyboard.press(key);
    await sleep(60);
  }
  await sleep(900);
  const over = await ring(page);
  if (over.on.includes('again'))
    check(`${tag} game over: no ring after playing with keys`, !over.ring, over);
  else check(`${tag} game over: the name field or the button has focus`, over.on !== 'BODY', over);
  if (browser.browserType().name() === 'chromium') {
    await page.keyboard.press('Tab');
    await sleep(150);
    const tabbed = await ring(page);
    check(`${tag} game over: Tab shows the ring`, tabbed.ring, tabbed);
  }
  check(`${tag} game cards: no errors`, page.errors.length === 0, page.errors.join('|'));
  await context.close();
};

const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));
const kiosk = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options);
  await stand(page, '.h-kiosk');
  const sign = await page.evaluate(() =>
    document.querySelector('.h-kiosk span').textContent.replace(/\s+/g, ' ').trim(),
  );
  check(`${tag} Kiosken: the sign sells hats`, sign === 'Seje hatte for ost', sign);
  await (phone ? page.locator('.h-kiosk').tap() : page.locator('.h-kiosk').click());
  await page.waitForSelector('#kiosk:not([hidden])');
  await filmOver(page);
  await sleep(700);
  const text = await page.evaluate(() => document.querySelector('#kiosk').textContent);
  check(`${tag} Kiosken: nothing about the newsletter`, !/nyhedsbrev|indbakke/i.test(text));
  await page.keyboard.press('Escape');
  await sleep(100);
  await filmOver(page);
  await sleep(600);
  await (phone ? page.locator('.brev').tap() : page.locator('.brev').click());
  await page.waitForSelector('#nyhed:not([hidden])');
  check(`${tag} the envelope opens the newsletter`, true);
  check(`${tag} Kiosken: no errors`, page.errors.length === 0, page.errors.join('|'));
  await context.close();
};

(async () => {
  const setups = [
    ['chromium 1440', chromium, { viewport: { width: 1440, height: 900 } }, false],
    ['webkit 1440', webkit, { viewport: { width: 1440, height: 900 } }, false],
    ['webkit iPhone', webkit, { ...devices['iPhone 13'] }, true],
    ['chromium phone', chromium, { ...devices['Pixel 7'] }, true],
  ];
  for (const [tag, engine, options, phone] of setups) {
    const browser = await engine.launch();
    try {
      await cave(browser, options, tag, phone);
      await keepers(browser, options, tag, phone);
      await ownWords(browser, options, tag, phone);
      await kiosk(browser, options, tag, phone);
      if (!phone)
        for (const dark of [false, true])
          await gameCards(browser, options, `${tag} ${dark ? 'dark' : 'light'}`, dark);
    } catch (error) {
      check(`${tag} crashed`, false, error.message.split('\n')[0]);
    }
    await browser.close();
  }
  console.log(`klik_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

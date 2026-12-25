import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8865').replace(/\/$/, '');
const REF = (process.argv[3] || 'http://127.0.0.1:8869').replace(/\/$/, '');
const ONLY = process.argv[4] || '';
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition opt-in disabled|Transition was skipped/;
const STOPS = 17;
const SIZES = [
  { name: '1440', engine: 'chromium', options: { viewport: { width: 1440, height: 900 } } },
  { name: '1024', engine: 'chromium', options: { viewport: { width: 1024, height: 768 } } },
  { name: '390', engine: 'webkit', options: devices['iPhone 13'] },
  {
    name: '320',
    engine: 'chromium',
    options: { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true },
  },
];
const DESK = { viewport: { width: 1440, height: 900 } };
const PHONE = devices['iPhone 13'];

const policyFor = html => {
  const hashes = tag =>
    [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))]
      .map(match => `'sha256-${crypto.createHash('sha256').update(match[1]).digest('base64')}'`)
      .join(' ');
  return POLICY.replace("script-src 'self'", `script-src 'self' ${hashes('script')}`).replace(
    "style-src 'self'",
    `style-src 'self' ${hashes('style')}`,
  );
};

let ok = 0;
let fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, typeof info === 'string' ? info : JSON.stringify(info));
  }
};
const wait = (page, ms) => page.waitForTimeout(ms);
const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));
const want = part => !ONLY || ONLY.split(',').includes(part);

const open = async (
  browser,
  options,
  { base = BASE, dark = false, calm = false, first = false, seed = {} } = {},
) => {
  const context = await browser.newContext({
    ...options,
    reducedMotion: calm ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(
    ({ dark, first, seed }) => {
      if (location.protocol === 'data:') return;
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
      );
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('bmo-rum', '1');
      if (!first) localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      localStorage.setItem('bmo-holger-hej', '1');
      localStorage.setItem('bmo-lulu', '1');
      localStorage.setItem('bmo-vogter', '1');
      if (dark) localStorage.setItem('bmo-mode', 'dark');
      for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
    },
    { dark, first, seed },
  );
  await context.route(/\/api\/(stat|samtykke)\.php/, route =>
    route.fulfill({ status: 204, body: '' }),
  );
  await context.route(/\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(base).origin || url.pathname.replace(/index\.html$/, '') !== '/')
      return route.fallback();
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        'content-security-policy': policyFor(await response.text()),
      },
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !TEARDOWN.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !TEARDOWN.test(e.message) && errors.push(e.message.slice(0, 200)));
  return { context, page, errors };
};

const load = async (page, base = BASE, hash = '') => {
  await page.goto(`${base}/${hash}`);
  await page.waitForSelector('.gade .hus');
  await page
    .waitForFunction(
      () =>
        !['velkomst', 'velk-port', 'velk-rejs'].some(name =>
          document.documentElement.classList.contains(name),
        ),
      null,
      { timeout: 15000 },
    )
    .catch(() => {});
  await wait(page, 1200);
};

const settle = page =>
  page.evaluate(
    () =>
      new Promise(done => {
        const strip = document.querySelector('.gade-strip');
        const walker = document.querySelector('.bollenaut');
        let last = '';
        let still = 0;
        let frames = 0;
        const tick = () => {
          const now = `${strip.scrollLeft}|${walker.getBoundingClientRect().left}`;
          still = now === last && !walker.classList.contains('gaar') ? still + 1 : 0;
          last = now;
          if (still >= 12 || ++frames > 900) done(frames);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );

const walkTo = async (page, index) => {
  await page.evaluate(i => import('/assets/js/street/street.js').then(m => m.walkTo(i)), index);
  await settle(page);
  await wait(page, 120);
};

const snapshot = page =>
  page.evaluate(() => {
    const round = value => Math.round(value * 10) / 10;
    const box = element => {
      const r = element.getBoundingClientRect();
      return [round(r.left), round(r.top), round(r.width), round(r.height)];
    };
    const section = document.querySelector('.gade');
    return {
      stop: section.dataset.stop,
      scroll: round(document.querySelector('.gade-strip').scrollLeft),
      walker: box(document.querySelector('.bollenaut')),
      dusk: getComputedStyle(document.querySelector('.skumring')).opacity,
      skyline: getComputedStyle(document.querySelector('.gade-skyline')).opacity,
      props: [...document.querySelectorAll('.gade-forgrund > *')].map(prop => [
        prop.getAttribute('class'),
        getComputedStyle(prop).display,
        ...box(prop),
      ]),
      cheese: [...document.querySelectorAll('.spil-ost .skive')]
        .map(slice => {
          const style = getComputedStyle(slice);
          return [slice.dataset.ost, style.left, style.bottom, style.width];
        })
        .sort((a, b) => (a[0] < b[0] ? -1 : 1)),
      prev: document.querySelector('.gade-pil.venstre').className,
      next: document.querySelector('.gade-pil.hoejre').className,
      castle: document.querySelector('.skyggeborg').getBoundingClientRect().right,
      vw: innerWidth,
    };
  });

const where = page =>
  page.evaluate(() => {
    const centre = element => {
      const r = element.getBoundingClientRect();
      return r.left + r.width / 2;
    };
    const land = document.querySelector('.afgrund').getBoundingClientRect();
    const root = document.documentElement.classList;
    return {
      walker: centre(document.querySelector('.bollenaut')),
      gate: centre(document.querySelector('.skygge-port')),
      sign: centre(document.querySelector('.flugt-skilt')),
      mouth: land.left + land.width * 0.912,
      land: [land.left, land.right],
      scroll: document.querySelector('.gade-strip').scrollLeft,
      dusk: +getComputedStyle(document.querySelector('.skumring')).opacity,
      inside: root.contains('afgrund-ind'),
      running: document.querySelector('.bollenaut').classList.contains('loeber'),
      next: document.querySelector('.gade-pil.hoejre').className,
      label: document.querySelector('.gade-pil.hoejre').getAttribute('aria-label'),
      stop: document.querySelector('.gade').dataset.stop,
      hash: location.hash,
      vw: innerWidth,
    };
  });

const violations = page =>
  page
    .evaluate(() => window.__csp || [])
    .then(list => list.filter(entry => !/^style-src-elem inline :\d+$/.test(entry)));

const hardRule = async (browsers, size, dark) => {
  const label = `rule ${size.name} ${dark ? 'night' : 'day'}`;
  const browser = await browsers(size.engine);
  const ref = await open(browser, size.options, { base: REF, dark });
  const own = await open(browser, size.options, { dark });
  await Promise.all([load(ref.page, REF), load(own.page)]);
  const scrolls = [];
  let earlier = [];
  for (let stop = 0; stop < STOPS; stop++) {
    await Promise.all([walkTo(ref.page, stop), walkTo(own.page, stop)]);
    const [a, b] = await Promise.all([snapshot(ref.page), snapshot(own.page)]);
    if (stop === STOPS - 1) {
      check(`${label}: the right arrow stays at the gate`, !b.next.includes('skjult'), b.next);
      a.next = b.next = '';
    }
    for (const key of ['castle', 'vw']) {
      delete a[key];
      delete b[key];
    }
    scrolls.push(b.scroll);
    delete a.scroll;
    delete b.scroll;
    const names = props => props.map(([name]) => name);
    check(
      `${label} stop ${stop}: the same props, sideways free`,
      JSON.stringify(names(a.props)) === JSON.stringify(names(b.props)),
      { ref: names(a.props), own: names(b.props) },
    );
    const left = b.cheese.map(slice => slice[0]);
    check(
      `${label} stop ${stop}: the cheese left only gets less, the gate's stays`,
      left.includes('gate') && (!earlier.length || left.every(id => earlier.includes(id))),
      { before: earlier, now: left },
    );
    earlier = left;
    delete a.props;
    delete b.props;
    delete a.cheese;
    delete b.cheese;
    for (const key of Object.keys(a)) {
      const same =
        key === 'walker'
          ? a[key].every((value, index) => Math.abs(value - b[key][index]) <= 0.5)
          : JSON.stringify(a[key]) === JSON.stringify(b[key]);
      check(`${label} stop ${stop}: ${key} as before`, same, { ref: a[key], own: b[key] });
    }
    if (stop === 0) {
      const bar = await own.page.evaluate(() => {
        const sperre = document.querySelector('.gade-sperre').getBoundingClientRect();
        const walker = document.querySelector('.bollenaut').getBoundingClientRect();
        return { left: sperre.left, right: sperre.right, walker: walker.left };
      });
      check(`${label} stop 0: the barricade stands left of him`, bar.right <= bar.walker + 2, bar);
    }
  }
  check(
    `${label}: stop 0 scrolls the barricade's room and every stop goes further`,
    scrolls[0] > 0 && scrolls.every((value, index) => index === 0 || value > scrolls[index - 1]),
    scrolls,
  );
  await own.page.keyboard.press('End');
  await settle(own.page);
  const end = await where(own.page);
  check(
    `${label}: End walks to the gate`,
    end.stop === '16' && Math.abs(end.walker - end.gate) < 2,
    end,
  );
  const chip = await own.page.evaluate(() => document.querySelector('.by-n')?.textContent || '');
  check(`${label}: the chip still counts 12 places`, /\/12$/.test(chip), chip);
  check(`${label}: no page errors`, own.errors.length === 0, own.errors.join('\n'));
  const csp = await violations(own.page);
  check(`${label}: no violations`, csp.length === 0, csp);
  await Promise.all([ref.context.close(), own.context.close()]);
};

const inGame = async page => {
  const shown = await page
    .waitForFunction(
      () =>
        ['playing', 'flugt'].every(name => document.documentElement.classList.contains(name)) &&
        !document.querySelector('.hud').hidden,
      null,
      { timeout: 9000 },
    )
    .then(() => true)
    .catch(() => false);
  const run = await page.evaluate(async () => {
    const { state } = await import('/assets/js/core/state.js');
    const from = state.game?.game?.tick ?? -1;
    await new Promise(resolve => setTimeout(resolve, 500));
    return { id: state.gameId, from, to: state.game?.game?.tick ?? -1 };
  });
  return shown && run.id === 'flugt' && run.to > run.from;
};

const atGate = async page => {
  await page.keyboard.press('End');
  await settle(page);
  await wait(page, 200);
};

const enteredBy = async (page, label, how) => {
  await atGate(page);
  const before = await where(page);
  check(`${label}: starts at the gate`, Math.abs(before.walker - before.gate) < 2, before);
  check(
    `${label}: the arrow at the gate reads Gå videre`,
    before.label === 'Gå videre',
    before.label,
  );
  await how();
  const done = await page
    .waitForFunction(() => document.documentElement.classList.contains('afgrund-ind'), null, {
      timeout: 9000,
    })
    .then(() => true)
    .catch(() => false);
  const after = await where(page);
  check(
    `${label}: ends in the cave mouth`,
    done && Math.abs(after.walker - after.mouth) < 3,
    after,
  );
  check(
    `${label}: the right arrow is gone at the mouth`,
    after.next.includes('skjult'),
    after.next,
  );
  check(
    `${label}: the dusk is deepest at the mouth`,
    Math.abs(after.dusk - 0.93) < 0.005,
    after.dusk,
  );
  return after;
};

const walkIn = async browsers => {
  {
    const label = 'walk in desk';
    const run = async how => {
      const s = await open(await browsers('chromium'), DESK);
      await load(s.page);
      await how(s);
      check(`${label}: ends in the game`, await inGame(s.page));
      check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
      check(`${label}: no violations`, (await violations(s.page)).length === 0);
      await s.context.close();
    };
    await run(async ({ page }) => {
      await enteredBy(page, `${label} held ArrowRight`, async () => {
        await page.keyboard.down('ArrowRight');
        const seen = await page
          .waitForFunction(
            () => document.querySelector('.bollenaut').classList.contains('loeber'),
            null,
            {
              timeout: 6000,
            },
          )
          .then(() => true)
          .catch(() => false);
        check(`${label}: he breaks into a run before the mouth`, seen);
        await wait(page, 4000);
        await page.keyboard.up('ArrowRight');
      });
    });
    await run(async ({ page }) => {
      await enteredBy(page, `${label} held arrow button`, async () => {
        const box = await page.locator('.gade-pil.hoejre').boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await wait(page, 5000);
        await page.mouse.up();
      });
    });
    await run(async ({ page }) => {
      await atGate(page);
      await page.keyboard.press('ArrowRight');
      await settle(page);
      const one = await where(page);
      check(
        `${label}: a tap of ArrowRight at the gate walks to the signpost`,
        !one.inside && Math.abs(one.walker - one.sign) < 3,
        one,
      );
      await page.keyboard.press('ArrowRight');
      const done = await page
        .waitForFunction(() => document.documentElement.classList.contains('afgrund-ind'), null, {
          timeout: 6000,
        })
        .then(() => true)
        .catch(() => false);
      check(`${label}: a tap from the signpost runs him in`, done);
    });
    await run(async ({ page }) => {
      await atGate(page);
      await page.locator('.gade-pil.hoejre').click();
      await settle(page);
      const one = await where(page);
      check(
        `${label}: a click on the arrow at the gate walks to the signpost`,
        !one.inside && Math.abs(one.walker - one.sign) < 3,
        one,
      );
      await enteredBy(page, `${label} signpost click`, () => page.locator('.flugt-skilt').click());
    });
    await run(async ({ page }) => {
      await atGate(page);
      await page.focus('.skygge-port');
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await settle(page);
      await page.keyboard.press('Tab');
      const focused = await page.evaluate(() => document.activeElement?.className || '');
      check(
        `${label}: Tab reaches the signpost after the gate`,
        focused === 'flugt-skilt',
        focused,
      );
      await settle(page);
      const one = await where(page);
      check(
        `${label}: focus on the signpost walks there`,
        Math.abs(one.walker - one.sign) < 3,
        one,
      );
      await page.keyboard.press('Enter');
      const done = await page
        .waitForFunction(() => document.documentElement.classList.contains('afgrund-ind'), null, {
          timeout: 6000,
        })
        .then(() => true)
        .catch(() => false);
      check(`${label}: Enter on the signpost runs him in`, done);
    });
  }
  {
    const label = 'walk in iphone';
    const s = await open(await browsers('webkit'), PHONE);
    await load(s.page);
    await atGate(s.page);
    const gate = await where(s.page);
    check(
      `${label}: the arrow reads Gå videre at the gate`,
      gate.label === 'Gå videre' && !gate.next.includes('skjult'),
      gate,
    );
    await s.page.locator('.gade-pil.hoejre').tap();
    await settle(s.page);
    const one = await where(s.page);
    check(
      `${label}: a tap on the arrow walks to the signpost`,
      Math.abs(one.walker - one.sign) < 3 && !one.inside,
      one,
    );
    await s.page.locator('.flugt-skilt').tap();
    const done = await s.page
      .waitForFunction(() => document.documentElement.classList.contains('afgrund-ind'), null, {
        timeout: 6000,
      })
      .then(() => true)
      .catch(() => false);
    check(`${label}: a tap on the signpost runs him in`, done);
    check(`${label}: ends in the game`, await inGame(s.page));
    check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
    check(`${label}: no violations`, (await violations(s.page)).length === 0);
    await s.context.close();
  }
  {
    const label = 'walk in drag';
    const s = await open(await browsers('chromium'), PHONE);
    await load(s.page);
    const cdp = await s.context.newCDPSession(s.page);
    await enteredBy(s.page, label, async () => {
      const point = x => [{ x, y: 420, id: 1 }];
      for (let round = 0; round < 8; round++) {
        if (await s.page.evaluate(() => document.documentElement.classList.contains('afgrund-ind')))
          break;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(340) });
        for (let i = 1; i <= 30; i++) {
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: point(340 - i * 10),
          });
          await wait(s.page, 24);
        }
        await wait(s.page, 200);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await wait(s.page, 300);
      }
    });
    check(`${label}: ends in the game`, await inGame(s.page));
    check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
    await s.context.close();
  }
};

const noAccident = async browsers => {
  {
    const label = 'fling desk';
    const s = await open(await browsers('chromium'), DESK);
    await load(s.page);
    for (let n = 0; n < 10; n++) {
      await atGate(s.page);
      await s.page.mouse.move(700, 500);
      for (let i = 0; i < 70; i++) {
        await s.page.mouse.wheel(Math.max(1, 120 * Math.pow(0.95, i)), 0);
        await wait(s.page, 12);
      }
      await settle(s.page);
      const after = await where(s.page);
      check(
        `${label} ${n}: the fling ends at the signpost at most, no game`,
        !after.inside && after.walker <= after.sign + 2 && after.walker > after.gate,
        after,
      );
    }
    await atGate(s.page);
    await s.page.mouse.move(700, 500);
    for (let i = 0; i < 20; i++) {
      await s.page.mouse.wheel(0, 100);
      await wait(s.page, 100);
    }
    await settle(s.page);
    const notch = await where(s.page);
    check(
      `${label}: a fast spin of the wheel stops at the signpost`,
      !notch.inside && Math.abs(notch.walker - notch.sign) < 3,
      notch,
    );
    await atGate(s.page);
    await s.page.keyboard.down('ArrowRight');
    await wait(s.page, 700);
    await s.page.keyboard.up('ArrowRight');
    await settle(s.page);
    const coast = await where(s.page);
    check(
      `${label}: letting go of the key never carries him past the signpost`,
      !coast.inside && coast.walker <= coast.sign + 2,
      coast,
    );
    await atGate(s.page);
    await s.page.mouse.move(700, 500);
    await s.page.mouse.wheel(0, 100);
    await settle(s.page);
    await wait(s.page, 400);
    await s.page.mouse.wheel(0, 100);
    check(`${label}: a new notch at the signpost goes in`, await inGame(s.page));
    check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
    await s.context.close();
  }
  {
    const label = 'swipe phone';
    const s = await open(await browsers('chromium'), PHONE);
    await load(s.page);
    const cdp = await s.context.newCDPSession(s.page);
    const point = x => [{ x, y: 420, id: 1 }];
    for (let n = 0; n < 10; n++) {
      await atGate(s.page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(330) });
      for (let i = 1; i <= 6; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: point(330 - i * 45),
        });
        await wait(s.page, 16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await settle(s.page);
      const after = await where(s.page);
      check(
        `${label} ${n}: a let-go swipe from the gate stops before the mouth`,
        !after.inside && after.walker <= after.sign + 2,
        after,
      );
    }
    await s.page.evaluate(() => (location.hash = '#bolleflugten'));
    await wait(s.page, 300);
    await settle(s.page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(330) });
    for (let i = 1; i <= 6; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: point(330 - i * 45),
      });
      await wait(s.page, 16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    check(`${label}: a swipe from the signpost goes in`, await inGame(s.page));
    check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
    await s.context.close();
  }
};

const address = async browsers => {
  for (const [label, name, options] of [
    ['address desk', 'chromium', DESK],
    ['address iphone', 'webkit', PHONE],
  ]) {
    const browser = await browsers(name);
    {
      const s = await open(browser, options);
      await load(s.page, BASE, '#bolleflugten');
      await settle(s.page);
      const at = await where(s.page);
      check(
        `${label}: a returning visitor with #bolleflugten stands at the signpost`,
        Math.abs(at.walker - at.sign) < 3 && !at.inside,
        at,
      );
      check(`${label}: and the dusk is deep there`, at.dusk > 0.9, at.dusk);
      await s.context.close();
    }
    {
      const s = await open(browser, options);
      await load(s.page);
      await s.page.evaluate(() => (location.hash = '#bolleflugten'));
      await wait(s.page, 600);
      await settle(s.page);
      const at = await where(s.page);
      check(
        `${label}: #bolleflugten typed in the town walks to the signpost`,
        Math.abs(at.walker - at.sign) < 3 && !at.inside,
        at,
      );
      check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
      await s.context.close();
    }
    {
      const s = await open(browser, options, { first: true });
      await s.page.goto(`${BASE}/#bolleflugten`);
      await s.page.waitForSelector('.gade .hus', { state: 'attached' });
      await wait(s.page, 800);
      const first = await s.page.evaluate(() => ({
        welcome: document.documentElement.classList.contains('velkomst'),
        hash: location.hash,
      }));
      check(
        `${label}: a first visit with #bolleflugten still gets the welcome`,
        first.welcome && first.hash === '#bolleflugten',
        first,
      );
      await s.context.close();
    }
  }
  {
    const label = 'address kasino';
    const s = await open(await browsers('chromium'), DESK, {
      seed: {
        'bmo-ostebank': '0',
        'bmo-by-ost': JSON.stringify(['gate', ...Array.from({ length: 15 }, (_, i) => `g${i}`)]),
        'bmo-by-fest': JSON.stringify({ by: 1, ost: 1 }),
      },
    });
    await load(s.page);
    await walkTo(s.page, 5);
    await s.page.locator('button[data-gade="#spil"]').click();
    await filmOver(s.page);
    await wait(s.page, 1600);
    const link = s.page.locator('#spil .sats-vej');
    if (await link.count()) {
      await link.click();
      await wait(s.page, 900);
      await settle(s.page);
      const at = await where(s.page);
      check(
        `${label}: Vis vej in Kasinoet walks him to the signpost`,
        Math.abs(at.walker - at.sign) < 3 && !at.inside,
        at,
      );
    } else check(`${label}: Vis vej is in the menu`, false);
    check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
    await s.context.close();
  }
  {
    const label = 'signpost record';
    const s = await open(await browsers('chromium'), DESK);
    await load(s.page);
    const none = await s.page.evaluate(() => document.querySelector('.flugt-skilt span').hidden);
    check(`${label}: no record line before a run`, none);
    await s.page.evaluate(() => {
      localStorage.setItem('bmo-flugt-rekord', '412');
      document.dispatchEvent(
        new CustomEvent('spil:slut', {
          detail: { id: 'flugt', score: 412, best: 412, record: true },
        }),
      );
    });
    const line = await s.page.evaluate(() => {
      const span = document.querySelector('.flugt-skilt span');
      return span.hidden ? '' : span.textContent;
    });
    check(`${label}: Rekord 412 m after a run`, line === 'Rekord 412 m', line);
    const name = await s.page.evaluate(() => document.querySelector('.flugt-skilt b').textContent);
    check(`${label}: the board reads Bolleflugten`, name === 'Bolleflugten', name);
    await s.context.close();
    const back = await open(await browsers('chromium'), DESK, {
      seed: { 'bmo-flugt-rekord': '87' },
    });
    await load(back.page);
    const kept = await back.page.evaluate(
      () => document.querySelector('.flugt-skilt span').textContent,
    );
    check(`${label}: the record is read on load`, kept === 'Rekord 87 m', kept);
    await back.context.close();
  }
};

const BOT = fs.readFileSync(path.join(ROOT, 'tests/support/flugt-bot.mjs'), 'utf8');

const hook = async page => {
  await page
    .context()
    .route(`${BASE}/__flugt_bot.mjs`, route =>
      route.fulfill({ status: 200, contentType: 'text/javascript', body: BOT }),
    );
  await page.evaluate(async () => {
    if (window.__t) return;
    const [{ loadedGames, state }, bank, sim, bot] = await Promise.all([
      import('/assets/js/core/state.js'),
      import('/assets/js/cheese/bank.js'),
      import('/assets/js/games/sim/flugt.js'),
      import('/__flugt_bot.mjs'),
    ]);
    const t = (window.__t = { state, bank, sim, bot, botOn: false, log: [], entry: null });
    for (const name of ['spil:start', 'spil:forlad', 'spil:hjem', 'ost:hjem'])
      document.addEventListener(name, event => {
        if (name === 'spil:start' && t.entry === null) t.entry = bank.cheeseBank();
        t.log.push({ name, at: performance.now(), detail: event.detail, bank: bank.cheeseBank() });
      });
    const walker = document.querySelector('.bollenaut');
    const street = document.querySelector('.gade');
    const follow = () => {
      if (!t.flight) return;
      const box = walker.getBoundingClientRect();
      const cave = document.querySelector('.afgrund').getBoundingClientRect();
      const flare = document.querySelector('.afgrund-glimt');
      const turn = walker
        .getAnimations()
        .find(a => a instanceof Animation && a.effect.getKeyframes().some(k => k.transform));
      t.flight.push({
        at: performance.now(),
        x: (box.left + box.width / 2 - cave.left) / cave.width,
        up: +walker.style.getPropertyValue('--hy') / walker.offsetHeight,
        seen: getComputedStyle(walker).visibility === 'visible',
        size: turn ? new DOMMatrix(getComputedStyle(walker).transform) : null,
        flare: +getComputedStyle(flare).opacity,
        landed: t.landed,
      });
      requestAnimationFrame(follow);
    };
    document.addEventListener('spil:hjem', () => {
      t.flight = [];
      t.landed = false;
      requestAnimationFrame(follow);
    });
    street.addEventListener('gade:landet', () => (t.landed = true));
    document.addEventListener('ost:hjem', () => {
      t.path = t.flight?.map(({ size, ...f }) => ({
        ...f,
        size: size && Math.hypot(size.a, size.b),
      }));
      t.flight = null;
    });
    const loop = () => {
      const view = loadedGames.flugt;
      const game = state.game && state.game.game;
      if (t.botOn && view && game && !game.over && !state.paused) {
        if (t.playing !== game) {
          t.playing = game;
          t.brain = bot.createBot(sim);
        }
        for (const code of t.brain.decide(game)) {
          if (code === 'd')
            view.down({ pointerId: 1, clientX: 10, clientY: 10, pointerType: 'touch' });
          else if (code === 'e') view.up({ pointerId: 1, clientX: 10, clientY: 10 });
        }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
};

const goIn = async (page, phone) => {
  await atGate(page);
  await page.evaluate(() => (window.__t.entry = null));
  if (phone) await page.locator('.flugt-skilt').tap();
  else await page.locator('.flugt-skilt').click();
  return inGame(page);
};

const crash = page =>
  page
    .waitForFunction(() => window.__t.state.mode === 'over', null, { timeout: 40000 })
    .then(() => wait(page, 700))
    .then(() => true)
    .catch(() => false);

const homeDone = (page, timeout = 8000) =>
  page
    .waitForFunction(() => window.__t.log.some(entry => entry.name === 'ost:hjem'), null, {
      timeout,
    })
    .then(() => wait(page, 600))
    .then(() => true)
    .catch(() => false);

const home = page =>
  page.evaluate(() => {
    const t = window.__t;
    const root = document.documentElement.classList;
    const centre = s => {
      const r = document.querySelector(s).getBoundingClientRect();
      return r.left + r.width / 2;
    };
    const homes = t.log.filter(entry => entry.name === 'ost:hjem');
    const hjem = t.log.filter(entry => entry.name === 'spil:hjem');
    const sign = document.querySelector('.flugt-skilt');
    const next = document.querySelector('.gade-pil.hoejre');
    const nextBox = next.getBoundingClientRect();
    const logo = document.querySelector('main > .logo').getBoundingClientRect();
    const dark = document.querySelector('.afgrund-dunkel');
    return {
      homes: homes.length,
      won: homes[0]?.detail.won,
      expected: Math.max(0, (homes[0]?.bank ?? 0) - (t.entry ?? 0)),
      xy: homes[0] && [homes[0].detail.x, homes[0].detail.y],
      hjem: hjem.length,
      took: homes[0] && hjem[0] ? Math.round(homes[0].at - hjem[0].at) : -1,
      walker: centre('.bollenaut'),
      sign: centre('.flugt-skilt'),
      classes: ['playing', 'flugt', 'afgrund-ind', 'afgrund-hjem', 'spilscene'].filter(name =>
        root.contains(name),
      ),
      hud: !document.querySelector('.hud').hidden,
      game: Boolean(t.state.game),
      mode: t.state.mode,
      dark: dark ? !dark.hidden : false,
      next: !next.classList.contains('skjult') && nextBox.right <= innerWidth && nextBox.left > 0,
      label: next.getAttribute('aria-label'),
      logo: logo.top >= 0,
      focus: document.activeElement === sign,
      ring: sign.matches(':focus-visible'),
      flugtState: Boolean(history.state?.flugt),
      hidden: document.querySelector('.bollenaut').classList.contains('afgrund-vaek'),
      stop: document.querySelector('.gade').dataset.stop,
    };
  });

const atHome = (label, h, { keyboard = false } = {}) => {
  check(`${label}: ost:hjem sent once`, h.homes === 1 && h.hjem === 1, h);
  check(`${label}: ost:hjem counts the cheese won`, h.won === h.expected && h.won >= 0, h);
  check(`${label}: he stands by the signpost`, Math.abs(h.walker - h.sign) < 2 && !h.hidden, h);
  check(
    `${label}: no game state left`,
    !h.classes.length && !h.hud && !h.game && h.mode === 'idle',
    h,
  );
  check(`${label}: chrome back, dark gone`, h.logo && !h.dark, h);
  check(`${label}: right arrow there, Gå videre`, h.next && h.label === 'Gå videre', h);
  check(`${label}: focus on the signpost`, h.focus && h.ring === keyboard, h);
  check(`${label}: history entry used up`, !h.flugtState, h);
};

const walkable = async (page, label, phone) => {
  if (phone) await page.locator('.gade-pil.venstre').tap();
  else await page.keyboard.press('ArrowLeft');
  await settle(page);
  const stop = await page.evaluate(() => document.querySelector('.gade').dataset.stop);
  check(`${label}: the street walks again`, stop === '16', stop);
};

const outOfTheCave = async (page, label) => {
  const path = await page.evaluate(() => window.__t.path || []);
  const seen = path.filter(f => f.seen);
  const air = seen.filter(f => !f.landed);
  const first = seen[0];
  const brief = {
    frames: path.length,
    first,
    last: seen[seen.length - 1],
    top: Math.max(0, ...air.map(f => f.up)),
    flare: Math.max(0, ...path.map(f => f.flare)),
  };
  check(
    `${label}: he comes out of the cave mouth`,
    first && Math.abs(first.x - 0.912) < 0.02,
    brief,
  );
  check(
    `${label}: small at first, full size before he lands`,
    first?.size < 0.6 && air.slice(-3).every(f => !f.size || f.size > 0.98),
    brief,
  );
  check(`${label}: an arc over the signpost's board`, brief.top > 1.4 && brief.top < 2.4, brief);
  check(
    `${label}: always towards the signpost`,
    seen.every((f, i) => !i || f.x <= seen[i - 1].x + 0.004),
    brief,
  );
  check(
    `${label}: the mouth lights up before he comes`,
    brief.flare > 0.8 && path.findIndex(f => f.flare > 0.3) < path.indexOf(first),
    brief,
  );
};

const gameLoop = async browsers => {
  for (const [engine, options, phone] of [
    ['chromium', DESK, false],
    ['webkit', PHONE, true],
  ]) {
    const label = `game ${phone ? 'iphone' : 'desk'}`;
    const s = await open(await browsers(engine), options);
    await load(s.page);
    await hook(s.page);
    check(`${label}: walks into the game`, await goIn(s.page, phone));
    await s.page.evaluate(() => (window.__t.botOn = true));
    await wait(s.page, 15000);
    const far = await s.page.evaluate(() => window.__t.state.game?.game?.score ?? -1);
    check(`${label}: the bot plays 15 s`, far > 0, far);
    await s.page.evaluate(() => (window.__t.botOn = false));
    check(`${label}: he crashes and the card shows`, await crash(s.page));
    const back = await s.page.evaluate(() => document.querySelector('.over .back').textContent);
    check(`${label}: the card reads Hjem til byen`, back === 'Hjem til byen', back);
    const again = phone ? s.page.locator('.again').tap() : s.page.locator('.again').click();
    await again;
    await wait(s.page, 600);
    const restarted = await s.page.evaluate(() => ({
      mode: window.__t.state.mode,
      main: getComputedStyle(document.querySelector('main')).visibility,
      classes: document.documentElement.className,
      hjem: window.__t.log.filter(entry => entry.name === 'spil:hjem').length,
    }));
    check(
      `${label}: Spil igen restarts without the street`,
      restarted.mode === 'play' && restarted.main === 'hidden' && !restarted.hjem,
      restarted,
    );
    check(`${label}: he crashes again`, await crash(s.page));
    const before = await s.page.evaluate(() => history.length);
    if (phone) await s.page.locator('.over .back').tap();
    else await s.page.locator('.over .back').click();
    check(`${label}: the way home ends`, await homeDone(s.page));
    const h = await home(s.page);
    atHome(label, h);
    await outOfTheCave(s.page, label);
    check(`${label}: the way home takes about 2 s`, h.took > 900 && h.took < 2600, h.took);
    const after = await s.page.evaluate(() => history.length);
    check(`${label}: history length unchanged`, after === before, [before, after]);
    await walkable(s.page, label, phone);
    check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
    check(`${label}: no violations`, (await violations(s.page)).length === 0);
    await s.context.close();
  }
};

const backWay = async browsers => {
  for (const [engine, options, phone] of [
    ['chromium', DESK, false],
    ['webkit', PHONE, true],
  ]) {
    for (const onCard of [false, true]) {
      const label = `back ${phone ? 'iphone' : 'desk'} ${onCard ? 'on the card' : 'in play'}`;
      const s = await open(await browsers(engine), options);
      await s.page.goto('data:text/html,<p>start</p>');
      await load(s.page);
      await hook(s.page);
      const length = await s.page.evaluate(() => history.length);
      check(`${label}: walks into the game`, await goIn(s.page, phone));
      const pushed = await s.page.evaluate(() => [history.length, location.hash]);
      check(
        `${label}: one history entry with the address`,
        pushed[0] === length + 1 && pushed[1] === '#bolleflugten',
        pushed,
      );
      if (onCard) check(`${label}: he crashes`, await crash(s.page));
      else await wait(s.page, 1500);
      await s.page.goBack();
      check(`${label}: the short way home ends`, await homeDone(s.page, 4000));
      const h = await home(s.page);
      atHome(label, h);
      await outOfTheCave(s.page, label);
      check(`${label}: short way is quick`, h.took >= 0 && h.took < 1300, h.took);
      const url = await s.page.evaluate(() => location.pathname);
      check(`${label}: still on the page`, url === '/', url);
      await s.page.goBack();
      await wait(s.page, 800);
      check(
        `${label}: a second Back leaves the page`,
        s.page.url().startsWith('data:'),
        s.page.url(),
      );
      check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
      await s.context.close();
    }
  }
};

const otherWays = async browsers => {
  {
    const label = 'pause desk';
    const s = await open(await browsers('chromium'), DESK);
    await s.page.goto('data:text/html,<p>start</p>');
    await load(s.page);
    await hook(s.page);
    check(`${label}: walks into the game`, await goIn(s.page, false));
    await wait(s.page, 800);
    await s.page.keyboard.press('Escape');
    await wait(s.page, 300);
    const paused = await s.page.evaluate(() => [
      !document.querySelector('.pause').hidden,
      document.querySelector('.pause .quit').textContent,
    ]);
    check(
      `${label}: Esc pauses, the card reads Hjem til byen`,
      paused[0] && paused[1] === 'Hjem til byen',
      paused,
    );
    await s.page.locator('.pause .quit').click();
    check(`${label}: the way home ends`, await homeDone(s.page));
    atHome(label, await home(s.page));
    await s.page.goBack();
    await wait(s.page, 800);
    check(
      `${label}: Back afterwards leaves the page as before`,
      s.page.url().startsWith('data:'),
      s.page.url(),
    );
    check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
    await s.context.close();
  }
  {
    const label = 'esc on card desk';
    const s = await open(await browsers('chromium'), DESK);
    await load(s.page);
    await hook(s.page);
    check(`${label}: walks into the game`, await goIn(s.page, false));
    check(`${label}: he crashes`, await crash(s.page));
    await s.page.keyboard.press('Escape');
    await s.page
      .waitForFunction(() => window.__t.log.some(entry => entry.name === 'spil:hjem'), null, {
        timeout: 4000,
      })
      .catch(() => {});
    await wait(s.page, 250);
    await s.page.keyboard.press('Shift');
    await wait(s.page, 150);
    const h = await home(s.page);
    check(`${label}: a key skips to the end`, h.homes === 1 && !h.dark && !h.classes.length, h);
    atHome(label, h);
    check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
    await s.context.close();
  }
  {
    const label = 'keyboard card desk';
    const s = await open(await browsers('chromium'), DESK);
    await load(s.page);
    await hook(s.page);
    check(`${label}: walks into the game`, await goIn(s.page, false));
    check(`${label}: he crashes`, await crash(s.page));
    await s.page.locator('.over .back').focus();
    await s.page.keyboard.press('Enter');
    check(`${label}: the way home ends`, await homeDone(s.page));
    atHome(label, await home(s.page), { keyboard: true });
    await s.context.close();
  }
  {
    const label = 'tap skip iphone';
    const s = await open(await browsers('webkit'), PHONE);
    await load(s.page);
    await hook(s.page);
    check(`${label}: walks into the game`, await goIn(s.page, true));
    check(`${label}: he crashes`, await crash(s.page));
    await s.page.locator('.over .back').tap();
    await s.page
      .waitForFunction(() => window.__t.log.some(entry => entry.name === 'spil:hjem'), null, {
        timeout: 4000,
      })
      .catch(() => {});
    await wait(s.page, 200);
    await s.page.touchscreen.tap(195, 300);
    await wait(s.page, 150);
    const h = await home(s.page);
    check(`${label}: a tap skips to the end`, h.homes === 1 && !h.dark && !h.classes.length, h);
    atHome(label, h);
    check(
      `${label}: the tap opens nothing`,
      (await s.page.evaluate(() => location.pathname)) === '/',
    );
    check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
    await s.context.close();
  }
};

const calmWay = async browsers => {
  const label = 'reduced motion';
  const s = await open(await browsers('chromium'), DESK, { calm: true });
  await load(s.page);
  await hook(s.page);
  await atGate(s.page);
  await s.page.keyboard.press('ArrowRight');
  await settle(s.page);
  await wait(s.page, 500);
  const startAt = Date.now();
  await s.page.keyboard.press('ArrowRight');
  check(`${label}: the signpost cuts to the game`, await inGame(s.page));
  check(`${label}: no dark rise to wait for`, Date.now() - startAt < 1500, Date.now() - startAt);
  const running = await s.page.evaluate(() =>
    document.querySelector('.bollenaut').classList.contains('loeber'),
  );
  check(`${label}: no run`, !running);
  check(`${label}: he crashes`, await crash(s.page));
  await s.page.locator('.over .back').click();
  check(`${label}: the way home ends`, await homeDone(s.page, 4000));
  const h = await home(s.page);
  atHome(label, h);
  check(`${label}: cut home`, Math.abs(h.took) < 150 && h.homes && h.hjem, h.took);
  check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
  await s.context.close();
};

const firstVisit = async browsers => {
  for (const [engine, options] of [
    ['chromium', DESK],
    ['webkit', PHONE],
  ]) {
    const label = `first visit ${engine}`;
    const s = await open(await browsers(engine), options, { first: true });
    await s.context.addInitScript(() => {
      window.__ever = [];
      new MutationObserver(() => {
        for (const name of ['playing', 'flugt', 'afgrund-ind'])
          if (document.documentElement?.classList.contains(name) && !window.__ever.includes(name))
            window.__ever.push(name);
      }).observe(document, { attributes: true, attributeFilter: ['class'], subtree: true });
    });
    await s.page.goto(`${BASE}/#bolleflugten`);
    await s.page.waitForSelector('.gade .hus', { state: 'attached' });
    await wait(s.page, 12000);
    const ever = await s.page.evaluate(() => window.__ever);
    check(`${label}: /#bolleflugten never starts a run`, ever.length === 0, ever);
    check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
    await s.context.close();
  }
};

const rounds = async browsers => {
  const label = 'ten rounds';
  const s = await open(await browsers('chromium'), DESK);
  await s.context.addInitScript(() => {
    const live = (window.__timers = new Set());
    const set = window.setTimeout;
    const clear = window.clearTimeout;
    window.setTimeout = (fn, ms, ...rest) => {
      const id = set(
        (...a) => {
          live.delete(id);
          return typeof fn === 'function' ? fn(...a) : undefined;
        },
        ms,
        ...rest,
      );
      live.add(id);
      return id;
    };
    window.clearTimeout = id => {
      live.delete(id);
      clear(id);
    };
  });
  await load(s.page);
  await hook(s.page);
  const cdp = await s.context.newCDPSession(s.page);
  const listeners = async () => {
    const out = [];
    for (const expression of ['window', 'document', "document.querySelector('.gade')"]) {
      const { result } = await cdp.send('Runtime.evaluate', { expression });
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', {
        objectId: result.objectId,
      });
      out.push(listeners.length);
    }
    return out;
  };
  const heap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    return s.page.evaluate(() => performance.memory.usedJSHeapSize);
  };
  const one = async () => {
    const inside = await goIn(s.page, false);
    const frame = await s.page.evaluate(() =>
      document.querySelector('.gade').classList.contains('spil-loeb'),
    );
    await wait(s.page, 800);
    await s.page.keyboard.press('Escape');
    await wait(s.page, 200);
    await s.page.locator('.pause .quit').click();
    const back = await homeDone(s.page);
    await s.page.evaluate(() => (window.__t.log.length = 0));
    return inside && back && !frame;
  };
  await one();
  await wait(s.page, 1500);
  const firstListeners = await listeners();
  const firstTimers = await s.page.evaluate(() => window.__timers.size);
  const firstHeap = await heap();
  let all = true;
  for (let i = 0; i < 9; i++) all = (await one()) && all;
  check(`${label}: every round in and out, street frame stopped in the game`, all);
  await wait(s.page, 1500);
  const lastListeners = await listeners();
  const lastTimers = await s.page.evaluate(() => window.__timers.size);
  const lastHeap = await heap();
  check(`${label}: no listener left`, lastListeners.join() === firstListeners.join(), [
    firstListeners,
    lastListeners,
  ]);
  check(`${label}: no timer left`, lastTimers <= firstTimers + 1, [firstTimers, lastTimers]);
  check(`${label}: memory steady`, lastHeap < firstHeap * 1.25 + 2e6, [firstHeap, lastHeap]);
  check(`${label}: no page errors`, s.errors.length === 0, s.errors.join('\n'));
  check(
    `${label}: no violations`,
    (await violations(s.page)).length === 0,
    await violations(s.page),
  );
  await s.context.close();
};

let engine = null;
let engineName = '';
const browsers = async name => {
  if (name !== engineName) {
    await engine?.close();
    engine = await (name === 'webkit' ? webkit : chromium).launch();
    engineName = name;
  }
  return engine;
};

(async () => {
  try {
    if (want('rule'))
      for (const size of SIZES.filter(
        size => !process.env.SIZES || process.env.SIZES.split(',').includes(size.name),
      ))
        for (const dark of [false, true]) await hardRule(browsers, size, dark);
    if (want('walk')) await walkIn(browsers);
    if (want('fling')) await noAccident(browsers);
    if (want('hash')) await address(browsers);
    if (want('game')) await gameLoop(browsers);
    if (want('back')) await backWay(browsers);
    if (want('ways')) await otherWays(browsers);
    if (want('calm')) await calmWay(browsers);
    if (want('first')) await firstVisit(browsers);
    if (want('rounds')) await rounds(browsers);
  } catch (error) {
    fail++;
    console.log('FAIL crashed', error.message);
  }
  await engine?.close();
  console.log(`flugt_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

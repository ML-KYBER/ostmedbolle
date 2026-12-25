import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS, SITE } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8798').replace(/\/$/, '');
const TOWN_SVG = process.env.KAL_TOWN_SVG;
const SHOTS = process.env.KAL_SHOTS || path.join(RESULTS, 'natbyg3/kalender');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const IGNORED =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition opt-in disabled|Transition was skipped|Failed to load resource|404/;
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
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};

const open = async (browser, options, { now, dark = false, query = '' } = {}) => {
  const context = await browser.newContext(options);
  await context.addInitScript(
    ({ dark, tid }) => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
      );
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-holger-hej', '1');
      localStorage.setItem('bmo-lulu', '1');
      localStorage.setItem('bmo-vogter', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid }));
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      if (dark) localStorage.setItem('bmo-mode', 'dark');
    },
    { dark, tid: now ? new Date(now).getTime() : Date.now() },
  );
  await context.route(/\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    if (new URL(route.request().url()).pathname.replace(/index\.html$/, '') !== '/')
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
  if (now) await page.clock.setFixedTime(now);
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !IGNORED.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !IGNORED.test(e.message) && errors.push(e.message.slice(0, 200)));
  await page.goto(`${BASE}/${query}`);
  await page.waitForSelector('.gade .hus');
  await page.waitForTimeout(900);
  return { context, page, errors };
};

const dayClass = page =>
  page.evaluate(() =>
    [...document.querySelector('section.gade').classList]
      .filter(c => c.startsWith('dag-'))
      .join(' '),
  );

const walkTo = async (page, index) => {
  await page.evaluate(
    async index => (await import('/assets/js/street/street.js')).walkTo(index),
    index,
  );
  await page.waitForTimeout(1100);
};

const hits = page =>
  page.evaluate(() => {
    const rect = element => {
      const box = element.getBoundingClientRect();
      return {
        l: box.left,
        t: box.top,
        r: box.right,
        b: box.bottom,
        n: String(element.className?.baseVal ?? element.className) + element.tagName,
      };
    };
    const view = { l: 0, t: 0, r: innerWidth, b: innerHeight };
    const crossing = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
    const visible = box => box.r - box.l > 0 && crossing(box, view);
    const doors = [
      ...document.querySelectorAll('.uk .doerblad, a.kortknap, a.sal, .hus .doerblad'),
    ].map(rect);
    const plates = [...document.querySelectorAll('.univers-kort .uk b, .borg-banner, .stemsk')].map(
      rect,
    );
    const fixed = [
      'main > .logo',
      'main > .slot .skilt',
      'footer .motto',
      'footer nav.mini',
      '.gade-pil:not(.skjult)',
    ]
      .flatMap(selector => [...document.querySelectorAll(selector)])
      .map(rect);
    const forbidden = [...doors, ...plates, ...fixed].filter(visible);
    const mine = [
      ...document.querySelectorAll(
        '.kal-ting:not(.kal-snor), .kal-snor use, .kal-baal, .kal-burst',
      ),
    ];
    const strings = [...document.querySelectorAll('.kal-snor path')].flatMap(path => {
      const matrix = path.getScreenCTM();
      const length = path.getTotalLength();
      return Array.from({ length: 41 }, (_, i) => {
        const point = path.getPointAtLength((length * i) / 40).matrixTransform(matrix);
        return { l: point.x - 1, r: point.x + 1, t: point.y - 1, b: point.y + 1 };
      });
    });
    const sky = [...document.querySelectorAll('.kal-baal, .kal-burst')];
    const boxes = [...mine.filter(element => !sky.includes(element)).map(rect), ...strings].filter(
      visible,
    );
    const overlapping = boxes
      .map(box => ({ ...box, by: forbidden.find(other => crossing(box, other))?.n }))
      .filter(box => box.by);
    const covered = [...document.querySelectorAll('.univers-kort .uk')]
      .filter(a => visible(rect(a)))
      .filter(a => {
        const box = rect(a);
        const hit = document.elementFromPoint((box.l + box.r) / 2, (box.t + box.b) / 2);
        return hit && hit.closest('.kal-himmel, .kal-gade');
      });
    return {
      items: boxes.length,
      overlapping: overlapping.length,
      sample: overlapping.slice(0, 2).map(b => [b.l, b.t, b.r, b.b].map(Math.round).concat(b.by)),
      covered: covered.length,
      mineAuto: [
        ...document.querySelectorAll('.kal-himmel, .kal-gade, .kal-ting, .kal-baal'),
      ].filter(element => getComputedStyle(element).pointerEvents !== 'none').length,
    };
  });

const runningAnimations = page =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter(a => a.effect?.target?.closest?.('.kal-himmel, .kal-gade'))
      .map(a => a.playState),
  );

(async () => {
  const unit = await chromium.launch();
  {
    const { context, page, errors } = await open(unit, { viewport: { width: 1440, height: 900 } });
    const easter = await page.evaluate(async () => {
      const { easterSunday } = await import('/assets/js/street/calendar.js');
      return [2026, 2027, 2028, 2029, 2030].map(year => {
        const { month, day } = easterSunday(year);
        return `${year}-${month}-${day}`;
      });
    });
    check(
      'easter 2026 to 2030',
      easter.join() === '2026-4-5,2027-3-28,2028-4-16,2029-4-1,2030-4-21',
      easter.join(),
    );
    const table = await page.evaluate(async () => {
      const { dayFor } = await import('/assets/js/street/calendar.js');
      return {
        fastelavn2027: [
          dayFor(2027, 2, 6),
          dayFor(2027, 2, 7),
          dayFor(2027, 2, 8),
          dayFor(2027, 2, 9),
        ],
        paaske2027: [20, 21, 22, 28, 29, 30].map(d => dayFor(2027, 3, d)),
        paaske2028: [
          dayFor(2028, 4, 8),
          dayFor(2028, 4, 9),
          dayFor(2028, 4, 17),
          dayFor(2028, 4, 18),
        ],
        fastelavn2026: [
          dayFor(2026, 2, 14),
          dayFor(2026, 2, 15),
          dayFor(2026, 2, 16),
          dayFor(2026, 2, 17),
        ],
        fixed: [
          dayFor(2026, 12, 31),
          dayFor(2027, 1, 1),
          dayFor(2027, 1, 2),
          dayFor(2026, 12, 30),
          dayFor(2027, 6, 22),
          dayFor(2027, 6, 23),
          dayFor(2027, 6, 24),
        ],
      };
    });
    check(
      'fastelavn 7 and 8 Feb 2027 only',
      table.fastelavn2027.join() === ',fastelavn,fastelavn,',
      table.fastelavn2027.join(),
    );
    check(
      'fastelavn 2026 is 15 and 16 Feb',
      table.fastelavn2026.join() === ',fastelavn,fastelavn,',
      table.fastelavn2026.join(),
    );
    check(
      'paaske 21 to 29 Mar 2027',
      table.paaske2027.join() === ',paaske,paaske,paaske,paaske,',
      table.paaske2027.join(),
    );
    check(
      'paaske 2028 is 9 to 17 Apr',
      table.paaske2028.join() === ',paaske,paaske,',
      table.paaske2028.join(),
    );
    check('fixed days', table.fixed.join() === 'nytaar,nytaar,,,,sankthans,', table.fixed.join());
    await context.close();
  }

  const dates = [
    ['nytaar', '2026-12-31T12:00:00+01:00'],
    ['nytaar', '2027-01-01T12:00:00+01:00'],
    ['', '2026-12-30T12:00:00+01:00'],
    ['', '2027-01-02T12:00:00+01:00'],
    ['fastelavn', '2027-02-07T12:00:00+01:00'],
    ['fastelavn', '2027-02-08T12:00:00+01:00'],
    ['', '2027-02-06T12:00:00+01:00'],
    ['', '2027-02-09T12:00:00+01:00'],
    ['paaske', '2027-03-21T12:00:00+01:00'],
    ['paaske', '2027-03-29T12:00:00+02:00'],
    ['', '2027-03-20T12:00:00+01:00'],
    ['', '2027-03-30T12:00:00+02:00'],
    ['sankthans', '2027-06-23T12:00:00+02:00'],
    ['', '2027-06-22T12:00:00+02:00'],
    ['', '2027-06-24T12:00:00+02:00'],
    ['', '2027-05-10T12:00:00+02:00'],
    ['nytaar', '2027-01-01T00:30:00+01:00'],
    ['', '2026-12-31T00:30:00+01:00'.replace('12-31', '12-30')],
  ];
  for (const [expected, now] of dates) {
    const { context, page, errors } = await open(
      unit,
      { viewport: { width: 1440, height: 900 } },
      { now },
    );
    const got = (await dayClass(page)).replace('dag-', '');
    check(`${now.slice(0, 10)} gives "${expected}"`, got === expected, got);
    const layers = await page.evaluate(
      () => document.querySelectorAll('.kal-gade, .kal-himmel').length,
    );
    check(
      `${now.slice(0, 10)} layers ${expected ? 'mounted' : 'absent'}`,
      expected ? layers === 2 : layers === 0,
      layers,
    );
    check(`${now.slice(0, 10)} no errors`, errors.length === 0, errors.join('|'));
    await context.close();
  }
  await unit.close();

  const days = (process.env.KAL_DAYS || 'nytaar,fastelavn,paaske,sankthans').split(',');
  const rigs = [
    ['chromium 1440', chromium, { viewport: { width: 1440, height: 900 } }, 'desk'],
    ['webkit iPhone', webkit, devices['iPhone 13'], 'iphone'],
  ];
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const [label, engine, options, suffix] of rigs.filter(
    rig => !process.env.KAL_RIG || rig[3] === process.env.KAL_RIG,
  )) {
    const browser = await engine.launch();
    {
      const { context, page } = await open(browser, options, { query: '?dag=foo' });
      check(`${label} unknown ?dag= gives nothing`, (await dayClass(page)) === '');
      await context.close();
    }
    for (const day of days) {
      for (const dark of [false, true]) {
        const mode = dark ? 'nat' : 'dag';
        const name = `${label} ${day} ${mode}`;
        const { context, page, errors } = await open(browser, options, {
          dark,
          query: `?dag=${day}`,
        });
        check(
          `${name}: class and layers`,
          (await dayClass(page)) === `dag-${day}` &&
            (await page.locator('.kal-gade').count()) === 1,
        );
        const count = await page.locator('.kal-ting, .kal-baal, .kal-burst').count();
        check(`${name}: things drawn`, count >= (day === 'sankthans' ? 1 : 6), count);
        const stops = await page.locator('.univers-kort .uk').count();
        let worst = 0,
          items = 0,
          covered = 0,
          auto = 0,
          sample = '';
        for (let i = 0; i < stops; i += 1) {
          await walkTo(page, i);
          const h = await hits(page);
          items += h.items;
          covered += h.covered;
          auto += h.mineAuto;
          if (h.overlapping > worst) {
            worst = h.overlapping;
            sample = JSON.stringify(h.sample) + ' stop ' + i;
          }
        }
        check(
          `${name}: nothing covers a door, plate, crest, capsule, or arrow`,
          worst === 0,
          sample,
        );
        check(`${name}: doors still hit their own link`, covered === 0, covered);
        check(`${name}: nothing takes pointer events`, auto === 0, auto);
        if (day !== 'sankthans' || suffix) await walkTo(page, 0);
        await page.waitForTimeout(400);
        const anims = await runningAnimations(page);
        if (day === 'nytaar' && dark)
          check(`${name}: fireworks animate`, anims.length >= 3, anims.join());
        if (day === 'sankthans' && dark)
          check(`${name}: fire animates`, anims.length >= 3, anims.join());
        if (!dark || (day !== 'nytaar' && day !== 'sankthans'))
          check(
            `${name}: nothing animates by day`,
            anims.every(s => s !== 'running'),
            anims.join(),
          );
        if (dark && (day === 'nytaar' || day === 'sankthans')) {
          await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
            document.dispatchEvent(new Event('visibilitychange'));
          });
          await page.waitForTimeout(200);
          const paused = await runningAnimations(page);
          check(
            `${name}: nothing animates while the page is hidden`,
            paused.every(s => s !== 'running'),
            paused.join(),
          );
          await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
            document.dispatchEvent(new Event('visibilitychange'));
          });
        }
        if (day === 'paaske') {
          const flowers = await page.evaluate(() => {
            const shown = selector =>
              [...document.querySelectorAll(selector)].filter(
                e => getComputedStyle(e).display !== 'none',
              ).length;
            return [shown('.kal-blomst.aaben'), shown('.kal-blomst.lukket')];
          });
          check(
            `${name}: flowers ${dark ? 'closed' : 'open'}`,
            dark ? flowers[0] === 0 && flowers[1] > 0 : flowers[1] === 0 && flowers[0] > 0,
            flowers.join(),
          );
        }
        const csp = await page.evaluate(() => window.__csp);
        check(`${name}: 0 policy violations`, csp.length === 0, csp.join('|'));
        check(`${name}: 0 page errors`, errors.length === 0, errors.join('|'));
        await walkTo(
          page,
          day === 'fastelavn' ? 5 : day === 'paaske' ? 0 : day === 'nytaar' ? 5 : 0,
        );
        await page.screenshot({ path: path.join(SHOTS, `${day}-${mode}-${suffix}.png`) });
        await context.close();
      }
    }
    for (const day of days) {
      const { context, page, errors } = await open(
        browser,
        { ...options, reducedMotion: 'reduce' },
        { dark: true, query: `?dag=${day}` },
      );
      const anims = await runningAnimations(page);
      check(
        `${label} ${day} reduced motion: still`,
        anims.every(s => s !== 'running'),
        anims.join(),
      );
      const still = await page.evaluate(() => {
        const burst = document.querySelector('.kal-burst');
        const fire = document.querySelector('.kal-ild');
        return [burst && getComputedStyle(burst).opacity, fire && getComputedStyle(fire).opacity];
      });
      if (day === 'nytaar')
        check(
          `${label} reduced motion: bursts stand still and visible`,
          +still[0] > 0.5,
          still.join(),
        );
      if (day === 'sankthans')
        check(
          `${label} reduced motion: fire stands still and visible`,
          +still[1] > 0.5,
          still.join(),
        );
      check(`${label} ${day} reduced motion: no errors`, errors.length === 0, errors.join('|'));
      await context.close();
    }
    for (const day of days) {
      const { context, page, errors } = await open(
        browser,
        { viewport: { width: 320, height: 568 }, deviceScaleFactor: 1 },
        { query: `?dag=${day}` },
      );
      let worst = 0;
      for (const i of [0, 3, 6, 9]) {
        await walkTo(page, i);
        worst = Math.max(worst, (await hits(page)).overlapping);
      }
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      check(
        `${label} 320 wide ${day}: clear and no sideways scroll`,
        worst === 0 && !wide,
        `${worst} ${wide}`,
      );
      check(`${label} 320 wide ${day}: no errors`, errors.length === 0, errors.join('|'));
      await context.close();
    }
    {
      const { context, page } = await open(browser, options, {
        now: '2027-02-07T12:00:00+01:00',
        query: '?dag=paaske',
      });
      check(`${label} ?dag= wins over the date`, (await dayClass(page)) === 'dag-paaske');
      await context.close();
    }
    await browser.close();
  }

  if (TOWN_SVG) {
    const symbols = file =>
      Object.fromEntries(
        [
          ...fs
            .readFileSync(file, 'utf8')
            .matchAll(/<symbol id="([^"]+)"[^>]*>([\s\S]*?)<\/symbol>/g),
        ].map(match => [match[1], match[2]]),
      );
    const before = symbols(TOWN_SVG);
    const after = symbols(path.join(SITE, 'assets/gade.svg'));
    const changed = Object.keys(before).filter(id => before[id] !== after[id]);
    check(
      `${Object.keys(before).length} existing symbols byte-identical`,
      changed.length === 0,
      changed.join(),
    );
  }
  console.log(`kalender_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8795').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'skygge/suite');
const STUDIO = 'https://studio.ostmedbolle.dk';
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition opt-in disabled|Transition was skipped/;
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

const open = async (browser, options, { dark = false, calm = false } = {}) => {
  const context = await browser.newContext({
    ...options,
    reducedMotion: calm ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(dark => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
    localStorage.setItem('bmo-rum', '1');
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    sessionStorage.setItem('bmo-nyhed-vist', '1');
    localStorage.setItem('bmo-holger-hej', '1');
    localStorage.setItem('bmo-lulu', '1');
    localStorage.setItem('bmo-vogter', '1');
    if (dark) localStorage.setItem('bmo-mode', 'dark');
  }, dark);
  await context.route(/\/api\/(stat|samtykke)\.php/, route =>
    route.fulfill({ status: 204, body: '' }),
  );
  await context.route(/^https:\/\/studio\.ostmedbolle\.dk\//, route =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>BMO Studio</title><p>Studio</p>',
    }),
  );
  await context.route(/\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(BASE).origin || url.pathname.replace(/index\.html$/, '') !== '/')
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

const load = async page => {
  await page.goto(`${BASE}/`);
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
  await page.waitForTimeout(1200);
};

const here = page =>
  page.evaluate(() => import('/assets/js/street/street.js').then(m => m.currentStop()));

const look = page =>
  page.evaluate(() => {
    const box = selector => {
      const r = document.querySelector(selector)?.getBoundingClientRect();
      return r ? { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } : null;
    };
    const running = selector =>
      [...document.querySelectorAll(selector)].filter(svg =>
        svg.getAnimations().some(a => a.playState === 'running'),
      ).length;
    return {
      dusk: +getComputedStyle(document.querySelector('.skumring')).opacity,
      skyline: +getComputedStyle(document.querySelector('.gade-skyline')).opacity,
      gate: box('.skygge-port'),
      tag: box('.skygge-port b'),
      label: box('.skygge-port span'),
      walker: box('.bollenaut'),
      castle: running('.skyggeborg .tp'),
      land: running('.skygge .tp'),
      vw: innerWidth,
      vh: innerHeight,
    };
  });

const sample = (page, ms) =>
  page.evaluate(
    ms =>
      new Promise(done => {
        const out = [];
        const start = performance.now();
        const dusk = document.querySelector('.skumring');
        const tick = () => {
          const t = performance.now() - start;
          out.push([Math.round(t), +getComputedStyle(dusk).opacity]);
          if (t < ms) requestAnimationFrame(tick);
          else done(out);
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );

const crossing = (points, from, to) => {
  const moving = points.filter(([, v]) => Math.abs(v - from) > 0.01);
  const arrived = points.find(([, v]) => Math.abs(v - to) <= 0.01);
  const steady = points.every(
    ([, v], i) => !i || (to > from ? v >= points[i - 1][1] - 0.01 : v <= points[i - 1][1] + 0.01),
  );
  return {
    steady,
    arrived: Boolean(arrived),
    span: moving.length && arrived ? arrived[0] - moving[0][0] : -1,
  };
};

const run = async (browser, label, options, { dark = false, calm = false, phone = false } = {}) => {
  const { context, page, errors } = await open(browser, options, { dark, calm });
  await load(page);

  const shape = await page.evaluate(() => {
    const rect = el => {
      const r = el.getBoundingClientRect();
      return [r.width, r.height, r.bottom];
    };
    const stops = [...document.querySelectorAll('.univers-kort .uk')];
    const land = document.querySelector('.univers-kort > li.skygge');
    return {
      last: stops.at(-1)?.matches('.skygge-port') ? stops.at(-1).href : '',
      count: stops.length,
      landStops: land.querySelectorAll('.uk').length,
      landHidden: land.querySelector('.lag').getAttribute('aria-hidden'),
      guard: land.querySelector('.vogter')?.getAttribute('aria-label') || '',
      borg: rect(document.querySelector('.univers-kort > li.borg')),
      shadow: rect(document.querySelector('.univers-kort > li.skyggeborg')),
      land: rect(land),
      kiosk: rect(document.querySelector('.univers-kort > li.kiosk')),
      dock: document.querySelectorAll('footer .mini > *').length,
      studioInFooter: document.querySelectorAll(`footer a[href*="studio.ostmedbolle.dk"]`).length,
      chip: document.querySelector('.by-chip .by-n')?.textContent || '',
      list: [...document.querySelectorAll('.by-sted .by-navn')].map(n => n.textContent),
      name: document.querySelector('.skygge-port')?.textContent.trim(),
    };
  });
  check(
    `${label}: the last stop is the Skyggeborgen gate to the studio`,
    shape.last === `${STUDIO}/`,
    shape.last,
  );
  check(`${label}: 17 stops`, shape.count === 17, shape.count);
  check(
    `${label}: Skyggelandet has no stop, and screen readers meet only Vogteren there`,
    shape.landStops === 0 && shape.landHidden === 'true' && shape.guard === 'Snak med Vogteren',
  );
  check(
    `${label}: Skyggeborgen is as big as Bolleborgen`,
    Math.abs(shape.shadow[0] - shape.borg[0]) <= 1 &&
      Math.abs(shape.shadow[1] - shape.borg[1]) <= 1,
    JSON.stringify([shape.borg, shape.shadow]),
  );
  check(
    `${label}: Skyggelandet keeps its drawing's shape`,
    Math.abs(shape.land[0] / shape.land[1] - 900 / 420) < 0.03,
    JSON.stringify(shape.land),
  );
  check(
    `${label}: land, castle and kiosk stand on one ground line`,
    Math.abs(shape.land[2] - shape.kiosk[2]) <= 2 &&
      Math.abs(shape.shadow[2] - shape.kiosk[2]) <= 2,
    JSON.stringify([shape.kiosk, shape.land, shape.shadow]),
  );
  check(
    `${label}: the dock has three buttons and no studio key`,
    shape.dock === 3 && shape.studioInFooter === 0,
    `${shape.dock} ${shape.studioInFooter}`,
  );
  check(`${label}: the chip still counts 12 places`, /^\d+\/12$/.test(shape.chip), shape.chip);
  check(
    `${label}: the place list ends with Skyggeborgen and Bollehavet`,
    shape.list.slice(-2).join() === 'Skyggeborgen,Bollehavet',
    shape.list.join(),
  );
  check(
    `${label}: the gate reads Skyggeborgen and BMO Studio`,
    /Skyggeborgen\s*BMO Studio/.test(shape.name || ''),
    shape.name,
  );

  await page.keyboard.press('End');
  await page.waitForTimeout(calm ? 900 : 3000);
  let at = await look(page);
  check(`${label}: End walks to the gate`, (await here(page)) === 16, await here(page));
  check(
    `${label}: dusk has fallen at the gate`,
    at.dusk >= 0.8 && at.skyline <= 0.2,
    JSON.stringify([at.dusk, at.skyline]),
  );
  check(
    `${label}: the gate is at least 44 px`,
    at.gate.w >= 44 && at.gate.h >= 44,
    JSON.stringify(at.gate),
  );
  check(
    `${label}: name and label are on screen and apart`,
    [at.tag, at.label].every(b => b.l >= 0 && b.r <= at.vw && b.t >= 0 && b.b <= at.vh) &&
      at.tag.b <= at.label.t,
    JSON.stringify([at.tag, at.label]),
  );
  const middle = at.walker.l + at.walker.w / 2;
  check(
    `${label}: the Bollenaut stands at the gate`,
    middle >= at.gate.l && middle <= at.gate.r,
    JSON.stringify([middle, at.gate]),
  );
  if (calm)
    check(
      `${label}: nothing moves with reduced motion`,
      at.castle === 0 && at.land === 0,
      JSON.stringify([at.castle, at.land]),
    );
  else
    check(
      `${label}: the castle and the land come alive at the gate`,
      at.castle >= 8 && at.land >= 8,
      JSON.stringify([at.castle, at.land]),
    );
  const widths = [];
  for (let k = 0; k < 6; k++) {
    widths.push(await page.evaluate(() => document.querySelector('.gade-strip').scrollWidth));
    await page.waitForTimeout(250);
  }
  check(
    `${label}: the street keeps its width while the castle moves`,
    Math.max(...widths) - Math.min(...widths) <= 1,
    widths.join(),
  );
  await page.screenshot({ path: path.join(SHOTS, `${label.replace(/\W+/g, '-')}-gate.png`) });

  let watching = sample(page, 2600);
  await page.keyboard.press('ArrowLeft');
  let back = crossing(await watching, at.dusk, 0);
  at = await look(page);
  check(`${label}: one step back is Kiosken`, (await here(page)) === 15, await here(page));
  check(
    `${label}: the light comes back at Kiosken`,
    at.dusk <= 0.01 && at.skyline >= 0.99,
    JSON.stringify([at.dusk, at.skyline]),
  );
  check(`${label}: dusk lifts steadily`, back.steady && back.arrived, JSON.stringify(back));
  if (calm)
    check(`${label}: with reduced motion the change is at once`, back.span <= 120, back.span);
  else
    check(
      `${label}: the walk out of the land is slow`,
      back.span >= 700 && back.span <= 2400,
      back.span,
    );

  watching = sample(page, 2600);
  await page.keyboard.press('ArrowRight');
  const into = crossing(await watching, 0, 0.82);
  check(
    `${label}: dusk falls steadily on the way in`,
    into.steady && into.arrived,
    JSON.stringify(into),
  );
  if (!calm)
    check(
      `${label}: the walk into the land is slow`,
      into.span >= 700 && into.span <= 2400,
      into.span,
    );
  await page.waitForTimeout(400);
  check(`${label}: back at the gate`, (await here(page)) === 16, await here(page));

  const before = page.url();
  if (phone) await page.tap('.skygge-port');
  else await page.click('.skygge-port');
  if (!calm) {
    const dive = await page
      .waitForFunction(() => document.documentElement.classList.contains('ost-ud'), null, {
        timeout: 800,
      })
      .then(() => true)
      .catch(() => false);
    check(`${label}: the gate dives into the cheese`, dive);
  }
  const arrived = await page
    .waitForURL(/studio\.ostmedbolle\.dk/, { timeout: 6000 })
    .then(() => true)
    .catch(() => false);
  const target = new URL(page.url());
  check(`${label}: the gate opens BMO Studio`, arrived && target.origin === STUDIO, page.url());
  check(
    `${label}: the studio gets the theme`,
    target.searchParams.get('tema') === (dark ? 'dark' : 'light'),
    page.url(),
  );
  check(
    `${label}: the studio is told about the dive only when it ran`,
    (target.searchParams.get('fra') === 'ost') === !calm,
    page.url(),
  );
  if (arrived) {
    await page.goBack();
    await page.waitForSelector('.gade .uk');
    await page.waitForTimeout(1800);
    at = await look(page);
    check(
      `${label}: back from the studio at the gate in dusk`,
      (await here(page)) === 16 && at.dusk >= 0.8,
      JSON.stringify([await here(page), at.dusk, before]),
    );
  }
  check(
    `${label}: no errors`,
    !errors.length && (await page.evaluate(() => window.__csp?.length || 0)) === 0,
    errors.concat(await page.evaluate(() => window.__csp || [])).join(' | '),
  );
  await context.close();
};

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const chrome = await chromium.launch();
  const safari = await webkit.launch();
  const only = (process.env.SKYGGE_ONLY || '').split(',').filter(Boolean);
  const pick = (browser, label, options, setup) =>
    !only.length || only.includes(label) ? run(browser, label, options, setup) : null;
  await pick(chrome, 'desk 1440', { viewport: { width: 1440, height: 900 } });
  await pick(
    chrome,
    'desk 1280x720 dark',
    { viewport: { width: 1280, height: 720 } },
    { dark: true },
  );
  await pick(chrome, 'desk calm', { viewport: { width: 1440, height: 900 } }, { calm: true });
  await pick(safari, 'iPhone 13', devices['iPhone 13'], { phone: true });
  await pick(safari, 'iPhone SE dark', devices['iPhone SE (3rd gen)'], { phone: true, dark: true });
  await pick(safari, 'iPhone calm', devices['iPhone 13'], { phone: true, calm: true });
  await chrome.close();
  await safari.close();
  console.log(`skygge_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

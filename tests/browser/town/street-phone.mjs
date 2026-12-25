import crypto from 'node:crypto';
import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8913').replace(/\/$/, '');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition opt-in disabled|Transition was skipped|net::ERR_ABORTED|status of 404/;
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

const PHONES = [
  [320, 460],
  [320, 640],
  [360, 740],
  [375, 553],
  [390, 664],
  [393, 852],
  [414, 622],
  [667, 375],
  [740, 360],
  [568, 320],
  [844, 390],
  [196, 426],
];
const WIDE = [
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1080],
  [5120, 1440],
];
const TOWER_STOP = 8;
const MIN_FONT = 10;
const MIN_TOWER = 150;
const HARBOUR_ROOM = 230;

const HOUSES_1440 = {
  borg: [233.8, 774.3],
  'h-tek': [1287.5, 337.1],
  'h-kasino': [1659, 337.1],
  'h-boers': [2030.4, 337.1],
  'h-galaksen': [2401.8, 337.1],
  'h-taarnet': [2773.3, 245.2],
  park: [3052.8, 459.8],
  'h-indeks': [3546.8, 337.1],
  'h-regnskab': [3918.3, 337.1],
  'h-bydel': [4289.7, 337.1],
  'h-bag': [4661.2, 337.1],
  'h-horoskop': [5032.6, 337.1],
  kiosk: [5404, 183.9],
};
const THINGS_1440 = {
  'plankevaerk n7': [3836.3, 130.3],
  'kurv n4': [2386.4, 19.9],
  'ampel n11': [5388.8, 24.5],
  'gaardport n3': [1944.4, 137.9],
  'soejle n2': [1625.8, 39.8],
  pumpe: [3019.7, 30.6],
  'haek n8': [4213.9, 119.5],
  'trae n9': [4570, 141],
  'gran n5': [2741.8, 38.3],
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
const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;

const open = async (browser, options, setup = {}) => {
  const context = await browser.newContext(options);
  await context.addInitScript(setup => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
    for (const key of ['bmo-rum', 'bmo-by', 'bmo-holger-hej', 'bmo-lulu', 'bmo-vogter'])
      localStorage.setItem(key, '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    sessionStorage.setItem('bmo-nyhed-vist', '1');
    if (setup.dark) localStorage.setItem('bmo-mode', 'dark');
  }, setup);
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
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !TEARDOWN.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !TEARDOWN.test(e.message) && errors.push(e.message.slice(0, 200)));
  return { context, page, errors };
};

const load = async (page, search = '') => {
  await page.goto(`${BASE}/${search}`);
  await page.waitForSelector('.gade .uk');
  await page.evaluate(() => {
    document.documentElement.classList.add('glider');
    scrollTo({
      top: document.querySelector('#univers').getBoundingClientRect().top + scrollY,
      behavior: 'instant',
    });
  });
  await page.waitForTimeout(1500);
};
const stand = async (page, index) => {
  await page.evaluate(
    i => import('/assets/js/street/street.js').then(m => m.walkTo(i, true)),
    index,
  );
  await page.waitForTimeout(1500);
};

const texts = page =>
  page.evaluate(() => {
    const visible = element => element.getBoundingClientRect().width > 0;
    const size = element => parseFloat(getComputedStyle(element).fontSize);
    const tag = element =>
      [...(element.closest('.uk, li') || element).classList].find(
        name => name.startsWith('h-') || ['borg', 'kiosk', 'skyggeborg'].includes(name),
      ) || element.closest('li').className;
    const small = [];
    const cramped = [];
    for (const element of document.querySelectorAll(
      '.gade .uk b, .gade .uk span, .gade .hus .doer',
    )) {
      if (!visible(element)) continue;
      const px = size(element);
      if (px < 10) small.push(`${tag(element)} ${element.tagName.toLowerCase()} ${px.toFixed(1)}`);
      if (
        element.tagName === 'SPAN' &&
        (element.scrollHeight > element.clientHeight + 1 ||
          element.scrollWidth > element.clientWidth + 1)
      )
        cramped.push(`${tag(element)} +${element.scrollHeight - element.clientHeight}`);
    }
    const rect = selector => {
      const element = document.querySelector(selector);
      return element && element.getBoundingClientRect().width;
    };
    return {
      small,
      cramped,
      tower: rect('.gade .h-taarnet'),
      boers: rect('.gade .h-boers'),
      scrollW: document.documentElement.scrollWidth,
      innerW: innerWidth,
    };
  });

const clearance = page =>
  page.evaluate(() => {
    const toast = document.querySelector('.by-fest');
    toast.textContent = 'Ost bliver til hatte i Kiosken.';
    toast.classList.add('vist');
    const box = element => {
      const r = element.getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    };
    const tower = document.querySelector('.gade .h-taarnet');
    const range = document.createRange();
    range.selectNodeContents(tower.querySelector('b'));
    const text = range.getBoundingClientRect();
    const parts = {
      door: box(tower.querySelector('.doerblad')),
      sign: box(tower.querySelector('span')),
      name: [text.left, text.top, text.right, text.bottom],
    };
    const banner = {
      toast: box(toast),
      chip: box(document.querySelector('.by-chip-vaerk > :not(.by-fest)')),
      logo: box(document.querySelector('main > .logo')),
    };
    const hit = (a, b) => !(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]);
    const covered = [];
    const reached = [];
    for (const [name, rect] of Object.entries(parts)) {
      for (const [other, over] of Object.entries(banner))
        if (hit(rect, over)) covered.push(`${name}/${other}`);
      const x = (rect[0] + rect[2]) / 2;
      const y = (rect[1] + rect[3]) / 2;
      const top = document.elementFromPoint(x, y);
      reached.push([name, Boolean(top && (tower.contains(top) || top.closest('.bollenaut')))]);
    }
    return { covered, reached };
  });

const phoneProfiles = () => {
  const iphone = devices['iPhone 13'];
  const { defaultBrowserType, ...rest } = iphone;
  return [
    ['chromium', chromium, size => ({ viewport: size, isMobile: true, hasTouch: true })],
    ['iPhone WebKit', webkit, size => ({ ...rest, viewport: size })],
  ];
};

(async () => {
  for (const [engineName, engine, optionsFor] of phoneProfiles()) {
    const browser = await engine.launch();
    for (const [width, height] of PHONES) {
      const label = `${engineName} ${width}x${height}`;
      const { context, page, errors } = await open(browser, optionsFor({ width, height }));
      await load(page);
      const rest = await texts(page);
      const sideways = height <= 448;
      check(
        `${label}: no hook, name or door plate under ${MIN_FONT} px`,
        !rest.small.length,
        rest.small.join(' | '),
      );
      check(`${label}: every hook fits its sign`, !rest.cramped.length, rest.cramped.join(' | '));
      check(
        `${label}: tower at least ${MIN_TOWER} px wide`,
        rest.tower >= MIN_TOWER - 0.5,
        String(rest.tower),
      );
      if (sideways)
        check(
          `${label}: sideways, the tower is as wide as the other houses`,
          near(rest.tower, rest.boers, 1),
          `${rest.tower} vs ${rest.boers}`,
        );
      if (width === 393 && height === 852)
        check(
          `${label}: tall phone keeps WP93 size (215)`,
          near(rest.tower, 215, 2) && near(rest.boers, 215, 2),
          `${rest.tower} ${rest.boers}`,
        );
      check(
        `${label}: no sideways scroll`,
        rest.scrollW <= rest.innerW,
        `${rest.scrollW} > ${rest.innerW}`,
      );
      await stand(page, TOWER_STOP);
      const standing = await texts(page);
      check(
        `${label}: standing at the tower, no text under ${MIN_FONT} px`,
        !standing.small.length,
        standing.small.join(' | '),
      );
      const clear = await clearance(page);
      const needed = sideways ? ['door', 'sign'] : ['door', 'sign', 'name'];
      check(
        `${label}: ${needed.join(', ')} can be tapped`,
        clear.reached.every(([name, reached]) => reached || !needed.includes(name)),
        JSON.stringify(clear.reached),
      );
      const allowed = width === 320 && height === 460 ? ['name/toast'] : [];
      const blocking = clear.covered.filter(name => !allowed.includes(name));
      if (!sideways)
        check(
          `${label}: door, sign and name clear of the banner`,
          !blocking.length,
          blocking.join(),
        );
      const violations = await page.evaluate(() => window.__csp);
      check(`${label}: no policy violations`, violations.length === 0, violations.join(' | '));
      check(`${label}: no page errors`, errors.length === 0, errors.join(' | '));
      await context.close();
    }
    await browser.close();
  }

  const browser = await chromium.launch();
  for (const [width, height] of WIDE) {
    const label = `chromium ${width}x${height}`;
    const { context, page, errors } = await open(browser, { viewport: { width, height } });
    await load(page);
    const rest = await texts(page);
    check(
      `${label}: no hook, name or door plate under ${MIN_FONT} px`,
      !rest.small.length,
      rest.small.join(' | '),
    );
    check(`${label}: every hook fits its sign`, !rest.cramped.length, rest.cramped.join(' | '));
    if (width === 1440) {
      const numbers = await page.evaluate(() => {
        const strip = document.querySelector('.gade-strip');
        const at = element => {
          const r = element.getBoundingClientRect();
          return [r.left + strip.scrollLeft, r.width];
        };
        const houses = {};
        for (const li of document.querySelectorAll('.univers-kort > li')) {
          const name = [...li.classList, ...(li.firstElementChild?.classList || [])].find(
            c => c.startsWith('h-') || ['borg', 'park', 'kiosk'].includes(c),
          );
          if (name) houses[name] = at(li);
        }
        const things = {};
        for (const thing of document.querySelectorAll('.gade-mellem .ting'))
          things[[...thing.classList].slice(1).join(' ')] = at(thing);
        return { houses, things };
      });
      for (const [group, wanted] of [
        ['houses', HOUSES_1440],
        ['things', THINGS_1440],
      ])
        for (const [name, [left, w]] of Object.entries(wanted)) {
          const got = numbers[group][name] || [NaN, NaN];
          check(
            `${label}: ${name} left ${left + HARBOUR_ROOM} and width ${w} as before`,
            near(got[0], left + HARBOUR_ROOM, 0.2) && near(got[1], w, 0.2),
            got.map(n => n.toFixed(1)).join(),
          );
        }
    }
    const tiles = await page.evaluate(() =>
      [...document.querySelectorAll('.gade-bagby svg')].map(
        svg => svg.getBoundingClientRect().width,
      ),
    );
    check(
      `${label}: back row tiles are all as wide as each other`,
      tiles.every(w => near(w, tiles[0], 0.5)),
      tiles.join(),
    );
    for (const [name, index] of [
      ['left end', 0],
      ['middle', 9],
      ['Skyggelandet', 15],
      ['far end', 16],
    ]) {
      await stand(page, index);
      const row = await page.evaluate(() => {
        const r = document.querySelector('.gade-bagby').getBoundingClientRect();
        return [r.left, r.right, innerWidth];
      });
      check(
        `${label}: back row covers the screen at the ${name}`,
        row[0] <= 1 && row[1] >= row[2],
        row.join(),
      );
    }
    const violations = await page.evaluate(() => window.__csp);
    check(`${label}: no policy violations`, violations.length === 0, violations.join(' | '));
    check(`${label}: no page errors`, errors.length === 0, errors.join(' | '));
    await context.close();
  }

  for (const [width, height] of [
    [1440, 900],
    [393, 852],
  ]) {
    const label = `${width}x${height} on 31 December`;
    const phone = width < 900;
    const { context, page, errors } = await open(
      browser,
      phone
        ? { viewport: { width, height }, isMobile: true, hasTouch: true }
        : { viewport: { width, height } },
    );
    await page.clock.setFixedTime(new Date('2026-12-31T13:00:00'));
    await load(page);
    await page.waitForTimeout(1500);
    const hats = await page.evaluate(() => {
      const strip = document.querySelector('.gade-strip');
      const rect = element => {
        const r = element.getBoundingClientRect();
        return { x: r.left + r.width / 2, top: r.top, bottom: r.bottom, h: r.height, w: r.width };
      };
      const kinds = ['soejle', 'gaardport', 'kurv', 'pumpe', 'trae', 'postkasse'];
      return {
        count: document.querySelectorAll('.kal-hat').length,
        things: kinds.map(kind => {
          const thing = document.querySelector(`.gade-mellem .ting.${kind}, .gade-pynt .${kind}`);
          const r = rect(thing);
          const hat = [...document.querySelectorAll('.kal-hat')]
            .map(rect)
            .sort((a, b) => Math.abs(a.x - r.x) - Math.abs(b.x - r.x))[0];
          return { kind, thing: r, hat, strip: strip.scrollLeft };
        }),
      };
    });
    check(`${label}: six hats`, hats.count === 6, String(hats.count));
    for (const { kind, thing, hat } of hats.things) {
      const down = hat.bottom - thing.top;
      check(
        `${label}: the ${kind} hat sits on the top of its drawing`,
        near(hat.x, thing.x, Math.max(2, thing.w * 0.08)) && down >= 0 && down <= thing.h * 0.3,
        `${down.toFixed(1)} of ${thing.h.toFixed(1)}, dx ${(hat.x - thing.x).toFixed(1)}`,
      );
    }
    check(`${label}: no page errors`, errors.length === 0, errors.join(' | '));
    await context.close();
  }
  await browser.close();

  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

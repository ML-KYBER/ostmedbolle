import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8795').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'tak/suite');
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
const BUILDING = [
  'borg',
  'borg',
  'borg',
  'borg',
  'h-tek',
  'h-kasino',
  'h-boers',
  'h-galaksen',
  'h-taarnet',
  'park',
  'h-indeks',
  'h-regnskab',
  'h-bydel',
  'h-bag',
  'h-horoskop',
  'h-kiosk',
  'skyggeborg',
];
const PARK = BUILDING.indexOf('park');
const KEYS = ['gate', 'g1', ...Array.from({ length: 12 }, (_, i) => `g${i + 3}`)];
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};

const open = async (browser, options, { greeted = true, dark = false, now = Date.now() } = {}) => {
  const context = await browser.newContext(options);
  await context.addInitScript(
    ({ greeted, dark, answered }) => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
      );
      localStorage.setItem('bmo-rum', '1');
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: answered }));
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      if (greeted) localStorage.setItem('bmo-holger-hej', '1');
      localStorage.setItem('bmo-lulu', '1');
      localStorage.setItem('bmo-vogter', '1');
      if (dark) localStorage.setItem('bmo-mode', 'dark');
    },
    { greeted, dark, answered: Number(now) },
  );
  await context.route(/\/api\/(stat|samtykke)\.php/, route =>
    route.fulfill({ status: 204, body: '' }),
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
  await page.evaluate(() => {
    document.documentElement.classList.add('glider');
    scrollTo({
      top: document.querySelector('#univers').getBoundingClientRect().top + scrollY,
      behavior: 'instant',
    });
  });
  await page.waitForTimeout(1200);
};
const walk = async (page, index, wait = 1900) => {
  await page.evaluate(i => import('/assets/js/street/street.js').then(m => m.walkTo(i)), index);
  await page.waitForTimeout(wait);
};
const here = page =>
  page.evaluate(() => import('/assets/js/street/street.js').then(m => m.currentStop()));
const moving = page =>
  page.evaluate(() => {
    const nameOf = li =>
      li.matches('.skygge, .skyggeborg, .afgrund')
        ? 'skyggeborg'
        : li.classList.contains('borg')
          ? 'borg'
          : li.classList.contains('park')
            ? 'park'
            : [...(li.querySelector('.hus')?.classList || [])].find(c => c.startsWith('h-')) ||
              'ukendt';
    const out = {};
    for (const animation of document.getAnimations()) {
      if (animation.playState !== 'running') continue;
      const piece = animation.effect?.target?.closest?.('.tp, .rulle');
      if (!piece) continue;
      const name = nameOf(piece.closest('.univers-kort > li'));
      out[name] = (out[name] || 0) + 1;
    }
    return out;
  });
const dialogue = page =>
  page.evaluate(() => {
    const box = document.querySelector('.dialogue:not([inert])');
    return (
      box && {
        speaker: box.querySelector('.dialogue-navn')?.textContent,
        text: box.querySelector('.dialogue-tekst')?.textContent,
        choices: [...box.querySelectorAll('.dialogue-knap')].map(b => b.textContent),
      }
    );
  });
const choose = async (page, id) => {
  await page.locator(`.dialogue:not([inert]) .dialogue-knap[data-valg="${id}"]`).click();
  await page.waitForTimeout(1100);
};
const parkBoxes = page =>
  page.evaluate(() => {
    const box = selector => {
      const e = document.querySelector(selector);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      const shown = getComputedStyle(e).display !== 'none' && getComputedStyle(e).opacity !== '0';
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, shown };
    };
    return {
      vw: innerWidth,
      walker: box('.bollenaut'),
      holger: box('.park-ven > svg'),
      bubble: box('.park-ven .taeller-boble'),
    };
  });
const shot = async (page, file) => {
  const before = await page.evaluate(() => window.__csp.length);
  await page.screenshot({ caret: 'initial', path: file });
  await page.evaluate(n => window.__csp.splice(n), before);
};
const area = (a, b) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const inside = (r, vw) => r.left >= -1 && r.right <= vw + 1;

const geometry = async (browser, label, options) => {
  const { context, page, errors } = await open(browser, options);
  await load(page);
  const shape = await page.evaluate(() => {
    const rect = e => e.getBoundingClientRect();
    const castle = rect(document.querySelector('.univers-kort > li.borg'));
    const houses = [...document.querySelectorAll('.univers-kort .hus')].map(h => rect(h).height);
    const lag = rect(document.querySelector('li.borg .lag'));
    const garden = rect(document.querySelector('.borg-have'));
    const tek = rect(document.querySelector('.h-tek').parentElement);
    const labels = [...document.querySelectorAll('.gade .hus span')]
      .filter(s => s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1)
      .map(s => s.textContent.trim());
    return {
      ratio: castle.height / Math.max(...houses),
      garden: [lag.right, garden.left, garden.right, tek.left].map(Math.round),
      labels,
      lag: document.querySelectorAll('.univers-kort .lag').length,
      pieces: document.querySelectorAll('.univers-kort .tp').length,
      reels: document.querySelectorAll('.h-kasino .rulle').length,
      uses: [...document.querySelectorAll('.univers-kort .tp use, .univers-kort .rulle use')].map(
        u => u.getAttribute('href').split('#')[1],
      ),
      sprite: document.querySelector('.gade use').getAttribute('href').split('#')[0],
    };
  });
  const sprite = await page.evaluate(url => fetch(url).then(r => r.text()), shape.sprite);
  const missing = shape.uses.filter(id => !sprite.includes(`id="${id}"`));
  check(`${label}: every building has its overlay`, shape.lag === 16, shape.lag);
  check(
    `${label}: 93 roof pieces and 3 reels`,
    shape.pieces === 93 && shape.reels === 3,
    `${shape.pieces} ${shape.reels}`,
  );
  check(`${label}: every roof piece exists in the drawing`, !missing.length, missing.join());
  const floor = options.viewport.height >= 860 ? 0.95 : 0.7;
  check(
    `${label}: the castle stands about as tall as the tallest house`,
    shape.ratio >= floor,
    shape.ratio.toFixed(2),
  );
  const [castleRight, gardenLeft, gardenRight, tekLeft] = shape.garden;
  check(
    `${label}: the castle garden sits between the castle and Bolleteket`,
    gardenLeft >= castleRight - 2 && gardenRight <= tekLeft + 2 && gardenRight > gardenLeft,
    shape.garden.join(),
  );
  check(`${label}: every house name fits its sign`, !shape.labels.length, shape.labels.join());
  await walk(page, PARK, 2400);
  check(`${label}: the park is a stop`, (await here(page)) === PARK, await here(page));
  const park = await parkBoxes(page);
  check(
    `${label}: the Bollenaut stands clear of Holger`,
    area(park.walker, park.holger) <= 40,
    JSON.stringify([park.walker, park.holger]),
  );
  check(
    `${label}: Holger and his bubble stay on screen`,
    inside(park.holger, park.vw) && inside(park.bubble, park.vw) && park.bubble.shown,
    JSON.stringify([park.holger, park.bubble, park.vw]),
  );
  check(
    `${label}: the bubble stays clear of the Bollenaut`,
    area(park.walker, park.bubble) <= 40,
    JSON.stringify([park.walker, park.bubble]),
  );
  await shot(page, path.join(SHOTS, `park-${label.replace(/\W+/g, '-')}.png`));
  check(
    `${label}: no errors`,
    !errors.length && (await page.evaluate(() => window.__csp.length)) === 0,
    errors.concat(await page.evaluate(() => window.__csp)).join(' | '),
  );
  await context.close();
};

const motion = async (browser, label, options) => {
  const { context, page, errors } = await open(browser, options);
  await load(page);
  const visits = [];
  for (let i = 0; i < BUILDING.length; i++) {
    if (i) await walk(page, i);
    const now = await moving(page);
    const allowed = new Set([BUILDING[i], BUILDING[i - 1], BUILDING[i - 2]]);
    visits.push({
      i,
      own: Boolean(now[BUILDING[i]]),
      strays: Object.keys(now).filter(name => !allowed.has(name)),
    });
  }
  check(
    `${label}: every building moves while you stand at it`,
    visits.every(v => v.own),
    JSON.stringify(visits.filter(v => !v.own)),
  );
  check(
    `${label}: nothing else moves`,
    visits.every(v => !v.strays.length),
    JSON.stringify(visits.filter(v => v.strays.length)),
  );

  await walk(page, BUILDING.indexOf('h-kasino'));
  const lights = [];
  for (let k = 0; k < 6; k++) {
    lights.push(
      await page.evaluate(() => {
        const sign = document.querySelector('.h-kasino');
        return `${sign.classList.contains('blink')}${sign.classList.contains('skift')}`;
      }),
    );
    await page.waitForTimeout(220);
  }
  check(
    `${label}: the casino bulbs chase while you stand there`,
    lights.every(l => l.startsWith('true')) && new Set(lights).size === 2,
    lights.join(),
  );
  await shot(page, path.join(SHOTS, `kasino-${label.replace(/\W+/g, '-')}.png`));
  await walk(page, BUILDING.indexOf('h-boers'), 7800);
  const rest = await page.evaluate(() => ({
    running: document
      .getAnimations()
      .filter(
        a => a.playState === 'running' && a.effect?.target?.closest?.('.h-kasino, .h-kasino *'),
      ).length,
    reels: [...document.querySelectorAll('.h-kasino .rulle svg')].map(
      s => getComputedStyle(s).transform,
    ),
    blink: document.querySelector('.h-kasino').classList.contains('blink'),
  }));
  check(
    `${label}: the casino settles after you leave, reels on their face`,
    !rest.running &&
      !rest.blink &&
      rest.reels.every(t => t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)'),
    JSON.stringify(rest),
  );
  check(
    `${label}: no errors`,
    !errors.length && (await page.evaluate(() => window.__csp.length)) === 0,
    errors.concat(await page.evaluate(() => window.__csp)).join(' | '),
  );
  await context.close();
};

const calm = async (browser, label, options) => {
  const { context, page, errors } = await open(browser, { ...options, reducedMotion: 'reduce' });
  await load(page);
  const seen = {};
  for (const name of ['h-kasino', 'h-tek', 'park', 'h-horoskop']) {
    await walk(page, BUILDING.indexOf(name));
    Object.assign(seen, await moving(page));
  }
  const blink = await page.evaluate(() =>
    document.querySelector('.h-kasino').classList.contains('blink'),
  );
  check(
    `${label}: nothing on the roofs moves with reduced motion`,
    !Object.keys(seen).length && !blink,
    JSON.stringify(seen),
  );
  check(`${label}: no errors`, !errors.length, errors.join(' | '));
  await context.close();
};

const CHRISTMAS_EVE = new Date('2026-12-24T15:00:00+01:00');
const BOXING_DAY = new Date('2026-12-26T00:00:01+01:00');

const holger = async (browser, label, options, touch, now) => {
  const calendar = now < BOXING_DAY;
  const { context, page, errors } = await open(browser, options, { greeted: false, now });
  await page.clock.setFixedTime(now);
  const tipAfterTap = async () => {
    if (!calendar) return dialogue(page);
    const asked = await dialogue(page);
    check(
      `${label}: until the last door is open he asks about the calendar first`,
      /^Leder du efter julekalenderen\?/.test(asked?.text || '') &&
        asked.choices.join() === 'Vis vej,Et andet råd',
      JSON.stringify(asked),
    );
    await choose(page, 'mere');
    return dialogue(page);
  };
  await load(page);
  await walk(page, PARK - 1);
  check(`${label}: no greeting before the park`, !(await dialogue(page)));
  await walk(page, PARK, 3000);
  const hello = await dialogue(page);
  check(
    `${label}: Holger greets you once you stop at the park`,
    hello?.speaker === 'Holger' &&
      /Jeg hedder Holger/.test(hello.text) &&
      hello.choices.join() === 'Ja tak,Nej tak',
    JSON.stringify(hello),
  );
  const hidden = await page.evaluate(() => {
    const bubble = document.querySelector('.park-ven .taeller-boble');
    return getComputedStyle(bubble).display === 'none' || getComputedStyle(bubble).opacity === '0';
  });
  check(`${label}: his bubble hides while he talks`, hidden);
  await shot(page, path.join(SHOTS, `holger-${label.replace(/\W+/g, '-')}.png`));
  await choose(page, 'ja');
  const first = await dialogue(page);
  check(
    `${label}: the first tip fits the device`,
    (touch ? /^Swipe opad/ : /^Hop med mellemrumstasten/).test(first?.text || '') &&
      first.choices.join() === 'Et tip til,Tak',
    JSON.stringify(first),
  );
  await choose(page, 'mere');
  const second = await dialogue(page);
  check(
    `${label}: one more tip`,
    /^Den lyserøde kiosk sælger hatte for ost\. Ja, hatte\.$/.test(second?.text || ''),
    JSON.stringify(second),
  );
  await choose(page, 'tak');
  const saved = await page.evaluate(() => [
    localStorage.getItem('bmo-holger-hej'),
    localStorage.getItem('bmo-holger'),
  ]);
  check(
    `${label}: Tak closes, and he remembers you and the next tip`,
    !(await dialogue(page)) && saved.join() === '1,2',
    saved.join(),
  );
  await walk(page, PARK + 1);
  await walk(page, PARK, 2800);
  check(`${label}: no second greeting`, !(await dialogue(page)));
  const bubble = await page.evaluate(() => {
    const e = document.querySelector('.park-ven .taeller-boble');
    return getComputedStyle(e).display !== 'none' && getComputedStyle(e).opacity !== '0';
  });
  check(`${label}: the bubble invites you back`, bubble);
  const sign = await page.textContent('.park-ven .taeller-boble');
  check(
    `${label}: the bubble's words follow the calendar`,
    sign === (calendar ? 'Julekalenderen?' : 'Et godt råd?'),
    sign,
  );
  await page.evaluate(() => document.querySelector('.park-ven').click());
  await page.waitForTimeout(1400);
  const third = await tipAfterTap();
  check(
    `${label}: tapping Holger gives the next tip`,
    (touch ? /^Swipe til siden/ : /^Gå med piletasterne/).test(third?.text || ''),
    JSON.stringify(third),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  check(`${label}: Escape closes him`, !(await dialogue(page)));
  await walk(page, PARK - 1);
  await page.evaluate(() => document.querySelector('.park-ven').click());
  await page.waitForTimeout(3600);
  const far = await tipAfterTap();
  check(
    `${label}: tapping Holger from the house before walks you to him, then he talks`,
    (await here(page)) === PARK && /^Slå mørk tilstand til/.test(far?.text || ''),
    JSON.stringify([await here(page), far]),
  );
  await walk(page, PARK + 1, 1600);
  check(`${label}: walking away ends the talk`, !(await dialogue(page)));
  check(
    `${label}: no errors`,
    !errors.length && (await page.evaluate(() => window.__csp.length)) === 0,
    errors.concat(await page.evaluate(() => window.__csp)).join(' | '),
  );
  if (calendar) {
    await walk(page, PARK, 1600);
    await page.evaluate(() => document.querySelector('.park-ven').click());
    await page.waitForTimeout(1400);
    await page.click('.dialogue-knap[data-valg="jul"]');
    const there = await page.waitForURL('**/jul/', { timeout: 15000 }).then(
      () => true,
      () => false,
    );
    check(`${label}: "Vis vej" leads to the calendar`, there, page.url());
  }
  await context.close();
};

const tally = async (browser, label, options, phone) => {
  const { context, page, errors } = await open(browser, options);
  await load(page);
  const info = await page.evaluate(() => ({
    chip: document.querySelector('.by-chip .by-n')?.textContent || '',
    places: [...document.querySelectorAll('.by-sted')].map(b => +b.dataset.stop),
    keys: [...document.querySelectorAll('.spil-ost .skive')].map(s => s.dataset.ost),
  }));
  check(`${label}: the chip still counts 12 places`, /^\d+\/12$/.test(info.chip), info.chip);
  check(
    `${label}: the park is not a place in the list`,
    !info.places.includes(PARK) && info.places.length > 0,
    info.places.join(),
  );
  check(
    `${label}: one cheese slice per gap, also over Skyggelandet, on every screen`,
    [...info.keys].sort().join() === [...KEYS].sort().join(),
    info.keys.join(),
  );
  check(`${label}: no errors`, !errors.length, errors.join(' | '));
  await context.close();
};

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const desk = { viewport: { width: 1440, height: 900 } };
  const gpu = { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] };
  const chrome = await chromium.launch(gpu);
  const safari = await webkit.launch();
  const only = (process.env.TAG_ONLY || '').split(',').filter(Boolean);
  const want = name => !only.length || only.includes(name);
  if (want('geometry')) await geometry(chrome, 'desk 1440', desk);
  if (want('geometry'))
    await geometry(chrome, 'desk 1280x720', { viewport: { width: 1280, height: 720 } });
  if (want('geometry')) await geometry(chrome, 'Pixel 7', devices['Pixel 7']);
  if (want('geometry')) await geometry(safari, 'iPhone 13', devices['iPhone 13']);
  if (want('geometry')) await geometry(safari, 'iPhone SE', devices['iPhone SE']);
  if (want('motion')) await motion(chrome, 'desk motion', desk);
  if (want('motion')) await motion(safari, 'iPhone motion', devices['iPhone 13']);
  if (want('calm')) await calm(chrome, 'desk calm', desk);
  if (want('calm')) await calm(safari, 'iPhone calm', devices['iPhone 13']);
  if (want('holger')) await holger(chrome, 'desk Holger', desk, false, CHRISTMAS_EVE);
  if (want('holger')) await holger(chrome, 'desk Holger 26 Dec', desk, false, BOXING_DAY);
  if (want('holger'))
    await holger(safari, 'iPhone Holger', devices['iPhone 13'], true, CHRISTMAS_EVE);
  if (want('holger'))
    await holger(safari, 'iPhone Holger 26 Dec', devices['iPhone 13'], true, BOXING_DAY);
  if (want('tally')) await tally(chrome, 'desk tally', desk, false);
  if (want('tally')) await tally(safari, 'iPhone tally', devices['iPhone 13'], true);
  await chrome.close();
  await safari.close();
  console.log(`tag_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

import { chromium, webkit } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8795').replace(/\/$/, '');
const ONLY = process.argv.slice(3);
const SIZES = [
  [320, 568],
  [390, 844],
  [430, 932],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
];
const DAY = 'rgb(154, 213, 243)';
const NIGHT = 'rgb(42, 60, 120)';
const FLAGS = ['bmo-by', 'bmo-holger-hej', 'bmo-herold', 'bmo-lulu', 'bmo-vogter'];
const NOISE = /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed/;
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const wait = (page, ms) => page.waitForTimeout(ms);
const small = ([width, height]) => width < 700 || height < 500;

const open = async (browser, [width, height], { calm = false, first = false } = {}) => {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: small([width, height]),
    reducedMotion: calm ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(
    ({ flags, first }) => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
      );
      addEventListener('pagereveal', event => {
        window.__change = event.viewTransition ? '' : 'none';
        event.viewTransition?.ready.then(
          () => {
            window.__change = document
              .getAnimations()
              .filter(a => /-(old|new)\(root\)$/.test(a.effect?.pseudoElement))
              .map(a => a.animationName)
              .sort()
              .join(' ');
          },
          () => (window.__change = 'none'),
        );
      });
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('bmo-mode', 'light');
      localStorage.setItem('bmo-rum', '1');
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      if (first) return;
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      for (const flag of flags) localStorage.setItem(flag, '1');
    },
    { flags: FLAGS, first },
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => NOISE.test(error.message) || errors.push(error.message));
  page.on('console', m => m.type() === 'error' && !NOISE.test(m.text()) && errors.push(m.text()));
  await page.goto(`${BASE}/`);
  return { page, context, errors };
};
const ready = async page => {
  await page.waitForSelector('.gade.spil .by-chip');
  await page.evaluate(() => import('/assets/js/street/street.js').then(m => m.walkTo(0, true)));
  await wait(page, 900);
};
const scroll = async (page, to) => {
  await page.evaluate(async to => {
    document.querySelector('.gade-strip').scrollLeft = to;
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  }, to);
  await wait(page, 120);
};
const look = page =>
  page.evaluate(() => {
    const find = s => document.querySelector(s);
    const x = el => new DOMMatrix(getComputedStyle(el).transform).e;
    const layer = find('.gade-havn');
    const scale = layer.offsetWidth / 1280;
    const castle = find('.univers-kort > .borg').getBoundingClientRect();
    const seen = [layer, ...layer.querySelectorAll('.havn-krop, .havn-krop > svg, .havn-baad')];
    return {
      sx: find('.gade-strip').scrollLeft,
      scale,
      harbour: x(layer),
      houses: x(find('.gade-bagby')),
      castle: [castle.left, castle.right],
      clear: Math.min(...seen.map(el => Number(getComputedStyle(el).opacity))),
      hidden: getComputedStyle(layer).visibility === 'hidden',
      asleep: find('.havn-vej').classList.contains('slumrer'),
      wide: document.documentElement.scrollWidth - innerWidth,
    };
  });

const walk = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')}`;
  const { page, context, errors } = await open(browser, size);
  await ready(page);
  const start = (await look(page)).sx;
  check(`${tag} no harbour hint before he has been there`, !(await page.$('.havn-vink')));
  const rows = [];
  for (const share of [1, 0.8, 0.6, 0.4, 0.2, 0]) {
    await scroll(page, Math.round(start * share));
    rows.push(await look(page));
  }
  const gaps = rows.map(row => (row.houses - row.harbour) / row.scale);
  check(
    `${tag} nothing in the harbour is see-through`,
    rows.every(r => r.clear === 1 && !r.hidden),
  );
  check(
    `${tag} harbour and houses move as one`,
    Math.max(...gaps) - Math.min(...gaps) < 1.5,
    gaps.map(g => g.toFixed(1)).join(' '),
  );
  check(
    `${tag} the first tree and house stand on the quay`,
    gaps[0] > 185 && gaps[0] < 330,
    gaps[0].toFixed(0),
  );
  check(
    `${tag} lighthouse and boat are in view at the barrier`,
    rows[5].harbour + 160 * rows[5].scale > 0 &&
      rows[5].harbour + 545 * rows[5].scale < size[0] &&
      rows[5].harbour + 440 * rows[5].scale < rows[5].castle[0] + 40,
    JSON.stringify(rows[5]),
  );
  check(
    `${tag} no sideways scroll`,
    rows.every(r => r.wide <= 0),
  );
  await scroll(page, start * 6);
  const far = await look(page);
  check(
    `${tag} deep in the town the harbour is out of the picture`,
    far.hidden || far.harbour + 960 * far.scale <= Math.max(0, far.castle[1]) + 2,
    JSON.stringify(far),
  );
  check(
    `${tag} no errors`,
    !errors.length && !(await page.evaluate(() => window.__csp.length)),
    errors[0],
  );
  await context.close();
};

const stroll = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} on foot`;
  const { page, context } = await open(browser, size);
  await ready(page);
  await page.evaluate(() => {
    const find = s => document.querySelector(s);
    const [layer, houses, body] = ['.gade-havn', '.gade-bagby', '.havn-krop'].map(find);
    const x = el => new DOMMatrix(el.style.transform).e;
    window.__walk = [];
    const step = () => {
      const see = Math.min(...[layer, body].map(el => Number(getComputedStyle(el).opacity)));
      window.__walk.push([x(layer), x(houses) - x(layer), see]);
      requestAnimationFrame(step);
    };
    step();
  });
  await page.keyboard.down('ArrowLeft');
  const hint = await page.waitForSelector('.havn-vink.vist', { timeout: 9000 }).catch(() => null);
  await page.keyboard.up('ArrowLeft');
  check(`${tag} the harbour hint shows at the barrier`, hint);
  const steps = await page.evaluate(() => window.__walk);
  const gaps = steps.map(([, gap]) => gap);
  const moves = steps.slice(1).map(([at], i) => at - steps[i][0]);
  check(`${tag} the harbour moved`, moves.filter(m => m > 0.05).length > 10, moves.length);
  check(`${tag} never back and forth`, Math.min(...moves) > -0.2, Math.min(...moves));
  check(`${tag} never see-through`, Math.min(...steps.map(([, , see]) => see)) === 1);
  check(`${tag} glued to the houses`, Math.max(...gaps) - Math.min(...gaps) < 0.3);
  await context.close();
};

const click = async (browser, kind, size, away) => {
  const tag = `${kind} ${size.join('x')} ${away ? 'from the castle' : 'at the barrier'}`;
  const { page, context } = await open(browser, size);
  await ready(page);
  if (!away) await scroll(page, 0);
  await wait(page, 300);
  const point = await page.evaluate(() => {
    const strip = document.querySelector('.havn-vej').getBoundingClientRect();
    const x = Math.max(12, strip.right - 60);
    const y = strip.bottom - 60;
    return { x, y, link: Boolean(document.elementFromPoint(x, y)?.closest('.havn-vej')) };
  });
  check(`${tag} the harbour can be clicked`, point.link, JSON.stringify(point));
  await (small(size) ? page.touchscreen.tap(point.x, point.y) : page.mouse.click(point.x, point.y));
  const there = await page.waitForURL(/\/havet\/?/, { timeout: 9000 }).then(
    () => true,
    () => false,
  );
  check(`${tag} leads to the sea`, there, page.url());
  const change = () =>
    page
      .waitForFunction(() => window.__change, null, { timeout: 4000 })
      .then(value => value.jsonValue())
      .catch(() => 'not told');
  const out = await change();
  check(`${tag} the town melts into the sea`, /^(rejse-ind rejse-ud|none)$/.test(out), out);
  await wait(page, 1500);
  await page.evaluate(() => document.querySelector('#knap-hjem').click());
  await page.waitForURL(url => url.pathname === '/', { timeout: 9000 });
  const home = await change();
  check(`${tag} the sea melts into the town`, /^(havet-ud havnen-ind|none)$/.test(home), home);
  await context.close();
};

const chase = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} during the chase`;
  const { page, context } = await open(browser, size);
  await ready(page);
  await scroll(page, 0);
  await page.evaluate(() => document.documentElement.classList.add('jagt'));
  await wait(page, 200);
  const label = await page.getAttribute('.havn-vej', 'aria-label');
  check(`${tag} the harbour says it is closed`, /lukket/.test(label), label);
  await page.evaluate(() => document.querySelector('.havn-vej').click());
  await wait(page, 2200);
  check(`${tag} a click stays in the town`, !page.url().includes('/havet'), page.url());
  await context.close();
};

const calm = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} reduced motion`;
  const { page, context } = await open(browser, size, { calm: true });
  await ready(page);
  const { sx: start } = await look(page);
  const still = [];
  for (const at of [0, start * 0.5, start, start * 1.6, start * 2.4]) {
    await scroll(page, Math.round(at));
    await wait(page, 500);
    const row = await look(page);
    const covered = row.castle[1] >= row.harbour + 960 * row.scale;
    still.push(row.harbour);
    check(
      `${tag} at ${Math.round(at)} the harbour shows only while the castle hides its end`,
      row.clear === (covered ? 1 : 0) && row.asleep === !covered,
      JSON.stringify(row),
    );
    if (!at) check(`${tag} the harbour is there at the barrier`, row.clear === 1);
  }
  check(
    `${tag} the harbour stands still`,
    new Set(still.map(x => x.toFixed(1))).size === 1,
    still.join(' '),
  );
  await context.close();
};

const dusk = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} night`;
  const { page, context } = await open(browser, size);
  await ready(page);
  await scroll(page, 0);
  const water = () =>
    page.evaluate(() =>
      getComputedStyle(document.querySelector('.gade-havn')).getPropertyValue('--havn-vand-1'),
    );
  check(`${tag} the water starts in its day colour`, (await water()) === DAY, await water());
  await page.evaluate(() => {
    document.documentElement.classList.remove('dawn');
    document.documentElement.classList.add('dark');
  });
  await wait(page, 600);
  const middle = await water();
  check(`${tag} the water changes gradually`, middle !== DAY && middle !== NIGHT, middle);
  await wait(page, 1400);
  check(`${tag} the water ends in its night colour`, (await water()) === NIGHT, await water());
  await context.close();
};

const welcome = async (browser, kind, size) => {
  const tag = `${kind} ${size.join('x')} first visit`;
  const { page, context } = await open(browser, size, { first: true });
  await page.waitForSelector('html.velkomst .gade-havn', { state: 'attached' });
  const state = () =>
    page.evaluate(() => {
      const layer = document.querySelector('.gade-havn');
      const style = getComputedStyle(layer);
      return [style.visibility, Number(style.opacity)];
    });
  check(`${tag} the harbour waits behind the clouds`, (await state())[0] === 'hidden');
  await wait(page, 1500);
  await (small(size) ? page.tap('.velkomst-vink') : page.click('.velkomst-vink'));
  await page.waitForSelector('.dialogue-knap');
  await wait(page, 2600);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.documentElement.classList.contains('velk-rejs'));
  const apart = await page.evaluate(
    () =>
      new Promise(resolve => {
        const [harbour, houses] = ['.gade-havn', '.gade-bagby'].map(s => document.querySelector(s));
        const from = performance.now();
        let most = 0;
        const step = () => {
          const gap =
            Number(getComputedStyle(harbour).opacity) - Number(getComputedStyle(houses).opacity);
          most = Math.max(most, Math.abs(gap));
          if (performance.now() - from < 2500) requestAnimationFrame(step);
          else resolve(most);
        };
        step();
      }),
  );
  check(`${tag} harbour and houses appear together`, apart < 0.05, apart.toFixed(2));
  await page.waitForFunction(() => !document.documentElement.classList.contains('velkomst'), null, {
    timeout: 15000,
  });
  await wait(page, 600);
  const [visibility, opacity] = await state();
  check(
    `${tag} the harbour is there after the welcome`,
    visibility === 'visible' && opacity === 1,
    `${visibility} ${opacity}`,
  );
  await context.close();
};

(async () => {
  const kinds = [
    ['Chromium', chromium],
    ['WebKit', webkit],
  ].filter(([kind]) => !ONLY.length || ONLY.includes(kind));
  await Promise.all(
    kinds.map(async ([kind, type]) => {
      const browser = await type.launch();
      const desk = [1440, 900];
      const phone = [390, 844];
      const jobs = [
        ...SIZES.map(size => () => walk(browser, kind, size)),
        ...[desk, phone, [844, 390], [768, 1024]].map(size => () => stroll(browser, kind, size)),
        () => click(browser, kind, desk, true),
        () => click(browser, kind, desk, false),
        () => click(browser, kind, phone, false),
        () => click(browser, kind, [844, 390], true),
        () => chase(browser, kind, phone),
        ...[desk, phone, [844, 390], [1024, 768]].map(size => () => calm(browser, kind, size)),
        () => dusk(browser, kind, desk),
        () => welcome(browser, kind, desk),
        () => welcome(browser, kind, phone),
      ];
      const lane = async () => {
        while (jobs.length) await jobs.shift()();
      };
      await Promise.all([lane(), lane(), lane()]);
      await browser.close();
    }),
  );
  console.log(`havn_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

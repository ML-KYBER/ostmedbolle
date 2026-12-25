import crypto from 'node:crypto';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'natbyg3');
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
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const open = async (browser, options = {}, setup = {}) => {
  const context = await browser.newContext({
    ...options,
    reducedMotion: setup.reduced ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(setup => {
    window.__csp = [];
    window.__stat = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
    sessionStorage.setItem('bmo-nyhed-vist', '1');
    localStorage.setItem('bmo-rum', '1');
    if (setup.dark) localStorage.setItem('bmo-mode', 'dark');
    if (setup.entered) localStorage.setItem('bmo-by', '1');
    if (setup.consent)
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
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
  const stat = [];
  page.on(
    'request',
    request => /\/api\/(stat|samtykke)\.php/.test(request.url()) && stat.push(request.url()),
  );
  page.on('console', m => {
    if (m.type() === 'error' && !TEARDOWN.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !TEARDOWN.test(e.message) && errors.push(e.message.slice(0, 200)));
  page.errors = errors;
  page.stat = stat;
  return page;
};
const done = async page => {
  const injected = /^style-src-elem inline :\d+$/;
  const safari = page.context().browser().browserType().name() === 'webkit';
  const csp = ((await page.evaluate(() => window.__csp).catch(() => [])) || []).filter(
    entry => !(safari && injected.test(entry)),
  );
  check('no csp violations', csp.length === 0, csp.join(' | '));
  check('no page errors', page.errors.length === 0, page.errors.join(' | '));
  await page.context().close();
};
const visit = async (page, hash = '/', options = {}) => {
  await page.goto(BASE + hash, options);
  await page.waitForSelector('.gade', { state: 'attached' });
  await sleep(300);
};
const cls = (page, name) =>
  page.evaluate(name => document.documentElement.classList.contains(name), name);
const waitCls = (page, name, on = true, timeout = 20000) =>
  page.waitForFunction(
    ([name, on]) => document.documentElement.classList.contains(name) === on,
    [name, on],
    { timeout },
  );
const stored = (page, key) => page.evaluate(key => localStorage.getItem(key), key);
const townShown = page =>
  page.evaluate(() => {
    const house = document.querySelector('.univers-kort > li');
    const walker = document.querySelector('.bollenaut');
    const busy = [...document.querySelectorAll('.univers-kort > li, .bollenaut')].some(
      node => node.getAnimations().length > 0,
    );
    return {
      visible: getComputedStyle(house).visibility === 'visible',
      walkerVisible: getComputedStyle(walker).opacity === '1',
      busy,
      welcome:
        Boolean(document.querySelector('#velkomst')) &&
        getComputedStyle(document.querySelector('#velkomst')).display !== 'none',
      layers: document.querySelectorAll('.velk-scene, .velk-skyer, .velk-plads').length,
    };
  });
const begin = async (page, how, phone) => {
  if (how === 'wheel') await page.mouse.wheel(0, 120);
  else if (how === 'enter') await page.keyboard.press('Enter');
  else if (how === 'space') await page.keyboard.press('Space');
  else if (how === 'swipe')
    await page.evaluate(() => {
      const touch = (x, y) =>
        new Touch({ identifier: 1, target: document.body, clientX: x, clientY: y });
      const fire = (type, y) =>
        document.body.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            cancelable: true,
            touches: type === 'touchend' ? [] : [touch(200, y)],
          }),
        );
      fire('touchstart', 500);
      fire('touchmove', 440);
      fire('touchmove', 380);
      fire('touchend', 380);
    });
  else if (phone) await page.tap('.velkomst-vink');
  else await page.click('.velkomst-vink');
};
const answer = async (page, id, phone) => {
  await page.waitForSelector('.dialogue-knap');
  await sleep(2600);
  const sel = `.dialogue-knap[data-valg=${id}]`;
  if (phone) await page.tap(sel);
  else await page.click(sel);
};

const walk = async (browser, tag, options, setup, outcome, phone) => {
  const page = await open(browser, options, setup);
  await visit(page);
  check(`${tag} first visit has the class`, await cls(page, 'velkomst'));
  const hidden = await page.evaluate(
    () => getComputedStyle(document.querySelector('.univers-kort')).visibility,
  );
  check(`${tag} no town before the welcome`, hidden === 'hidden', hidden);
  await sleep(3200);
  const word = await page.evaluate(() => {
    const strong = document.querySelector('.velkomst-hej strong').getBoundingClientRect();
    const knap = document.querySelector('.velkomst-vink').getBoundingClientRect();
    const logo = document.querySelector('main > .logo').getBoundingClientRect();
    return {
      strong: strong.height,
      knap: knap.height,
      bottom: knap.bottom,
      h: innerHeight,
      logo: logo.width,
      w: innerWidth,
      text: document.querySelector('.velkomst-hej').textContent,
    };
  });
  check(
    `${tag} title and hint`,
    !/Velkommen til/.test(word.text) && /Bollebyen/.test(word.text) && word.knap >= 48,
    JSON.stringify(word),
  );
  check(`${tag} hint clear of the bottom`, word.bottom <= word.h - 40, JSON.stringify(word));
  check(`${tag} crest is big`, word.logo > Math.min(word.w, word.h) * 0.2, String(word.logo));
  check(`${tag} Bollebyen on one line`, word.strong < 160, String(word.strong));
  await page.screenshot({
    caret: 'initial',
    path: path.join(SHOTS, `velkomst-welcome-${tag}.png`),
  });
  await begin(page, 'button', phone);
  await waitCls(page, 'velk-port');
  await page.waitForSelector('.dialogue-knap');
  await sleep(2800);
  const box = await page.evaluate(() => {
    const [yes, no] = [...document.querySelectorAll('.dialogue-knap')].map(k =>
      k.getBoundingClientRect(),
    );
    const dialog = document.querySelector('.dialogue');
    return {
      same:
        Math.abs(yes.width - no.width) < 1 &&
        Math.abs(yes.height - no.height) < 1 &&
        Math.abs(yes.top - no.top) < 1,
      focus: document.activeElement === dialog,
      text: dialog.textContent,
      barrierDown: !document.querySelector('.vp-bom').classList.contains('oppe'),
    };
  });
  check(`${tag} equal buttons, none focused`, box.same && box.focus, JSON.stringify(box));
  check(
    `${tag} the card's words`,
    /Må vi tælle med\?/.test(box.text) &&
      /Ja tak/.test(box.text) &&
      /Nej tak/.test(box.text) &&
      /Læs mere/.test(box.text),
  );
  check(`${tag} barrier down while asking`, box.barrierDown);
  const gate = await page.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const walker = rect('.bollenaut');
    const barrier = rect('.vp-bom');
    const taeller = rect('.vp-taeller');
    const dialog = rect('.dialogue');
    const crest = rect('main > .logo');
    const portrait = document.querySelector('.dialogue-medalje');
    const body = document.querySelector('.dialogue-krop');
    const ground = rect('.gade-jord');
    return {
      walkerIn: walker.left >= 0 && walker.right <= innerWidth,
      walkerClear: walker.right <= barrier.left + barrier.width * 0.15,
      taellerIn: taeller.right <= innerWidth && taeller.left >= 0,
      clearOfBox: [walker, barrier, taeller].every(
        part =>
          part.bottom <= dialog.top + 4 ||
          part.top >= dialog.bottom - 4 ||
          part.right <= dialog.left + 4 ||
          part.left >= dialog.right - 4,
      ),
      belowCrest: Math.min(walker.top, barrier.top, taeller.top) >= crest.bottom - 4,
      boxUnderCrest:
        dialog.top >= crest.bottom - 4 || document.documentElement.classList.contains('velk-hoej'),
      place: document.documentElement.classList.contains('velk-hoej')
        ? 'top'
        : dialog.left > taeller.right - 4
          ? 'beside'
          : 'above',
      groundStill: Math.abs(ground.top - (innerHeight - ground.height)) <= 2,
      noPortrait: !portrait || getComputedStyle(portrait).display === 'none',
      noScroll: body.scrollHeight <= body.clientHeight + 1,
      dialog: Math.round(dialog.height),
    };
  });
  check(
    `${tag} Bollenaut, barrier and Taelleren fully visible`,
    gate.walkerIn && gate.walkerClear && gate.taellerIn && gate.clearOfBox && gate.belowCrest,
    JSON.stringify(gate),
  );
  check(`${tag} no portrait double at the gate`, gate.noPortrait, JSON.stringify(gate));
  if (tag !== 'iphone-320')
    check(`${tag} whole question without scrolling`, gate.noScroll, JSON.stringify(gate));
  check(
    `${tag} the box stays under the crest or the crest steps aside`,
    gate.boxUnderCrest,
    JSON.stringify(gate),
  );
  if (tag !== 'iphone-320')
    check(
      `${tag} the ground stays put while Taelleren asks`,
      gate.groundStill,
      JSON.stringify(gate),
    );
  check(`${tag} nothing sent before an answer`, page.stat.length === 0, page.stat.join());
  await page.screenshot({ caret: 'initial', path: path.join(SHOTS, `velkomst-gate-${tag}.png`) });
  if (outcome === 'escape') await page.keyboard.press('Escape');
  else await answer(page, outcome, phone).catch(() => {});
  if (outcome === 'escape')
    check(
      `${tag} escape sends nothing`,
      page.stat.length === 0 && (await stored(page, 'bmo-samtykke')) === null,
    );
  await waitCls(page, 'velk-rejs');
  await sleep(1100);
  await page.screenshot({ caret: 'initial', path: path.join(SHOTS, `velkomst-reveal-${tag}.png`) });
  await page.waitForSelector('.dialogue-navn', { timeout: 15000 });
  await page.waitForFunction(
    () => document.querySelector('.dialogue-navn')?.textContent === 'Herolden',
    null,
    { timeout: 15000 },
  );
  await sleep(2600);
  const town = await townShown(page);
  check(
    `${tag} town in place`,
    town.visible && town.walkerVisible && !town.busy && !town.welcome && town.layers === 0,
    JSON.stringify(town),
  );
  const place = await page.evaluate(() => {
    const walker = document.querySelector('.bollenaut').getBoundingClientRect();
    const door = document.querySelector('a.uk.port').getBoundingClientRect();
    return {
      walker: walker.left + walker.width / 2,
      door: door.left + door.width / 2,
      bottom: walker.bottom,
      h: innerHeight,
      jord: innerHeight - document.querySelector('.gade-jord').getBoundingClientRect().top,
    };
  });
  check(
    `${tag} walker at the castle gate`,
    Math.abs(place.walker - place.door) < Math.max(60, place.door * 0.25) &&
      place.bottom <= place.h - place.jord + 20,
    JSON.stringify(place),
  );
  check(
    `${tag} class gone, flag stored`,
    !(await cls(page, 'velkomst')) && (await stored(page, 'bmo-by')) === '1',
  );
  check(`${tag} herald asked`, (await stored(page, 'bmo-herold')) === '1');
  const sent = await stored(page, 'bmo-samtykke');
  if (outcome === 'ja') check(`${tag} ja stored`, /"valg":"ja"/.test(sent));
  if (outcome === 'nej') check(`${tag} nej stored`, /"valg":"nej"/.test(sent));
  if (outcome === 'escape') check(`${tag} escape stored nothing`, sent === null);
  if (outcome === 'nej' || outcome === 'escape')
    check(`${tag} nothing sent`, page.stat.length === 0, page.stat.join());
  await page.screenshot({ caret: 'initial', path: path.join(SHOTS, `velkomst-herald-${tag}.png`) });
  return page;
};

const startSampling = page =>
  page.evaluate(() => {
    const walker = document.querySelector('.bollenaut');
    const ground = document.querySelector('.gade-jord');
    const section = document.querySelector('.gade');
    window.__walk = [];
    window.__falder = false;
    new MutationObserver(() => {
      if (walker.classList.contains('velk-falder')) window.__falder = true;
    }).observe(walker, { attributes: true, attributeFilter: ['class'] });
    const gate = section.querySelector('.univers-kort .uk');
    const share = gate.classList.contains('hus')
      ? 0.8125
      : gate.classList.contains('park-ven')
        ? 1.52
        : 0.5;
    window.__home = () => gate.getBoundingClientRect().left + gate.offsetWidth * share;
    window.__tick = setInterval(() => {
      const box = walker.getBoundingClientRect();
      window.__walk.push({
        l: box.left,
        r: box.right,
        c: box.left + box.width / 2,
        o: parseFloat(getComputedStyle(walker).opacity),
        top: box.top,
        g: ground.getBoundingClientRect().top,
        rejs: document.documentElement.classList.contains('velk-rejs'),
        bom: Boolean(document.querySelector('.vp-bom.oppe')),
        ask: Boolean(document.querySelector('.dialogue')),
        town:
          getComputedStyle(document.querySelector('.univers-kort > li')).visibility === 'visible',
      });
    }, 50);
  });

const stopSampling = page =>
  page.evaluate(() => {
    clearInterval(window.__tick);
    return { samples: window.__walk, falder: window.__falder, home: window.__home() };
  });

const judge = (tag, run, size, reduced) => {
  const seen = run.samples.findIndex(
    sample => sample.o > 0.05 && sample.r > 0 && sample.l < size.w,
  );
  const list = seen < 0 ? [] : run.samples.slice(seen);
  check(`${tag} walker seen`, list.length > 10, String(list.length));
  const inside = list.findIndex(sample => sample.l >= -1);
  const rest = inside < 0 ? [] : list.slice(inside);
  check(
    `${tag} never leaves the screen`,
    rest.length > 10 &&
      rest.every(
        sample =>
          sample.l >= -1 && sample.r <= size.w + 1 && sample.top >= 0 && sample.top < size.h,
      ),
    JSON.stringify(rest.find(sample => sample.l < -1 || sample.r > size.w + 1 || sample.top < 0)),
  );
  let low = Infinity;
  let worst = 0;
  let rawLow = Infinity;
  let rawWorst = 0;
  for (const sample of list) {
    const rel = sample.top - sample.g;
    low = Math.min(low, rel);
    worst = Math.max(worst, rel - low);
    rawLow = Math.min(rawLow, sample.top);
    rawWorst = Math.max(rawWorst, sample.top - rawLow);
  }
  check(`${tag} never comes down from above (on the ground)`, worst <= 12, String(worst));
  const lifted = list.some(sample => Math.abs(sample.g - list[0].g) > 2);
  if (!lifted)
    check(`${tag} never comes down from above (screen)`, rawWorst <= 12, String(rawWorst));
  let back = 0;
  for (let index = 1; index < list.length; index++)
    back = Math.min(back, list[index].c - list[index - 1].c);
  check(`${tag} never walks left`, back >= -2, String(back));
  check(`${tag} no falling class`, run.falder === false);
  const end = list[list.length - 1];
  check(
    `${tag} ends on the town spot`,
    Math.abs(end.c - run.home) <= 6 && end.town,
    JSON.stringify({ end, home: run.home }),
  );
  const steps = new Set(
    list.filter(sample => sample.c > 0).map(sample => Math.round(sample.c / 4)),
  );
  if (reduced) check(`${tag} no walking frames`, steps.size <= 3, String(steps.size));
  else check(`${tag} walks in steps`, steps.size > 8, String(steps.size));
  return { list, lifted };
};

const entrance = async (browser, tag, options, setup, phone, how = 'none') => {
  const page = await open(browser, options, setup);
  await visit(page);
  await sleep(3200);
  const size = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  await begin(page, 'button', phone);
  await waitCls(page, 'velk-port');
  await startSampling(page);
  if (!setup.consent) {
    await page.waitForSelector('.dialogue-knap');
    await answer(page, 'nej', phone).catch(() => {});
  }
  const [when, mode] = how.split('-');
  if (when === 'walk') await sleep(1300);
  if (when === 'mid') {
    await waitCls(page, 'velk-rejs');
    await sleep(600);
  }
  if (mode === 'key') await page.keyboard.press('x');
  else if (mode === 'tap') {
    if (phone) await page.touchscreen.tap(size.w - 8, size.h / 2);
    else await page.mouse.click(size.w - 8, size.h / 2);
  }
  await page.waitForFunction(
    () => document.querySelector('.dialogue-navn')?.textContent === 'Herolden',
    null,
    { timeout: 20000 },
  );
  await sleep(1200);
  const run = await stopSampling(page);
  if (how === 'none') judge(tag, run, size, setup.reduced);
  const out = await page.evaluate(() => {
    const box = document.querySelector('.bollenaut').getBoundingClientRect();
    return { c: box.left + box.width / 2, b: box.bottom };
  });
  const town = await townShown(page);
  check(
    `${tag} town up and flag stored`,
    town.visible &&
      !town.busy &&
      town.layers === 0 &&
      !(await cls(page, 'velkomst')) &&
      (await stored(page, 'bmo-by')) === '1',
    JSON.stringify(town),
  );
  check(
    `${tag} stands on his spot`,
    Math.abs(out.c - run.home) <= 6,
    JSON.stringify([out, run.home]),
  );
  await done(page);
  return out;
};

const policyAtGate = async (browser, tag, options, phone, how) => {
  const page = await open(browser, options);
  await visit(page);
  await sleep(3200);
  await begin(page, 'button', phone);
  await waitCls(page, 'velk-port');
  await page.waitForSelector('.dialogue-knap');
  await sleep(2600);
  const more = page.locator('.dialogue-mere');
  if (phone) await more.tap();
  else await more.click();
  await page.waitForFunction(
    () => document.querySelector('#privat-statistik')?.checkVisibility(),
    null,
    {
      timeout: 5000,
    },
  );
  await sleep(1200);
  const aside = await page.evaluate(() => {
    const box = document.querySelector('.dialogue');
    return box.classList.contains('vent') && box.inert;
  });
  check(`${tag} ${how}: the box steps aside while the policy is open`, aside);
  const [kind, valg] = how.split('-');
  const tapOn = async selector => {
    if (phone) await page.locator(selector).tap();
    else await page.locator(selector).click();
  };
  if (kind === 'answer') {
    await tapOn(`#cookies-valg [data-valg=${valg}]`);
    await sleep(300);
  }
  if (kind === 'esc' || kind === 'answer') await page.keyboard.press('Escape');
  else if (kind === 'back') await tapOn('.retur');
  else if (kind === 'outside') await page.mouse.click(8, 8);
  if (kind === 'answer') {
    await waitCls(page, 'velk-rejs', true, 8000).catch(() => {});
    const thanks = await page
      .waitForFunction(
        () =>
          /Tak\. Så tæller|Helt i orden/.test(
            document.querySelector('.dialogue-tekst')?.textContent ?? '',
          ),
        null,
        { timeout: 8000 },
      )
      .then(() => true)
      .catch(() => false);
    check(`${tag} ${how}: the answer given in the card closes the box with thanks`, thanks);
    const saved = await stored(page, 'bmo-samtykke');
    check(`${tag} ${how}: stored ${valg}`, new RegExp(`"valg":"${valg}"`).test(saved ?? ''), saved);
    await sleep(1200);
  } else {
    const back = await page
      .waitForFunction(
        () => {
          const box = document.querySelector('.dialogue');
          return box && !box.classList.contains('vent') && !box.inert;
        },
        null,
        { timeout: 4000 },
      )
      .then(() => true)
      .catch(() => false);
    check(`${tag} ${how}: the box is back and answerable`, back);
    const down = await page.evaluate(
      () => !document.querySelector('.vp-bom')?.classList.contains('oppe'),
    );
    check(`${tag} ${how}: the barrier is still down`, down);
    check(`${tag} ${how}: nothing stored`, (await stored(page, 'bmo-samtykke')) === null);
    if (back) {
      await sleep(400);
      await answer(page, 'nej', phone).catch(() => {});
      await waitCls(page, 'velk-rejs', true, 8000).catch(() => {});
      check(
        `${tag} ${how}: Nej tak lets him in`,
        /"valg":"nej"/.test((await stored(page, 'bmo-samtykke')) ?? ''),
      );
    }
  }
  await done(page);
};

const heraldChoice = async (page, id, phone) => {
  const sel = `.dialogue-knap[data-valg=${id}]`;
  if (phone) await page.tap(sel);
  else await page.click(sel);
};

(async () => {
  const phoneOptions = { ...devices['iPhone 13'] };
  const chromium_ = await chromium.launch();

  for (const [tag, browser, options] of [
    ['desk', chromium_, { viewport: { width: 1440, height: 900 } }],
    ['iphone', null, phoneOptions],
  ]) {
    const engine = browser || (await webkit.launch());
    const page = await open(engine, options);
    await page.context().route(/\/assets\/js\/town\/welcome\.js/, async route => {
      await sleep(2500);
      await route.continue();
    });
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    const first = await page.evaluate(() => {
      const style = selector => getComputedStyle(document.querySelector(selector));
      const logo = document.querySelector('main > .logo').getBoundingClientRect();
      return {
        velkomst: document.documentElement.classList.contains('velkomst'),
        jord: style('.gade-jord').opacity,
        walker: style('.bollenaut').opacity,
        arrow: style('.gade-pil.hoejre').visibility,
        hint: style('.gade > p').visibility,
        strip: style('.univers-kort').visibility,
        shown: style('#velkomst').display,
        logo: logo.width,
        centre: logo.left + logo.width / 2 - innerWidth / 2,
        w: innerWidth,
        run: Boolean(document.querySelector('.velk-b')),
      };
    });
    await page.screenshot({
      caret: 'initial',
      path: path.join(SHOTS, `velkomst-firstpaint-${tag}.png`),
    });
    check(
      `${tag} first paint is the welcome, before any module`,
      first.velkomst &&
        !first.run &&
        first.jord === '0' &&
        first.walker === '0' &&
        first.arrow === 'hidden' &&
        first.hint === 'hidden' &&
        first.strip === 'hidden' &&
        first.shown === 'flex' &&
        first.logo > 120 &&
        Math.abs(first.centre) < 3,
      JSON.stringify(first),
    );
    await page.context().close();
    if (!browser) await engine.close();
  }

  {
    const page = await open(chromium_, { viewport: { width: 1440, height: 900 } });
    await page.context().addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true });
    });
    await visit(page);
    await sleep(3200);
    await page.keyboard.press('Enter');
    await waitCls(page, 'velk-port');
    const lifted = await page
      .waitForFunction(
        () => document.querySelector('.vp-bom.oppe') || !document.querySelector('.vp-bom'),
        null,
        { timeout: 12000 },
      )
      .then(() => true)
      .catch(() => false);
    const gpc = await page.evaluate(
      up => ({ box: Boolean(document.querySelector('.dialogue')), up }),
      lifted,
    );
    check('privacy signal: no question, barrier up', !gpc.box && gpc.up, JSON.stringify(gpc));
    await page.waitForFunction(
      () => document.querySelector('.dialogue-navn')?.textContent === 'Herolden',
      null,
      { timeout: 20000 },
    );
    check(
      'privacy signal: no Taelleren by the gate',
      await page.evaluate(() => !document.querySelector('.by-taeller')),
    );
    check(
      'privacy signal: nothing sent to the statistics',
      page.stat.length === 0,
      page.stat.join(),
    );
    await done(page);
  }

  for (const how of ['wheel', 'enter', 'space', 'button']) {
    const page = await open(chromium_, { viewport: { width: 1440, height: 900 } });
    await visit(page);
    await begin(page, how, false);
    await waitCls(page, 'velk-port', true, 8000).catch(() => {});
    check(`begin by ${how}`, await cls(page, 'velk-port'));
    await done(page);
  }
  {
    const page = await open(chromium_, {
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await visit(page);
    await begin(page, 'swipe', true);
    await waitCls(page, 'velk-port', true, 8000).catch(() => {});
    check('begin by swipe', await cls(page, 'velk-port'));
    await done(page);
  }

  let page = await walk(
    chromium_,
    'desk-nej',
    { viewport: { width: 1440, height: 900 } },
    {},
    'nej',
    false,
  );
  await page.waitForTimeout(300);
  await heraldChoice(page, 'sale', false);
  await page
    .waitForFunction(() => document.querySelectorAll('.borg .uk.vist').length === 3, null, {
      timeout: 8000,
    })
    .catch(() => {});
  check(
    'herald: rooms lit',
    (await page.evaluate(() => document.querySelectorAll('.borg .uk.vist').length)) === 3,
  );
  check('herald: box closed', await page.evaluate(() => !document.querySelector('.dialogue')));
  await page.reload();
  await sleep(1500);
  check(
    'second visit: no welcome',
    !(await cls(page, 'velkomst')) &&
      (await page.evaluate(
        () =>
          !document.querySelector('.dialogue') &&
          getComputedStyle(document.querySelector('#velkomst') || document.body).display !== 'flex',
      )),
  );
  await sleep(1200);
  const again = await page.evaluate(() => Boolean(document.querySelector('.dialogue')));
  check('herald asks once', !again);
  await page.click('.by-herold');
  await page.waitForSelector('.dialogue-knap');
  check('herald asks again on a tap', true);
  await heraldChoice(page, 'kort', false);
  await page
    .waitForFunction(() => document.documentElement.classList.contains('kort'), null, {
      timeout: 8000,
    })
    .catch(() => {});
  check('herald: Til kortet opens the map', await cls(page, 'kort'));
  await done(page);

  page = await walk(
    chromium_,
    'desk-escape',
    { viewport: { width: 1440, height: 900 } },
    {},
    'escape',
    false,
  );
  check(
    'escape: Taelleren still by the gate',
    await page.evaluate(() => Boolean(document.querySelector('.by-taeller'))),
  );
  await heraldChoice(page, 'sale', false);
  await sleep(3500);
  check(
    'escape: nothing asks again by itself',
    await page.evaluate(() => !document.querySelector('.dialogue')),
  );
  await page.click('.by-taeller');
  await page.waitForSelector('.dialogue-knap');
  check(
    'escape: a tap opens the question',
    /Må vi tælle med/.test(
      await page.evaluate(() => document.querySelector('.dialogue').textContent),
    ),
  );
  await sleep(2600);
  await heraldChoice(page, 'ja', false);
  await sleep(2500);
  check(
    'escape: answering later stores ja',
    /"valg":"ja"/.test(await stored(page, 'bmo-samtykke')),
  );
  await sleep(2000);
  check(
    'escape: Taelleren leaves',
    await page.evaluate(() => !document.querySelector('.by-taeller')),
  );
  await done(page);

  page = await walk(
    chromium_,
    'desk-ja',
    { viewport: { width: 1440, height: 900 } },
    {},
    'ja',
    false,
  );
  await done(page);
  page = await walk(
    chromium_,
    'desk-1288',
    { viewport: { width: 1288, height: 666 } },
    {},
    'nej',
    false,
  );
  await done(page);
  page = await walk(
    chromium_,
    'desk-dark',
    { viewport: { width: 1440, height: 900 } },
    { dark: true },
    'nej',
    false,
  );
  await done(page);

  {
    const page = await open(chromium_, { viewport: { width: 1440, height: 900 } });
    await visit(page);
    await begin(page, 'enter', false);
    await waitCls(page, 'velk-port');
    await page.waitForSelector('.dialogue-knap');
    await sleep(2600);
    await page.click('.dialogue-knap[data-valg=nej]');
    await waitCls(page, 'velk-rejs');
    await sleep(900);
    await page.screenshot({
      caret: 'initial',
      path: path.join(SHOTS, 'velkomst-reveal-mid-desk.png'),
    });
    await page.keyboard.press('x');
    await sleep(350);
    const town = await townShown(page);
    check(
      'skip: end state at once',
      !(await cls(page, 'velkomst')) && town.visible && !town.busy && town.layers === 0,
      JSON.stringify(town),
    );
    check('skip: flag stored', (await stored(page, 'bmo-by')) === '1');
    await done(page);
  }

  {
    const page = await open(chromium_, { viewport: { width: 1440, height: 900 } });
    await visit(page);
    await page.keyboard.press('Enter');
    await waitCls(page, 'velk-port');
    await page.waitForSelector('.dialogue-knap');
    await sleep(2600);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(
      () => document.activeElement?.dataset?.valg || document.activeElement?.className,
    );
    check('keyboard: Tab reaches the answers', /ja|nej/.test(focused), focused);
    await page.keyboard.press('Escape');
    await waitCls(page, 'velkomst', false, 25000);
    await page.waitForFunction(
      () => document.querySelector('.dialogue-navn')?.textContent === 'Herolden',
      null,
      { timeout: 15000 },
    );
    await sleep(2500);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page
      .waitForFunction(() => document.documentElement.classList.contains('kort'), null, {
        timeout: 8000,
      })
      .catch(() => {});
    check('keyboard: whole first visit and the map', await cls(page, 'kort'));
    await done(page);
  }

  for (const [path_, name] of [
    ['/#cookies', 'cookies'],
    ['/#privatliv', 'privatliv'],
  ]) {
    const page = await open(chromium_, { viewport: { width: 1440, height: 900 } });
    await page.goto(BASE + path_);
    await page.waitForSelector('.gade', { state: 'attached' });
    await sleep(800);
    check(
      `${name} shows the town at once`,
      !(await cls(page, 'velkomst')) &&
        !(await page.evaluate(
          () =>
            getComputedStyle(document.querySelector('#velkomst') || document.body).display ===
            'flex',
        )),
    );
    await done(page);
  }
  {
    const page = await open(chromium_, { viewport: { width: 1440, height: 900 } });
    await page.goto(BASE + '/', { referer: BASE + '/kort/' });
    await sleep(800);
    check('from a section page: no welcome', !(await cls(page, 'velkomst')));
    await done(page);
  }
  {
    const page = await open(
      chromium_,
      { viewport: { width: 1440, height: 900 } },
      { entered: true },
    );
    await visit(page);
    check(
      'second visit: town at once',
      !(await cls(page, 'velkomst')) && (await townShown(page)).visible,
    );
    await done(page);
  }

  {
    const page = await open(
      chromium_,
      { viewport: { width: 1440, height: 900 } },
      { reduced: true },
    );
    await visit(page);
    const letters = await page.evaluate(
      () => getComputedStyle(document.querySelector('.velk-b')).opacity,
    );
    check('reduced: words stand still and visible', letters === '1');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.dialogue-knap', { timeout: 4000 });
    await sleep(400);
    await page.click('.dialogue-knap[data-valg=nej]');
    await page.waitForFunction(
      () => document.querySelector('.dialogue-navn')?.textContent === 'Herolden',
      null,
      { timeout: 6000 },
    );
    const town = await townShown(page);
    check(
      'reduced: town at once, nothing animating',
      town.visible && !town.busy && town.layers === 0 && !(await cls(page, 'velkomst')),
      JSON.stringify(town),
    );
    await done(page);
  }
  await chromium_.close();

  const safari = await webkit.launch();
  for (const [tag, setup] of [
    ['iphone', {}],
    ['iphone-dark', { dark: true }],
  ]) {
    const page = await walk(safari, tag, phoneOptions, setup, 'nej', true);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`${tag} no sideways overflow`, over <= 0, String(over));
    await heraldChoice(page, 'sale', true);
    await done(page);
  }
  for (const [w, h] of [
    [390, 664],
    [375, 667],
    [375, 553],
    [320, 568],
  ]) {
    const tag = w === 320 ? 'iphone-320' : h === 553 ? 'iphone-375-kort' : `iphone-${w}`;
    const page = await walk(
      safari,
      tag,
      { ...phoneOptions, viewport: { width: w, height: h }, screen: { width: w, height: h } },
      {},
      'nej',
      true,
    );
    await done(page);
  }
  for (const [w, h] of [[320, 568]]) {
    const page = await open(safari, {
      ...phoneOptions,
      viewport: { width: w, height: h },
      screen: { width: w, height: h },
    });
    await visit(page);
    await sleep(3200);
    const fit = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const strong = box('.velkomst-hej strong');
      const knap = box('.velkomst-vink');
      const logo = box('main > .logo');
      return {
        strong: strong.width,
        strongH: strong.height,
        knapTop: knap.top,
        knapBottom: knap.bottom,
        knapH: knap.height,
        w: innerWidth,
        h: innerHeight,
        logoBottom: logo.bottom,
        hejTop: box('.velkomst-hej').top,
        over: document.documentElement.scrollWidth - innerWidth,
      };
    });
    check(
      '320: fits, hint tall enough, no overflow',
      fit.strong <= fit.w - 20 &&
        fit.knapH >= 48 &&
        fit.knapBottom <= fit.h - 50 &&
        fit.over <= 0 &&
        fit.logoBottom <= fit.hejTop + 4 &&
        fit.strongH < 100,
      JSON.stringify(fit),
    );
    await page.screenshot({ caret: 'initial', path: path.join(SHOTS, 'velkomst-welcome-320.png') });
    await page.tap('.velkomst-vink');
    await page.waitForSelector('.dialogue-knap');
    await sleep(2800);
    const gate = await page.evaluate(() => {
      const box = document.querySelector('.dialogue').getBoundingClientRect();
      const taeller = document.querySelector('.vp-taeller').getBoundingClientRect();
      return {
        boxTop: box.top,
        boxBottom: box.bottom,
        top: taeller.top,
        feet: taeller.bottom,
        buttons: [...document.querySelectorAll('.dialogue-knap')].map(
          k => k.getBoundingClientRect().height,
        ),
      };
    });
    check(
      '320: gate scene clear of the box',
      gate.feet <= gate.boxTop + 6 || gate.top >= gate.boxBottom - 6,
      JSON.stringify(gate),
    );
    await page.screenshot({ caret: 'initial', path: path.join(SHOTS, 'velkomst-gate-320.png') });
    await done(page);
  }
  await safari.close();

  {
    const screens = [
      ['1440x900', 'chromium', { viewport: { width: 1440, height: 900 } }, false],
      ['1280x720', 'chromium', { viewport: { width: 1280, height: 720 } }, false],
      ['iphone13', 'webkit', phoneOptions, true],
      [
        'iphone-se',
        'webkit',
        {
          ...devices['iPhone SE'],
          viewport: { width: 375, height: 667 },
          screen: { width: 375, height: 667 },
        },
        true,
      ],
      ['pixel7', 'chromium', { ...devices['Pixel 7'] }, true],
    ];
    const engines = { chromium: await chromium.launch(), webkit: await webkit.launch() };
    for (const [name, engine, options, phone] of screens)
      await entrance(engines[engine], `entrance ${name}`, options, {}, phone);
    for (const [name, engine, options, phone] of [screens[0], screens[2]]) {
      const browser = engines[engine];
      const tag = `entrance ${name}`;
      await entrance(browser, `${tag} known answer`, options, { consent: true }, phone);
      await entrance(browser, `${tag} reduced`, options, { reduced: true }, phone);
      for (const when of ['walk', 'mid']) {
        const byKey = await entrance(
          browser,
          `${tag} skip ${when} key`,
          options,
          {},
          phone,
          `${when}-key`,
        );
        const byTap = await entrance(
          browser,
          `${tag} skip ${when} tap`,
          options,
          {},
          phone,
          `${when}-tap`,
        );
        check(
          `${tag} skip ${when}: key and tap end the same`,
          Math.abs(byKey.c - byTap.c) <= 2 && Math.abs(byKey.b - byTap.b) <= 2,
          JSON.stringify([byKey, byTap]),
        );
      }
    }
    for (const how of ['esc', 'back', 'outside', 'answer-ja', 'answer-nej'])
      await policyAtGate(
        engines.chromium,
        'policy desk',
        { viewport: { width: 1440, height: 900 } },
        false,
        how,
      );
    for (const how of ['esc', 'back', 'answer-ja', 'answer-nej'])
      await policyAtGate(engines.webkit, 'policy iphone', phoneOptions, true, how);
    await engines.chromium.close();
    await engines.webkit.close();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

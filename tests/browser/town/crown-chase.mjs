import { loadavg } from 'node:os';
import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8901').replace(/\/$/, '');
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition|Transition was skipped|Failed to load resource|due to access control checks/;
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = devices['iPhone 13'];
const SMALL = { ...PHONE, viewport: { width: 320, height: 568 } };
const FAST = 3;
let ok = 0;
let fail = 0;
const checker = tag => (name, passed, info) => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', `[${tag}]`, name, info === undefined ? '' : JSON.stringify(info));
  }
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const prepare = ({ seed, dark }) => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', e =>
    window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
  );
  const real = performance.now.bind(performance);
  const ask = requestAnimationFrame.bind(window);
  let rate = 1;
  let from = real();
  let at = from;
  const now = () => at + (real() - from) * rate;
  performance.now = now;
  window.requestAnimationFrame = call => ask(() => call(now()));
  window.__rate = next => {
    at = now();
    from = real();
    rate = next;
  };
  document.addEventListener('DOMContentLoaded', () => {
    const section = document.querySelector('section.gade');
    if (!section) return;
    window.__seen = [];
    window.__starts = 0;
    document.addEventListener('spil:start', () => window.__starts++);
    document.addEventListener('dialogue:open', () => window.__seen.push('dialogue'));
    section.addEventListener('gade:skridt', e => (window.__p = e.detail.p));
  });
  if (sessionStorage.getItem('__seeded')) return;
  sessionStorage.setItem('__seeded', '1');
  for (const key of ['bmo-rum', 'bmo-by', 'bmo-holger-hej', 'bmo-herold'])
    localStorage.setItem(key, '1');
  localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  sessionStorage.setItem('bmo-nyhed-vist', '1');
  localStorage.setItem('bmo-by-ost', JSON.stringify(Array.from({ length: 20 }, (_, n) => `g${n}`)));
  if (dark) localStorage.setItem('bmo-mode', 'dark');
  for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
};

const fresh = async (browser, options, { seed = {}, dark = false, block = null } = {}) => {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(prepare, { seed: { 'bmo-ostebank': '27', ...seed }, dark });
  const page = await context.newPage();
  page.errors = [];
  page.requests = [];
  page.on('console', m => {
    if (m.type() === 'error' && !TEARDOWN.test(m.text())) page.errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !TEARDOWN.test(e.message) && page.errors.push(e.message.slice(0, 200)));
  page.on('request', r => page.requests.push(r.url()));
  if (block) await page.route(block, route => route.abort());
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade.spil .by-chip');
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  return { context, page };
};

const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));
const openShop = async page => {
  await page.evaluate(() => document.querySelector('.h-kiosk').click());
  await page.waitForSelector('#kiosk:not([hidden])');
  await filmOver(page);
  await page.waitForFunction(() =>
    document
      .querySelector('#kiosk')
      .getAnimations()
      .every(a => a.playState === 'finished'),
  );
};
const pick = (page, id) => page.click(`.kiosk-hat[data-hat="${id}"]`);
const chasing = page => page.waitForSelector('.jagt-lag', { state: 'attached', timeout: 9000 });
const steal = async page => {
  await openShop(page);
  await pick(page, 'krone');
  await page.click('.kiosk-stjael');
  await chasing(page);
};
const rate = (page, value) => page.evaluate(next => window.__rate(next), value);
const stars = page => page.evaluate(() => document.querySelectorAll('.jagt-plads.fuld').length);
const untilStars = (page, count) =>
  page.waitForFunction(n => document.querySelectorAll('.jagt-plads.fuld').length >= n, count, {
    timeout: 60000,
  });
const caught = page =>
  page.waitForFunction(() => document.documentElement.classList.contains('snuppet'), null, {
    timeout: 160000,
  });
const home = page =>
  page.waitForFunction(
    () =>
      !document.querySelector('.snuppet-lag, .jagt-lag, link[href*="heist"]') &&
      !document.documentElement.matches('.jagt, .snuppet') &&
      document.querySelector('.by-tal').textContent === '0',
    null,
    { timeout: 15000 },
  );
const ring = page =>
  page.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
  });
const town = page =>
  page.evaluate(() => {
    const hat = document.querySelector('.bollenaut .krop .hat');
    return {
      hat: hat?.getAttribute('href').split('#')[1] ?? null,
      worn: localStorage.getItem('bmo-hat'),
      owned: localStorage.getItem('bmo-hatte'),
      bank: localStorage.getItem('bmo-ostebank'),
      keys: Object.keys(localStorage).sort().join(' '),
      stop: document.querySelector('.gade').dataset.stop,
      p: window.__p,
      left: document.querySelectorAll(
        '[class*="jagt"], [class*="snuppet"], .krone-falder, link[href*="heist"]',
      ).length,
      loop: document.querySelector('.gade').classList.contains('spil-loeb'),
      width: document.querySelector('.gade-strip').scrollWidth,
      walker: document.querySelector('.bollenaut').className,
    };
  });

const shop = async (browser, options, tag) => {
  const check = checker(`${tag} shop`);
  for (const bank of ['0', '27', '200', '499']) {
    const { context, page } = await fresh(browser, options, { seed: { 'bmo-ostebank': bank } });
    check(
      'the first load asks for nothing of the chase',
      !page.requests.some(url => /heist/.test(url)),
    );
    await openShop(page);
    const tall = {};
    const shown = {};
    for (const id of ['viking', 'ost', 'krone']) {
      await pick(page, id);
      Object.assign(
        tall,
        await page.evaluate(
          name => ({ [name]: document.querySelector('#kiosk .card').scrollHeight }),
          id,
        ),
      );
      shown[id] = await page.isVisible('.kiosk-stjael');
    }
    check(
      `${bank}: only the crown can be stolen`,
      !shown.viking && !shown.ost && shown.krone,
      shown,
    );
    check(`${bank}: the card keeps its height`, tall.krone === tall.ost, tall);
    const row = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const knap = document.querySelector('.kiosk-knap');
      return {
        line: [...document.querySelectorAll('.kiosk-vej span')].at(-1).textContent,
        same: Math.abs(box('.kiosk-knap').height - box('.kiosk-stjael').height),
        fits: knap.scrollWidth <= knap.clientWidth,
        label: document.querySelector('.kiosk-stjael').textContent,
      };
    });
    check(`${bank}: the warning`, row.line === 'Bliver du snuppet, koster det al din ost.', row);
    check(
      `${bank}: one row, both labels fit`,
      row.same < 12 && row.fits && row.label === 'Stjæl',
      row,
    );
    await context.close();
  }
  for (const [name, seed] of [
    ['rich', { 'bmo-ostebank': '500' }],
    ['owner', { 'bmo-hatte': '["krone"]', 'bmo-ostebank': '3' }],
  ]) {
    const { context, page } = await fresh(browser, options, { seed });
    await openShop(page);
    await pick(page, 'krone');
    check(`${name}: no button`, !(await page.isVisible('.kiosk-stjael')));
    await context.close();
  }
};

const whole = async (browser, options, tag, { speed, dark = false }) => {
  const check = checker(`${tag} whole`);
  const seed = { 'bmo-hatte': '["fest","bager"]', 'bmo-hat': 'fest', 'bmo-lulu': '1' };
  const { context, page } = await fresh(browser, options, { seed, dark });
  const before = await town(page);
  await steal(page);
  const t0 = Date.now();
  await rate(page, speed);
  const start = await town(page);
  check('wears the crown', start.hat === 'hat-krone', start);
  check(
    'nothing is saved',
    start.worn === 'fest' && start.owned === before.owned && start.bank === '27',
    start,
  );
  check('the street is no wider', start.width === before.width, [before.width, start.width]);
  check('no ring after the click', !(await ring(page)));
  check('one star at once', (await stars(page)) === 1);
  const said = () => page.evaluate(() => document.querySelector('.jagt-sagt')?.textContent);
  check(
    'told to a screen reader',
    (await said()) === 'Du har stjålet kronen. Løb! Politiet er på vej.',
    await said(),
  );
  check('told on screen', (await page.textContent('.jagt-besked')) === 'Løb! Politiet er på vej.');
  for (const [count, at] of [
    [2, 4],
    [3, 8],
    [4, 12],
  ]) {
    await untilStars(page, count);
    const took = ((Date.now() - t0) / 1000) * speed;
    if (speed === 1) check(`star ${count} at ${at} s`, Math.abs(took - at) < 1.5, took);
    check(
      `star ${count} is said`,
      (await said()) === `Efterlyst: ${count} stjerner` || count === 4,
      await said(),
    );
    if (count === 3) {
      const scene = await page.evaluate(() => ({
        copter: document.querySelectorAll('.jagt-heli').length,
        cars: document.querySelectorAll('.jagt-bil').length,
        serious: Boolean(document.querySelector('.jagt-stjerner.alvor')),
        blink: document
          .querySelector('.gade')
          .getAnimations({ subtree: true })
          .filter(a => /jagt-vent|jagt-blink/.test(a.animationName))
          .map(a => a.effect.getTiming().duration),
        faces: [...document.querySelectorAll('.jagt-bil')].map(el => {
          const side = selector =>
            new DOMMatrix(getComputedStyle(el.querySelector(selector)).transform).a;
          return {
            car: side('.jagt-vogn'),
            sign: side('.jagt-vogn') * side('.jagt-skilt'),
          };
        }),
      }));
      check('helicopter and two cars', scene.copter === 1 && scene.cars === 2, scene);
      check('the stars still wait', !scene.serious);
      check(
        'nothing blinks more than twice a second',
        scene.blink.length > 2 && scene.blink.every(ms => ms >= 500),
        scene.blink,
      );
      check(
        'a car drives left and the sign is never mirrored',
        scene.faces.some(face => face.car < 0) && scene.faces.every(face => face.sign > 0),
        scene.faces,
      );
    }
  }
  check('the stars stand still', await page.isVisible('.jagt-stjerner.alvor'));
  await caught(page);
  await rate(page, 1);
  await page.waitForFunction(() =>
    document
      .querySelector('.snuppet-baand')
      ?.getAnimations()
      .every(a => a.playState === 'finished'),
  );
  const text = await page.evaluate(() => ({
    word: document.querySelector('.snuppet-ord').textContent,
    lines: [...document.querySelectorAll('.snuppet-tekst span')].map(s => s.textContent),
    said: document.querySelector('.jagt-sagt').textContent,
    bank: localStorage.getItem('bmo-ostebank'),
    fits: [...document.querySelectorAll('.snuppet-ord, .snuppet-tekst span')].every(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const box = range.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth;
    }),
  }));
  const seconds = Number(/^Du holdt i (\d+) sekunder\.$/.exec(text.lines[0])?.[1]);
  check('snuppet', text.word === 'Snuppet!' && text.fits, text);
  check('standing still ends at 14 to 22 s', seconds >= 14 && seconds <= 22, text);
  check('the bail', text.lines[1] === 'Kautionen kostede al din ost.', text);
  check('the end is said', text.said === `Snuppet! ${text.lines.join(' ')}`, text);
  check('not paid yet', text.bank === '27');
  await home(page);
  const after = await town(page);
  check('back at the start', after.stop === '0' && Math.abs(after.p - start.p) > 500, after);
  check('the old hat is back', after.hat === 'hat-fest' && after.worn === 'fest', after);
  check('the bought hats are kept', after.owned === before.owned, after);
  check('no cheese left', after.bank === '0', after);
  check(
    'no new key',
    after.keys
      .split(' ')
      .every(
        key => before.keys.includes(key) || /^bmo-(gade|by-vink|by-fest|mode|ostebank)$/.test(key),
      ),
    [before.keys, after.keys],
  );
  check('nothing left behind', after.left === 0 && after.width === before.width, after);
  check('walker stands', !/gaar|loeber|baglaens|hopper/.test(after.walker), after.walker);
  await page
    .waitForFunction(() => !document.querySelector('.gade.spil-loeb'), null, {
      timeout: 3000,
    })
    .catch(() => {});
  check('the loop has stopped', !(await town(page)).loop);
  await openShop(page);
  check('the doors are open again', await page.isVisible('#kiosk'));
  await pick(page, 'krone');
  await page.click('.kiosk-stjael');
  await chasing(page);
  check('it can be stolen again', (await town(page)).hat === 'hat-krone');
  await page.reload();
  await page.waitForSelector('.gade.spil .by-chip');
  const again = await town(page);
  check('a reload ends it: the hat', again.hat === 'hat-fest' && again.left === 0, again);
  check(
    'csp and errors',
    !(await page.evaluate(() => window.__csp.length)) && !page.errors.length,
    page.errors,
  );
  await context.close();
};

const doors = async (browser, options, tag) => {
  const check = checker(`${tag} doors`);
  const { context, page } = await fresh(browser, options);
  await steal(page);
  const url = page.url();
  const tap = selector =>
    options.hasTouch ? page.tap(selector, { force: true }) : page.click(selector, { force: true });
  const note = () =>
    page
      .waitForFunction(
        () => document.querySelector('.jagt-besked.vist')?.textContent === 'Lukket for kronetyve.',
        null,
        { timeout: 4000 },
      )
      .then(
        () => true,
        () => false,
      );
  await page.evaluate(async () => {
    const strip = document.querySelector('.gade-strip');
    for (let still = 0, last = -1; still < 6;) {
      still = strip.scrollLeft === last ? still + 1 : 0;
      last = strip.scrollLeft;
      await new Promise(resolve => setTimeout(resolve, 60));
    }
  });
  const seen = await page.evaluate(() => {
    const house = document.querySelector('.h-horoskop').getBoundingClientRect();
    const [left, right] = [Math.max(0, house.left), Math.min(innerWidth, house.right)];
    return [(left + right) / 2, (house.top + house.bottom) / 2];
  });
  if (options.hasTouch) await page.touchscreen.tap(...seen);
  else await page.mouse.click(...seen);
  check('a house says it is shut', await note());
  check('no ring after a click', !(await ring(page)));
  await page.waitForFunction(() => document.querySelector('.gade').dataset.stop === '14', null, {
    timeout: 6000,
  });
  check('he walked there', true);
  await page.evaluate(() => (document.querySelector('.jagt-besked').textContent = ''));
  await page.keyboard.press('Enter');
  check('Enter says it too', await note());
  await page.evaluate(() => (document.querySelector('.jagt-besked').textContent = ''));
  await page.keyboard.press('ArrowDown');
  check('Arrow down says it too', await note());
  await page.evaluate(() => {
    document.querySelector('.jagt-besked').textContent = '';
    document.querySelector('.lulu').click();
  });
  check('a figure says it too', await note());
  for (const selector of [
    '.borg .kortknap, .borg .uk',
    '.h-tek',
    '.h-kasino',
    '.h-kiosk',
    '.park-ven',
  ])
    await page.evaluate(s => document.querySelector(s).click(), selector);
  await page.waitForTimeout(600);
  const end = await page.evaluate(() => ({
    open: document.querySelectorAll('dialog[open], #kiosk:not([hidden])').length,
    seen: window.__seen,
    barrier: document.querySelectorAll('.jagt-spaerring').length,
  }));
  check('no police barrier at the signpost', end.barrier === 0, end);
  check('nothing opened, nobody spoke', !end.open && !end.seen.length, end);
  check('still the same page', page.url() === url, page.url());
  check(
    'csp and errors',
    !(await page.evaluate(() => window.__csp.length)) && !page.errors.length,
    page.errors,
  );
  await context.close();
};

const pauses = async (browser, options, tag) => {
  const check = checker(`${tag} pause`);
  const { context, page } = await fresh(browser, options, { seed: { 'bmo-ostebank': '0' } });
  await steal(page);
  await page.click('.pol');
  await page.waitForFunction(() => document.documentElement.classList.contains('privat-ind'));
  await rate(page, FAST);
  await sleep(4500);
  check('the privacy sheet pauses it', (await stars(page)) === 1, await stars(page));
  await rate(page, 1);
  await page.click('.privat .retur');
  await page.waitForFunction(() => !document.documentElement.classList.contains('privat-ind'));
  await page.waitForFunction(() => !document.querySelector('.jagt-stille'));
  await page.keyboard.press(' ');
  check(
    'Space jumps again and does not open the sheet',
    await page
      .waitForFunction(() => document.querySelector('.bollenaut.hopper'), null, { timeout: 2000 })
      .then(() => page.evaluate(() => !document.documentElement.classList.contains('privat-ind')))
      .catch(() => false),
  );
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  });
  await rate(page, FAST);
  await sleep(4500);
  check('a hidden tab pauses it', (await stars(page)) === 1, await stars(page));
  await page.evaluate(() => delete document.hidden);
  await untilStars(page, 2);
  const size = options.viewport;
  const look = () =>
    page.evaluate(() => {
      const walker = document.querySelector('.bollenaut').getBoundingClientRect();
      const strip = document.querySelector('.gade-strip');
      return {
        cars: [...document.querySelectorAll('.jagt-bil')].map(el => {
          const box = el.getBoundingClientRect();
          return (box.left + box.width / 2 - walker.left - walker.width / 2) / walker.width;
        }),
        world: document.querySelector('.jagt-lag').offsetWidth,
        width: strip.scrollWidth,
        castle:
          document.querySelector('.afgrund').getBoundingClientRect().right -
          document.querySelector('.univers-kort').getBoundingClientRect().left,
      };
    });
  const upright = await look();
  await page.setViewportSize({ width: size.height, height: size.width });
  await page
    .waitForFunction(
      old =>
        document.querySelector('.jagt-lag').offsetWidth !== old &&
        !document.querySelector('.jagt-skjult') &&
        document.querySelector('.jagt-lag').offsetWidth ===
          document.querySelector('.gade-strip').scrollWidth,
      upright.world,
      { timeout: 5000 },
    )
    .catch(() => {});
  const turned = await look();
  check(
    'turned: the street is measured again',
    turned.width === turned.world && turned.width < turned.castle * 1.2,
    turned,
  );
  check(
    'turned: cars keep away',
    turned.cars.every(x => Math.abs(x) > 2.8),
    turned,
  );
  await page.setViewportSize(size);
  await untilStars(page, 3);
  await page.evaluate(() => {
    const timer = setInterval(() => {
      if (!document.documentElement.classList.contains('jagt')) return clearInterval(timer);
      const key = type =>
        document.body.dispatchEvent(
          new KeyboardEvent(type, { key: ' ', bubbles: true, cancelable: true }),
        );
      key('keydown');
      setTimeout(() => key('keyup'), 60);
    }, 110);
  });
  await caught(page);
  await rate(page, 1);
  const line = await page.evaluate(
    () => document.querySelector('.snuppet-tekst').lastChild.textContent,
  );
  check('no cheese: they took the crown', line === 'Du havde ingen ost, så de tog kronen.', line);
  await sleep(1350);
  await page.keyboard.press('Enter');
  const t0 = Date.now();
  await home(page);
  check('a key skips on', Date.now() - t0 < 2200, Date.now() - t0);
  const after = await town(page);
  check(
    'a normal town',
    after.left === 0 && after.bank === '0' && after.hat === null && after.stop === '0',
    after,
  );
  check('feet on the ground', !/hopper/.test(after.walker), after.walker);
  check('errors', !page.errors.length, page.errors);
  await context.close();
};

const failures = async (browser, options, tag) => {
  const check = checker(`${tag} failure`);
  for (const [name, block] of [
    ['style', /heist\.css/],
    ['sprite', /heist\.svg/],
    ['module', /heist\/view\.js/],
  ]) {
    const { context, page } = await fresh(browser, options, { block });
    await openShop(page);
    await pick(page, 'krone');
    await page.click('.kiosk-stjael');
    await page.waitForFunction(() => document.querySelector('#kiosk').hidden);
    await sleep(900);
    const after = await town(page);
    check(
      `no ${name}: no crown`,
      after.hat === null && after.left === 0 && after.bank === '27',
      after,
    );
    await page.evaluate(() => document.querySelector('.h-kiosk').click());
    check(
      `no ${name}: the doors are open`,
      await page.waitForSelector('#kiosk:not([hidden])', { timeout: 8000 }).then(
        () => true,
        () => false,
      ),
    );
    await context.close();
  }
  for (const [name, index] of [
    ['the castle', 0],
    ['the park', 9],
    ['the cave', 16],
  ]) {
    const { context, page } = await fresh(browser, options);
    await page.evaluate(
      async at => (await import('/assets/js/street/street.js')).walkTo(at, true),
      index,
    );
    await page.evaluate(() => {
      for (let n = 0; n < 3; n++) document.dispatchEvent(new CustomEvent('kiosk:tyveri'));
    });
    await chasing(page);
    await rate(page, FAST);
    const many = await page.evaluate(() => document.querySelectorAll('.jagt-lag').length);
    check(`from ${name}: one chase, however often`, many === 1, many);
    await caught(page);
    await rate(page, 1);
    await home(page);
    const after = await town(page);
    check(
      `from ${name}: ends in a normal town`,
      after.left === 0 && after.stop === '0' && after.bank === '0',
      after,
    );
    check(`from ${name}: errors`, !page.errors.length, page.errors);
    await context.close();
  }
};

const calm = async (browser, options, tag) => {
  const check = checker(`${tag} calm`);
  const { context, page } = await fresh(browser, { ...options, reducedMotion: 'reduce' });
  await steal(page);
  await rate(page, FAST);
  await untilStars(page, 3);
  const scene = await page.evaluate(() => {
    const walker = document.querySelector('.bollenaut').getBoundingClientRect();
    return {
      copter: document.querySelectorAll('.jagt-heli').length,
      cars: [...document.querySelectorAll('.jagt-bil')].map(el => {
        const box = el.getBoundingClientRect();
        return (box.left + box.width / 2 - walker.left - walker.width / 2) / walker.width;
      }),
      moving: document
        .querySelector('.gade')
        .getAnimations({ subtree: true })
        .filter(a => /jagt/.test(a.animationName)).length,
    };
  });
  check(
    'no helicopter, two cars beside him, nothing moves',
    !scene.copter &&
      !scene.moving &&
      scene.cars.length === 2 &&
      scene.cars.every(x => Math.abs(Math.abs(x) - 1.75) < 0.1),
    scene,
  );
  await caught(page);
  await rate(page, 1);
  const text = await page.evaluate(() => ({
    line: document.querySelector('.snuppet-tekst span').textContent,
    moving: document
      .querySelector('.snuppet-baand')
      .getAnimations()
      .some(a => a.animationName),
  }));
  check('caught at 12 s', text.line === 'Du holdt i 12 sekunder.', text);
  check('the band only fades', !text.moving);
  await home(page);
  const after = await town(page);
  check('a normal town', after.left === 0 && after.stop === '0', after);
  check('errors', !page.errors.length, page.errors);
  await context.close();
};

const frames = async (browser, options, tag) => {
  const [load] = loadavg();
  if (load >= 8)
    return console.log(`  ${tag}: frames not measured, the machine is busy (${load.toFixed(1)})`);
  const check = checker(`${tag} frames`);
  const { context, page } = await fresh(browser, options);
  const count = () =>
    page.evaluate(
      () =>
        new Promise(resolve => {
          const gaps = [];
          const t0 = performance.now();
          let last = t0;
          const tick = now => {
            gaps.push(now - last);
            last = now;
            if (now - t0 < 5000) return requestAnimationFrame(tick);
            gaps.sort((a, b) => a - b);
            resolve({
              fps: Math.round((gaps.length / (now - t0)) * 1000),
              p95: Math.round(gaps[Math.floor(gaps.length * 0.95)]),
            });
          };
          requestAnimationFrame(tick);
        }),
    );
  const walk = async () => {
    await page.keyboard.down('ArrowLeft');
    const result = await count();
    await page.keyboard.up('ArrowLeft');
    return result;
  };
  await page.evaluate(async () => (await import('/assets/js/street/street.js')).walkTo(15, true));
  const plain = await walk();
  await steal(page);
  await rate(page, FAST);
  await untilStars(page, 3);
  await rate(page, 1);
  const chase = await walk();
  console.log(
    `  ${tag}: ${plain.fps} frames a second in the town, ${chase.fps} in the chase (p95 ${plain.p95} and ${chase.p95} ms)`,
  );
  check('the chase keeps the pace', chase.fps >= plain.fps * 0.85 || chase.fps >= 55, [
    plain,
    chase,
  ]);
  await context.close();
};

const want = name => !ONLY || ONLY.includes(name);
(async () => {
  for (const [launcher, groups] of [
    [
      chromium,
      [
        ['frames', b => frames(b, DESKTOP, 'computer')],
        ['shop', b => shop(b, DESKTOP, 'computer')],
        ['doors', b => doors(b, DESKTOP, 'computer')],
        ['pauses', b => pauses(b, DESKTOP, 'computer')],
        ['failures', b => failures(b, DESKTOP, 'computer')],
        ['calm', b => calm(b, DESKTOP, 'computer')],
        ['whole', b => whole(b, DESKTOP, 'computer night', { speed: FAST, dark: true })],
        ['real', b => whole(b, DESKTOP, 'computer real time', { speed: 1 })],
      ],
    ],
    [
      webkit,
      [
        ['frames', b => frames(b, PHONE, 'iphone')],
        ['shop', b => shop(b, PHONE, 'iphone')],
        ['shop', b => shop(b, SMALL, '320')],
        ['doors', b => doors(b, PHONE, 'iphone')],
        ['pauses', b => pauses(b, PHONE, 'iphone')],
        ['failures', b => failures(b, PHONE, 'iphone')],
        ['calm', b => calm(b, PHONE, 'iphone')],
        ['whole', b => whole(b, SMALL, '320', { speed: FAST })],
        ['real', b => whole(b, PHONE, 'iphone real time', { speed: 1 })],
      ],
    ],
  ]) {
    const wanted = groups.filter(([name]) => want(name));
    if (!wanted.length) continue;
    const browser = await launcher.launch();
    for (const [name, run] of wanted)
      await run(browser).catch(error => {
        fail++;
        console.log('FAIL', name, String(error).slice(0, 400));
      });
    await browser.close();
  }
  console.log(`heist_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

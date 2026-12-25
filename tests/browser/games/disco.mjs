import crypto from 'node:crypto';
import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8911').replace(/\/$/, '');
const ONLY = process.argv[3] || '';
const PARTS = (process.argv[4] || 'looks,stands,behaves').split(',');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const NOISE = /Refused to apply a stylesheet|Loading was canceled/;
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

const DEVICES = {
  pc: { engine: chromium, options: { viewport: { width: 1440, height: 900 } } },
  iphone: { engine: webkit, options: { ...devices['iPhone 13'], deviceScaleFactor: 1 } },
  se: {
    engine: webkit,
    options: {
      ...devices['iPhone 13'],
      viewport: { width: 320, height: 568 },
      deviceScaleFactor: 1,
    },
  },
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
    for (const key of [
      'bmo-rum',
      'bmo-by',
      'bmo-holger-hej',
      'bmo-herold',
      'bmo-lulu',
      'bmo-vogter',
    ])
      localStorage.setItem(key, '1');
    localStorage.setItem('bmo-by-ost', '["g1"]');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    sessionStorage.setItem('bmo-nyhed-vist', '1');
    if (dark && !localStorage.getItem('bmo-mode')) localStorage.setItem('bmo-mode', 'dark');
  }, dark);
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
  page.errors = [];
  page.files = [];
  page.on('request', request => page.files.push(new URL(request.url()).pathname));
  page.on('console', message => {
    if (message.type() === 'error' && !NOISE.test(message.text()))
      page.errors.push(message.text().slice(0, 200));
  });
  page.on('pageerror', error => page.errors.push(String(error).slice(0, 200)));
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade.spil .by-chip');
  await page.evaluate(async () => {
    window.__disco = (await import('/assets/js/core/state.js')).disco;
  });
  return { context, page };
};

const walk = async (page, stop) => {
  await page.evaluate(
    stop => import('/assets/js/street/street.js').then(m => m.walkTo(stop, true)),
    stop,
  );
  await page.waitForFunction(
    stop => document.querySelector('.gade').dataset.stop === String(stop),
    stop,
  );
};

const type = page => page.keyboard.type('bmo');

const on = page =>
  page.waitForFunction(() => document.documentElement.classList.contains('disco'), null, {
    timeout: 5000,
  });

const at = (page, seconds) =>
  page.waitForFunction(seconds => window.__disco.on && window.__disco.t >= seconds, seconds, {
    polling: 50,
    timeout: 15000,
  });

const over = page =>
  page.waitForFunction(() => !window.__disco.on, null, { polling: 50, timeout: 15000 });

const traces = page =>
  page.evaluate(() => {
    const left = [];
    for (const el of document.querySelectorAll('[class*="disko"]'))
      left.push(`.${el.getAttribute('class')}`);
    if (document.documentElement.classList.contains('disco')) left.push('root.disco');
    if (document.querySelector('.gade').dataset.takt !== undefined) left.push('data-takt');
    for (const el of document.querySelectorAll('.logo img, .ring'))
      for (const prop of ['scale', 'rotate', 'filter'])
        if (el.style[prop]) left.push(`${el.className || el.tagName} ${prop}`);
    for (const animation of document.getAnimations())
      if (animation.effect && animation.effect.getTiming().duration === 10000)
        left.push('animation');
    return left;
  });

const pixels = async (page, buffer, work, argument) =>
  page.helper.evaluate(
    async ([data, body, argument]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const image = ctx.getImageData(0, 0, img.width, img.height);
      return new Function('image', 'argument', `return (${body})(image, argument)`)(
        image,
        argument,
      );
    },
    [buffer.toString('base64'), work.toString(), argument],
  );

const meanColor = (image, box) => {
  let r = 0,
    g = 0,
    b = 0,
    n = 0;
  for (let y = Math.max(0, box[1] | 0); y < Math.min(image.height, box[3]); y += 2)
    for (let x = Math.max(0, box[0] | 0); x < Math.min(image.width, box[2]); x += 2) {
      const i = (y * image.width + x) * 4;
      r += image.data[i];
      g += image.data[i + 1];
      b += image.data[i + 2];
      n++;
    }
  return [r / n, g / n, b / n];
};

const contrastIn = (image, box) => {
  const tone = [];
  const linear = value => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  };
  for (let y = box[1] | 0; y < box[3]; y++)
    for (let x = box[0] | 0; x < box[2]; x++) {
      const i = (y * image.width + x) * 4;
      tone.push(
        0.2126 * linear(image.data[i]) +
          0.7152 * linear(image.data[i + 1]) +
          0.0722 * linear(image.data[i + 2]),
      );
    }
  tone.sort((a, b) => a - b);
  return (
    (tone[Math.floor(tone.length * 0.5)] + 0.05) / (tone[Math.floor(tone.length * 0.015)] + 0.05)
  );
};

const cells = image => {
  const columns = 4,
    rows = 5,
    out = [];
  const linear = value => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  };
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      let sum = 0,
        n = 0;
      for (
        let y = Math.floor((row * image.height) / rows);
        y < Math.floor(((row + 1) * image.height) / rows);
        y += 3
      )
        for (
          let x = Math.floor((column * image.width) / columns);
          x < Math.floor(((column + 1) * image.width) / columns);
          x += 3
        ) {
          const i = (y * image.width + x) * 4;
          sum +=
            0.2126 * linear(image.data[i]) +
            0.7152 * linear(image.data[i + 1]) +
            0.0722 * linear(image.data[i + 2]);
          n++;
        }
      out.push(sum / n);
    }
  return [out.reduce((a, b) => a + b, 0) / out.length, ...out];
};

const turnsPerSecond = (series, step, least) => {
  const turns = [];
  let extreme = series[0],
    direction = 0;
  series.forEach((value, i) => {
    if (direction >= 0 && value > extreme) extreme = value;
    else if (direction <= 0 && value < extreme) extreme = value;
    if (Math.abs(value - extreme) >= least) {
      direction = Math.sign(value - extreme);
      extreme = value;
      turns.push(i * step);
    }
  });
  return Math.max(0, ...turns.map(from => turns.filter(t => t >= from && t < from + 1).length));
};

const freeze = page =>
  page.evaluate(() => {
    const queue = new Map(),
      seen = new Map(),
      drop = cancelAnimationFrame.bind(window);
    let id = 1e6,
      now = performance.now();
    performance.now = () => now;
    window.requestAnimationFrame = work => (queue.set(++id, work), id);
    window.cancelAnimationFrame = n => void (queue.delete(n) || drop(n));
    window.__frem = ms => {
      now += ms;
      const work = [...queue.values()];
      queue.clear();
      for (const step of work) step(now);
      for (const animation of document.getAnimations()) {
        let at = seen.get(animation);
        if (at === undefined) {
          const own = animation.effect.getTiming().duration === 10000;
          at = own ? now - animation.startTime : +animation.currentTime || 0;
          animation.pause();
        } else at += ms;
        seen.set(animation, at);
        if (at < animation.effect.getComputedTiming().endTime) animation.currentTime = at;
        else {
          animation.finish();
          seen.delete(animation);
        }
      }
    };
  });

const boxesOf = page =>
  page.evaluate(async () => {
    const box = el => {
      const b = el.getBoundingClientRect();
      return [b.left, b.top, b.right, b.bottom];
    };
    return {
      width: innerWidth,
      height: innerHeight,
      logo: box(document.querySelector('.logo')),
      chip: box(document.querySelector('.by-chip')),
      walker: box(document.querySelector('.bollenaut')),
      ground: box(document.querySelector('.gade-jord')),
      house: box(document.querySelector('.h-tek')),
      signs: [...document.querySelectorAll('.gade .hus > b')]
        .map(box)
        .filter(b => b[0] >= 0 && b[2] <= innerWidth),
      tags: [...document.querySelectorAll('.gade .hus > span')]
        .map(box)
        .filter(b => b[0] >= 0 && b[2] <= innerWidth),
    };
  });

const ballOf = page =>
  page.evaluate(() => {
    const canvas = document.querySelector('.disko-top'),
      ratio = canvas.width / canvas.clientWidth,
      data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data,
      rows = [];
    for (let y = 0; y < canvas.height; y += 2) {
      let run = 0,
        best = 0,
        end = 0;
      for (let x = 0; x < canvas.width; x++) {
        if (data[(y * canvas.width + x) * 4 + 3] > 200) {
          run++;
          if (run > best) {
            best = run;
            end = x;
          }
        } else run = 0;
      }
      rows.push([best / ratio, end / ratio, y / ratio]);
    }
    const wide = rows.reduce((a, b) => (b[0] > a[0] ? b : a));
    return { radius: wide[0] / 2, x: wide[1] - wide[0] / 2, y: wide[2] };
  });

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const apart = (ball, box) =>
  Math.hypot(
    Math.max(box[0] - ball.x, 0, ball.x - box[2]),
    Math.max(box[1] - ball.y, 0, ball.y - box[3]),
  ) - ball.radius;

const help = async (page, context) => {
  page.helper = await context
    .browser()
    .newContext()
    .then(c => c.newPage());
};

const looks = async (browser, kind, dark) => {
  const label = `${kind} ${dark ? 'night' : 'day'}`,
    { context, page } = await open(browser, DEVICES[kind].options, { dark });
  await help(page, context);
  await walk(page, 4);
  await page.waitForTimeout(6000);
  await page.evaluate(() => import('/assets/js/disco/disco.js').then(m => m.warmDisco()));
  await freeze(page);
  for (let i = 0; i < 20; i++) await page.evaluate(() => __frem(50));
  const boxes = await boxesOf(page),
    sky = [0, boxes.height * 0.28, boxes.house[0] - 8, boxes.height * 0.38],
    town = [0, boxes.height * 0.5, boxes.width, boxes.ground[1] - 4],
    floor = [0, boxes.ground[1] + 6, boxes.width, boxes.height],
    before = await page.screenshot({ animations: 'allow' }),
    calm = {};
  for (const [name, box] of Object.entries({ sky, town, floor }))
    calm[name] = await pixels(page, before, meanColor, box);
  const light = [await pixels(page, before, cells)],
    moved = {},
    contrast = { signs: [], tags: [] };
  await type(page);
  await page.evaluate(() => Promise.resolve());
  let ball = null,
    last = 0;
  for (let frame = 1; frame <= 208; frame++) {
    await page.evaluate(() => __frem(50));
    const shot = await page.screenshot({ animations: 'allow' });
    light.push(await pixels(page, shot, cells));
    if (frame === 64) {
      for (const [name, box] of Object.entries({ sky, town, floor }))
        moved[name] = distance(calm[name], await pixels(page, shot, meanColor, box));
      ball = await ballOf(page);
    }
    if (frame > 30 && frame < 180 && frame % 10 === 0)
      for (const group of ['signs', 'tags'])
        for (const box of boxes[group])
          contrast[group].push(await pixels(page, shot, contrastIn, box));
    last = frame;
  }
  check(`${label}: 208 frames`, last === 208);
  console.log(
    label,
    JSON.stringify({
      moved: Object.fromEntries(Object.entries(moved).map(([k, v]) => [k, Math.round(v)])),
      ball: Object.fromEntries(Object.entries(ball).map(([k, v]) => [k, Math.round(v)])),
      contrast: Object.fromEntries(
        Object.entries(contrast).map(([k, v]) => [k, +Math.min(...v).toFixed(2)]),
      ),
    }),
  );
  check(`${label}: the sky changes`, moved.sky > (dark ? 25 : 60), moved.sky);
  check(`${label}: the houses change`, moved.town > (dark ? 20 : 30), moved.town);
  check(`${label}: the floor lights up`, moved.floor > 35, moved.floor);
  check(
    `${label}: the ball is the hero`,
    ball.radius >= (kind === 'pc' ? 80 : kind === 'iphone' ? 50 : 38),
    ball.radius,
  );
  for (const name of ['logo', 'chip', 'walker'])
    check(`${label}: the ball is clear of the ${name}`, apart(ball, boxes[name]) >= 1, name);
  check(
    `${label}: the ball is on the screen`,
    ball.x - ball.radius >= -1 && ball.x + ball.radius <= boxes.width + 1,
    JSON.stringify(ball),
  );
  for (const [group, least] of [
    ['signs', 3],
    ['tags', 4.5],
  ])
    check(
      `${label}: ${group} keep their contrast`,
      contrast[group].length > 0 && Math.min(...contrast[group]) >= least,
      Math.min(...contrast[group]).toFixed(2),
    );
  const most = light[0].map((_, i) =>
    turnsPerSecond(
      light.map(frame => frame[i]),
      0.05,
      0.1,
    ),
  );
  check(`${label}: at most two large changes a second`, Math.max(...most) <= 2, most.join(' '));
  const jumps = light.slice(1).map((frame, i) => Math.abs(frame[0] - light[i][0]));
  check(`${label}: the light never jumps`, Math.max(...jumps) < 0.07, Math.max(...jumps));
  check(`${label}: nothing left behind`, !(await traces(page)).length, await traces(page));
  const after = await pixels(page, await page.screenshot({ animations: 'allow' }), meanColor, sky);
  check(`${label}: the sky is back`, distance(after, calm.sky) < 6, distance(after, calm.sky));
  check(`${label}: no errors`, !page.errors.length, page.errors.join(' | '));
  moved.page = label;
  await page.helper.context().close();
  await context.close();
  return moved;
};

const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));
const behaves = async (browser, kind) => {
  const { context, page } = await open(browser, DEVICES[kind].options);
  const violations = () => page.evaluate(() => window.__csp);
  await walk(page, 4);
  const early = page.files.filter(file => /disco-|disco\.css/.test(file));
  check(`${kind}: the scene is not in the first load`, !early.length, early.join(' '));
  const tap = kind === 'pc' ? () => page.click('.logo') : () => page.tap('.logo');
  for (let i = 0; i < 5; i++) await tap();
  await page.waitForFunction(() =>
    [...document.styleSheets].some(sheet => (sheet.href || '').includes('disco.css')),
  );
  check(`${kind}: five taps fetch the scene`, true);
  check(`${kind}: five taps do not start it`, !(await traces(page)).includes('root.disco'));
  for (let i = 0; i < 5; i++) await tap();
  await on(page);
  check(`${kind}: ten taps start it`, true);
  const began = Date.now();
  await at(page, 2);
  const order = await page.evaluate(() => {
    const layer = name => +getComputedStyle(document.querySelector(name)).zIndex;
    return {
      ball: layer('.disko-top') > layer('.gade-strip') && layer('.disko-top') > layer('.bollenaut'),
      light:
        document
          .querySelector('.gade-strip')
          .compareDocumentPosition(document.querySelector('.disko-lys')) ===
          Node.DOCUMENT_POSITION_FOLLOWING && layer('.disko-lys') >= layer('.gade-strip'),
      dancers: document
        .getAnimations()
        .filter(a => a.effect.getTiming().duration === 10000 && a.playState === 'running').length,
      under: document.querySelector('.disko-top').clientWidth,
    };
  });
  check(`${kind}: the ball hangs in front of the town`, order.ball);
  check(`${kind}: the light falls on the houses`, order.light);
  check(`${kind}: they dance`, order.dancers >= 8, order.dancers);
  await over(page);
  const lasted = (Date.now() - began) / 1000;
  check(`${kind}: ten seconds`, lasted > 9.3 && lasted < 11, lasted);
  check(`${kind}: nothing left behind`, !(await traces(page)).length, await traces(page));

  const run = async (name, action, { still = false } = {}) => {
    await type(page);
    await on(page);
    await at(page, 1.2);
    await action();
    if (!still) await over(page);
    const left = await traces(page);
    check(`${kind}: ${name}`, !left.length, left.join(' '));
  };
  const size = page.viewportSize();
  await run('a second run works, and walking in it', async () => {
    await page.evaluate(() => import('/assets/js/street/street.js').then(m => m.walkTo(7)));
  });
  await run('a resized window', async () => {
    await page.setViewportSize({ width: size.width - 40, height: size.height - 60 });
    await page.waitForTimeout(300);
    const fits = await page.evaluate(() => {
      const top = document.querySelector('.disko-top');
      return Math.abs(top.width / top.clientWidth - top.height / top.clientHeight) < 0.02;
    });
    check(`${kind}: the canvas follows the window`, fits);
    await page.setViewportSize({ width: size.height, height: size.width });
    await page.waitForTimeout(300);
    await page.setViewportSize(size);
  });
  await run('day and night switched in the middle', () =>
    page.evaluate(() => document.querySelector('.mode').click()),
  );
  await page.waitForTimeout(3500);
  await run('the song card open', async () => {
    await page.evaluate(() => document.querySelector('.h-tek').click());
    await page.waitForSelector('#sange[open]');
    await filmOver(page);
  });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#sange').open);
  await filmOver(page);
  await run('the privacy sheet open', async () => {
    await page.evaluate(() => document.querySelector('.pol').click());
    await page.waitForFunction(() => document.documentElement.classList.contains('privat-ind'));
  });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.documentElement.classList.contains('privat-ind'));
  await run(
    'a hidden page',
    () =>
      page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
      }),
    { still: true },
  );
  await run(
    'a chase',
    () =>
      page.evaluate(async () => {
        document.documentElement.classList.add('jagt');
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }),
    { still: true },
  );
  await type(page);
  await page.waitForTimeout(400);
  check(`${kind}: it does not start in a chase`, !(await traces(page)).length);
  await page.evaluate(() => document.documentElement.classList.remove('jagt'));
  await run(
    'a game',
    () =>
      page.evaluate(async () => {
        const { stopDisco } = await import('/assets/js/disco/disco.js');
        const { state } = await import('/assets/js/core/state.js');
        document.querySelector('[data-spil="fang"]').click();
        for (let i = 0; i < 200 && state.mode === 'idle'; i++)
          await new Promise(resolve => setTimeout(resolve, 50));
        return [state.mode, typeof stopDisco];
      }),
    { still: true },
  );
  const bad = await violations();
  check(`${kind}: no CSP violation`, !bad.length, bad.slice(0, 3).join(' | '));
  check(`${kind}: no errors`, !page.errors.length, page.errors.slice(0, 3).join(' | '));
  await context.close();
};

const stands = async (browser, kind, dark) => {
  const label = `${kind} ${dark ? 'night' : 'day'} reduced`,
    { context, page } = await open(browser, DEVICES[kind].options, { dark, calm: true });
  await help(page, context);
  await walk(page, 4);
  const before = await page.screenshot({ animations: 'allow' }),
    sky = [0, page.viewportSize().height * 0.28, 2000, page.viewportSize().height * 0.38];
  await type(page);
  await on(page);
  await at(page, 3);
  const still = () =>
    page.evaluate(() => [
      document.querySelector('.gade').dataset.takt,
      ...['.disko-top', '.disko-gulv', '.disko-lys', '.disko-luft'].map(name =>
        document.querySelector(name).toDataURL(),
      ),
    ]);
  const first = await still(),
    shot = await page.screenshot({ animations: 'allow' });
  await at(page, 5.3);
  const second = await still();
  check(
    `${label}: lights, windows, floor and ball stand still`,
    first.every((data, i) => data === second[i]),
  );
  check(
    `${label}: nobody dances`,
    (await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter(
            a =>
              a.effect.getTiming().duration === 10000 && !a.effect.target.closest('.disko-briller'),
          ).length,
    )) === 0,
  );
  const change = distance(
    await pixels(page, before, meanColor, sky),
    await pixels(page, shot, meanColor, sky),
  );
  check(`${label}: the evening is there`, change > (dark ? 20 : 50), change);
  await over(page);
  check(`${label}: nothing left behind`, !(await traces(page)).length, await traces(page));
  check(`${label}: no errors`, !page.errors.length, page.errors.join(' | '));
  await page.helper.context().close();
  await context.close();
};

(async () => {
  const running = { engine: null, browser: null };
  const browserFor = async kind => {
    const { engine } = DEVICES[kind];
    if (running.engine !== engine) {
      await running.browser?.close();
      Object.assign(running, { engine, browser: await engine.launch() });
    }
    return running.browser;
  };
  const kinds = Object.keys(DEVICES).filter(kind => !ONLY || ONLY.split(',').includes(kind));
  const changes = [];
  for (const kind of PARTS.includes('looks') ? kinds : [])
    for (const dark of [false, true]) changes.push(await looks(await browserFor(kind), kind, dark));
  (changes.length ? kinds : []).forEach((kind, i) =>
    check(
      `${kind}: daylight changes at least as clearly as night`,
      changes[i * 2].sky + changes[i * 2].town >= changes[i * 2 + 1].sky + changes[i * 2 + 1].town,
      JSON.stringify(changes.slice(i * 2, i * 2 + 2)),
    ),
  );
  for (const kind of PARTS.includes('stands') ? kinds : [])
    for (const dark of [false, true]) await stands(await browserFor(kind), kind, dark);
  for (const kind of PARTS.includes('behaves') ? kinds : [])
    await behaves(await browserFor(kind), kind);
  await running.browser.close();
  console.log(`${ok} ok, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS, ROOT } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8864').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'afgrund/wp71');
const BOT = fs.readFileSync(path.join(ROOT, 'tests/support/flugt-bot.mjs'), 'utf8');
const PLAY_SECONDS = +(process.env.PLAY || 60);
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const IGNORE =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition opt-in disabled|Transition was skipped|status of 404/;
const SIZES = [
  { name: 'desk', engine: chromium, options: { viewport: { width: 1440, height: 900 } } },
  { name: 'wide', engine: chromium, options: { viewport: { width: 2560, height: 1080 } } },
  { name: 'iphone', engine: webkit, options: devices['iPhone 13'] },
  { name: 'iphone-side', engine: webkit, options: devices['iPhone 13 landscape'] },
].filter(size => !process.env.ONLY || process.env.ONLY.split(',').includes(size.name));

let passes = 0,
  failures = 0;
const check = (label, ok, info = '') => {
  if (ok) passes++;
  else failures++;
  if (!ok || process.env.VERBOSE)
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${info ? ` (${info})` : ''}`);
};
const note = text => console.log(`     ${text}`);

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

async function open(size, extra = {}) {
  const browser = await size.engine.launch();
  const context = await browser.newContext({ ...size.options, ...extra });
  await context.addInitScript(() => {
    window.__csp = [];
    window.__canvases = 0;
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
    const create = Document.prototype.createElement;
    Document.prototype.createElement = function (tag, ...rest) {
      if (String(tag).toLowerCase() === 'canvas') window.__canvases++;
      return create.call(this, tag, ...rest);
    };
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-holger-hej', '1');
    localStorage.setItem('bmo-lulu', '1');
    localStorage.setItem('bmo-vogter', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    sessionStorage.setItem('bmo-nyhed-vist', '1');
    sessionStorage.setItem('by-klar', '1');
  });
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
  await context.route(`${BASE}/__flugt_bot.mjs`, route =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: BOT }),
  );
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !IGNORE.test(e.message) && errors.push(e.message.slice(0, 300)));
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await page.addLocatorHandler(page.locator('.samtykke-kort'), () =>
    page.click('.samtykke-valg[data-valg="nej"]'),
  );
  await page.waitForTimeout(1000);
  await page.evaluate(async () => {
    const [{ loadGame }, { startGame }, { loadedGames, state }, bank, sim, bot] = await Promise.all(
      [
        import('/assets/js/games/loader.js'),
        import('/assets/js/games/session.js'),
        import('/assets/js/core/state.js'),
        import('/assets/js/cheese/bank.js'),
        import('/assets/js/games/sim/flugt.js'),
        import('/__flugt_bot.mjs'),
      ],
    );
    await loadGame('flugt');
    const view = loadedGames.flugt;
    await view.ready;
    const t = (window.__t = {
      view,
      state,
      bank,
      sim,
      bot,
      startGame,
      events: [],
      draws: [],
      timing: false,
      far: -99,
      ahead: 99,
      shake: 0,
    });
    const draw = view.draw;
    view.draw = () => {
      const before = performance.now();
      draw();
      const spent = performance.now() - before;
      if (t.timing) t.draws.push(spent);
      t.far = Math.max(t.far, view.stats.far);
      t.ahead = Math.min(t.ahead, view.stats.ahead);
      t.shake = Math.max(t.shake, view.stats.shake);
    };
    const effect = view.effect;
    view.effect = (name, ...args) => {
      t.events.push([name, state.game && state.game.game ? state.game.game.tick : -1, ...args]);
      effect(name, ...args);
    };
    t.botOn = false;
    t.playing = null;
    const loop = () => {
      const game = state.game && state.game.game;
      if (t.botOn && game && !game.over && !state.paused) {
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
  return { browser, context, page, errors };
}

const game = page =>
  page.evaluate(() => {
    const g = window.__t.state.game && window.__t.state.game.game;
    return g
      ? {
          x: g.x,
          y: g.y,
          vy: g.vy,
          tick: g.tick,
          over: g.over,
          mode: g.mode,
          grounded: g.grounded,
          score: g.score,
          slices: g.slices,
          zone: g.zone,
          speed: g.speed,
          items: g.items.map(i => ({ k: i.k, x: i.x, w: i.w, taken: i.taken })),
          lakes: g.lakes,
        }
      : null;
  });

const start = async page => {
  await page.evaluate(() => {
    window.__t.events.length = 0;
    window.__t.startGame('flugt');
  });
  await page.waitForFunction(() => {
    const run = window.__t.state.game;
    return run && run.game && run.game.tick > 2;
  });
};

const shoot = async (page, size, name) => {
  const before = await page.evaluate(() => window.__csp.length);
  await page.screenshot({ path: path.join(SHOTS, `${name}-${size.name}.png`), caret: 'initial' });
  await page.evaluate(before => {
    window.__csp = window.__csp.filter(
      (entry, i) => i < before || !/^style-src-elem inline :\d+$/.test(entry),
    );
  }, before);
};

async function strip(page, size, name, when) {
  const frames = await page.evaluate(
    ({ when }) =>
      new Promise(resolve => {
        const t = window.__t,
          view = t.view,
          cam = view.camera,
          canvas = document.querySelector('.rain'),
          ratio = canvas.width / innerWidth,
          w = Math.round(3 * cam.u * ratio),
          h = Math.round(4.4 * cam.u * ratio),
          x = (cam.ox - 1.2 * cam.u) * ratio,
          y = (cam.gy - 4 * cam.u) * ratio,
          copies = Array.from({ length: 8 }, () => {
            const copy = document.createElement('canvas');
            copy.width = w;
            copy.height = h;
            return copy;
          }),
          seen = t.events.length;
        const take = i => {
          copies[i].getContext('2d').drawImage(canvas, x, y, w, h, 0, 0, w, h);
          if (i < 7) setTimeout(() => requestAnimationFrame(() => take(i + 1)), 42);
          else resolve(copies.map(copy => copy.toDataURL('image/png')));
        };
        const wait = () => {
          if (t.events.slice(seen).some(e => e[0] === when)) take(0);
          else requestAnimationFrame(wait);
        };
        wait();
        view.down({ pointerId: 9 });
        setTimeout(() => view.up({ pointerId: 9 }), 160);
      }),
    { when },
  );
  const html = `<body style="margin:0;background:#000;display:flex;gap:4px">${frames
    .map(src => `<img src="${src}" style="width:150px;height:220px">`)
    .join('')}</body>`;
  const sheet = await page.context().newPage();
  await sheet.setViewportSize({ width: 1260, height: 220 });
  await sheet.setContent(html);
  await sheet.screenshot({ path: path.join(SHOTS, `strip-${name}-${size.name}.png`) });
  await sheet.close();
}

async function coverage(page, size) {
  const result = await page.evaluate(() => {
    const points = [];
    for (const fx of [0.01, 0.5, 0.99]) for (const fy of [0.01, 0.5, 0.99]) points.push([fx, fy]);
    const bad = points
      .map(([fx, fy]) => document.elementFromPoint(innerWidth * fx, innerHeight * fy))
      .filter(
        el =>
          el &&
          !(el.matches('.rain, html, body') || el.closest('.hud, .hint, .snd, .over, .pause')),
      )
      .map(el => el.className || el.tagName);
    const canvas = document.querySelector('.rain').getBoundingClientRect();
    return {
      bad,
      covers:
        canvas.left <= 0 &&
        canvas.top <= 0 &&
        canvas.right >= innerWidth &&
        canvas.bottom >= innerHeight,
      scroll:
        document.scrollingElement.scrollHeight -
        innerHeight +
        (document.scrollingElement.scrollWidth - innerWidth),
      root: document.documentElement.className,
      background: getComputedStyle(document.querySelector('.rain')).backgroundColor,
      spilscene: document.documentElement.classList.contains('spilscene'),
    };
  });
  check(
    `${size.name}: the layer covers the screen`,
    result.covers && !result.bad.length,
    result.bad.join(','),
  );
  check(`${size.name}: no scroll`, result.scroll <= 1, String(result.scroll));
  check(
    `${size.name}: root has flugt, no casino room`,
    /\bflugt\b/.test(result.root) && !result.spilscene,
  );
  check(
    `${size.name}: canvas paints the cave tone`,
    result.background === 'rgb(14, 11, 21)',
    result.background,
  );
}

async function playFor(page, size, seconds) {
  await page.evaluate(() => {
    const t = window.__t;
    t.far = -99;
    t.ahead = 99;
    t.draws.length = 0;
    t.canvasesAt = window.__canvases;
    t.timing = true;
    t.botOn = true;
    t.runs = [];
    t.onEnd ||= e => {
      if (e.detail.id !== 'flugt') return;
      const g = t.state.game.game;
      t.runs.push({
        score: g.score,
        slices: g.slices,
        zone: g.zone,
        bank: t.bank.cheeseBank(),
        from: t.from,
      });
    };
    document.addEventListener('spil:slut', t.onEnd);
    t.onStart ||= e => {
      if (e.detail.id === 'flugt') t.from = t.bank.cheeseBank();
    };
    document.addEventListener('spil:start', t.onStart);
  });
  await start(page);
  const taken = new Set();
  const want = ['rocks', 'pit', 'bat', 'lake', 'slice', 'zone'];
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    await page.waitForTimeout(120);
    const state = await page.evaluate(() => {
      const t = window.__t,
        g = t.state.game && t.state.game.game,
        stats = t.view.stats;
      if (!g) return null;
      const ahead = k => g.items.some(i => i.k === k && i.x - g.x > 1.5 && i.x - g.x < 7);
      return {
        mode: t.state.mode,
        over: g.over,
        rocks: g.items.filter(i => i.k === 'rock' && i.x - g.x > 1 && i.x - g.x < 8).length >= 2,
        pit: ahead('pit'),
        bat: ahead('bat'),
        lake: g.mode === 'fly' && ahead('gap'),
        slice: stats.flights > 0,
        zone: stats.zoneName,
      };
    });
    if (!state) continue;
    if (state.mode === 'over') {
      await page.waitForTimeout(900);
      await page.evaluate(() => document.querySelector('.again').click());
      await page.waitForFunction(() => window.__t.state.mode === 'play');
      continue;
    }
    for (const name of want)
      if (state[name] && !taken.has(name)) {
        taken.add(name);
        await shoot(page, size, name);
      }
  }
  await page.evaluate(() => {
    window.__t.timing = false;
    window.__t.botOn = false;
  });
  await page
    .waitForFunction(() => window.__t.state.mode === 'over', null, { timeout: 30000 })
    .catch(() => {});
  await page.waitForTimeout(300);
  const result = await page.evaluate(() => {
    const t = window.__t;
    t.timing = false;
    t.botOn = false;
    const draws = t.draws.slice().sort((a, b) => a - b);
    return {
      far: t.far,
      ahead: t.ahead,
      count: draws.length,
      mean: draws.reduce((a, b) => a + b, 0) / Math.max(1, draws.length),
      p99: draws[Math.floor(draws.length * 0.99)] || 0,
      worst: draws[draws.length - 1] || 0,
      canvases: window.__canvases - t.canvasesAt,
      csp: window.__csp.slice(),
      runs: t.runs,
      pixels: t.view.stats.pixels,
      g: t.state.game &&
        t.state.game.game && {
          score: t.state.game.game.score,
          slices: t.state.game.game.slices,
          zone: t.state.game.game.zone,
        },
      shown: document.querySelector('.flugt-tal').textContent,
    };
  });
  note(
    `${size.name}: draw mean ${result.mean.toFixed(2)} ms, p99 ${result.p99.toFixed(2)}, worst ${result.worst.toFixed(2)} over ${result.count} frames; baked ${(result.pixels / 1e6).toFixed(1)} MP; shots ${[...taken].join(' ')}; runs ${result.runs.map(r => r.score).join(' ')}; now ${JSON.stringify(result.g)}`,
  );
  check(`${size.name}: nothing drawn past 9 U ahead`, result.far <= 9.0001, result.far.toFixed(3));
  check(`${size.name}: 9 U of screen ahead`, result.ahead >= 8.999, result.ahead.toFixed(3));
  check(
    `${size.name}: no canvas created during play`,
    result.canvases === 0,
    String(result.canvases),
  );
  check(`${size.name}: 0 policy violations`, !result.csp.length, result.csp.join(' | '));
  check(`${size.name}: baked under 24 MP`, result.pixels < 24e6);
  if (size.engine === chromium) {
    check(`${size.name}: draw under 4 ms on average`, result.mean < 4, result.mean.toFixed(2));
    check(`${size.name}: draw under 12 ms at worst`, result.worst < 12, result.worst.toFixed(2));
  }
  for (const run of result.runs)
    check(
      `${size.name}: the bank got the run's cheese`,
      run.bank - run.from === run.slices + 5 * run.zone,
      `${run.bank - run.from} vs ${run.slices}+5*${run.zone}`,
    );
  check(`${size.name}: a long run ended and was counted`, result.runs.length > 0);
  return result;
}

async function deepShots(page, size) {
  const ahead = async (kind, timeout) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const hit = await page.evaluate(kind => {
        const t = window.__t,
          g = t.state.game && t.state.game.game;
        if (!g || g.over) return 'over';
        if (kind === 'zone') return t.view.stats.zoneName;
        return g.items.some(i => i.k === kind && i.x - g.x > 1.5 && i.x - g.x < 7);
      }, kind);
      if (hit === 'over') return false;
      if (hit) return true;
      await page.waitForTimeout(60);
    }
    return false;
  };
  const forward = metres =>
    page.evaluate(metres => {
      const t = window.__t,
        run = t.state.game,
        brain = t.bot.createBot(t.sim);
      run.dropped = true;
      while (run.game.score < metres && !run.game.over) {
        for (const code of brain.decide(run.game)) run.recorder.queue(code);
        run.recorder.step();
      }
      t.playing = null;
      return run.game.over ? -1 : run.game.score;
    }, metres);
  for (const [metres, shots] of [
    [880, ['zone', 'bat', 'lantern']],
    [1480, ['zone', 'bat', 'gap']],
  ]) {
    await page.evaluate(() => (window.__t.botOn = true));
    let reached = -1;
    for (let tries = 0; tries < 3 && reached < 0; tries++) {
      await start(page);
      reached = await forward(metres);
    }
    if (reached < 0) {
      note(`${size.name}: could not reach ${metres} m for the deep shots`);
      continue;
    }
    for (const kind of shots)
      if (await ahead(kind, 9000))
        await shoot(page, size, `${kind}-${metres < 1000 ? 'flagermus' : 'kerne'}`);
  }
  await page.evaluate(() => (window.__t.botOn = false));
}

async function pressChecks(page, size) {
  await start(page);
  await page.waitForTimeout(500);
  const pointer = await page.evaluate(
    () =>
      new Promise(resolve => {
        const t = window.__t,
          g = t.state.game.game,
          canvas = document.querySelector('.rain'),
          before = g.tick;
        const at = performance.now();
        canvas.dispatchEvent(
          new PointerEvent('pointerdown', {
            bubbles: true,
            pointerId: 7,
            clientX: innerWidth / 2,
            clientY: innerHeight / 2,
            pointerType: 'touch',
          }),
        );
        requestAnimationFrame(() =>
          resolve({
            jumped: g.vy > 0 && !g.grounded,
            ms: performance.now() - at,
            ticks: g.tick - before,
          }),
        );
      }),
  );
  check(
    `${size.name}: pointerdown jumps within one frame`,
    pointer.jumped,
    JSON.stringify(pointer),
  );
  await page.evaluate(() =>
    document
      .querySelector('.rain')
      .dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })),
  );
  await page.waitForFunction(() => window.__t.state.game.game.grounded);
  await page.waitForTimeout(80);
  await page.keyboard.down(' ');
  const space = await page.evaluate(
    () =>
      new Promise(resolve => {
        const g = window.__t.state.game.game;
        requestAnimationFrame(() => resolve(g.vy > 0 && !g.grounded));
      }),
  );
  await page.keyboard.up(' ');
  check(`${size.name}: Space jumps within one frame`, space);

  const apex = async hold => {
    await start(page);
    await page.waitForTimeout(400);
    return page.evaluate(
      hold =>
        new Promise(resolve => {
          const t = window.__t,
            g = t.state.game.game;
          let top = 0;
          t.view.down({ pointerId: 3, clientX: 1, clientY: 1 });
          setTimeout(() => t.view.up({ pointerId: 3 }), hold);
          const watch = () => {
            top = Math.max(top, g.y);
            if (g.grounded && performance.now() - begun > 150) resolve(top);
            else requestAnimationFrame(watch);
          };
          const begun = performance.now();
          requestAnimationFrame(watch);
        }),
      hold,
    );
  };
  const tap = await apex(40),
    held = await apex(500);
  check(
    `${size.name}: holding jumps higher than a tap`,
    held > tap + 0.8,
    `${tap.toFixed(2)} vs ${held.toFixed(2)}`,
  );
}

async function lakeChecks(page, size) {
  await page.evaluate(() => {
    window.__t.botOn = true;
  });
  await start(page);
  await page.waitForFunction(
    () => {
      const t = window.__t,
        g = t.state.game && t.state.game.game;
      if (t.state.mode === 'over') {
        document.querySelector('.again').click();
        return false;
      }
      return g && g.mode === 'fly' && !g.shore && g.lakes.some(l => l.x1 - g.x > 3) && g.vy < 0;
    },
    null,
    { timeout: 60000, polling: 50 },
  );
  await shoot(page, size, 'lake-hint');
  const puffs = await page.evaluate(
    () =>
      new Promise(resolve => {
        const t = window.__t;
        t.botOn = false;
        const count = () => t.events.filter(e => e[0] === 'puff').length,
          before = count();
        t.view.down({ pointerId: 11 });
        setTimeout(() => t.view.down({ pointerId: 12 }), 140);
        setTimeout(() => {
          t.view.up({ pointerId: 11 });
          t.view.up({ pointerId: 12 });
          resolve(count() - before);
        }, 260);
      }),
  );
  check(`${size.name}: two fingers give two puffs`, puffs === 2, String(puffs));
}

async function pauseChecks(page, size) {
  await page.evaluate(() => {
    window.__t.botOn = true;
  });
  await start(page);
  await page.waitForTimeout(2600);
  const ways = [
    ['Escape', () => page.keyboard.press('Escape')],
    ['P', () => page.keyboard.press('p')],
    ['the button', () => page.evaluate(() => document.querySelector('.hud .x').click())],
    [
      'a hidden tab',
      () =>
        page.evaluate(() => {
          Object.defineProperty(document, 'hidden', { value: true, configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
          delete document.hidden;
        }),
    ],
  ];
  let first = true;
  for (const [name, act] of ways) {
    await act();
    await page.waitForTimeout(150);
    const a = await page.evaluate(() => {
      const t = window.__t;
      return {
        paused: t.state.paused,
        card: !document.querySelector('.pause').hidden,
        x: t.state.game.game.x,
        text: document.querySelector('.quit').textContent,
      };
    });
    const picture = () =>
      page
        .evaluate(() => document.querySelector('.rain').toDataURL('image/png'))
        .then(data => crypto.createHash('sha1').update(data).digest('hex'));
    const one = await picture();
    if (first) await shoot(page, size, 'pause');
    await page.waitForTimeout(300);
    const two = await picture();
    const b = await page.evaluate(() => window.__t.state.game.game.x);
    check(`${size.name}: pause by ${name}`, a.paused && a.card && a.x === b, JSON.stringify(a));
    check(`${size.name}: the picture stands still (${name})`, one === two);
    if (first)
      check(`${size.name}: pause card says Hjem til byen`, a.text === 'Hjem til byen', a.text);
    first = false;
    await page.evaluate(() => document.querySelector('.go-on').click());
    await page.waitForTimeout(250);
    const c = await page.evaluate(() => window.__t.state.game.game.x);
    check(`${size.name}: resume goes on (${name})`, c > b, `${b} ${c}`);
  }
  await page.evaluate(() => {
    window.__t.botOn = false;
  });
}

async function crashChecks(page, size, fine) {
  await start(page);
  await page.waitForFunction(() => window.__t.state.mode === 'over', null, { timeout: 30000 });
  await page.waitForTimeout(150);
  await shoot(page, size, 'crash');
  await page.waitForFunction(() => !document.querySelector('.over').hidden);
  await page.waitForTimeout(800);
  await shoot(page, size, 'over');
  const card = await page.evaluate(() => ({
    lead: document.querySelector('.over .lead').textContent,
    res: document.querySelector('.over .res').textContent,
    back: document.querySelector('.over .back').textContent,
    focused: document.activeElement && document.activeElement.className,
    text: document.querySelector('.over .card').innerText,
    count: document.querySelector('.flugt-tal').textContent,
    cheese: window.__t.state.game.game.slices + 5 * window.__t.state.game.game.zone,
  }));
  check(
    `${size.name}: the count shows the run's cheese`,
    +card.count === card.cheese,
    `${card.count} vs ${card.cheese}`,
  );
  check(
    `${size.name}: card says Du nåede and metres`,
    card.lead === 'Du nåede' && / meter$/.test(card.res),
    JSON.stringify(card),
  );
  check(`${size.name}: card has Hjem til byen`, card.back === 'Hjem til byen');
  await cheeseCard(page, size);
  if (fine) {
    check(`${size.name}: Spil igen has focus`, /\bagain\b/.test(card.focused), card.focused);
    if (!(await page.locator('.save').isHidden())) {
      await page.fill('.nm', `t${size.name.replace(/\W/g, '')}`);
      await page.click('.save button');
      await page.waitForSelector('.saved:not([hidden])', { timeout: 15000 }).catch(() => {});
      await page.evaluate(() => document.querySelector('.again').focus());
    }
    await page.evaluate(() => {
      const t = window.__t;
      t.enterAt = performance.now();
      t.started = new Promise(resolve => {
        const wait = () => {
          const run = t.state.game;
          if (run && run.game && t.state.mode === 'play' && run.game.tick > 0)
            resolve(performance.now() - t.enterAt);
          else requestAnimationFrame(wait);
        };
        wait();
      });
    });
    await page.keyboard.press('Enter');
    const ms = await page.evaluate(() => window.__t.started);
    check(`${size.name}: Enter starts a new run fast`, ms < 600, `${ms.toFixed(0)} ms`);
  }
}

async function cheeseCard(page, size) {
  const line = await page.evaluate(() => {
    const el = document.querySelector('.over .sats-svar');
    return { hidden: !el || el.hidden, text: el ? el.textContent : '' };
  });
  const run = await page.evaluate(() => {
    const t = window.__t;
    return t.runs && t.runs[t.runs.length - 1];
  });
  if (!run) return note(`${size.name}: no run record for the cheese line`);
  const gained = run.bank - run.from;
  if (gained > 0) {
    const want = `Du samlede ${gained} ${gained === 1 ? 'ost' : 'oste'}.`;
    check(
      `${size.name}: the card's cheese line reads the run's cheese`,
      !line.hidden && line.text === want,
      `${line.hidden ? 'hidden' : line.text} vs ${want}`,
    );
  } else
    check(`${size.name}: no cheese, no cheese line`, line.hidden, line.hidden ? '' : line.text);
}

async function stillChecks(size) {
  const { browser, page, errors } = await open(size, { reducedMotion: 'reduce' });
  await page.evaluate(() => {
    window.__t.shake = 0;
  });
  await start(page);
  const times = await page.evaluate(async () => {
    const view = window.__t.view;
    let at = performance.now();
    await view.arrive();
    const arrive = performance.now() - at;
    return { arrive };
  });
  await page.waitForFunction(() => window.__t.state.mode === 'over', null, { timeout: 30000 });
  await page.waitForTimeout(400);
  const leave = await page.evaluate(async () => {
    const at = performance.now();
    await window.__t.view.leave();
    return { leave: performance.now() - at, shake: window.__t.shake };
  });
  check(`${size.name} still: no shake`, leave.shake === 0, String(leave.shake));
  check(
    `${size.name} still: arrive and leave end at once`,
    times.arrive < 30 && leave.leave < 30,
    JSON.stringify({ ...times, ...leave }),
  );
  check(`${size.name} still: 0 page errors`, !errors.length, errors.join(' | '));
  await browser.close();
}

async function flagShot(page, size) {
  await page.evaluate(() => {
    window.__t.botOn = true;
    localStorage.setItem('bmo-flugt-rekord', '14');
  });
  await start(page);
  const end = Date.now() + 15000;
  while (Date.now() < end) {
    const near = await page.evaluate(() => {
      const g = window.__t.state.game.game,
        best = +localStorage.getItem('bmo-flugt-rekord') || 0;
      return !g.over && best - g.x < 7 && best - g.x > 2;
    });
    if (near) {
      await shoot(page, size, 'flags');
      break;
    }
    await page.waitForTimeout(50);
  }
  await page.evaluate(() => (window.__t.botOn = false));
}

async function arriveLeave(page, size) {
  await start(page);
  await page.evaluate(() => window.__t.view.arrive());
  await page.waitForTimeout(140);
  await shoot(page, size, 'arrive');
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    window.__t.leaving = window.__t.view.leave().then(() => (window.__t.left = performance.now()));
    window.__t.leaveAt = performance.now();
  });
  await page.waitForTimeout(450);
  await shoot(page, size, 'leave');
  const took = await page.evaluate(async () => {
    await window.__t.leaving;
    return window.__t.left - window.__t.leaveAt;
  });
  check(
    `${size.name}: leave resolves after about 1.2 s`,
    took > 1100 && took < 1500,
    took.toFixed(0),
  );
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const size of SIZES) {
    const fine = size.engine === chromium;
    const { browser, page, errors } = await open(size);
    await page.evaluate(() => localStorage.setItem('bmo-flugt-rekord', '9'));
    await start(page);
    await page.waitForTimeout(500);
    await shoot(page, size, 'start');
    await coverage(page, size);
    await playFor(page, size, PLAY_SECONDS);
    if (!process.env.NODEEP) {
      const before = errors.length;
      await deepShots(page, size);
      errors.splice(
        before,
        errors.length - before,
        ...errors.slice(before).filter(e => !/status of 400/.test(e)),
      );
      await page.waitForTimeout(1500);
      errors.splice(
        before,
        errors.length - before,
        ...errors.slice(before).filter(e => !/status of 400/.test(e)),
      );
    }
    await pressChecks(page, size);
    await lakeChecks(page, size);
    await pauseChecks(page, size);
    await page.evaluate(() => (window.__t.botOn = false));
    await crashChecks(page, size, fine);
    if (!process.env.NOSTRIP) {
      await page.evaluate(() => (window.__t.botOn = false));
      await start(page);
      await page.waitForTimeout(300);
      await strip(page, size, 'jump', 'jump');
      await strip(page, size, 'land', 'land');
    }
    await flagShot(page, size);
    await arriveLeave(page, size);
    check(`${size.name}: 0 page errors`, !errors.length, errors.join(' | '));
    const csp = await page.evaluate(() => window.__csp);
    check(`${size.name}: 0 policy violations at the end`, !csp.length, csp.join(' | '));
    await browser.close();
  }
  if (SIZES.length) await stillChecks(SIZES[0]);
  console.log(`flugt_view: ok ${passes}, fail ${failures}`);
  process.exit(failures ? 1 : 0);
})();

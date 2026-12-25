import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS, ROOT } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8868').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'afgrund/wp79');
const BOT = fs.readFileSync(path.join(ROOT, 'tests/support/flugt-bot.mjs'), 'utf8');
const HATS = ['fest', 'bager', 'nisse', 'viking', 'ost', 'krone'];
const POSES = [
  'loeb-1',
  'loeb-2',
  'loeb-3',
  'loeb-4',
  'loeb-5',
  'loeb-6',
  'hop-op',
  'hop-ned',
  'flyv-1',
  'flyv-2',
  'stoed',
  'fald',
];
let passes = 0,
  failures = 0;
const check = (label, ok, info = '') => {
  if (ok) passes++;
  else failures++;
  if (!ok || process.env.VERBOSE)
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${info ? ` (${info})` : ''}`);
};

async function open(engine, options, hat) {
  const browser = await engine.launch();
  const context = await browser.newContext(options);
  await context.addInitScript(hat => {
    for (const [k, v] of Object.entries({
      'bmo-rum': '1',
      'bmo-by': '1',
      'bmo-holger-hej': '1',
      'bmo-lulu': '1',
      'bmo-vogter': '1',
      'bmo-samtykke': JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }),
    }))
      localStorage.setItem(k, v);
    sessionStorage.setItem('bmo-nyhed-vist', '1');
    sessionStorage.setItem('by-klar', '1');
    if (hat) {
      localStorage.setItem('bmo-ostebank', '1000');
      localStorage.setItem('bmo-hatte', JSON.stringify([hat]));
      localStorage.setItem('bmo-hat', hat);
    }
  }, hat);
  await context.route(`${BASE}/__flugt_bot.mjs`, route =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: BOT }),
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 300)));
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await page.waitForTimeout(800);
  await page.evaluate(async () => {
    const [{ loadGame }, { startGame }, { loadedGames, state }, sim, bot] = await Promise.all([
      import('/assets/js/games/loader.js'),
      import('/assets/js/games/session.js'),
      import('/assets/js/core/state.js'),
      import('/assets/js/games/sim/flugt.js'),
      import('/__flugt_bot.mjs'),
    ]);
    await loadGame('flugt');
    const view = loadedGames.flugt;
    await view.ready;
    const t = (window.__t = { view, state, sim, bot, startGame, draws: [], timing: false });
    const draw = view.draw;
    view.draw = () => {
      const before = performance.now();
      draw();
      if (t.timing) t.draws.push(performance.now() - before);
    };
    t.botOn = false;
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
  return { browser, page, errors };
}

async function stripFor(page, hat) {
  return page.evaluate(
    async ({ hat, poses }) => {
      const [{ drawRunner }, { camera, fitCamera }, { bakeSheets }] = await Promise.all([
        import('/assets/js/flugt/actors.js'),
        import('/assets/js/flugt/camera.js'),
        import('/assets/js/flugt/sprites.js'),
      ]);
      const saved = { ...camera };
      await bakeSheets(100);
      fitCamera(1200, 300);
      const canvas = document.createElement('canvas');
      canvas.width = 12 * 220;
      canvas.height = 300;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#3a3550';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      camera.u = 100;
      poses.forEach((name, i) => {
        camera.ox = 110 + i * 220;
        camera.x = 0;
        camera.gy = 230;
        drawRunner(ctx, { name, tilt: 0 }, 0, 0, { x: 1, y: 1 }, false, hat);
      });
      Object.assign(camera, saved);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let sum = 0;
      for (let i = 0; i < data.length; i += 4)
        sum = (sum * 31 + data[i] + data[i + 1] * 3 + data[i + 2] * 7) >>> 0;
      return { url: canvas.toDataURL('image/png'), sum };
    },
    { hat, poses: POSES },
  );
}

async function regionDiff(page, hat) {
  return page.evaluate(
    async ({ hat, poses }) => {
      const [{ drawRunner }, { camera }] = await Promise.all([
        import('/assets/js/flugt/actors.js'),
        import('/assets/js/flugt/camera.js'),
      ]);
      const out = [];
      const mk = h => {
        const canvas = document.createElement('canvas');
        canvas.width = 200;
        canvas.height = 300;
        return { canvas, ctx: canvas.getContext('2d') };
      };
      for (const name of poses) {
        const a = mk(),
          b = mk();
        camera.u = 100;
        camera.ox = 100;
        camera.x = 0;
        camera.gy = 230;
        drawRunner(a.ctx, { name, tilt: 0 }, 0, 0, { x: 1, y: 1 }, false, null);
        drawRunner(b.ctx, { name, tilt: 0 }, 0, 0, { x: 1, y: 1 }, false, hat);
        const da = a.ctx.getImageData(0, 0, 200, 300).data,
          db = b.ctx.getImageData(0, 0, 200, 300).data;
        let changed = 0;
        for (let i = 0; i < da.length; i += 4)
          if (da[i + 3] !== db[i + 3] || da[i] !== db[i]) changed++;
        out.push(changed);
      }
      return out;
    },
    { hat, poses: POSES },
  );
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const none = await open(chromium, { viewport: { width: 1440, height: 900 } }, null);
  const base = await stripFor(none.page, null);
  const again = await stripFor(none.page, undefined);
  check('no hat: drawing is the same with null and undefined', base.sum === again.sum);
  await none.browser.close();
  for (const hat of HATS) {
    const { browser, page, errors } = await open(
      chromium,
      { viewport: { width: 1440, height: 900 } },
      hat,
    );
    const worn = await page.evaluate(async () =>
      (await import('/assets/js/kiosk/hats.js')).wornHat(),
    );
    check(`${hat}: worn in storage`, worn === hat, String(worn));
    const strip = await stripFor(page, hat);
    fs.writeFileSync(
      path.join(SHOTS, `strip-${hat}.png`),
      Buffer.from(strip.url.split(',')[1], 'base64'),
    );
    check(`${hat}: strip differs from no hat`, strip.sum !== base.sum);
    const diff = await regionDiff(page, hat);
    check(
      `${hat}: drawn on every frame`,
      diff.every(n => n > 400),
      diff.join(','),
    );
    check(`${hat}: page errors`, !errors.length, errors.join('|'));
    await browser.close();
  }
  const scores = [],
    replay = [];
  const times = [];
  for (const hat of [null, 'krone']) {
    const { browser, page, errors } = await open(webkit, devices['iPhone 13'], hat);
    const result = await page.evaluate(async () => {
      const t = window.__t,
        sim = t.sim;
      const run = () => {
        const g = sim.create({ seed: 4242 });
        const brain = t.bot.createBot(sim);
        for (let i = 0; i < 6000 && !g.over; i++) {
          const codes = brain.decide(g);
          for (const c of codes) g.input(c);
          g.step();
        }
        return g.score;
      };
      return run();
    });
    replay.push(result);
    await page.evaluate(() => {
      window.__t.startGame('flugt');
    });
    await page.waitForFunction(
      () =>
        window.__t.state.game && window.__t.state.game.game && window.__t.state.game.game.tick > 2,
    );
    await page.evaluate(() => {
      const t = window.__t;
      t.draws.length = 0;
      t.timing = true;
      t.botOn = true;
    });
    await page.waitForTimeout(12000);
    const r = await page.evaluate(() => {
      const t = window.__t;
      const d = t.draws.slice().sort((a, b) => a - b);
      const g = t.state.game.game;
      return {
        mean: d.reduce((a, b) => a + b, 0) / d.length,
        p99: d[Math.floor(d.length * 0.99)],
        count: d.length,
        score: g.score,
        tick: g.tick,
      };
    });
    times.push([hat, r]);
    check(`${hat || 'none'} @iphone: no page errors`, !errors.length, errors.join('|'));
    scores.push(r);
    await page.screenshot({ path: path.join(SHOTS, `run-${hat || 'none'}-iphone.png`) });
    await browser.close();
  }
  check(
    'replay: same score with and without a hat',
    replay[0] === replay[1] && replay[0] > 0,
    replay.join(' vs '),
  );
  for (const [hat, r] of times)
    console.log(
      `draw ${hat || 'none'}: mean ${r.mean.toFixed(2)} ms, p99 ${r.p99.toFixed(2)}, ${r.count} frames, score ${r.score} at tick ${r.tick}`,
    );
  for (const [w, h] of [
    [844, 390],
    [667, 375],
  ]) {
    const { browser, page } = await open(
      webkit,
      { ...devices['iPhone 13'], viewport: { width: w, height: h }, hasTouch: true },
      null,
    );
    await page.evaluate(() => window.__t.startGame('flugt'));
    await page.waitForFunction(() => window.__t.state.mode === 'over', null, { timeout: 60000 });
    await page.waitForSelector('.over:not([hidden]) .again');
    await page.waitForTimeout(1200);
    const box = await page.evaluate(() => {
      const r = sel => {
        const b = document.querySelector(sel).getBoundingClientRect();
        return { t: b.top, b: b.bottom, l: b.left, r: b.right };
      };
      return { again: r('.over .again'), back: r('.over .back'), vh: innerHeight, vw: innerWidth };
    });
    const inside = b => b.t >= 0 && b.b <= box.vh && b.l >= 0 && b.r <= box.vw;
    check(
      `${w}x${h}: both buttons in view`,
      inside(box.again) && inside(box.back),
      JSON.stringify(box),
    );
    await page.screenshot({ path: path.join(SHOTS, `over-${w}x${h}.png`) });
    await browser.close();
  }
  console.log(`flugt_hat: ok ${passes}, fail ${failures}`);
  process.exit(failures ? 1 : 0);
})();

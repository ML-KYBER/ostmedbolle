import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { crashed, openGame, recordRuns, startRun, shoot } from '../../../support/flugt-game.mjs';
import { DESK } from '../../../support/flugt-street.mjs';

const BASE = await siteAddress();
const PLAY_SECONDS = 60;
const SIZES = [
  { name: 'desk', engine: chromium, device: DESK },
  { name: 'wide', engine: chromium, device: { viewport: { width: 2560, height: 1080 } } },
  { name: 'iphone', engine: webkit, device: devices['iPhone 13'] },
  { name: 'iphone-side', engine: webkit, device: devices['iPhone 13 landscape'] },
];

const { check, begin, finish } = createSuite();

const layout = () => {
  const points = [0.01, 0.5, 0.99].flatMap(x => [0.01, 0.5, 0.99].map(y => [x, y]));
  const inTheWay = points
    .map(([x, y]) => document.elementFromPoint(innerWidth * x, innerHeight * y))
    .filter(
      element =>
        element &&
        !(
          element.matches('.rain, html, body') ||
          element.closest('.hud, .hint, .snd, .over, .pause')
        ),
    )
    .map(element => element.className || element.tagName);
  const layer = document.querySelector('.rain');
  const box = layer.getBoundingClientRect();
  const page = document.scrollingElement;
  return {
    inTheWay,
    covers: box.left <= 0 && box.top <= 0 && box.right >= innerWidth && box.bottom >= innerHeight,
    scroll: page.scrollHeight - innerHeight + (page.scrollWidth - innerWidth),
    root: document.documentElement.className,
    background: getComputedStyle(layer).backgroundColor,
    casino: document.documentElement.classList.contains('spilscene'),
  };
};

const checkLayout = async page => {
  const seen = await page.evaluate(layout);
  check('the layer covers the screen', seen.covers && !seen.inTheWay.length, seen.inTheWay);
  check('no scroll', seen.scroll <= 1, seen.scroll);
  check('root has flugt, no casino room', /\bflugt\b/.test(seen.root) && !seen.casino, seen.root);
  check('canvas paints the cave tone', seen.background === 'rgb(14, 11, 21)', seen.background);
};

// The pilot plays for a minute, pressing Spil igen whenever it crashes.
const longRun = async page => {
  await page.evaluate(() => {
    const t = window.__t;
    t.far = -99;
    t.ahead = 99;
    t.draws.length = 0;
    t.canvasesAt = window.__canvases;
    t.timing = true;
    window.__pilot.on = true;
  });
  await startRun(page);
  const deadline = Date.now() + PLAY_SECONDS * 1000;
  while (Date.now() < deadline) {
    await page.waitForTimeout(120);
    if ((await page.evaluate(() => window.__t.state.mode)) !== 'over') continue;
    await page.waitForTimeout(900);
    await page.evaluate(() => document.querySelector('.again').click());
    await page.waitForFunction(() => window.__t.state.mode === 'play');
  }
  await page.evaluate(() => {
    window.__t.timing = false;
    window.__pilot.on = false;
  });
  await crashed(page).catch(() => {});
  await page.waitForTimeout(300);
};

const measured = page =>
  page.evaluate(() => {
    const t = window.__t;
    const draws = t.draws.slice().sort((a, b) => a - b);
    return {
      far: t.far,
      ahead: t.ahead,
      mean: draws.reduce((sum, ms) => sum + ms, 0) / Math.max(1, draws.length),
      worst: draws[draws.length - 1] || 0,
      canvases: window.__canvases - t.canvasesAt,
      runs: t.runs,
      pixels: t.view.stats.pixels,
    };
  });

const checkLongRun = async ({ page, violations }, size) => {
  const run = await measured(page);
  check('nothing drawn past 9 U ahead', run.far <= 9.0001, run.far);
  check('9 U of screen ahead', run.ahead >= 8.999, run.ahead);
  check('no canvas created during play', run.canvases === 0, run.canvases);
  const refused = await violations();
  check('0 policy violations', !refused.length, refused);
  check('baked under 24 MP', run.pixels < 24e6, run.pixels);
  // Only Chromium draws here as fast as a visitor's computer does.
  if (size.engine === chromium) {
    check('draw under 4 ms on average', run.mean < 4, run.mean);
    check('draw under 12 ms at worst', run.worst < 12, run.worst);
  }
  check(
    "the bank got every run's cheese",
    run.runs.every(one => one.bank - one.from === one.slices + 5 * one.zone),
    run.runs,
  );
  check('a long run ended and was counted', run.runs.length > 0);
};

// Lets the sim run on without pictures until the runner is `metres` far; -1 if he crashed first.
const forward = (page, metres) =>
  page.evaluate(async goal => {
    const [sim, bot] = await Promise.all([
      import('/assets/js/games/sim/flugt.js'),
      import('/__flugt_bot.mjs'),
    ]);
    const run = window.__t.state.game;
    const brain = bot.createBot(sim);
    run.dropped = true;
    while (run.game.score < goal && !run.game.over) {
      for (const code of brain.decide(run.game)) run.recorder.queue(code);
      run.recorder.step();
    }
    window.__pilot.playing = null;
    return run.game.over ? -1 : run.game.score;
  }, metres);

const comesInSight = async (page, kind, timeout) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const hit = await page.evaluate(wanted => {
      const t = window.__t;
      const game = t.state.game?.game;
      if (!game || game.over) return 'over';
      if (wanted === 'zone') return t.view.stats.zoneName;
      return game.items.some(
        item => item.k === wanted && item.x - game.x > 1.5 && item.x - game.x < 7,
      );
    }, kind);
    if (hit === 'over') return false;
    if (hit) return true;
    await page.waitForTimeout(60);
  }
  return false;
};

const reach = async (page, metres) => {
  for (let tries = 0; tries < 3; tries++) {
    await startRun(page);
    if ((await forward(page, metres)) >= 0) return true;
  }
  return false;
};

// The later zones have things of their own to draw, so that their faults would show too.
const deepZones = async (page, size) => {
  for (const [metres, name, kinds] of [
    [880, 'flagermus', ['zone', 'bat', 'lantern']],
    [1480, 'kerne', ['zone', 'bat', 'gap']],
  ]) {
    await page.evaluate(() => (window.__pilot.on = true));
    if (!(await reach(page, metres))) continue;
    for (const kind of kinds)
      if (await comesInSight(page, kind, 9000)) await shoot(page, size, `${kind}-${name}`);
  }
  await page.evaluate(() => (window.__pilot.on = false));
};

const passTheRecord = async (page, size) => {
  await page.evaluate(() => {
    window.__pilot.on = true;
    localStorage.setItem('bmo-flugt-rekord', '14');
  });
  await startRun(page);
  const end = Date.now() + 15000;
  while (Date.now() < end) {
    const near = await page.evaluate(() => {
      const game = window.__t.state.game.game;
      const best = +localStorage.getItem('bmo-flugt-rekord') || 0;
      return !game.over && best - game.x < 7 && best - game.x > 2;
    });
    if (near) {
      await shoot(page, size, 'flags');
      break;
    }
    await page.waitForTimeout(50);
  }
  await page.evaluate(() => (window.__pilot.on = false));
};

const arriveAndLeave = async (page, size) => {
  await startRun(page);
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
  check('leave resolves after about 1.2 s', took > 1100 && took < 1500, took);
};

// A run that is thrown away mid-air may not be saved, and the server says so.
const refusedSave = text => /status of 400|^400 /.test(text);

const picture = async (browser, size) => {
  begin(size.name);
  const visit = await openGame(browser, BASE, size.device);
  const { page, troubles, violations, close } = visit;
  await page.evaluate(() => localStorage.setItem('bmo-flugt-rekord', '9'));
  await recordRuns(page);
  await startRun(page);
  await page.waitForTimeout(500);
  await shoot(page, size, 'start');
  await checkLayout(page);
  await longRun(page);
  await checkLongRun(visit, size);
  const before = troubles.length;
  await deepZones(page, size);
  await page.waitForTimeout(1500);
  troubles.push(...troubles.splice(before).filter(text => !refusedSave(text)));
  await passTheRecord(page, size);
  await arriveAndLeave(page, size);
  check('0 page errors', !troubles.length, troubles);
  const refused = await violations();
  check('0 policy violations at the end', !refused.length, refused);
  await close();
};

const reducedMotion = async (browser, size) => {
  begin(`${size.name} still`);
  const { page, troubles, close } = await openGame(browser, BASE, size.device, { calm: true });
  await page.evaluate(() => (window.__t.shake = 0));
  await startRun(page);
  const arrive = await page.evaluate(async () => {
    const at = performance.now();
    await window.__t.view.arrive();
    return performance.now() - at;
  });
  await crashed(page);
  await page.waitForTimeout(400);
  const after = await page.evaluate(async () => {
    const at = performance.now();
    await window.__t.view.leave();
    return { leave: performance.now() - at, shake: window.__t.shake };
  });
  check('no shake', after.shake === 0, after.shake);
  check('arrive and leave end at once', arrive < 30 && after.leave < 30, { arrive, ...after });
  check('0 page errors', !troubles.length, troubles);
  await close();
};

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  for (const size of SIZES.filter(one => one.engine === engine)) await picture(browser, size);
  if (engine === chromium) await reducedMotion(browser, SIZES[0]);
  await browser.close();
}
finish();

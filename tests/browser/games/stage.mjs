import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'nat4/spilscene');
const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud'];
const SIZES = (process.env.SIZES || '1280x720,1517x784,1920x1080')
  .split(',')
  .map(size => size.split('x').map(Number));
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const IGNORE =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition opt-in disabled|Transition was skipped|status of 404/;
const SHOTS_ONLY = process.env.SHOTS === '1';
const ONLY = (process.env.GAMES || GAMES.join(',')).split(',');

let failures = 0,
  passes = 0;
const check = (label, ok, info = '') => {
  if (ok) passes++;
  else failures++;
  if (!ok || process.env.VERBOSE)
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${info ? ` (${info})` : ''}`);
};
const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;
const inside = (inner, outer, slack = 1) =>
  inner.left >= outer.left - slack &&
  inner.top >= outer.top - slack &&
  inner.right <= outer.right + slack &&
  inner.bottom <= outer.bottom + slack;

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

async function open(browser, options, dark) {
  const context = await browser.newContext(options);
  await context.addInitScript(dark => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-holger-hej', '1');
    localStorage.setItem('bmo-lulu', '1');
    localStorage.setItem('bmo-vogter', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    sessionStorage.setItem('bmo-nyhed-vist', '1');
    sessionStorage.setItem('by-klar', '1');
    localStorage.setItem('bmo-mode', dark ? 'dark' : 'light');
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
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !IGNORE.test(e.message) && errors.push(e.message.slice(0, 200)));
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await page.addLocatorHandler(page.locator('.samtykke-kort'), () =>
    page.click('.samtykke-valg[data-valg="nej"]'),
  );
  await page.addLocatorHandler(page.locator('#nyhed'), () => page.click('#nyhed .shut'));
  await page.waitForTimeout(1200);
  return { context, page, errors };
}

const scene = page =>
  page.evaluate(() =>
    Promise.all([import('/assets/js/core/state.js'), import('/assets/js/games/stage.js')]).then(
      ([{ state }, { stage }]) => {
        const rect = selector => {
          const el = document.querySelector(selector);
          if (!el || !el.getClientRects().length) return null;
          const r = el.getBoundingClientRect();
          return {
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
          };
        };
        const g = state.game && state.game.game;
        return {
          mode: state.mode,
          id: state.gameId,
          ready: !!g,
          framed: stage.framed,
          stage: { ...stage },
          scene: document.documentElement.classList.contains('spilscene'),
          win: { w: innerWidth, h: innerHeight },
          screen: rect('.kasino-skaerm'),
          frame: rect('.kasino-ramme'),
          pause: rect('.x'),
          sound: rect('.snd'),
          score: rect('.score'),
          lives: rect('.lives'),
          stat: rect('.stat'),
          hint: rect('.hint'),
          pauseCard: rect('.pause .card'),
          overCard: rect('.over .card'),
          cards: [...document.querySelectorAll('.vk')].map(el => {
            const r = el.getBoundingClientRect();
            return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
          }),
          sim: g && {
            w: g.w,
            h: g.h,
            plate: g.plate && { x: g.plate.x, y: g.plate.y },
            pad: g.pad && { x: g.pad.x },
            fw: g.fw,
            fh: g.fh,
            cols: g.cols,
            rows: g.rows,
            dir: g.dir,
            cards: g.cards && g.cards.map(c => c.up),
            layers: g.layers && g.layers.length,
            act: !!g.act,
          },
        };
      },
    ),
  );

const outsideInk = page =>
  page.evaluate(() =>
    import('/assets/js/games/stage.js').then(({ stage }) => {
      const canvas = document.querySelector('.rain'),
        ratio = canvas.width / innerWidth,
        data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      const x0 = Math.floor((stage.x - 1) * ratio),
        y0 = Math.floor((stage.y - 1) * ratio),
        x1 = Math.ceil((stage.x + stage.width * stage.scale + 1) * ratio),
        y1 = Math.ceil((stage.y + stage.height * stage.scale + 1) * ratio);
      let count = 0;
      for (let y = 0; y < canvas.height; y += 3)
        for (let x = 0; x < canvas.width; x += 3) {
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1) continue;
          if (data[(y * canvas.width + x) * 4 + 3] > 8) count++;
        }
      return count;
    }),
  );

const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));
async function openGame(page, id) {
  if (!(await page.evaluate(() => document.querySelector('#spil').open))) {
    await page.evaluate(() => document.querySelector('.h-kasino').click());
    await page.waitForFunction(() => document.querySelector('#spil').open, null, {
      timeout: 15000,
    });
    await filmOver(page);
    await page.waitForTimeout(700);
  }
  await page.click(`#spil .gm[data-spil="${id}"]`);
  await page.waitForFunction(
    id =>
      import('/assets/js/core/state.js').then(
        ({ state }) => state.gameId === id && !!(state.game && state.game.game),
      ),
    id,
    { timeout: 15000 },
  );
  await page.waitForTimeout(900);
}

async function leave(page) {
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pause:not([hidden])');
  await page.click('.quit');
  await page.waitForFunction(() => document.querySelector('#spil').open, null, { timeout: 8000 });
  await page.waitForTimeout(500);
}

const channel = v => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const parseColor = text => {
  if (text.startsWith('#')) {
    const n = parseInt(text.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const parts = text.match(/[\d.]+/g).map(Number);
  return [parts[0], parts[1], parts[2], parts[3] === undefined ? 1 : parts[3]];
};
const over = (top, bottom) => {
  const [r, g, b, a] = parseColor(top),
    [r2, g2, b2] = parseColor(bottom);
  return `rgb(${r * a + r2 * (1 - a)},${g * a + g2 * (1 - a)},${b * a + b2 * (1 - a)})`;
};
const luminance = text => {
  const [r, g, b] = parseColor(text);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

async function boardChecks(page, id, label, dark) {
  const colors = await page.evaluate(() =>
    import('/assets/js/games/colors.js').then(m => ({
      board: m.boardColors(),
      scene: m.sceneColors(),
    })),
  );
  const board = colors.board.board;
  check(
    `${label}: ${dark ? 'night' : 'day'} board`,
    dark ? luminance(board) < 0.06 : luminance(board) > 0.8,
    board,
  );
  const items =
    id === 'slange'
      ? { snake: '#D9A066', cheese: '#FFD54A', gold: '#FFB43F', line: colors.board.line }
      : {
          bricks: '#FFD54A',
          strong: '#FFB43F',
          hard: colors.board.hard,
          ball: '#D9A066',
          prompt: colors.board.prompt,
          plate: '#FFF9EE',
        };
  if (dark)
    for (const [name, color] of Object.entries(items))
      check(
        `${label}: ${name} stands out on the night board`,
        contrast(color, board) >= 3,
        `${color} on ${board}: ${contrast(color, board).toFixed(2)}`,
      );
  else check(`${label}: ink outlines stand out on the day board`, contrast('#2B1D14', board) >= 7);
  if (id === 'slange') {
    const behind = colors.board.rockGlow ? over(colors.board.rockGlow, board) : board;
    check(
      `${label}: burnt buns stand out`,
      contrast('#3B2A20', behind) >= 3,
      contrast('#3B2A20', behind).toFixed(2),
    );
  }
  const pixel = await page.evaluate(
    ([id]) =>
      Promise.all([import('/assets/js/games/stage.js'), import('/assets/js/core/state.js')]).then(
        ([{ stage }, { state }]) => {
          const g = state.game.game,
            canvas = document.querySelector('.rain'),
            ratio = canvas.width / innerWidth,
            x = stage.x + 100 * stage.scale,
            y = stage.y + stage.height * stage.scale * (id === 'slange' ? 0.9 : 0.7),
            d = canvas
              .getContext('2d')
              .getImageData(Math.round(x * ratio), Math.round(y * ratio), 1, 1).data;
          return `rgb(${d[0]},${d[1]},${d[2]})`;
        },
      ),
    [id],
  );
  check(
    `${label}: the drawn board matches the ${dark ? 'night' : 'day'} colour`,
    contrast(pixel, board) < 1.35,
    `${pixel} vs ${board}`,
  );
}

async function frameTimes(page, label) {
  const result = await page.evaluate(
    () =>
      new Promise(resolve => {
        const times = [];
        let last = 0;
        const tick = t => {
          if (last) times.push(t - last);
          last = t;
          if (times.length < 90) requestAnimationFrame(tick);
          else {
            times.sort((a, b) => a - b);
            import('/assets/js/games/scenery.js').then(m => {
              const start = performance.now();
              for (let i = 0; i < 60; i++) m.drawScenery('bakery');
              resolve({
                median: times[45],
                p90: times[81],
                blit: (performance.now() - start) / 60,
              });
            });
          }
        };
        requestAnimationFrame(tick);
      }),
  );
  check(
    `${label}: frame time with the scene on`,
    result.median < 20 && result.p90 < 34,
    `median ${result.median.toFixed(1)} ms, p90 ${result.p90.toFixed(1)} ms`,
  );
  check(`${label}: the scene is one cheap blit`, result.blit < 2, `${result.blit.toFixed(2)} ms`);
}

async function livesChecks(page, label) {
  const lives = await page.evaluate(() => {
    const band = getComputedStyle(document.querySelector('.kasino-ramme')).backgroundColor;
    return [...document.querySelectorAll('.lives i')].map(el => {
      const style = getComputedStyle(el);
      return {
        band,
        border: style.borderTopColor,
        plate: style.backgroundColor,
        lost: el.classList.contains('lost'),
        opacity: +style.opacity,
        line: style.borderTopStyle,
      };
    });
  });
  const live = lives.filter(l => !l.lost);
  check(`${label}: three lives at the start`, live.length === 3);
  check(
    `${label}: each life has an ink ring on the band`,
    live.every(l => contrast(l.border, l.band) >= 3 && l.line === 'solid'),
    live[0] && `${live[0].border} on ${live[0].band}`,
  );
  check(
    `${label}: each life sits on a cream plate`,
    live.every(l => contrast(l.plate, '#FFF9EE') < 1.05),
  );
}

async function lostLifeCheck(page, label) {
  await page.evaluate(() => import('/assets/js/games/session.js').then(m => m.setLives(2)));
  await page.waitForTimeout(450);
  const lost = await page.evaluate(() => {
    const el = document.querySelector('.lives i.lost'),
      style = el && getComputedStyle(el);
    return (
      style && { opacity: +style.opacity, line: style.borderTopStyle, plate: style.backgroundColor }
    );
  });
  check(
    `${label}: a lost life looks clearly different`,
    !!lost && lost.opacity <= 0.6 && lost.line === 'dashed' && lost.plate === 'rgba(0, 0, 0, 0)',
    JSON.stringify(lost),
  );
  await page.evaluate(() => import('/assets/js/games/session.js').then(m => m.setLives(3)));
}

async function shot(page, name) {
  const before = await page.evaluate(() => window.__csp.length);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  await page.evaluate(before => {
    window.__csp = window.__csp.filter(
      (entry, i) => i < before || !entry.startsWith('style-src-elem inline'),
    );
  }, before);
}

async function probeInput(page, id, label, s) {
  const toScreen = (x, y) => [s.stage.x + x * s.stage.scale, s.stage.y + y * s.stage.scale];
  if (id === 'fang') {
    const target = 300;
    const [x, y] = toScreen(target, s.sim.plate.y);
    await page.mouse.move(x, y);
    await page.waitForTimeout(400);
    const after = await scene(page);
    check(
      `${label}: the mouse puts the plate under the pointer`,
      near(after.sim.plate.x, target, 4),
      `${after.sim.plate.x}`,
    );
  } else if (id === 'brud') {
    const target = s.sim.fw * 0.3,
      fitScale = Math.min(944 / s.sim.fw, 698 / s.sim.fh),
      fieldX = (960 - s.sim.fw * fitScale) / 2;
    const [x, y] = toScreen(fieldX + target * fitScale, 600);
    await page.mouse.move(x, y);
    await page.waitForTimeout(500);
    const after = await scene(page);
    check(
      `${label}: the mouse puts the paddle under the pointer`,
      near(after.sim.pad.x, target, 6),
      `${after.sim.pad.x} vs ${target}`,
    );
  } else if (id === 'slange') {
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(300);
    const after = await scene(page);
    check(
      `${label}: the arrow key turns the snake`,
      after.sim.dir[1] === -1,
      JSON.stringify(after.sim.dir),
    );
  } else if (id === 'ost') {
    const before = s.sim.layers;
    await page.waitForTimeout(400);
    await page.keyboard.press(' ');
    await page.waitForTimeout(600);
    const after = await scene(page);
    check(
      `${label}: space drops the slice`,
      after.sim.layers > before,
      `${before} to ${after.sim.layers}`,
    );
  } else if (id === 'vende') {
    const card = s.cards[5],
      x = (card.left + card.right) / 2,
      y = (card.top + card.bottom) / 2;
    await page.mouse.click(x, y);
    await page.waitForTimeout(300);
    const after = await scene(page);
    check(
      `${label}: a click turns the card under the pointer`,
      after.sim.cards[5] === true,
      JSON.stringify(after.sim.cards),
    );
  }
}

async function desktop(browser, engineName) {
  const reference = {};
  for (const [width, height] of SIZES) {
    for (const dark of [false, true]) {
      if (dark && !SHOTS_ONLY && width !== 1517) continue;
      const { context, page, errors } = await open(browser, { viewport: { width, height } }, dark);
      const tag = `${engineName} ${width}x${height}${dark ? ' dark' : ''}`;
      const spots = {};
      for (const id of ONLY) {
        await openGame(page, id);
        const s = await scene(page);
        const label = `${tag} ${id}`;
        if (s.hint) await shot(page, `${width}x${height}-${dark ? 'nat' : 'dag'}-${id}-hint`);
        await page.waitForTimeout(SHOTS_ONLY ? 3200 : 600);
        const playing = await scene(page);
        await shot(page, `${width}x${height}-${dark ? 'nat' : 'dag'}-${id}`);
        if (!SHOTS_ONLY) {
          if (id === 'slange' || id === 'brud') await boardChecks(page, id, label, dark);
          if (id === 'fang') {
            await livesChecks(page, label);
            await lostLifeCheck(page, label);
          }
          if (id === 'fang' || id === 'ost') await frameTimes(page, label);
          check(`${label}: framed`, s.framed && s.scene);
          check(
            `${label}: logical stage 960 by 720`,
            s.stage.width === 960 && s.stage.height === 720,
          );
          const screen = s.screen;
          check(
            `${label}: screen is 4:3`,
            near(screen.width * 3, screen.height * 4, 4),
            `${screen.width}x${screen.height}`,
          );
          check(
            `${label}: screen matches the drawing stage`,
            near(screen.left, s.stage.x) &&
              near(screen.top, s.stage.y) &&
              near(screen.width, 960 * s.stage.scale),
          );
          check(
            `${label}: frame centred`,
            near(s.frame.left, width - s.frame.right, 2),
            `${s.frame.left} ${width - s.frame.right}`,
          );
          check(
            `${label}: frame within the window`,
            s.frame.left >= 24 &&
              s.frame.right <= width - 24 &&
              s.frame.top >= 8 &&
              s.frame.bottom <= height - 8,
          );
          check(`${label}: frame at most 1120 wide`, s.frame.width <= 1121, `${s.frame.width}`);
          for (const part of id === 'vende'
            ? ['pause', 'sound', 'score', 'stat']
            : ['pause', 'sound', 'score', 'hint'])
            check(
              `${label}: ${part} inside the frame`,
              s[part] && inside(s[part], s.frame),
              JSON.stringify(s[part]),
            );
          if (id !== 'vende')
            check(`${label}: hint inside the screen`, s.hint && inside(s.hint, screen));
          if (id === 'ost')
            check(`${label}: no height marker under the hint`, s.sim.layers + 5 < 10);
          if (id === 'fang' || id === 'brud')
            check(`${label}: lives inside the frame`, inside(s.lives, s.frame));
          for (const part of ['pause', 'sound', 'score', 'hint', 'lives']) {
            if (!s[part]) continue;
            const spot = part === 'lives' ? s[part].right : (s[part].left + s[part].right) / 2;
            const key = `${part}`;
            if (spots[key] === undefined) spots[key] = [spot, s[part].top, id];
            else
              check(
                `${label}: ${part} in the same spot as in ${spots[key][2]}`,
                near(spots[key][0], spot, 1.5) && near(spots[key][1], s[part].top, 1.5),
                `${spot},${s[part].top} vs ${spots[key][0]},${spots[key][1]}`,
              );
          }
          const sizeKey = `${width}x${height}`;
          if (!reference[sizeKey]) reference[sizeKey] = screen;
          else
            check(
              `${label}: same screen as the other games`,
              ['left', 'top', 'width', 'height'].every(k =>
                near(reference[sizeKey][k], screen[k], 0.5),
              ),
            );
          check(`${label}: nothing drawn outside the screen`, (await outsideInk(page)) === 0);
          if (id === 'vende')
            check(
              `${label}: every card inside the screen`,
              playing.cards.length >= 12 && playing.cards.every(c => inside(c, screen, 1)),
            );
          if (id === 'vende' && playing.cards.length === 12) {
            const left = Math.min(...playing.cards.map(c => c.left)),
              right = Math.max(...playing.cards.map(c => c.right)),
              top = Math.min(...playing.cards.map(c => c.top)),
              bottom = Math.max(...playing.cards.map(c => c.bottom));
            check(
              `${label}: the 4 by 3 cards fill the screen`,
              right - left > screen.width * 0.85 || bottom - top > screen.height * 0.85,
              `${Math.round(right - left)}x${Math.round(bottom - top)}`,
            );
          }
          await probeInput(page, id, label, playing);
          await page.keyboard.press('p');
          await page.waitForSelector('.pause:not([hidden])');
          await page.waitForTimeout(800);
          const paused = await scene(page);
          check(
            `${label}: pause card centred on the screen`,
            near(
              (paused.pauseCard.left + paused.pauseCard.right) / 2,
              (screen.left + screen.right) / 2,
              2,
            ) &&
              near(
                (paused.pauseCard.top + paused.pauseCard.bottom) / 2,
                (screen.top + screen.bottom) / 2,
                2,
              ),
          );
          if (width === 1517)
            await shot(page, `${width}x${height}-${dark ? 'nat' : 'dag'}-${id}-pause`);
          await page.click('.go-on');
          await page.waitForTimeout(300);
          if (width === 1280) {
            await page.setViewportSize({ width: 1440, height: 900 });
            await page.waitForTimeout(500);
            const resized = await scene(page);
            check(
              `${label}: resize keeps the game running`,
              resized.mode === 'play' && resized.ready,
            );
            check(
              `${label}: resize refits the screen at 4:3`,
              near(resized.screen.width * 3, resized.screen.height * 4, 4) &&
                near(resized.screen.left, resized.stage.x) &&
                resized.screen.width > screen.width,
            );
            check(
              `${label}: resize keeps the logical stage`,
              resized.stage.width === 960 &&
                resized.stage.height === 720 &&
                (id !== 'fang' || (resized.sim.w === 960 && resized.sim.h === 720)),
            );
            check(`${label}: nothing drawn outside after resize`, (await outsideInk(page)) === 0);
            if (id === 'vende')
              check(
                `${label}: cards inside after resize`,
                resized.cards.every(c => inside(c, resized.screen, 1)),
              );
            await probeInput(page, id, `${label} after resize`, resized);
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(400);
          }
        }
        await leave(page);
        const after = await scene(page);
        check(
          `${label}: leaving takes the stage away`,
          !after.scene && !after.framed && after.mode === 'idle',
        );
      }
      const violations = await page.evaluate(() => window.__csp);
      check(`${tag}: no policy violations`, violations.length === 0, violations.join(' | '));
      check(`${tag}: no page errors`, errors.length === 0, errors.join(' | '));
      await context.close();
    }
  }
}

async function phones(browser) {
  for (const [name, device] of [
    ['iphone13', devices['iPhone 13']],
    ['iphonese', devices['iPhone SE']],
  ])
    for (const dark of [false, true]) {
      const { context, page, errors } = await open(browser, device, dark);
      const tag = `${name}${dark ? ' dark' : ''}`;
      for (const id of ONLY) {
        await openGame(page, id);
        const early = await scene(page);
        if (id === 'ost' && early.hint)
          check(`${tag} ${id}: no height marker under the hint`, early.sim.layers + 5 < 10);
        await page.waitForTimeout(SHOTS_ONLY ? 3200 : 600);
        const s = await scene(page);
        await shot(page, `${name}-${dark ? 'nat' : 'dag'}-${id}`);
        if (id === 'slange' || id === 'brud') await boardChecks(page, id, `${tag} ${id}`, dark);
        if (id === 'fang' || id === 'ost') await frameTimes(page, `${tag} ${id}`);
        check(`${tag} ${id}: full screen, no frame`, !s.framed && !s.scene && !s.screen);
        check(
          `${tag} ${id}: pause and sound fully on screen`,
          s.pause.top >= 0 && s.sound.top >= 0 && s.pause.left >= 0,
          `${s.pause.top} ${s.sound.top}`,
        );
        check(
          `${tag} ${id}: stage is the window`,
          s.stage.x === 0 &&
            s.stage.y === 0 &&
            s.stage.scale === 1 &&
            s.stage.width === s.win.w &&
            s.stage.height === s.win.h,
        );
        if (id === 'fang')
          check(`${tag} ${id}: Fang plays on the window size`, s.sim.w === Math.max(300, s.win.w));
        await page.evaluate(() => document.querySelector('.x').click());
        await page.waitForSelector('.pause:not([hidden])');
        await page.click('.quit');
        await page.waitForFunction(() => document.querySelector('#spil').open, null, {
          timeout: 8000,
        });
        await page.waitForTimeout(500);
      }
      const violations = await page.evaluate(() => window.__csp);
      check(`${tag}: no policy violations`, violations.length === 0, violations.join(' | '));
      check(`${tag}: no page errors`, errors.length === 0, errors.join(' | '));
      await context.close();
    }
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const engines = (process.env.ENGINES || 'chromium,webkit').split(',');
  if (engines.includes('chromium')) {
    const browser = await chromium.launch();
    await desktop(browser, 'chromium');
    await browser.close();
  }
  if (engines.includes('webkit')) {
    const browser = await webkit.launch();
    if (!process.env.SKIP_DESKTOP_WEBKIT) await desktop(browser, 'webkit');
    await phones(browser);
    await browser.close();
  }
  console.log(`${passes} ok, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})();

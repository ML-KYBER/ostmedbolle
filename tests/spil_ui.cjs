const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium, webkit } = require('playwright');

const root = path.join(__dirname, '..');
const port = 8400 + Math.floor(Math.random() * 300);
const base = `http://127.0.0.1:${port}/`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) failures++;
};

const sim = page =>
  page.evaluate(() =>
    import('/assets/js/state.js').then(({ state }) => {
      const run = state.game;
      if (!run || !run.game) return { mode: state.mode, ready: false };
      if (run.id !== state.gameId) return { mode: state.mode, ready: false };
      const g = run.game;
      return {
        mode: state.mode,
        id: run.id,
        ready: true,
        score: g.score,
        buns: g.buns && g.buns.map(b => ({ x: b.x, y: b.y, kind: b.kind, st: b.st })),
        plateY: g.plate && g.plate.y,
        body: g.body,
        dir: g.dir,
        food: g.food,
        cols: g.cols,
        rows: g.rows,
        act: g.act && g.act.x,
        top: g.layers && g.layers[g.layers.length - 1].x,
        lock: g.lock,
        cards: g.cards && g.cards.map(c => ({ m: c.m, ok: c.ok, up: c.up })),
        wait: g.wait,
        bad: g.bad,
        balls: g.balls && g.balls.map(b => ({ x: b.x, y: b.y, stuck: b.stuck })),
        fw: g.fw,
      };
    }),
  );

const touch = (page, type, x, y) =>
  page.evaluate(
    ([type, x, y]) =>
      (document.elementFromPoint(x, y) || document.body).dispatchEvent(
        new PointerEvent(type, {
          pointerType: 'touch',
          pointerId: 7,
          clientX: x,
          clientY: y,
          bubbles: true,
        }),
      ),
    [type, x, y],
  );

const policies = {
  async fang(page, s, step, touchMode) {
    const target = s.buns.filter(b => b.st === 0 && b.kind !== 1).sort((a, b) => b.y - a.y)[0];
    if (touchMode) {
      if (step === 0) await touch(page, 'pointerdown', 200, 700);
      if (target && s.score < 6) await touch(page, 'pointermove', target.x, 700);
      return;
    }
    if (target && s.score < 6) await page.mouse.move(target.x, s.plateY);
    const burnt = s.buns.find(b => b.st === 0 && b.kind === 1 && b.y > 80);
    if (burnt && step % 9 === 0) await page.mouse.click(burnt.x, burnt.y);
    if (step % 25 === 0) await page.keyboard.down('ArrowLeft');
    if (step % 25 === 3) await page.keyboard.up('ArrowLeft');
  },
  async slange(page, s) {
    const head = s.body[0],
      keys = { '0,-1': 'ArrowUp', '0,1': 'ArrowDown', '-1,0': 'ArrowLeft', '1,0': 'ArrowRight' };
    const blocked = (x, y) =>
      x < 0 || y < 0 || x >= s.cols || y >= s.rows || s.body.some(p => p.x === x && p.y === y);
    const options = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ]
      .filter(([dx, dy]) => s.score >= 3 || !blocked(head.x + dx, head.y + dy))
      .map(([dx, dy]) => ({
        key: keys[`${dx},${dy}`],
        d:
          s.score >= 3
            ? -Math.abs(head.x + dx * 50)
            : s.food
              ? Math.abs(head.x + dx - s.food.x) + Math.abs(head.y + dy - s.food.y)
              : 0,
      }))
      .sort((a, b) => a.d - b.d);
    if (options.length) await page.keyboard.press(options[0].key);
  },
  async ost(page, s) {
    if (s.act === null || s.lock > 0) return;
    if (s.score < 5 ? Math.abs(s.act - s.top) < 10 : Math.abs(s.act) > 110)
      await page.keyboard.press(' ');
  },
  async vende(page, s, step) {
    if (s.wait || s.bad) return;
    const open = s.cards.findIndex(c => c.up && !c.ok);
    if (step === 3 && open < 0) {
      const first = s.cards.findIndex(c => !c.ok);
      const wrong = s.cards.findIndex((c, i) => !c.ok && i !== first && c.m !== s.cards[first].m);
      await page.click(`.vk >> nth=${first}`);
      await page.click(`.vk >> nth=${wrong}`);
      return;
    }
    if (open >= 0) {
      const pair = s.cards.findIndex((c, i) => i !== open && c.m === s.cards[open].m);
      await page.click(`.vk >> nth=${pair}`);
    } else {
      const next = s.cards.findIndex(c => !c.ok);
      if (next >= 0) await page.click(`.vk >> nth=${next}`);
    }
  },
  async brud(page, s, step, touchMode) {
    const field = await page.evaluate(() => {
      const hud = document.querySelector('.hud').getBoundingClientRect().bottom;
      return { w: innerWidth, h: innerHeight, top: hud };
    });
    const top = field.top + 8,
      areaHeight = field.h - top - 14,
      sc = Math.min((field.w - 16) / s.fw, areaHeight / (s.fw === 600 ? 420 : 600)),
      fx = (field.w - s.fw * sc) / 2;
    if (s.balls.some(b => b.stuck)) {
      if (touchMode) {
        await touch(page, 'pointerdown', 150, 600);
        await touch(page, 'pointerup', 150, 600);
      } else await page.mouse.click(fx + 40 * sc, field.h * 0.6);
      return;
    }
    const ball = s.balls.sort((a, b) => b.y - a.y)[0];
    if (!ball || s.score >= 60) {
      if (!touchMode) await page.mouse.move(fx + (ball ? s.fw - ball.x : 0) * sc, field.h * 0.6);
      return;
    }
    if (touchMode) {
      if (step % 50 === 0) await touch(page, 'pointerdown', 200, 600);
      await touch(page, 'pointermove', 200 + (ball.x - s.fw / 2) * sc * 0.2, 600);
    } else await page.mouse.move(fx + ball.x * sc, field.h * 0.6);
  },
};

async function playGame(page, id, touchMode, name) {
  if (!(await page.$('#spil[open]'))) {
    await page.click('main .play');
    await page.waitForSelector('#spil[open]');
    await wait(900);
  }
  await wait(900);
  await page.click(`.gm[data-spil="${id}"]`);
  await page.waitForFunction(id => document.documentElement.classList.contains('playing'), id);
  await wait(1500);
  check(
    (await page.evaluate(() => import('/assets/js/state.js').then(m => m.state.gameId))) === id,
    `${id} started`,
  );
  const started = Date.now();
  let step = 0;
  for (;;) {
    const s = await sim(page);
    if (process.env.DEBUG && `${s.mode}${s.id}${s.score}` !== playGame.last) {
      playGame.last = `${s.mode}${s.id}${s.score}`;
      console.log(
        'state',
        ((Date.now() - started) / 1000).toFixed(1),
        s.mode,
        s.id,
        s.score,
        s.balls && JSON.stringify(s.balls),
      );
    }
    if (s.mode === 'over' && s.id === id) break;
    if (Date.now() - started > 180000) {
      const dump = await page.evaluate(() =>
        import('/assets/js/state.js').then(({ state }) => {
          const g = state.game && state.game.game;
          return JSON.stringify({
            mode: state.mode,
            paused: state.paused,
            score: g && g.score,
            lives: g && g.lives,
            lv: g && g.lv,
            balls: g && g.balls,
            wait: g && g.wait,
            dead: g && g.dead,
            over: g && g.over,
            act: g && g.act,
            lock: g && g.lock,
            layers: g && g.layers && g.layers.length,
          });
        }),
      );
      check(false, `${id} did not end within 3 minutes: ${dump}`);
      return;
    }
    if (s.ready && s.id === id) await policies[id](page, s, step++, touchMode);
    await wait(id === 'ost' ? 5 : 40);
  }
  await page.keyboard.up('ArrowLeft');
  await page.waitForSelector('.over:not([hidden])', { timeout: 5000 });
  const shown = parseInt(await page.textContent('.res'), 10);
  if (shown < 1) {
    check(false, `${id} ended with 0 points, nothing to save`);
    await page.click('.back');
    return;
  }
  await page.fill('.nm', name);
  await page.click('.save button');
  await page.waitForSelector('.saved:not([hidden])', { timeout: 30000 });
  const saved = await page.textContent('.saved');
  const mine = await page.$$eval('.board ol li.me .ss', items => items.map(i => +i.textContent));
  check(
    saved.startsWith('Gemt') && mine.includes(shown),
    `${id}${touchMode ? ' touch' : ''}: shown ${shown}, server saved ${JSON.stringify(mine)} (${saved}) in ${Math.round((Date.now() - started) / 1000)} s`,
  );
  await page.click('.back');
}

(async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'bmo-ui-'));
  const server = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', path.join(root, 'coming-soon')], {
    env: { ...process.env, BMO_DATA: data },
    stdio: 'ignore',
  });
  await wait(700);
  try {
    for (const [name, engine] of [
      ['chromium', chromium],
      ['webkit', webkit],
    ].filter(([name]) => !process.env.ENGINES || process.env.ENGINES.includes(name))) {
      const browser = await engine.launch();
      const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.goto(base, { referer: base + 'pitch/' });
      await page.waitForFunction(() => document.querySelector('.space').hidden, null, {
        timeout: 45000,
      });
      await page.addLocatorHandler(page.locator('.samtykke-kort'), () =>
        page.click('.samtykke-valg[data-valg="nej"]'),
      );
      await page.addLocatorHandler(page.locator('#nyhed'), () => page.click('#nyhed .shut'));
      await page.waitForSelector('main .play', { state: 'visible', timeout: 45000 });
      console.log(`${name}:`);
      for (const id of (process.env.GAMES || 'fang,slange,ost,vende,brud').split(','))
        await playGame(page, id, false, name === 'chromium' ? 'KRO' : 'SAF');
      if (name === 'webkit') {
        await playGame(page, 'fang', true, 'TOF');
        await playGame(page, 'brud', true, 'TOB');
      }
      check(!errors.length, `${name} page errors: ${errors.join(' | ') || 'none'}`);
      await browser.close();
    }
  } finally {
    server.kill();
  }
  console.log(failures ? `${failures} failures` : 'every game saved its replayed score');
  process.exit(failures ? 1 : 0);
})();

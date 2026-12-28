import { setTimeout as wait } from 'node:timers/promises';
import { chromium, webkit } from '../../support/browsers.mjs';
import { filmOver } from '../../support/town/house-film.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();
const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud'];
const { check, finish } = createSuite();

const sim = page =>
  page.evaluate(() =>
    Promise.all([import('/assets/js/front/state.js'), import('/assets/js/games/stage.js')]).then(
      ([{ state }, { stage }]) => {
        const run = state.run;
        if (!run || !run.game) return { mode: state.mode, ready: false };
        if (run.id !== state.gameId) return { mode: state.mode, ready: false };
        const g = run.game;
        return {
          mode: state.mode,
          id: run.id,
          ready: true,
          score: g.score,
          buns: g.buns && g.buns.map(b => ({ x: b.x, y: b.y, kind: b.kind, st: b.st })),
          plateX: g.plate && g.plate.x,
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
          fh: g.fh,
          stage: { x: stage.x, y: stage.y, scale: stage.scale, w: stage.width, h: stage.height },
        };
      },
    ),
  );

const screenX = (s, x) => s.stage.x + x * s.stage.scale;
const screenY = (s, y) => s.stage.y + y * s.stage.scale;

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

let finger = 0;

const policies = {
  async fang(page, s, step, touchMode) {
    const target = s.buns.filter(b => b.st === 0 && b.kind !== 1).sort((a, b) => b.y - a.y)[0];
    if (touchMode) {
      if (step === 0) {
        finger = s.plateX;
        await touch(page, 'pointerdown', screenX(s, finger), screenY(s, s.plateY));
      }
      if (target && s.score < 6) {
        finger += target.x - s.plateX;
        await touch(page, 'pointermove', screenX(s, finger), screenY(s, s.plateY));
      }
      return;
    }
    if (target && s.score < 6) await page.mouse.move(screenX(s, target.x), screenY(s, s.plateY));
    const burnt = s.buns.find(b => b.st === 0 && b.kind === 1 && b.y > 80);
    if (burnt && step % 9 === 0) await page.mouse.click(screenX(s, burnt.x), screenY(s, burnt.y));
    if (step % 25 === 0) await page.keyboard.down('ArrowLeft');
    if (step % 25 === 3) await page.keyboard.up('ArrowLeft');
  },
  async slange(page, s) {
    const head = s.body[0];
    const keys = {
      '0,-1': 'ArrowUp',
      '0,1': 'ArrowDown',
      '-1,0': 'ArrowLeft',
      '1,0': 'ArrowRight',
    };
    const blocked = (x, y) =>
      x < 0 || y < 0 || x >= s.cols || y >= s.rows || s.body.some(p => p.x === x && p.y === y);
    // After three cheeses it steers into the wall, so that the round ends.
    const worth = (x, y) => {
      if (s.score >= 3) return -Math.abs(head.x + (x - head.x) * 50);
      return s.food ? Math.abs(x - s.food.x) + Math.abs(y - s.food.y) : 0;
    };
    const options = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ]
      .filter(([dx, dy]) => s.score >= 3 || !blocked(head.x + dx, head.y + dy))
      .map(([dx, dy]) => ({ key: keys[`${dx},${dy}`], d: worth(head.x + dx, head.y + dy) }))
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
    const field = await page.evaluate(() =>
      import('/assets/js/games/stage.js').then(({ stage }) => ({
        w: stage.width,
        h: stage.height,
        top: stage.framed ? 0 : document.querySelector('.hud').getBoundingClientRect().bottom,
      })),
    );
    const top = field.top + 8;
    const areaHeight = field.h - top - 14;
    const sc = Math.min((field.w - 16) / s.fw, areaHeight / s.fh);
    const fx = (field.w - s.fw * sc) / 2;
    const x = fieldX => screenX(s, fx + fieldX * sc);
    const y = screenY(s, field.h * 0.6);
    if (s.balls.some(b => b.stuck)) {
      if (touchMode) {
        await touch(page, 'pointerdown', x(40), y);
        await touch(page, 'pointerup', x(40), y);
      } else await page.mouse.click(x(40), y);
      return;
    }
    const ball = s.balls.sort((a, b) => b.y - a.y)[0];
    if (!ball || s.score >= 60) {
      if (!touchMode) await page.mouse.move(x(ball ? s.fw - ball.x : 0), y);
      return;
    }
    if (touchMode) {
      if (step % 50 === 0) await touch(page, 'pointerdown', x(s.fw / 2), y);
      await touch(
        page,
        'pointermove',
        x(s.fw / 2) + (ball.x - s.fw / 2) * sc * 0.2 * s.stage.scale,
        y,
      );
    } else await page.mouse.move(x(ball.x), y);
  },
};

const casinoIsOpen = async (page, pause) => {
  await page.evaluate(() => document.querySelector('.h-kasino').click());
  await page.waitForSelector('#spil[open]');
  await filmOver(page);
  await wait(pause);
};

const startFromMenu = async (page, id) => {
  if (!(await page.$('#spil[open]'))) await casinoIsOpen(page, 900);
  await wait(900);
  await page.click(`.gm[data-spil="${id}"]`);
  await page.waitForFunction(() => document.documentElement.classList.contains('playing'));
  await wait(1500);
  const running = await page.evaluate(() =>
    import('/assets/js/front/state.js').then(m => m.state.gameId),
  );
  check(`${id} started`, running === id, running);
};

const stateOfTheGame = page =>
  page.evaluate(() =>
    import('/assets/js/front/state.js').then(({ state }) => {
      const g = state.run?.game;
      const { score, lives, lv, balls, over, act, lock } = g ?? {};
      return { mode: state.mode, paused: state.paused, score, lives, lv, balls, over, act, lock };
    }),
  );

/** Plays until the game is over, at the latest after three minutes. */
const playToTheEnd = async (page, id, touchMode, started) => {
  for (let step = 0; ;) {
    const s = await sim(page);
    if (s.mode === 'over' && s.id === id) return true;
    if (Date.now() - started > 180000) {
      check(`${id} did not end within 3 minutes`, false, await stateOfTheGame(page));
      return false;
    }
    if (s.ready && s.id === id) await policies[id](page, s, step++, touchMode);
    await wait(id === 'ost' ? 5 : 40);
  }
};

const saveTheScore = async (page, id, touchMode, name, started) => {
  await page.waitForSelector('.over:not([hidden])', { timeout: 5000 });
  const shown = parseInt(await page.textContent('.res'), 10);
  if (shown < 1) {
    check(`${id} ended with 0 points, nothing to save`, false);
    return;
  }
  await page.fill('.nm', name);
  await page.click('.save button');
  await page.waitForSelector('.saved:not([hidden])', { timeout: 30000 });
  const saved = await page.textContent('.saved');
  const mine = await page.$$eval('.board ol li.me .ss', items => items.map(i => +i.textContent));
  const seconds = Math.round((Date.now() - started) / 1000);
  check(
    `${id}${touchMode ? ' touch' : ''}: the server saves the score that is shown`,
    saved.startsWith('Gemt') && mine.includes(shown),
    { shown, mine, saved, seconds },
  );
};

async function playGame(page, id, touchMode, name) {
  await startFromMenu(page, id);
  const started = Date.now();
  if (!(await playToTheEnd(page, id, touchMode, started))) return;
  await page.keyboard.up('ArrowLeft');
  await saveTheScore(page, id, touchMode, name, started);
  await page.click('.back');
}

// Somebody who comes from the map, so that no welcome is in the way.
const newcomer = async (browser, viewport) => {
  const visit = await openVisitor(browser, BASE, {
    device: { viewport },
    session: { 'by-klar': '1' },
  });
  await visit.page.goto(`${BASE}/`, { referer: `${BASE}/kort/` });
  await visit.page.waitForSelector('html.by-klar .gade .uk', { timeout: 45000 });
  return visit;
};

async function resizedWhileStarting(browser) {
  const { page, close } = await newcomer(browser, { width: 700, height: 900 });
  await page.route('**/api/score.php', async route => {
    if ((route.request().postData() || '').includes('"start"')) await wait(1500);
    await route.continue();
  });
  await casinoIsOpen(page, 1200);
  await page.click('.gm[data-spil="fang"]');
  await page.waitForFunction(() => document.documentElement.classList.contains('playing'));
  await page.setViewportSize({ width: 620, height: 600 });
  await wait(2600);
  const field = await page.evaluate(() =>
    Promise.all([import('/assets/js/front/state.js'), import('/assets/js/games/stage.js')]).then(
      ([{ state }, { stage }]) => ({
        framed: stage.framed,
        stage: [Math.round(stage.width), Math.round(stage.height)],
        game: [state.run.game.w, state.run.game.h],
        plate: state.run.game.plate.y,
      }),
    ),
  );
  check(
    'fang follows a window that changes while the game is being fetched',
    !field.framed && field.stage.join() === field.game.join() && field.plate < field.stage[1],
    field,
  );
  await close();
}

for (const [name, engine] of [
  ['chromium', chromium],
  ['webkit', webkit],
]) {
  const browser = await engine.launch();
  const { page, troubles } = await newcomer(browser, { width: 1280, height: 860 });
  for (const id of GAMES) await playGame(page, id, false, name === 'chromium' ? 'KRO' : 'SAF');
  if (name === 'chromium') await resizedWhileStarting(browser);
  if (name === 'webkit') {
    await playGame(page, 'fang', true, 'TOF');
    await playGame(page, 'brud', true, 'TOB');
  }
  check(`${name} page errors`, !troubles.length, troubles);
  await browser.close();
}
finish();

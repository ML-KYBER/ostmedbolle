import fs from 'node:fs';
import path from 'node:path';
import { RESULTS } from './paths.mjs';
import { addPilot } from './flugt-pilot.mjs';
import { openStreet } from './flugt-street.mjs';

const countCanvases = () => {
  window.__canvases = 0;
  const create = Document.prototype.createElement;
  Document.prototype.createElement = function (tag, ...rest) {
    if (String(tag).toLowerCase() === 'canvas') window.__canvases++;
    return create.call(this, tag, ...rest);
  };
};

// Fetches the game's view and listens in on what it draws and what it is told.
const listenIn = async () => {
  const [{ loadGame }, { startGame }, { loadedGames, state }, bank] = await Promise.all([
    import('/assets/js/games/loader.js'),
    import('/assets/js/games/session.js'),
    import('/assets/js/front/state.js'),
    import('/assets/js/cheese/bank.js'),
  ]);
  await loadGame('flugt');
  const view = loadedGames.flugt;
  await view.ready;
  const t = (window.__t = {
    view,
    state,
    bank,
    startGame,
    events: [],
    draws: [],
    timing: false,
    far: -99,
    ahead: 99,
    shake: 0,
  });
  const { draw, effect } = view;
  view.draw = () => {
    const before = performance.now();
    draw();
    if (t.timing) t.draws.push(performance.now() - before);
    t.far = Math.max(t.far, view.stats.far);
    t.ahead = Math.min(t.ahead, view.stats.ahead);
    t.shake = Math.max(t.shake, view.stats.shake);
  };
  view.effect = (name, ...args) => {
    t.events.push([name, state.game?.game?.tick ?? -1, ...args]);
    effect(name, ...args);
  };
};

/** Opens the town with Bolleflugten fetched and the pilot on board, not yet started. */
export const openGame = async (browser, base, device, { calm, store } = {}) => {
  const visit = await openStreet(browser, base, device, {
    calm,
    store,
    session: { 'by-klar': '1' },
  });
  const { context, page } = visit;
  await context.addInitScript(countCanvases);
  await page.goto(`${base}/`);
  await page.waitForSelector('.gade .uk');
  await page.waitForTimeout(1000);
  await page.evaluate(listenIn);
  await addPilot(page, base);
  return visit;
};

export const startRun = async page => {
  await page.evaluate(() => {
    window.__t.events.length = 0;
    window.__t.startGame('flugt');
  });
  await page.waitForFunction(() => window.__t.state.game?.game?.tick > 2);
};

export const crashed = (page, timeout = 30000) =>
  page.waitForFunction(() => window.__t.state.mode === 'over', null, { timeout });

/** Writes down in `__t.runs` what every run that ends from now on gave. */
export const recordRuns = page =>
  page.evaluate(() => {
    const t = window.__t;
    t.runs = [];
    document.addEventListener('spil:start', event => {
      if (event.detail.id === 'flugt') t.from = t.bank.cheeseBank();
    });
    document.addEventListener('spil:slut', event => {
      if (event.detail.id !== 'flugt') return;
      const { score, slices, zone } = t.state.game.game;
      t.runs.push({ score, slices, zone, bank: t.bank.cheeseBank(), from: t.from });
    });
  });

const SHOTS = path.join(RESULTS, 'flugt');
export const shoot = (page, size, name) => {
  fs.mkdirSync(SHOTS, { recursive: true });
  return page.screenshot({ path: path.join(SHOTS, `${name}-${size.name}.png`), caret: 'initial' });
};

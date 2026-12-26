import fs from 'node:fs';
import path from 'node:path';
import { RESULTS } from '../paths.mjs';
import { filmOver } from '../town/house-film.mjs';
import { openVisitor } from '../visitor.mjs';

export const DESK = { viewport: { width: 1440, height: 900 } };
export const NARROW = { viewport: { width: 320, height: 640 }, hasTouch: true };

/** A bank of `n` for somebody who has eaten all fourteen slices and seen the party. */
export const eaten = n =>
  JSON.stringify(Array.from({ length: n }, (_, i) => (i === 0 ? 'gate' : `g${i - 1}`)));

export const bank = n => ({
  'bmo-ostebank': String(n),
  'bmo-by-ost': eaten(14),
  'bmo-by-fest': JSON.stringify({ by: 1, ost: 1 }),
});

const noteEvents = () => {
  window.__events = [];
  for (const name of ['cheese:change', 'game:start', 'game:over', 'game:leave'])
    document.addEventListener(name, event =>
      window.__events.push({ name, detail: JSON.parse(JSON.stringify(event.detail || {})) }),
    );
};

/** A visitor whose cheese events are written down in `window.__events`. */
export const openSaver = async (browser, base, device, { dark = false, store = {} } = {}) => {
  const visit = await openVisitor(browser, base, {
    device: { serviceWorkers: 'block', ...device },
    dark,
    store,
  });
  await visit.context.addInitScript(noteEvents);
  return visit;
};

export const loadTown = async (page, base) => {
  await page.goto(`${base}/`);
  await page.waitForSelector('.gade.spil .by-chip', { timeout: 10000 });
  await page.waitForTimeout(900);
};

/** Walks to the casino and opens its card of games. */
export const openMenu = async page => {
  await page.evaluate(() => import('/assets/js/street/street.js').then(m => m.walkTo(5)));
  await page.waitForTimeout(2200);
  await page.locator('button[data-gade="#spil"]').click();
  await filmOver(page);
  await page.waitForTimeout(1600);
};

export const read = (page, key) => page.evaluate(name => localStorage.getItem(name), key);

export const events = (page, name) =>
  page.evaluate(wanted => window.__events.filter(event => event.name === wanted), name);

export const chipNumber = page => page.locator('.by-chip .by-tal').textContent();

export const fire = (page, name, detail) =>
  page.evaluate(
    event => document.dispatchEvent(new CustomEvent(event.name, { detail: event.detail })),
    { name, detail },
  );

export const waitForGame = async page => {
  await page.waitForFunction(
    async () => {
      const { state } = await import('/assets/js/front/state.js');
      return state.mode === 'play' && Boolean(state.run?.game);
    },
    null,
    { timeout: 8000 },
  );
  await page.waitForTimeout(400);
};

export const endGame = (page, score) =>
  page.evaluate(async value => {
    const { state } = await import('/assets/js/front/state.js');
    const { gameOver } = await import('/assets/js/games/session.js');
    state.run.game.score = value;
    gameOver();
  }, score);

export const pause = (page, on) =>
  page.evaluate(
    async paused => (await import('/assets/js/games/session.js')).setPaused(paused),
    on,
  );

export const SHOTS = path.join(RESULTS, 'cheese');
fs.mkdirSync(SHOTS, { recursive: true });

export const shot = (page, name, clip) =>
  page.screenshot({ path: path.join(SHOTS, `${name}.png`), ...(clip ? { clip } : {}) });

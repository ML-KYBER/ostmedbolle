import path from 'node:path';
import { ROOT } from './paths.mjs';

const BOT = path.join(ROOT, 'tests/support/flugt-bot.mjs');
const SIM = '/assets/js/games/sim/flugt.js';

/** Lets the page under test import the bot of Bolleflugten from `/__flugt_bot.mjs`. */
export const serveBot = (context, base) =>
  context.route(`${base}/__flugt_bot.mjs`, route =>
    route.fulfill({ path: BOT, contentType: 'text/javascript' }),
  );

/**
 * Puts a player in the page: while `window.__pilot.on` is set it presses and lets go through the
 * game's own view, frame by frame. Set `window.__pilot.playing` to null to let it think anew.
 */
export const addPilot = async (page, base) => {
  await serveBot(page.context(), base);
  await page.evaluate(async address => {
    const [{ loadedGames, state }, sim, bot] = await Promise.all([
      import('/assets/js/front/state.js'),
      import(address),
      import('/__flugt_bot.mjs'),
    ]);
    const pilot = (window.__pilot = { on: false, playing: null, brain: null });
    const press = code => {
      const view = loadedGames.flugt;
      if (code === 'd') view.down({ pointerId: 1, clientX: 10, clientY: 10, pointerType: 'touch' });
      else if (code === 'e') view.up({ pointerId: 1, clientX: 10, clientY: 10 });
    };
    const frame = () => {
      const game = state.game?.game;
      if (pilot.on && loadedGames.flugt && game && !game.over && !state.paused) {
        if (pilot.playing !== game) {
          pilot.playing = game;
          pilot.brain = bot.createBot(sim);
        }
        pilot.brain.decide(game).forEach(press);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }, SIM);
};

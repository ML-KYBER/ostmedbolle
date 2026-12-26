import { filmOver } from '../town/house-film.mjs';
import { openVisitor } from '../visitor.mjs';

/** A visitor who stands in the town, ready to go into the casino. */
export const openArcade = async (browser, base, device, dark) => {
  const visit = await openVisitor(browser, base, {
    device,
    dark,
    store: { 'bmo-mode': dark ? 'dark' : 'light' },
    session: { 'by-klar': '1' },
  });
  await visit.page.goto(`${base}/`);
  await visit.page.waitForSelector('.gade .uk');
  await visit.page.waitForTimeout(1200);
  return visit;
};

/** Where everything on the game screen stands, and what the game itself says. */
export const scene = page =>
  page.evaluate(() =>
    Promise.all([import('/assets/js/front/state.js'), import('/assets/js/games/stage.js')]).then(
      ([{ state }, { stage }]) => {
        const box = element => {
          const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
          return { left, top, right, bottom, width, height };
        };
        const rect = selector => {
          const element = document.querySelector(selector);
          return element?.getClientRects().length ? box(element) : null;
        };
        const g = state.run?.game;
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
          cards: [...document.querySelectorAll('.vk')].map(box),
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
            cards: g.cards?.map(card => card.up),
            layers: g.layers?.length,
            act: !!g.act,
          },
        };
      },
    ),
  );

export const startGame = async (page, id) => {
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
    wanted =>
      import('/assets/js/front/state.js').then(
        ({ state }) => state.gameId === wanted && !!state.run?.game,
      ),
    id,
    { timeout: 15000 },
  );
  await page.waitForTimeout(900);
};

export const quitToMenu = async page => {
  await page.waitForSelector('.pause:not([hidden])');
  await page.click('.quit');
  await page.waitForFunction(() => document.querySelector('#spil').open, null, { timeout: 8000 });
  await page.waitForTimeout(500);
};

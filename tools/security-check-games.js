/** The part of the security check that opens every game and plays a little of it. */
export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
export const isVisible = (page, selector) => page.locator(selector).first().isVisible();

export const closePanel = async (page, panel, button) =>
  page.click((await isVisible(page, `${panel} .shut`)) ? `${panel} .shut` : button);

const hold = async (page, key, ms) => {
  await page.keyboard.down(key);
  await wait(ms);
  await page.keyboard.up(key);
};

const INPUTS = {
  fang: async page => {
    await hold(page, 'ArrowLeft', 300);
    await hold(page, 'ArrowRight', 300);
  },
  slange: async page => {
    await page.keyboard.press('ArrowUp');
    await wait(300);
    await page.keyboard.press('ArrowLeft');
  },
  ost: async page => {
    for (let i = 0; i < 25 && !(await isVisible(page, '.over')); i++) {
      await page.keyboard.press(' ');
      await wait(200);
    }
  },
  vende: async page => {
    await page.click('.vk >> nth=0');
    await wait(250);
    await page.click('.vk >> nth=1');
  },
  brud: async page => {
    await page.keyboard.press(' ');
    await hold(page, 'ArrowLeft', 300);
  },
};

const saveScore = async ({ page, id, local, log, check, violations }) => {
  await page.waitForSelector('.over:not([hidden])', { timeout: 5000 });
  const result = await page.textContent('.res');
  if (local && (await isVisible(page, '.save'))) {
    await page.fill('.nm', id.slice(0, 6));
    await page.click('.save button');
    await page.waitForSelector('.saved:not([hidden])', { timeout: 10000 });
  }
  const saved = (await isVisible(page, '.saved')) ? await page.textContent('.saved') : '-';
  const rows = await page.$$eval('.board ol li', items => items.length);
  log(`score dialog: ${result}, saved=${JSON.stringify(saved)}, board rows=${rows}`);
  if (local) check(saved.startsWith('Gemt'), 'score saved');
  await violations('score dialog');
};

const leaveGame = async page => {
  if (await isVisible(page, '.over')) {
    await page.click('.back');
    await page.waitForSelector('#spil[open]');
    return;
  }
  await page.click('.hud .x');
  await page.waitForSelector('.pause:not([hidden])');
  await page.click('.quit');
  await page.waitForSelector('#spil[open]');
};

const playGame = async (visit, game) => {
  const { page, log, violations } = visit;
  if (!(await page.$('#spil[open]'))) {
    await page.click('main .play');
    await page.waitForSelector('#spil[open]');
    await wait(1000);
  }
  await page.click(`.gm[data-spil="${game}"]`);
  await page.waitForFunction(() => document.documentElement.classList.contains('playing'));
  await wait(900);
  await INPUTS[game](page);
  await wait(500);
  await violations(game);
  const hint = await page.evaluate(() => document.querySelector('.hint').innerHTML.slice(0, 40));
  const memory = await page.evaluate(() => {
    const grid = document.querySelector('.vs');
    return grid
      ? `${getComputedStyle(grid).display} cards=${document.querySelectorAll('.vk svg, .vk img').length}`
      : '-';
  });
  log(
    `${game}: hint=${JSON.stringify(hint)} vs=${memory} score=${await page.textContent('.score')}`,
  );
  if (game === 'ost') await saveScore(visit);
  await leaveGame(page);
};

export const playGames = async visit => {
  for (const game of Object.keys(INPUTS)) await playGame(visit, game);
  await closePanel(visit.page, '#spil', 'main .play');
  await wait(800);
};

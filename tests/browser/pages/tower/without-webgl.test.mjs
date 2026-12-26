import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { data } from '../../../support/tower/data.mjs';
import { openTower, ready, quietCheck, onBothScreens } from '../../../support/tower/visit.mjs';
import { loneWords, smallTargets } from '../../../support/tower/measure.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const fallbackSuite = async (browser, label, options, shot, data) => {
  const { niches, expected } = data;
  const { context, page } = await openTower(browser, BASE, { device: options, noWebgl: true });
  const webgl = await ready(page, BASE, '#berta');
  check(
    label + ' the fallback shows without WebGL',
    !webgl && (await page.locator('#uden-webgl').isVisible()),
  );
  const cards = await page.locator('.fald-kort').count();
  check(label + ' fallback holds a card for every niche', cards === expected, String(cards));
  const names = await page.locator('.fald-kort h3').allTextContents();
  check(
    label + ' fallback cards are in tower order',
    names.join('|') === niches.map(niche => niche.name).join('|'),
  );
  const linkCounts = await page.evaluate(() =>
    [...document.querySelectorAll('.fald-kort')].map(card => [
      card.querySelector('a[href^="/kort/#"]')?.getAttribute('href'),
      card.querySelector('a[href^="/galaksen/#"]')?.getAttribute('href'),
      card.querySelector('a[target="_blank"]')?.getAttribute('href'),
    ]),
  );
  check(
    label + ' every fallback card has the three links',
    linkCounts.every(
      ([map, galaxy, post], i) =>
        map === `/kort/#${niches[i].slug}` &&
        galaxy === `/galaksen/#${niches[i].slug}` &&
        post === niches[i].link,
    ),
  );
  check(
    label + ' a drawn tower stands on top',
    (await page.locator('#fald-taarn svg').count()) === 1,
  );
  check(
    label + ' the scene and the buttons are gone',
    !(await page.locator('#taarn').isVisible()) && !(await page.locator('#bund').isVisible()),
  );
  check(
    label + ' the page can scroll',
    await page.evaluate(() => document.documentElement.scrollHeight > innerHeight * 3),
  );
  check(
    label + ' the deep link lands on its card',
    (await page.evaluate(() => document.activeElement.id)) === 'n-berta',
  );
  check(label + ' no lost context card shows', !(await page.locator('#tabt').isVisible()));
  await shot(page, 'uden-webgl');
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(200);
  await shot(page, 'uden-webgl-liste');
  const toggle = page.locator('.sm-knap');
  check(label + ' the menu button works', await toggle.isVisible());
  await toggle.click();
  await page.waitForTimeout(300);
  check(label + ' the menu opens', (await page.locator('.sm-kort a').count()) >= 5);
  await page.keyboard.press('Escape');
  check(
    label + ' fallback text has no lone word',
    (await loneWords(page, '.fald-top h2, .fald-top p, .fald-kort h3, .fald-fakta')).length === 0,
    (await loneWords(page, '.fald-top h2, .fald-top p, .fald-kort h3, .fald-fakta'))
      .slice(0, 4)
      .join(' / '),
  );
  check(
    label + ' fallback targets are 44 px',
    (await smallTargets(page)).length === 0,
    (await smallTargets(page)).slice(0, 4).join(' / '),
  );
  await quiet(page, label + ' fallback');
  await context.close();
};

const lostContextSuite = async (browser, label, options, shot) => {
  const { context, page } = await openTower(browser, BASE, { device: options });
  await ready(page, BASE);
  await page.evaluate(() => {
    const canvas = document.querySelector('#laerred');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    window.__lose = gl.getExtension('WEBGL_lose_context');
    window.__lose.loseContext();
  });
  await page.waitForSelector('#tabt', { state: 'visible', timeout: 5000 });
  check(
    label + ' lost context: the card says the tower went out',
    (await page.locator('#tabt h2').textContent()) === 'Tårnet gik ud, genindlæs siden' &&
      (await page.locator('#genindlaes').isVisible()),
  );
  const listed = await page.evaluate(() => ({
    items: document.querySelectorAll('#fald-liste li').length,
    list: document.querySelector('#uden-webgl').getBoundingClientRect().top,
    card: document.querySelector('#tabt').getBoundingClientRect().bottom,
    tower: getComputedStyle(document.querySelector('#taarn')).display,
    cardPosition: getComputedStyle(document.querySelector('#tabt')).position,
  }));
  check(
    label + ' lost context: the list of places shows under the message',
    (await page.locator('#uden-webgl').isVisible()) &&
      listed.items === (await page.evaluate(() => window.bolletaarn.tower.niches.length)) &&
      listed.list >= listed.card - 1 &&
      listed.cardPosition !== 'fixed' &&
      listed.tower === 'none',
    JSON.stringify(listed),
  );
  await shot(page, 'tabt');
  await page.evaluate(() => window.__lose.restoreContext());
  await page.waitForSelector('#tabt', { state: 'hidden', timeout: 5000 });
  check(label + ' restored context: the card is gone', !(await page.locator('#tabt').isVisible()));
  check(
    label + ' restored context: the list is gone and the tower is back',
    !(await page.locator('#uden-webgl').isVisible()) &&
      (await page.locator('#knapper').isVisible()) &&
      (await page.locator('#laerred').isVisible()),
  );
  await quiet(page, label + ' lost context');
  await context.close();
};

const blockedSceneSuite = async (browser, label, options, shot) => {
  const made = await openTower(browser, BASE, { device: options });
  const loud = [];
  made.page.on('pageerror', error => loud.push(error.message));
  await made.context.route(/\/taarnet\/scene\/scene\.js/, route => route.abort());
  const webgl = await ready(made.page, BASE);
  check(`${label} blocked scene: the page falls back`, !webgl);
  check(
    `${label} blocked scene: the reload message, the list of places and no stage controls`,
    (await made.page.locator('#uden-webgl').isVisible()) &&
      (await made.page.locator('#fald-liste li').count()) > 100 &&
      !(await made.page.locator('#knapper').isVisible()) &&
      (await made.page.locator('#tabt').isVisible()) &&
      (await made.page.locator('#genindlaes').isVisible()) &&
      !(await made.page.locator('.fald-top h2').isVisible()),
  );
  check(`${label} blocked scene: no page error`, loud.length === 0, loud.join(' / '));
  check(`${label} blocked scene: no policy violations`, (await made.violations()).length === 0);
  await shot(made.page, 'blokeret');
  await made.context.close();
};

await onBothScreens(async (browser, label, options, shot) => {
  await fallbackSuite(browser, label, options, shot, data);
  await lostContextSuite(browser, label, options, shot);
  await blockedSceneSuite(browser, label, options, shot);
});
finish();

import { comesTrue } from '../../support/comes-true.mjs';
import { check, open } from './common.mjs';

const strict = async browser => {
  const session = await open(browser, {
    store: { 'bmo-hav': { trips: 1, met: true } },
  });
  const { page } = session;
  await page.locator('.stop-jolle').dispatchEvent('click');
  const outcome = await page
    .waitForFunction(
      () =>
        document.body.dataset.sted === 'hav'
          ? 'hav'
          : !document.querySelector('#tabt').hidden && 'lost',
      null,
      { timeout: 40000 },
    )
    .then(handle => handle.jsonValue())
    .catch(() => 'nothing');
  check('real CSP of the site: the boat gets to sea', outcome === 'hav', outcome);
  const csp = await session.violations();
  check('real CSP of the site: no violation', !csp.length, csp[0]);
  await session.context.close();
};

const focused = page =>
  page.evaluate(() => {
    const node = document.activeElement;
    const style = getComputedStyle(node);
    const after = getComputedStyle(node, '::after');
    const mark = node.querySelector('.kaj-maerke');
    const ring = one => one.outlineStyle !== 'none' && parseFloat(one.outlineWidth) > 0;
    return {
      name: `${node.tagName} ${node.id || node.className}`,
      visible:
        ring(style) ||
        ring(after) ||
        style.boxShadow !== 'none' ||
        Boolean(mark && (ring(getComputedStyle(mark)) || getComputedStyle(mark).opacity === '1')),
    };
  });

const tabTo = async (page, selector) => {
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(query => document.activeElement.matches(query), selector)) return true;
  }
  return false;
};

const escapes = async (page, label, selector, opener = 'Enter') => {
  if (opener === 'Enter') await page.keyboard.press('Enter');
  else await page.keyboard.press(opener);
  await page.waitForSelector('dialog[open]');
  await page.keyboard.press('Tab');
  const inside = await focused(page);
  check(`keyboard: ${label} has a visible focus inside`, inside.visible, inside.name);
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { state: 'detached' });
  if (selector)
    check(
      `keyboard: Escape on ${label} returns focus`,
      await page.evaluate(query => document.activeElement.matches(query), selector),
      (await focused(page)).name,
    );
};

const keyboard = (browser, run) =>
  run(
    browser,
    'keyboard',
    {
      size: [1440, 900],
      store: { 'bmo-hav': { trips: 1, met: true, done: { fyr: {} }, told: ['styr'] } },
    },
    async ({ page, run: js, sim, put }) => {
      await page.waitForSelector('.kaj-stop button');
      for (const [id, label] of [
        ['tavle', 'the board'],
        ['baadhus', 'the boathouse'],
      ]) {
        check(`keyboard: Tab reaches ${id}`, await tabTo(page, `.stop-${id}`));
        const at = await focused(page);
        check(`keyboard: ${id} shows its focus`, at.visible, at.name);
        await escapes(page, label, `.stop-${id}`);
      }
      check('keyboard: Tab reaches the boat', await tabTo(page, '.stop-jolle'));
      await page.keyboard.press('Enter');
      await page.waitForSelector('body[data-sted="hav"]', { timeout: 30000 });
      await put(0, -90, 0, 0);
      await page.keyboard.down('ArrowUp');
      const sails = await comesTrue(page.waitForFunction(() => window.havet.voyage().at.speed > 2));
      await page.keyboard.up('ArrowUp');
      check('keyboard: arrow up sails', sails);
      await escapes(page, 'the chart (M)', '#laerred', 'm');
      await page.keyboard.press('k');
      check('keyboard: K opens the binoculars', await js('v.glasses.on'));
      await page.keyboard.press('k');
      check('keyboard: K closes them', !(await js('v.glasses.on')));
      check('keyboard: Tab reaches the goal line', await tabTo(page, '#maal'));
      const at = await focused(page);
      check('keyboard: the goal line shows its focus', at.visible, at.name);
      await escapes(page, '"Hvad nu?"', '#maal');
      for (const id of ['#knap-kort', '#knap-horn', '#knap-lyd']) {
        check(`keyboard: Tab reaches ${id}`, await tabTo(page, id));
        const button = await focused(page);
        check(`keyboard: ${id} shows its focus`, button.visible, button.name);
      }
      await sim(0.2);
    },
  );

const noDepth = (browser, run) =>
  run(
    browser,
    'no WebGL',
    { size: [390, 844], noGl: true, store: { 'bmo-hav': { trips: 1, met: true } } },
    async ({ page }) => {
      await page.locator('.stop-jolle').dispatchEvent('click');
      check(
        'no WebGL: the chart takes over',
        await comesTrue(page.waitForSelector('dialog[open] .kort-raekke')),
      );
      await page.locator('dialog[open] .kort-raekke', { hasText: 'Fyret' }).click();
      await page.locator('dialog[open] .kort-valg button').first().click();
      await page.waitForSelector('#land .fl-tilbage', { state: 'attached' });
      check('no WebGL: a land mission is on the screen', await page.locator('#land').isVisible());
      await page.locator('#land .fl-tilbage').dispatchEvent('click');
      check(
        'no WebGL: and leads back to the quay',
        await comesTrue(page.waitForSelector('body[data-sted="kaj"]')),
      );
    },
  );

export { strict, keyboard, noDepth };

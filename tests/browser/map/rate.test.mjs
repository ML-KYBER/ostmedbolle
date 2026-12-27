import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { openUnsavedMap, saveAgain } from '../../support/map/unsaved.mjs';
import { faultsOf, openMap } from '../../support/map/visit.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';

const address = await siteAddress();
const SHOTS = path.join(RESULTS, 'rate');
const PLACE = 'rondo';
const WIDE = { width: 1440, height: 900 };
const FOLK = '#sted .kort-folk:visible, #sted .folk-linje:visible';

const { part, finish } = createSuite();

const folkLine = page => page.locator(FOLK).first().textContent();

const openForm = async page => {
  await page.locator('#sted .bedom-knap:visible').first().click();
  await page.waitForSelector('form.bedom');
};

const rate = async (page, marks) => {
  for (const [mark, value] of marks) await page.check(`input[name=${mark}][value="${value}"]`);
};

const send = async page => {
  await page.click('.send');
  await page.waitForSelector('#sted h2:text("Tak!")', { timeout: 20_000 });
};

const fillIn = async (page, check, name) => {
  check('send disabled at start', await page.isDisabled('.send'));
  await rate(page, [
    ['bolle', 5],
    ['ost', 4],
    ['smor', 3],
  ]);
  const live = await page.textContent('.din b');
  check('live score 4,2', live === '4,2', live);
  check('no kit yet', await page.isHidden('.din .kit'));
  await rate(page, [
    ['kaffe', 2],
    ['sodt', 6],
  ]);
  check('kit shown', await page.isVisible('.din .kit'));
  await page.fill('.pris-felt input', '35');
  await page.screenshot({ path: path.join(SHOTS, `form-${name}.png`) });
};

const firstRating = async (page, check, name) => {
  const empty = await folkLine(page);
  check('folk line on empty place', empty.includes('Ikke bedømt af community'), empty);
  await openForm(page);
  const opened = Date.now();
  await fillIn(page, check, name);
  // The server takes a rating only from somebody who had the form open for more than four seconds.
  await page.waitForTimeout(Math.max(0, 4600 - (Date.now() - opened)));
  await send(page);
  check('thanks score', (await page.textContent('.din b')) === '4,2');
  check('thanks folk text', (await page.textContent('.fakta')).includes('1 har bedømt'));
  await page.screenshot({ path: path.join(SHOTS, `thanks-${name}.png`) });
  await page.click('text=Tilbage til stedet');
  await page.waitForTimeout(700);
  const own = await folkLine(page);
  check('card shows own score', own.includes('1 har bedømt') && own.includes('Din: 4,2'), own);
};

const secondThoughts = async (page, check) => {
  await openForm(page);
  check(
    'prefilled',
    (await page.isChecked('input[name=bolle][value="5"]')) &&
      (await page.inputValue('.pris-felt input')) === '35' &&
      (await page.textContent('.send')).includes('Opdatér'),
  );
  await rate(page, [['bolle', 6]]);
  await page.waitForTimeout(4600);
  await send(page);
  const updated = await page.textContent('.din b');
  check('update score 4,6', updated === '4,6', updated);
  check('update keeps count 1', (await page.textContent('.fakta')).includes('1 har bedømt'));
};

const takeItBack = async (page, check) => {
  await page.click('text=Slet min bedømmelse');
  await page.click('text=Tryk igen for at slette');
  await page
    .locator('#sted .kort-knapper:visible, #sted .handlinger:visible')
    .first()
    .waitFor({ timeout: 8000 });
  await page.waitForTimeout(700);
  const gone = await folkLine(page);
  check('deleted', gone.includes('Ikke bedømt af community'), gone);
  const stored = await page.evaluate(() => [
    localStorage.getItem('bmo-enhed'),
    localStorage.getItem('bmo-bedom'),
  ]);
  check(
    'device code stored, rating removed',
    /^"[0-9a-f]{64}"$/.test(stored[0]) && !stored[1].includes(PLACE),
    stored,
  );
};

const OLD_RATING = { k: { bolle: 5, ost: 4, smor: 3 }, pris: null, bmo: 4.2, kit: null };

/** How large an area answers for a button, and how far the nearest other button is from it. */
const tapArea = button => {
  const { left, right, top, bottom } = button.getBoundingClientRect();
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  const reach = (dx, dy) => {
    let steps = 0;
    const isHit = far => document.elementFromPoint(x + dx * far, y + dy * far) === button;
    while (isHit(steps + 0.25)) steps += 0.25;
    return steps;
  };
  const [up, down] = [reach(0, -1), reach(0, 1)];
  const others = [...document.querySelectorAll('#sted :is(button, a)')]
    .filter(other => other !== button && other.getClientRects().length)
    .map(other => other.getBoundingClientRect())
    .map(box => Math.max(box.top - (y + down), y - up - box.bottom));
  return { wide: reach(-1, 0) + reach(1, 0), high: up + down, apart: Math.min(...others) };
};

/** Somebody who rated these places on an earlier visit: one is open, one has closed since. */
const comeBack = async (browser, device, check, name) => {
  const visitor = await openMap(browser, address, {
    device,
    hash: '#juno',
    store: { 'bmo-bedom': JSON.stringify({ juno: OLD_RATING, 'il-buco': OLD_RATING }) },
  });
  const { page } = visitor;
  const sent = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/api/bedom.php'))
      sent.push(request.postDataJSON());
  });
  const kept = () => page.evaluate(() => Object.keys(JSON.parse(localStorage['bmo-bedom'])));
  const deleteButton = page.locator('#sted .ryd:visible');
  const press = async label => {
    check(`the button says ${label}`, (await deleteButton.textContent()) === label);
    await deleteButton.click();
  };
  const twice = async placeName => {
    await press('Slet min bedømmelse');
    await press('Tryk igen for at slette');
    await deleteButton.waitFor({ state: 'detached', timeout: 8000 });
    const focused = await page.evaluate(() => {
      const { tagName, textContent } = document.activeElement;
      return `${tagName} ${textContent}`;
    });
    check(`focus goes to the name of ${placeName}`, focused === `H2 ${placeName}`, focused);
  };
  const isEasyToHit = async where => {
    const tap = await deleteButton.evaluate(tapArea);
    check(`${where}: the tap area is 44 px`, tap.wide >= 44 && tap.high >= 44, tap);
    check(`${where}: and keeps away from other buttons`, tap.apart >= 8, tap);
  };

  await page.waitForSelector('#sted.ind', { timeout: 20_000 });
  await page.waitForTimeout(900);
  await openForm(page);
  await deleteButton.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, `again-${name}.png`) });
  await isEasyToHit('in the form');
  await twice('Juno');
  check('an old rating is deleted from its form', (await kept()).join() === 'il-buco');

  await page.goto(`${address}/kort/#il-buco`);
  await page.reload();
  await page.waitForSelector('#sted.ind', { timeout: 20_000 });
  await page.waitForTimeout(900);
  const more = page.locator('#sted .detaljer:visible');
  if (await more.count()) await more.first().click();
  await page.waitForTimeout(700);
  await deleteButton.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, `closed-${name}.png`) });
  await isEasyToHit('on a closed place');
  await twice('Il Buco');
  check('and one of a closed place from its card', !(await kept()).length, await kept());
  const asked = sent.filter(body => body.action === 'slet').map(body => body.sted);
  check('the server is asked for both', asked.join() === 'juno,il-buco', asked);
  const faults = await faultsOf(visitor);
  check('no errors on the way', !faults.length, faults);
  await visitor.context.close();
};

/** Holds the answers back until told, and keeps the order the server was asked in. */
const slowServer = async page => {
  const asked = [];
  const gates = [];
  await page.route('**/api/bedom.php', async route => {
    const action = route.request().postDataJSON()?.action;
    if (action !== 'bedom' && action !== 'slet') return route.continue();
    asked.push(action);
    await new Promise(resolve => gates.push(resolve));
    await route.continue();
  });
  const answer = async () => {
    for (let i = 0; i < 100 && !gates.length; i++) await page.waitForTimeout(100);
    gates.shift()?.();
  };
  return { asked, answer };
};

const secondThoughtsWhileSending = async (browser, device, check) => {
  const visitor = await openMap(browser, address, {
    device,
    hash: '#hart',
    store: { 'bmo-bedom': JSON.stringify({ hart: OLD_RATING }) },
  });
  const { page } = visitor;
  const server = await slowServer(page);
  const deleteButton = page.locator('#sted .ryd:visible');
  const standing = () =>
    page.evaluate(async () => {
      const { steder } = await (await fetch('/api/bedom.php')).json();
      return [steder.hart?.[0] ?? 0, JSON.parse(localStorage['bmo-bedom']).hart ? 1 : 0].join();
    });
  await page.waitForSelector('#sted.ind', { timeout: 20_000 });
  await page.waitForTimeout(900);

  await openForm(page);
  await page.click('.send');
  check('nothing can be deleted while the rating is sent', await deleteButton.isDisabled());
  await page.check('input[name=bolle][value="2"]');
  check('and nothing sent twice', await page.isDisabled('.send'));

  await page.click('#sted .tilbage');
  await page.waitForTimeout(500);
  await openForm(page);
  await deleteButton.click();
  await deleteButton.click();
  check('nothing can be sent while the rating is deleted', await page.isDisabled('.send'));
  await server.answer();
  await server.answer();
  await deleteButton.waitFor({ state: 'detached', timeout: 15_000 });
  await page.waitForTimeout(700);
  const line = await folkLine(page);
  check('the server is asked in turn', server.asked.join() === 'bedom,slet', server.asked);
  check('sent, then deleted: nothing stands', (await standing()) === '0,0', await standing());
  check('and the card says so', line.includes('Ikke bedømt af community'), line);
  await visitor.context.close();
};

const otherPages = async (page, check) => {
  await page.goto(`${address}/kort/#il-buco`);
  await page.waitForSelector('#sted.ind', { timeout: 20_000 });
  await page.waitForTimeout(500);
  check('closed place has no Bedøm', (await page.$$('#sted .bedom-knap')).length === 0);
  check('and nothing to delete', (await page.$$('#sted .ryd')).length === 0);
  await page.goto(`${address}/#privatliv`);
  await page.waitForTimeout(2500);
  check(
    '/#privatliv opens policy',
    (await page.isVisible('#privat h3:text("Bedømmelser på Bollekortet")')) &&
      !page.url().includes('#'),
    page.url(),
  );
};

const withoutStorage = async () => {
  const check = part('nothing is saved');
  const browser = await webkit.launch();
  const phone = devices['iPhone 13'];
  const visitor = await openUnsavedMap(browser, address, '#lille-bakery', phone);
  const { page } = visitor;
  await page.waitForSelector('#sted.ind', { timeout: 20_000 });
  await page.waitForTimeout(900);
  const before = await folkLine(page);
  await openForm(page);
  await rate(page, [
    ['bolle', 5],
    ['ost', 4],
    ['smor', 3],
  ]);
  await page.waitForTimeout(4600);
  await send(page);
  const facts = await page.textContent('.fakta');
  check('the thanks say so', facts.includes('Din browser kan ikke huske din bedømmelse'), facts);
  await page.screenshot({ path: path.join(SHOTS, 'thanks-unsaved.png') });
  await page.click('text=Tilbage til stedet');
  await page.waitForTimeout(700);
  const own = await folkLine(page);
  check('the card knows the own score', own.includes('Din: 4,2'), own);
  await openForm(page);
  await rate(page, [
    ['bolle', 6],
    ['ost', 4],
    ['smor', 3],
  ]);
  await page.waitForTimeout(4600);
  await send(page);
  const again = await page.textContent('.fakta');
  check('a second rating replaces the first', again.includes('1 har bedømt'), again);
  await page.click('text=Slet min bedømmelse');
  await page.click('text=Tryk igen for at slette');
  await page.locator('#sted .bedom-knap:visible').first().waitFor({ timeout: 8000 });
  await page.waitForTimeout(700);
  const gone = await folkLine(page);
  check('the rating is really deleted', gone === before, [before, gone]);
  const faults = await faultsOf(visitor);
  check('no console errors', !faults.length, faults);
  await browser.close();
};

const rateNow = async (page, slug) => {
  await page.evaluate(place => (location.hash = `#${place}`), slug);
  await page.locator('#sted h2:visible', { hasText: new RegExp(slug, 'i') }).waitFor();
  await page.waitForTimeout(900);
  await openForm(page);
  await rate(page, [
    ['bolle', 5],
    ['ost', 4],
    ['smor', 3],
  ]);
  await page.waitForTimeout(4600);
  await send(page);
  return page.textContent('.fakta');
};

// On a site of its own: one network may send thirty ratings an hour.
const savingAgain = async () => {
  const check = part('saving works again');
  const site = await siteAddress();
  const browser = await chromium.launch();
  const visitor = await openUnsavedMap(browser, site, '#benji', { viewport: WIDE });
  const { page } = visitor;
  await page.waitForSelector('#sted.ind', { timeout: 20_000 });
  await rateNow(page, 'benji');
  await saveAgain(page);
  const kept = await rateNow(page, 'hart');
  check('the thanks have no warning', !kept.includes('kan ikke huske'), kept);
  for (const place of ['hart', 'benji']) {
    await page.goto('about:blank');
    await page.goto(`${site}/kort/#${place}`);
    await page.waitForSelector('#sted.ind', { timeout: 20_000 });
    const again = await rateNow(page, place);
    check(`after a reload ${place} still has one visitor`, again.includes('1 har bedømt'), again);
  }
  await browser.close();
};

for (const [label, engine, device] of [
  ['chromium desktop', chromium, { viewport: WIDE }],
  ['webkit iPhone', webkit, devices['iPhone 13']],
]) {
  const check = part(label);
  const name = label.split(' ')[0];
  const browser = await engine.launch();
  const visitor = await openMap(browser, address, { device, hash: `#${PLACE}` });
  const { page } = visitor;
  await page.waitForSelector('#sted.ind', { timeout: 20_000 });
  await page.waitForTimeout(900);
  await firstRating(page, check, name);
  await secondThoughts(page, check);
  await takeItBack(page, check);
  await otherPages(page, check);
  const faults = await faultsOf(visitor);
  check('no console errors', !faults.length, faults);
  await comeBack(browser, device, part(`${label} again`), name);
  await secondThoughtsWhileSending(browser, device, part(`${label} while sending`));
  await browser.close();
}

const small = { ...devices['iPhone 13'], viewport: { width: 320, height: 568 } };
const browser = await webkit.launch();
await comeBack(browser, small, part('webkit 320 again'), 'webkit-320');
await browser.close();
await withoutStorage();
await savingAgain();
finish();

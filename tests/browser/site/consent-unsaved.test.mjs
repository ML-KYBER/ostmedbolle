import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { comesTrue } from '../../support/comes-true.mjs';
import { lonelyLastWords } from '../../support/last-line.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { serveCounting } from '../../support/site/stats-store.mjs';
import { createSuite, wanted } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const SHOTS = path.join(RESULTS, 'consent-unsaved');
const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';
const IN_TAB = /gælder kun i denne fane/;
const ON_PAGE = /gælder kun på den side, du er på nu/;
const HOW_TO_STOP = /slet data fra ostmedbolle\.dk i browserens indstillinger/;

const { part, finish } = createSuite();
const server = await serveCounting();
const base = server.address;

/** What the browser refuses from the first page on: `gone`, the old yes can go; `tab`; `page`. */
const refuse = state => {
  const refused = (box, act) =>
    box === localStorage ? act === 'setItem' || state !== 'gone' : state === 'page';
  for (const act of ['setItem', 'removeItem']) {
    const real = Storage.prototype[act];
    Storage.prototype[act] = function (...given) {
      if (refused(this, act)) throw new DOMException('no', 'QuotaExceededError');
      return real.apply(this, given);
    };
  }
};

const openWithOldYes = async (browser, device, state) => {
  server.reset();
  const id = 'AAAAAAAAAAAAAAAAAAAAAA';
  const visitor = await openVisitor(browser, base, {
    device,
    store: { 'bmo-samtykke': { v: 1, valg: 'ja', tid: Date.now() - 1000, id } },
  });
  await visitor.context.addInitScript(refuse, state);
  return visitor;
};

const counted = () => JSON.stringify(server.counts());

const mapFrame = page =>
  page.frames().find(frame => frame.url().includes('/kort/') && frame !== page.mainFrame());

const sayNo = async page => {
  await page.goto(`${base}/#cookies`);
  await page.waitForSelector('#privat:not([hidden])', { timeout: 5000 });
  await page.waitForTimeout(3500);
  const before = counted();
  await page.locator('#cookies-valg').getByRole('button', { name: 'Nej tak' }).click();
  await page.waitForTimeout(500);
  return before;
};

const whatItSays = async (page, say, state) => {
  const line = page.locator('#cookies-valg .valg-status');
  const said = await line.innerText();
  const right = {
    gone: /^Du sagde nej den/.test(said),
    tab: IN_TAB.test(said) && HOW_TO_STOP.test(said),
    page: ON_PAGE.test(said) && HOW_TO_STOP.test(said),
  };
  say('the policy says how far the no reaches', right[state], said);
  await page.screenshot({ path: path.join(SHOTS, `${say.label}.png`) });
  if (state === 'gone') return;
  const wide = page.viewportSize();
  for (const width of [wide.width, 390, 320]) {
    await page.setViewportSize({ width, height: wide.height });
    const lone = await lonelyLastWords(page, '#cookies-valg .valg-status');
    say(`${width} px: no word of it stands alone on a line`, !lone.length, lone);
  }
  await page.setViewportSize(wide);
};

const useTheMapInItsFrame = async (page, say) => {
  await page.evaluate(() => document.querySelector('a[href="kort/"]').click());
  await comesTrue(page.waitForFunction(() => document.querySelector('iframe[src*="kort"]')));
  await page.waitForTimeout(6000);
  const frame = mapFrame(page);
  await frame.waitForSelector('html.klar', { timeout: 30_000 });
  await frame.locator('#solside').click();
  const isOn = await comesTrue(
    frame.waitForSelector('#solside[aria-pressed="true"]', { timeout: 20_000 }),
  );
  say('the sun is on in the frame of the map', isOn);
};

const aNo = async (browser, engine, device, state) => {
  const label = `${engine} ${state}`;
  if (!wanted(label)) return;
  const say = Object.assign(part(label), { label });
  const { context, page, troubles } = await openWithOldYes(browser, device, state);
  const before = await sayNo(page);
  say('the page counted before the no', JSON.parse(before)['side:forside'] === 1, before);
  await whatItSays(page, say, state);
  await page.keyboard.press('Escape');
  await comesTrue(page.waitForSelector('#privat', { state: 'hidden', timeout: 3000 }));
  await page.keyboard.type('bmo');
  await page.waitForTimeout(600);
  if (state !== 'page') await useTheMapInItsFrame(page, say);
  await page.goto(`${base}/404.html`);
  await page.waitForTimeout(1500);
  say('the page and the map in it count nothing more', counted() === before, counted());
  if (state !== 'page') {
    await page.goto(`${base}/indeks/`);
    await page.waitForTimeout(3500);
    say('the next page in the tab counts nothing', counted() === before, counted());
    const card = page.locator('section.samtykke');
    say('and does not ask again', !(await card.count()) || !(await card.isVisible()));
  }
  say('no page errors', !troubles.length, troubles);
  await context.close();
};

const theCard = async (browser, engine, device, state) => {
  const label = `${engine} ${state} card`;
  if (!wanted(label)) return;
  const say = part(label);
  const { context, page } = await openWithOldYes(browser, device, state);
  await page.goto(`${base}/indeks/`);
  await page.locator('[data-samtykke]').click();
  const card = page.locator('section.samtykke');
  await card.waitFor();
  await page.waitForTimeout(800);
  await card.getByRole('button', { name: 'Nej tak' }).click();
  await page.waitForTimeout(700);
  const said = (await card.isVisible()) ? await card.innerText() : '';
  say('the card stays and tells it', (state === 'tab' ? IN_TAB : ON_PAGE).test(said), said);
  const lone = await lonelyLastWords(page, '.samtykke-status');
  say('no word of it stands alone on a line', !lone.length, lone);
  const reach = await card.locator('.samtykke-knapper').evaluate(buttons => {
    buttons.scrollIntoView();
    const sheet = buttons.closest('.samtykke-kort').getBoundingClientRect();
    return buttons.getBoundingClientRect().bottom <= sheet.bottom + 4;
  });
  say('the answers can be reached', reach);
  await page.screenshot({ path: path.join(SHOTS, `${label.replaceAll(' ', '-')}.png`) });
  await card.locator('.samtykke-luk').click();
  await page.waitForTimeout(600);
  say('and it closes on the cross', !(await card.isVisible()));
  await context.close();
};

const small = { ...devices['iPhone 13'], viewport: { width: 320, height: 568 } };
for (const [engine, name, device, cardDevice] of [
  [chromium, 'chromium', { viewport: { width: 1280, height: 800 }, userAgent: CHROME }],
  [webkit, 'webkit', { viewport: { width: 1280, height: 800 }, userAgent: CHROME }, small],
]) {
  // What Chromium sends while a page is left carries the name of the browser, not of the page.
  const args = name === 'chromium' ? [`--user-agent=${CHROME}`] : [];
  const browser = await engine.launch({ args });
  try {
    for (const state of ['gone', 'tab', 'page']) await aNo(browser, name, device, state);
    for (const state of ['tab', 'page']) await theCard(browser, name, cardDevice ?? device, state);
  } catch (error) {
    part(name)('no exception', false, error.stack);
  }
  await browser.close();
}
finish();

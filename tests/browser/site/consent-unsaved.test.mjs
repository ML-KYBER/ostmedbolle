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
const KEY = 'bmo-samtykke';
const TRIAL = 'bmo-samtykke-proeve';
const NO_NOT_SAVED = /kan ikke gemme dit nej\. Så længe den ikke kan gemme, tæller vi dig ikke med/;
const YES_NOT_USED = /^Vi tæller dig ikke med, for din browser kan ikke gemme/;

const { part, finish } = createSuite();
const server = await serveCounting();
const base = server.address;

/** What the browser refuses from the first page on: `gone`, the old yes can go; `tab`; `page`. */
const refuse = state => {
  const { setItem, removeItem } = Storage.prototype;
  window.heal = () => Object.assign(Storage.prototype, { setItem, removeItem });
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

/** Notes in the tab every write and removal of a consent key, also while a page is left. */
const noteWrites = () => {
  const { getItem, setItem, removeItem } = Storage.prototype;
  const note = (box, act, key) => {
    if (box !== localStorage || !key.startsWith('bmo-samtykke')) return;
    const soFar = getItem.call(sessionStorage, 'writes') ?? '';
    setItem.call(sessionStorage, 'writes', `${soFar}${act} ${key},`);
  };
  Storage.prototype.setItem = function (key, value) {
    note(this, 'set', key);
    return setItem.call(this, key, value);
  };
  Storage.prototype.removeItem = function (key) {
    note(this, 'remove', key);
    return removeItem.call(this, key);
  };
};

const writesIn = page =>
  page.evaluate(() => (sessionStorage.getItem('writes') ?? '').split(',').filter(Boolean));

const openWithOldYes = async (browser, device) => {
  server.reset();
  const id = 'AAAAAAAAAAAAAAAAAAAAAA';
  const visitor = await openVisitor(browser, base, {
    device,
    store: { [KEY]: { v: 1, valg: 'ja', tid: Date.now() - 1000, id } },
  });
  const sent = [];
  visitor.context.on('request', request => {
    if (request.url().endsWith('/api/stat.php')) sent.push(request.postData());
  });
  return { ...visitor, sent };
};

const counted = () => JSON.stringify(server.counts());

const mapFrame = page =>
  page.frames().find(frame => frame.url().includes('/kort/') && frame !== page.mainFrame());

const openPolicy = async page => {
  await page.goto(`${base}/#cookies`);
  await page.waitForSelector('#privat:not([hidden])', { timeout: 5000 });
  await page.waitForTimeout(3500);
};

const whatItSays = async (page, say, line) => {
  const status = page.locator('#cookies-valg .valg-status');
  const said = await status.innerText();
  say('the policy says how it is', line.test(said), said);
  await page.screenshot({ path: path.join(SHOTS, `${say.label.replaceAll(' ', '-')}.png`) });
  if (said.startsWith('Du sagde')) {
    const isWhole = / den \d+\.\u00a0\p{L}+\u00a0\d{4}\.$/u.test(said);
    say('the date cannot be split over two lines', isWhole, said);
  }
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

/** The page, the map in its frame, the next page in the tab, and another tab. */
const nothingIsCounted = async (visitor, otherTab, say) => {
  const { context, page, sent } = visitor;
  const [before, start] = [counted(), sent.length];
  const isQuiet = () => counted() === before && sent.length === start;
  await page.keyboard.press('Escape');
  await comesTrue(page.waitForSelector('#privat', { state: 'hidden', timeout: 3000 }));
  await page.keyboard.type('bmo');
  await page.waitForTimeout(600);
  await useTheMapInItsFrame(page, say);
  await page.goto(`${base}/404.html`);
  await page.waitForTimeout(1500);
  say('the page and the map in it count nothing', isQuiet(), sent.slice(start));
  await page.goto(`${base}/indeks/`);
  await page.waitForTimeout(3500);
  say('the next page in the tab counts nothing', isQuiet(), sent.slice(start));
  const other = otherTab ?? (await context.newPage());
  if (otherTab) {
    await other.keyboard.type('bmo');
    await other.waitForTimeout(600);
  }
  await other.goto(`${base}/indeks/`);
  await other.waitForTimeout(3500);
  say('another tab counts nothing', isQuiet(), sent.slice(start));
};

const aNoInABrokenBrowser = async ({ browser, name, device }, state) => {
  const label = `${name} ${state}`;
  if (!wanted(label)) return;
  const say = Object.assign(part(label), { label });
  const visitor = await openWithOldYes(browser, device);
  const { context, page, troubles, sent } = visitor;
  await context.addInitScript(refuse, state);
  const other = await context.newPage();
  await other.goto(`${base}/`);
  await openPolicy(page);
  await page.locator('#cookies-valg').getByRole('button', { name: 'Nej tak' }).click();
  await page.waitForTimeout(500);
  await whatItSays(page, say, state === 'gone' ? /^Du sagde nej den/ : NO_NOT_SAVED);
  await nothingIsCounted(visitor, other, say);
  say('nothing at all was counted', counted() === '{}' && !sent.length, sent);
  say('no page errors', !troubles.length, troubles);
  await context.close();
};

const aNoWhenItBreaksLater = async ({ browser, name, device }, state) => {
  const label = `${name} later ${state}`;
  if (!wanted(label)) return;
  const say = Object.assign(part(label), { label });
  const visitor = await openWithOldYes(browser, device);
  const { context, page } = visitor;
  await openPolicy(page);
  say('the page counted before', server.counts()['side:forside'] === 1, counted());
  await context.addInitScript(refuse, state);
  await page.evaluate(refuse, state);
  await page.locator('#cookies-valg').getByRole('button', { name: 'Nej tak' }).click();
  await page.waitForTimeout(500);
  await whatItSays(page, say, NO_NOT_SAVED);
  await nothingIsCounted(visitor, null, say);
  await context.close();
};

const aSavedYes = async ({ browser, name, device }) => {
  const label = `${name} saved yes`;
  if (!wanted(label)) return;
  const say = Object.assign(part(label), { label });
  const { context, page } = await openWithOldYes(browser, device);
  await openPolicy(page);
  await whatItSays(page, say, /^Du sagde ja den/);
  await context.close();
};

const answer = async (page, words) => {
  await page.locator('#cookies-valg').getByRole('button', { name: words }).click();
  await page.waitForTimeout(500);
};

/** A first yes that the browser does not take: the policy may not say that nobody has answered. */
const aLostYes = async ({ browser, name, device }) => {
  const label = `${name} lost yes`;
  if (!wanted(label)) return;
  const say = Object.assign(part(label), { label });
  server.reset();
  const { context, page } = await openVisitor(browser, base, { device, first: true });
  await context.addInitScript(refuse, 'tab');
  await openPolicy(page);
  await answer(page, 'Ja tak');
  await whatItSays(page, say, YES_NOT_USED);
  say('nothing is counted', counted() === '{}', counted());
  await context.close();
};

/** The no could not be saved here, and then the visitor says yes in another tab that can save. */
const aNewerYesInAnotherTab = async ({ browser, name, device }) => {
  const label = `${name} newer yes`;
  if (!wanted(label)) return;
  const say = Object.assign(part(label), { label });
  const { context, page } = await openWithOldYes(browser, device);
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await openPolicy(tab);
    await tab.evaluate(refuse, 'tab');
  }
  await answer(page, 'Nej tak');
  const status = await page.locator('#cookies-valg .valg-status').innerText();
  say('the no could not be saved', NO_NOT_SAVED.test(status), status);
  for (const tab of [page, other]) await tab.evaluate(() => window.heal());
  await answer(other, 'Nej tak');
  await answer(other, 'Ja tak');
  await page.bringToFront();
  await page.waitForTimeout(500);
  await whatItSays(page, say, /^Du sagde ja den/);
  await context.close();
};

const noAnswerAtAll = async ({ browser, name, device }) => {
  const label = `${name} no press`;
  if (!wanted(label)) return;
  const say = Object.assign(part(label), { label });
  const visitor = await openWithOldYes(browser, device);
  const { context, page, sent } = visitor;
  await context.addInitScript(refuse, 'page');
  await openPolicy(page);
  await whatItSays(page, say, YES_NOT_USED);
  const pressed = page.locator('#cookies-valg [aria-pressed="true"]');
  say('and marks no answer', (await pressed.count()) === 0);
  await nothingIsCounted(visitor, null, say);
  say('nothing at all was counted', counted() === '{}' && !sent.length, sent);
  await context.close();
};

const aBrowserThatWorks = async ({ browser, name, device }) => {
  const label = `${name} works`;
  if (!wanted(label)) return;
  const say = part(label);
  const { context, page } = await openWithOldYes(browser, device);
  await context.addInitScript(noteWrites);
  const listener = await context.newPage();
  await listener.goto(`${base}/404.html`);
  await listener.evaluate(() => {
    window.heard = [];
    addEventListener('storage', event => window.heard.push(event.key));
  });
  const stored = tab =>
    tab.evaluate(
      key => [
        localStorage.getItem(key),
        Object.keys(localStorage).filter(one => one.includes('samtykke')).length,
        sessionStorage.getItem(key),
      ],
      KEY,
    );
  const before = JSON.stringify(await stored(listener));
  const hear = async act => {
    await listener.evaluate(() => (window.heard = []));
    await act();
    const heard = await listener.evaluate(() => window.heard);
    return heard.filter(key => key.startsWith(KEY)).join();
  };
  for (const [where, times] of [
    ['/indeks/', 2],
    ['/taarnet/', 0],
    ['/', 2],
  ]) {
    const heard = await hear(async () => {
      await page.goto(`${base}${where}`);
      await page.waitForTimeout(3500);
    });
    say(`${where} leaves the answer as it was`, JSON.stringify(await stored(page)) === before);
    const trial = Array(times).fill(TRIAL).join();
    say(`${where} is heard ${times} times in another tab`, heard === trial, heard);
  }
  const leaving = await hear(async () => {
    await page.keyboard.type('bmo');
    await page.waitForTimeout(600);
    await page.goto(`${base}/404.html`);
    await page.waitForTimeout(1500);
  });
  say(
    'leaving it after something was used is heard twice',
    leaving === `${TRIAL},${TRIAL}`,
    leaving,
  );
  say('and what was used is counted', server.counts()['brug:disco'] === 1, counted());
  const writes = await writesIn(page);
  const touched = writes.filter(one => one.endsWith(` ${KEY}`));
  say('no trial writes the answer itself', writes.length === 6 && !touched.length, writes);
  say('and none is left behind', writes.at(-1) === `remove ${TRIAL}`, writes);
  const { 'side:indeks': index, 'side:forside': front } = server.counts();
  say('and the pages are counted', index === 1 && front === 1, counted());
  await context.close();
};

/** The tab was opened while saving worked, and is still open when the no is given in another. */
const aNoInAnotherTab = async ({ browser, name, device }) => {
  const label = `${name} older tab`;
  if (!wanted(label)) return;
  const say = part(label);
  const { context, page: older, sent } = await openWithOldYes(browser, device);
  await older.goto(`${base}/`);
  await older.waitForTimeout(3500);
  say('the older tab counted before', server.counts()['side:forside'] === 1, counted());
  await older.keyboard.type('bmo');
  await older.waitForTimeout(600);
  const page = await context.newPage();
  await openPolicy(page);
  await context.addInitScript(refuse, 'tab');
  for (const tab of [older, page]) await tab.evaluate(refuse, 'tab');
  await page.locator('#cookies-valg').getByRole('button', { name: 'Nej tak' }).click();
  await page.waitForTimeout(500);
  const [before, start] = [counted(), sent.length];
  await older.bringToFront();
  await useTheMapInItsFrame(older, say);
  await older.goto(`${base}/404.html`);
  await older.waitForTimeout(1500);
  const isQuiet = counted() === before && sent.length === start;
  say('it sends nothing after the no', isQuiet, [sent.slice(start), counted()]);
  await context.close();
};

/** Another tab finds out that saving works again, and the tab with the no saves it then. */
const savingWorksAgain = async ({ browser, name, device }) => {
  const label = `${name} works again`;
  if (!wanted(label)) return;
  const say = part(label);
  const { context, page: older } = await openWithOldYes(browser, device);
  await older.goto(`${base}/`);
  await older.waitForTimeout(3500);
  await older.keyboard.type('bmo');
  await older.waitForTimeout(600);
  const page = await context.newPage();
  await openPolicy(page);
  for (const tab of [older, page]) await tab.evaluate(refuse, 'tab');
  await answer(page, 'Nej tak');
  const saved = () => older.evaluate(key => JSON.parse(localStorage.getItem(key)).valg, KEY);
  say('the older yes is stuck', (await saved()) === 'ja');
  for (const tab of [older, page]) await tab.evaluate(() => window.heal());
  await older.bringToFront();
  await older.goto(`${base}/404.html`);
  await older.waitForTimeout(1000);
  const now = await saved();
  say('the no is saved after a trial in the older tab', now === 'nej', now);
  const status = await page.locator('#cookies-valg .valg-status').innerText();
  say('and the policy says so', /^Du sagde nej den/.test(status), status);
  const before = counted();
  const later = await context.newPage();
  for (const tab of [older, later]) {
    await tab.goto(`${base}/indeks/`);
    await tab.waitForTimeout(3500);
  }
  say('the next page and a new tab count nothing', counted() === before, [before, counted()]);
  await context.close();
};

/** A tab can still see the older yes for a moment after the no in another, and tries to save then. */
const seeTheOldYes = ([key, yes]) => {
  const { getItem } = Storage.prototype;
  Storage.prototype.getItem = function (name) {
    return this === localStorage && name === key ? yes : getItem.call(this, name);
  };
};

/** One tab tries to save, before or after the no in the other, which is closed right after it. */
const twoTabsAtOnce = async ({ browser, name, device }, order) => {
  const label = `${name} two tabs, trial ${order}`;
  if (!wanted(label)) return;
  const say = part(label);
  const { context, page } = await openWithOldYes(browser, device);
  await context.addInitScript(noteWrites);
  const older = await context.newPage();
  await older.goto(`${base}/`);
  await older.waitForTimeout(3500);
  const yes = await older.evaluate(key => localStorage.getItem(key), KEY);
  await older.keyboard.type('bmo');
  await older.waitForTimeout(600);
  await openPolicy(page);
  await older.evaluate(seeTheOldYes, [KEY, yes]);
  const triesSoFar = (await writesIn(older)).length;
  const sayNo = async () => {
    await page.locator('#cookies-valg').getByRole('button', { name: 'Nej tak' }).click();
    await page.close();
  };
  const leave = () => older.goto(`${base}/404.html`);
  for (const act of order === 'first' ? [leave, sayNo] : [sayNo, leave]) await act();
  await older.waitForTimeout(800);
  const tries = (await writesIn(older)).slice(triesSoFar);
  say('the older tab tried to save', tries.length === 2, tries);
  const kept = await older.evaluate(key => JSON.parse(localStorage.getItem(key))?.valg, KEY);
  say('the no is what is left', kept === 'nej', kept);
  const trial = await older.evaluate(key => localStorage.getItem(key), TRIAL);
  say('and nothing of the trial', trial === null, trial);
  await context.close();
};

const theCard = async ({ browser, name, cardDevice }, state) => {
  const label = `${name} ${state} card`;
  if (!wanted(label)) return;
  const say = part(label);
  const { context, page } = await openWithOldYes(browser, cardDevice);
  await context.addInitScript(refuse, state);
  await page.goto(`${base}/indeks/`);
  await page.locator('[data-samtykke]').click();
  const card = page.locator('section.samtykke');
  await card.waitFor();
  await page.waitForTimeout(800);
  const status = card.locator('.samtykke-status');
  const aloneIn = () => lonelyLastWords(page, '.samtykke-status');
  const first = await status.innerText();
  const lone = await aloneIn();
  say('the card says that the yes is not used', YES_NOT_USED.test(first), first);
  await page.screenshot({ path: path.join(SHOTS, `${label.replaceAll(' ', '-')}-yes.png`) });
  await card.getByRole('button', { name: 'Nej tak' }).click();
  await page.waitForTimeout(700);
  const said = (await card.isVisible()) ? await status.innerText() : '';
  say('the card stays and tells about the no', NO_NOT_SAVED.test(said), said);
  lone.push(...(await aloneIn()));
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

const wide = { viewport: { width: 1280, height: 800 }, userAgent: CHROME };
const small = { ...devices['iPhone 13'], viewport: { width: 320, height: 568 } };
const STEPS = [
  ...['gone', 'tab', 'page'].map(state => run => aNoInABrokenBrowser(run, state)),
  ...['tab', 'page'].map(state => run => aNoWhenItBreaksLater(run, state)),
  aSavedYes,
  aLostYes,
  aNewerYesInAnotherTab,
  noAnswerAtAll,
  aBrowserThatWorks,
  aNoInAnotherTab,
  savingWorksAgain,
  ...['first', 'last'].map(order => run => twoTabsAtOnce(run, order)),
  ...['tab', 'page'].map(state => run => theCard(run, state)),
];
for (const [engine, name, cardDevice] of [
  [chromium, 'chromium', wide],
  [webkit, 'webkit', small],
]) {
  // What Chromium sends while a page is left carries the name of the browser, not of the page.
  const args = name === 'chromium' ? [`--user-agent=${CHROME}`] : [];
  const browser = await engine.launch({ args });
  for (const step of STEPS)
    try {
      await step({ browser, name, device: wide, cardDevice });
    } catch (error) {
      part(name)('no exception', false, error.stack);
    }
  await browser.close();
}
finish();

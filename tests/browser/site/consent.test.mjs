import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { comesTrue } from '../../support/comes-true.mjs';
import { overlaps, rectOf } from '../../support/geometry.mjs';
import { lonelyLastWords } from '../../support/last-line.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { serveCounting } from '../../support/site/stats-store.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const SHOTS = path.join(RESULTS, 'consent');
const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';

const { check, part, finish } = createSuite();
const server = await serveCounting();
const base = server.address;

const turnOnPrivacySignal = () =>
  Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {
    get: () => true,
    configurable: true,
  });

// Somebody who has seen the street before and has not yet answered about statistics.
const newPage = async (browser, { gpc, dark, ...device } = {}) => {
  const visitor = await openVisitor(browser, base, {
    device: { viewport: { width: 1280, height: 800 }, userAgent: CHROME, ...device },
    store: { 'bmo-rum': '1', 'bmo-by': '1' },
    first: true,
    dark,
  });
  if (gpc) await visitor.context.addInitScript(turnOnPrivacySignal);
  const sent = [];
  visitor.page.on('request', request => {
    const { pathname } = new URL(request.url());
    if (pathname.endsWith('/api/stat.php') || pathname.endsWith('/api/samtykke.php'))
      sent.push({
        url: pathname,
        body: request.postData() ?? '',
        frame: request.frame()?.parentFrame() ? 'ramme' : 'side',
      });
  });
  return { ...visitor, sent };
};

const CARD = 'section.samtykke';
const card = page => page.locator(CARD);
const cardShows = async page => (await card(page).count()) > 0 && (await card(page).isVisible());
const npc = page => page.locator('.dialogue').filter({ has: page.locator('.dialogue-knap') });
const choice = page => page.locator('#cookies-valg');
const answer = (scope, name) => scope.getByRole('button', { name });

const shot = async (page, name) => {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), caret: 'initial' });
  await page.waitForTimeout(100);
};

const waitNpc = async (page, timeout = 15_000) => {
  const there = await comesTrue(
    page.waitForSelector('.dialogue:not(.vent) .dialogue-knap', { timeout }),
  );
  if (there) await page.waitForTimeout(400);
  return there;
};

const settledCard = async (page, timeout) => {
  await page.waitForSelector('section.samtykke:not([hidden]):not(.vent)', { timeout });
  await page.waitForFunction(
    () =>
      document
        .querySelector('section.samtykke')
        .getAnimations({ subtree: true })
        .every(animation => animation.playState !== 'running'),
    null,
    { timeout: 3000 },
  );
};

const waitCard = (page, timeout = 12_000) => comesTrue(settledCard(page, timeout));

const sameSize = (a, b) =>
  a && b && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1;

const openPolicy = async (page, pause) => {
  await page.locator('.mini .pol').click();
  await page.waitForSelector('#privat:not([hidden])', { timeout: 3000 });
  await page.waitForTimeout(pause);
};

const theQuestion = async (page, say) => {
  const box = npc(page);
  const yes = answer(box, 'Ja tak');
  const no = answer(box, 'Nej tak');
  const [a, b] = [await yes.boundingBox(), await no.boundingBox()];
  say('both answers are the same size', sameSize(a, b), [a, b]);
  say('both answers sit in one row', a && b && Math.abs(a.y - b.y) < 1);
  const colours = await Promise.all(
    [yes, no].map(button =>
      button.evaluate(el => getComputedStyle(el).backgroundColor + getComputedStyle(el).color),
    ),
  );
  say('both answers look the same', colours[0] === colours[1], colours.join(' / '));
  say('both answers are at least 44 px tall', a && a.height >= 44, a?.height);
  say(
    'neither answer is focused when the box opens',
    await page.evaluate(() => !document.activeElement?.classList.contains('dialogue-knap')),
  );
  const text = await box.evaluate(el => el.textContent);
  const said = [
    /Må vi tælle med/,
    /hvor mange der kigger forbi/,
    /kun holdet bag siden/,
    /altid ændre dit valg/,
    /Læs mere/,
  ];
  say(
    'Tælleren says what, who and how to change it',
    said.every(line => line.test(text)),
    text,
  );
  say('only the two answers count', (await box.locator('.dialogue-knap').count()) === 2);
};

const fitsTheScreen = async (page, say, sent) => {
  const fit = await npc(page).boundingBox();
  const { width, height } = page.viewportSize();
  say(
    'the box fits on screen',
    fit && fit.x >= 0 && fit.x + fit.width <= width && fit.y + fit.height <= height,
    fit,
  );
  say(
    'no sideways scroll',
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  say('nothing is sent while Tælleren asks', !sent.length, sent);
};

const readMoreAndEscape = async (page, say, sent) => {
  await npc(page).getByRole('link', { name: 'Læs mere' }).click();
  await page.waitForTimeout(1500);
  say(
    'Læs mere opens the policy on the Cookies tab',
    (await page.locator('#privat-statistik').isVisible()) &&
      (await page.locator('#fane-cookies').getAttribute('aria-selected')) === 'true',
  );
  const aside = page.locator('.dialogue').first();
  say(
    'Tælleren steps aside while the policy is open',
    await aside.evaluate(el => el.classList.contains('vent') && el.inert),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  say('Tælleren is back when the policy closes', await waitNpc(page, 4000));
  // The newsletter card comes after ten seconds on the page, unless something else is asking.
  await page.waitForTimeout(8500);
  say('the newsletter card waits while Tælleren asks', await page.locator('#nyhed').isHidden());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  say('Escape closes the box', (await npc(page).count()) === 0);
  say(
    'Escape is not an answer',
    (await page.evaluate(() => localStorage.getItem('bmo-samtykke'))) === null && !sent.length,
    sent,
  );
};

const asking = async (browser, { say, device }) => {
  const { context, page, sent } = await newPage(browser, device);
  await page.goto(`${base}/`);
  await page.waitForTimeout(1200);
  say('nothing is sent before an answer', !sent.length, sent);
  say('Tælleren asks on the front page', await waitNpc(page));
  await theQuestion(page, say);
  await fitsTheScreen(page, say, sent);
  await shot(page, `${say.label}-forside`);
  await readMoreAndEscape(page, say, sent);
  await context.close();
};

const sayNo = async (page, say, sent) => {
  await page.goto(`${base}/`);
  await waitNpc(page);
  await answer(npc(page), 'Nej tak').click();
  await page.waitForTimeout(800);
  say('Nej tak closes the question', (await npc(page).count()) === 0);
  say('Nej tak sends nothing', !sent.length, sent);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('bmo-samtykke')));
  say('the answer is remembered', stored.valg === 'nej');
  await page.reload();
  await page.waitForTimeout(3000);
  say('no question after an answer', !(await cardShows(page)) && (await npc(page).count()) === 0);
  say(
    'the footer has no separate cookie button',
    (await page.locator('.mini .stat, .mini [data-samtykke]').count()) === 0,
  );
  say(
    'the shield is named Privatliv og cookies',
    (await page.locator('.mini .pol').getAttribute('aria-label')) === 'Privatliv og cookies',
  );
};

const theAnswerInThePolicy = async (page, say) => {
  const settings = await choice(page).innerText();
  say(
    'the policy shows the current answer first',
    /Cookies og statistik/.test(settings) && /Du sagde nej den/.test(settings),
    settings,
  );
  const pressed = name => answer(choice(page), name).getAttribute('aria-pressed');
  say(
    'the current answer is marked',
    (await pressed('Nej tak')) === 'true' && (await pressed('Ja tak')) === 'false',
  );
  const [a, b] = [
    await answer(choice(page), 'Ja tak').boundingBox(),
    await answer(choice(page), 'Nej tak').boundingBox(),
  ];
  say("the policy's answers are the same size", sameSize(a, b) && a.height >= 44, [a, b]);
  const top = await choice(page).boundingBox();
  say(
    'the choice is on the first screen',
    top && top.y + top.height <= page.viewportSize().height,
    top,
  );
  say(
    'the policy opens on the Privatliv tab',
    (await page.locator('#privat-tekst').isVisible()) &&
      (await page.locator('#cookie-tekst').isHidden()),
  );
};

const theTabs = async (page, say, phone) => {
  await page.locator('#fane-cookies').click();
  await page.waitForTimeout(500);
  say(
    'the Cookies tab shows the cookie policy',
    (await page.locator('#privat-statistik').isVisible()) &&
      (await page.locator('#privat-tekst').isHidden()) &&
      (await page.locator('#fane-cookies').getAttribute('aria-selected')) === 'true',
  );
  const rings = await page
    .locator('#cookies-valg button, .faner button')
    .evaluateAll(list =>
      list.map(item => getComputedStyle(item).outlineStyle).filter(style => style !== 'none'),
    );
  say('no ring on the marked answer or the tabs after a click', !rings.length, rings.join());
  await shot(page, `${say.label}-cookies`);
  if (phone) return;
  await page.locator('#fane-cookies').focus();
  await page.keyboard.press('ArrowLeft');
  say(
    'arrow keys move between the tabs',
    await page.evaluate(
      () =>
        document.activeElement?.id === 'fane-privatliv' &&
        document.activeElement.getAttribute('aria-selected') === 'true' &&
        !document.querySelector('#privat-tekst').hidden,
    ),
  );
};

const changingItInThePolicy = async (page, say) => {
  await page.goto('about:blank');
  await page.goto(`${base}/#cookies`);
  await page.waitForSelector('#privat:not([hidden])', { timeout: 4000 });
  await page.waitForTimeout(1500);
  say(
    '/#cookies opens the Cookies tab',
    (await page.locator('#fane-cookies').getAttribute('aria-selected')) === 'true',
  );
  await answer(choice(page), 'Ja tak').click();
  await page.waitForTimeout(1000);
  const records = () => server.records().join();
  say('Ja tak in the policy records the yes', records() === 'ja|1', records());
  say(
    'the policy shows the new answer',
    /Du sagde ja den/.test(await page.locator('#cookies-valg .valg-status').innerText()) &&
      (await answer(choice(page), 'Ja tak').getAttribute('aria-pressed')) === 'true',
  );
  say('the policy stays open after an answer', await page.locator('#privat').isVisible());
  await answer(choice(page), 'Nej tak').click();
  await page.waitForTimeout(800);
  say('Nej tak in the policy withdraws it', records() === 'ja|1,nej|1', records());
};

const aNo = async (browser, { say, device, phone }) => {
  const { context, page, troubles, sent } = await newPage(browser, device);
  await sayNo(page, say, sent);
  await openPolicy(page, 1800);
  await theAnswerInThePolicy(page, say);
  await shot(page, `${say.label}-valg`);
  await theTabs(page, say, phone);
  await page.keyboard.press('Escape');
  await comesTrue(page.waitForSelector('#privat', { state: 'hidden', timeout: 3000 }));
  say('Escape closes the policy', await page.locator('#privat').isHidden());
  say('still nothing sent', !sent.length && !Object.keys(server.counts()).length, sent);
  say('no page errors after a no', !troubles.length, troubles);
  await changingItInThePolicy(page, say);
  await context.close();
};

const theFirstPageCounts = async (page, say, sent, phone) => {
  const record = sent.filter(item => item.url === '/api/samtykke.php');
  const views = sent.filter(item => item.url === '/api/stat.php');
  say(
    'Ja tak stores one consent record',
    record.length === 1 && /"valg":"ja"/.test(record[0].body) && server.records().join() === 'ja|1',
    JSON.stringify(record) + server.records(),
  );
  say(
    'the record id is not sent with statistics',
    views.every(item => !item.body.includes(JSON.parse(record[0]?.body ?? '{}').id)),
  );
  const counts = server.counts();
  say('Ja tak counts this page', views.length === 1 && counts['side:forside'] === 1, counts);
  say(
    'a direct visit counts as a visit',
    counts['kilde:direkte'] === 1 && counts['besoeg:'] === 1,
    counts,
  );
  say('the device is right', counts[`enhed:${phone ? 'telefon' : 'computer'}`] === 1, counts);
};

const theNextPage = async (page, say, phone) => {
  // Typing bmo starts the disco, which is counted when the page is left.
  if (!phone) {
    await page.keyboard.type('bmo');
    await page.waitForTimeout(400);
  }
  await page.goto(`${base}/indeks/`, { referer: `${base}/` });
  await page.waitForTimeout(2500);
  const counts = server.counts();
  say(
    'the next page counts as a view, not a visit',
    counts['side:indeks'] === 1 && counts['besoeg:'] === 1,
    counts,
  );
  if (!phone) say('the disco is sent when the page is left', counts['brug:disco'] === 1, counts);
  say('no popup on the next page after a yes', !(await cardShows(page)));
};

const withdrawing = async (page, say) => {
  await page.locator('[data-samtykke]').click();
  await waitCard(page);
  say(
    'the index page control opens the card',
    /Du sagde ja den/.test(await card(page).innerText()),
  );
  await answer(card(page), 'Nej tak').click();
  await page.waitForTimeout(800);
  const records = server.records().join();
  say('withdrawing is recorded', records === 'ja|1,nej|1', records);
  const before = JSON.stringify(server.counts());
  await page.goto(`${base}/regnskab/`, { referer: `${base}/indeks/` });
  await page.waitForTimeout(2500);
  say(
    'after withdrawing nothing more is counted',
    JSON.stringify(server.counts()) === before,
    server.counts(),
  );
};

const aYes = async (browser, { say, device, phone }) => {
  server.reset();
  const { context, page, troubles, sent } = await newPage(browser, device);
  await page.goto(`${base}/`);
  await waitNpc(page);
  await answer(npc(page), 'Ja tak').click();
  await page.waitForTimeout(1200);
  await theFirstPageCounts(page, say, sent, phone);
  await theNextPage(page, say, phone);
  await withdrawing(page, say);
  say('no page errors after a yes', !troubles.length, troubles);
  await context.close();
};

const saveNothing = alsoKeep => {
  const refuse = () => {
    throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  };
  Storage.prototype.setItem = refuse;
  if (alsoKeep) Storage.prototype.removeItem = refuse;
};

const leftOverYes = async (page, say, keepsYes) => {
  const status = await page.locator('#cookies-valg .valg-status').innerText();
  const told = /browser kan ikke gemme dit nej/.test(status);
  const yesLeft = await page.evaluate(() => localStorage.getItem('bmo-samtykke') !== null);
  say('the older yes is gone unless the browser holds on to it', yesLeft === keepsYes);
  say('the visitor hears it when the yes is still there', told === keepsYes, status);
};

const aNoThatCannotBeSaved = async (browser, { say, device, phone }) => {
  for (const keepsYes of [false, true]) {
    server.reset();
    const { context, page, troubles } = await newPage(browser, device);
    await page.goto(`${base}/#cookies`);
    await page.waitForSelector('#privat:not([hidden])', { timeout: 4000 });
    await page.waitForTimeout(1500);
    await answer(choice(page), 'Ja tak').click();
    await page.waitForTimeout(800);
    await page.evaluate(saveNothing, keepsYes);
    await answer(choice(page), 'Nej tak').click();
    await page.waitForTimeout(800);
    const pressed = await answer(choice(page), 'Nej tak').getAttribute('aria-pressed');
    say('a no that cannot be saved is shown as the answer', pressed === 'true');
    say('and is recorded', server.records().join() === 'ja|1,nej|1', server.records());
    await leftOverYes(page, say, keepsYes);
    await shot(page, `${say.label}-ikke-gemt-${keepsYes ? 'ja-bliver' : 'ja-vaek'}`);
    const before = JSON.stringify(server.counts());
    await page.keyboard.press('Escape');
    await comesTrue(page.waitForSelector('#privat', { state: 'hidden', timeout: 3000 }));
    if (!phone) await page.keyboard.type('bmo');
    await page.waitForTimeout(400);
    await page.goto(`${base}/404.html`);
    await page.waitForTimeout(1500);
    const after = JSON.stringify(server.counts());
    say('nothing more is counted after it', after === before, after);
    say('no page errors after it', !troubles.length, troubles);
    await context.close();
  }
};

const theWarningInTheCard = async (browser, { say, device, phone }) => {
  server.reset();
  const { context, page } = await newPage(browser, {
    ...device,
    ...(phone ? { viewport: { width: 320, height: 568 } } : {}),
  });
  await page.goto(`${base}/indeks/`);
  await page.locator('[data-samtykke]').click();
  await waitCard(page);
  await answer(card(page), 'Ja tak').click();
  await page.waitForTimeout(800);
  await page.evaluate(saveNothing, true);
  await page.locator('[data-samtykke]').click();
  await waitCard(page);
  await answer(card(page), 'Nej tak').click();
  await page.waitForTimeout(600);
  const said = (await cardShows(page)) ? await card(page).innerText() : '';
  say('the card stays and tells it', /browser kan ikke gemme dit nej/.test(said), said);
  const lone = await lonelyLastWords(page, '.samtykke-status');
  say('no word of it stands alone on a line', !lone.length, lone);
  await shot(page, `${say.label}-ikke-gemt-kort`);
  await card(page).locator('.samtykke-luk').click();
  await page.waitForTimeout(600);
  say('and closes on the cross', !(await cardShows(page)));
  await context.close();
};

const theBrowsersSignal = async (browser, { say, device }) => {
  server.reset();
  const { context, page, sent } = await newPage(browser, { ...device, gpc: true });
  await page.goto(`${base}/`);
  await page.waitForTimeout(4000);
  say('Global Privacy Control means no popup', !(await cardShows(page)));
  await openPolicy(page, 1500);
  say(
    "the policy explains the browser's signal",
    /Din browser beder om ikke at blive talt med/.test(await choice(page).innerText()),
  );
  say('and offers no answers', await answer(choice(page), 'Ja tak').isHidden());
  say('Global Privacy Control sends nothing', !sent.length, sent);
  await context.close();
};

const whereTheCardSits = async (page, say) => {
  const dock = await rectOf(page, 'nav.knapper');
  const credits = await rectOf(page, '.kredit');
  const popup = await rectOf(page, CARD);
  say("the popup sits above the map's buttons", popup.bottom <= dock.top + 1, [popup, dock]);
  say('the popup leaves the credits and cookie button free', !overlaps(popup, credits), [
    popup,
    credits,
  ]);
  const button = await page.locator('.kredit [data-samtykke]').boundingBox();
  const spans = await page.evaluate(() =>
    [...document.querySelectorAll('.dok button')]
      .filter(one => one.offsetParent)
      .map(one => [one.getBoundingClientRect().left, one.getBoundingClientRect().right]),
  );
  say("the map's cookie button is visible", button && button.width >= 20, button);
  say(
    "the map's dock buttons do not overlap",
    spans.every((span, i) => i === 0 || span[0] >= spans[i - 1][1] - 1.1),
    spans,
  );
};

const onTheMap = async (browser, { say, device }) => {
  server.reset();
  const { context, page, troubles, sent } = await newPage(browser, device);
  await page.goto(`${base}/kort/`);
  say('the popup appears on the map', await waitCard(page, 15_000));
  await whereTheCardSits(page, say);
  await page.goto(`${base}/indeks/`);
  await page.waitForTimeout(3000);
  say('an ignored popup does not come back in the same session', !(await cardShows(page)));
  say('ignoring sends nothing', !sent.length, sent);
  await page.goto(`${base}/kort/`);
  await page.locator('.kredit [data-samtykke]').click();
  say("the map's cookie button opens the card", await waitCard(page));
  await answer(card(page), 'Ja tak').click();
  await page.waitForTimeout(1200);
  say('a yes on the map counts the map', server.counts()['side:kort'] === 1, server.counts());
  const others = troubles.filter(text => !/tiles|pmtiles|Failed to load resource/.test(text));
  say('no page errors on the map', !others.length, troubles);
  await context.close();
};

const theMapInTheStreet = async (browser, { say, device }) => {
  server.reset();
  const { context, page, sent } = await newPage(browser, device);
  await page.goto(`${base}/`);
  await waitNpc(page);
  await answer(npc(page), 'Ja tak').click();
  await page.waitForTimeout(2200);
  await comesTrue(
    page.waitForFunction(() => !document.querySelector('.dialogue'), null, { timeout: 15_000 }),
  );
  await page.locator('a[href="kort/"]').first().click();
  await page.waitForTimeout(6000);
  const frame = page
    .frames()
    .find(item => item.url().includes('/kort/') && item !== page.mainFrame());
  say('the map opens in its frame', Boolean(frame));
  say(
    'no popup inside the map frame',
    frame ? (await frame.locator('section.samtykke').count()) === 0 : false,
  );
  say(
    'the map frame sends no page view',
    !sent.some(item => item.frame === 'ramme') && !server.counts()['side:kort'],
    sent,
  );
  await page.goto(`${base}/indeks/`, { referer: `${base}/` });
  await page.waitForTimeout(2000);
  say(
    'opening the map from the front page counts as use',
    server.counts()['brug:kort'] === 1,
    server.counts(),
  );
  await context.close();
};

const atNight = async (browser, { say, device, phone }) => {
  const { context, page } = await newPage(browser, {
    ...device,
    dark: true,
    ...(phone ? { viewport: { width: 320, height: 568 } } : {}),
  });
  await page.goto(`${base}/`);
  await waitNpc(page);
  const box = await npc(page).boundingBox();
  const { width } = page.viewportSize();
  say(
    `dark, ${width} px: Tælleren's box fits`,
    box && box.x >= 0 && box.x + box.width <= width && box.y >= 0,
    box,
  );
  await shot(page, `${say.label}-moerk`);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`${base}/kort/`);
  await waitCard(page, 15_000);
  const paper = await card(page)
    .locator('.samtykke-kort')
    .evaluate(el => getComputedStyle(el).backgroundColor);
  say("dark: the map's card uses the night palette", paper === 'rgb(30, 40, 67)');
  await shot(page, `${say.label}-kort`);
  await page.goto(`${base}/regnskab/`);
  await page.locator('[data-samtykke]').click();
  say('the Wrapped control opens the card', await waitCard(page));
  await context.close();
};

const suite = async (engine, label, phone) => {
  const browser = await engine.launch(phone ? {} : { args: [`--user-agent=${CHROME}`] });
  const say = Object.assign(part(label), { label });
  const device = phone
    ? { ...devices['iPhone 13'], userAgent: devices['iPhone 13'].userAgent }
    : {};
  const run = { say, device, phone };
  server.reset();
  const steps = [
    asking,
    aNo,
    aYes,
    aNoThatCannotBeSaved,
    theWarningInTheCard,
    theBrowsersSignal,
    onTheMap,
  ];
  if (!phone) steps.push(theMapInTheStreet);
  steps.push(atNight);
  try {
    for (const step of steps) await step(browser, run);
  } finally {
    await browser.close();
  }
};

try {
  await suite(chromium, 'chromium', false);
  await suite(webkit, 'webkit-iphone', true);
} catch (error) {
  check('no exception', false, error?.stack ?? error);
}
finish();

import path from 'node:path';
import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { lonelyLastWords } from '../../../support/last-line.mjs';
import { serveCounting } from '../../../support/site/stats-store.mjs';
import {
  check,
  finish,
  shots,
  CHROME,
  BODY_START,
  newPage,
  box,
  stored,
  shape,
  ask,
  result,
  waitBox,
  waitResult,
  boxes,
  openBox,
  layout,
} from './common.mjs';

async function firstPage(label, browser, server, opts, phone) {
  server.reset();
  const { context, page, problems, sent } = await newPage(browser, server.address, opts);
  const base = server.address;
  await asksNothingYet(label, { page, sent }, base, phone);
  await closedByEscape(label, { page, sent });
  await answeredNo(label, { page, sent, problems });
  await context.close();
}

async function asksNothingYet(label, { page, sent }, base, phone) {
  check(`${label}: the box opens`, await openBox(page, base));
  check(`${label}: nothing is sent before an answer`, sent.length === 0, JSON.stringify(sent));
  check(
    `${label}: it is a labelled dialog`,
    (await box(page).getAttribute('role')) === 'dialog' &&
      (await page.locator('#' + (await box(page).getAttribute('aria-labelledby'))).innerText()) ===
        'Tælleren',
  );
  const full = await box(page)
    .locator('.dialogue-tekst')
    .evaluate(el => el.textContent);
  check(
    `${label}: the whole text is in the page`,
    full.startsWith(BODY_START) &&
      /Cookies og statistik\.$/.test(full) &&
      (await box(page).locator('.dialogue-titel').innerText()) === 'Må vi tælle med?',
    full,
  );
  const words = await page.evaluate(async () => {
    const consent = await import('/assets/js/privacy/consent.js');
    return consent.consentWords;
  });
  check(
    `${label}: the words are the card's words`,
    full === words.body &&
      words.yes === 'Ja tak' &&
      words.no === 'Nej tak' &&
      words.more === 'Læs mere' &&
      words.heading === 'Må vi tælle med?',
  );
  check(
    `${label}: focus sits on the box`,
    await box(page).evaluate(el => document.activeElement === el),
  );
  const pressed = await box(page)
    .locator('.dialogue-knap')
    .evaluateAll(list => list.map(el => el.matches(':focus') || el.hasAttribute('aria-pressed')));
  check(
    `${label}: neither answer is focused or selected`,
    pressed.every(value => !value),
  );
  await layout(label, page, phone);
  const link = await box(page).getByRole('link', { name: 'Læs mere' }).getAttribute('href');
  check(`${label}: Læs mere points where the card's link points`, link === '/#cookies', link);
  check(`${label}: one box at a time`, (await boxes(page)) === 1);
  const portrait = await box(page).locator('.dialogue-portraet').count();
  const sheetText = await page.evaluate(() =>
    fetch(
      document.querySelector('use[href*="gade.svg"]')?.getAttribute('href')?.split('#')[0] ??
        '/assets/gade.svg?v=1',
    )
      .then(r => r.text())
      .catch(() => ''),
  );
  check(
    `${label}: the portrait shows when its symbol exists`,
    portrait === (sheetText.includes('id="taeller"') ? 1 : 0),
    `${portrait}`,
  );
}

async function closedByEscape(label, { page, sent }) {
  await page.keyboard.press('Escape');
  check(`${label}: Escape resolves null`, (await waitResult(page)) === 'null', await result(page));
  await page.waitForTimeout(400);
  check(`${label}: Escape closes the box`, (await boxes(page)) === 0);
  check(`${label}: Escape stores nothing`, (await stored(page)) === null);
  await page.waitForTimeout(600);
  check(`${label}: Escape sends nothing`, sent.length === 0, JSON.stringify(sent));
  await ask(page);
  check(`${label}: Tælleren can be asked again after a close`, await waitBox(page));
  check(
    `${label}: nothing is counted while the box waits`,
    sent.length === 0,
    JSON.stringify(sent),
  );
}

async function answeredNo(label, { page, sent, problems }) {
  await box(page).getByRole('button', { name: 'Nej tak' }).click();
  check(`${label}: Nej tak resolves nej`, (await waitResult(page)) === 'nej', await result(page));
  check(
    `${label}: Nej tak stores nej`,
    (await stored(page))?.valg === 'nej' && !(await stored(page)).id,
  );
  await page.waitForTimeout(700);
  const thanks = await box(page).count();
  const said = thanks
    ? await box(page)
        .locator('.dialogue-tekst')
        .evaluate(el => el.textContent)
    : '';
  check(
    `${label}: Tælleren says the Nej tak line`,
    said === 'Helt i orden. Du bliver ikke talt.',
    said,
  );
  check(
    `${label}: the thanks box has no answers`,
    thanks === 1 && (await box(page).locator('.dialogue-knap').count()) === 0,
  );
  await page.waitForTimeout(2600);
  check(`${label}: the thanks box closes by itself`, (await boxes(page)) === 0);
  check(`${label}: Nej tak sends nothing`, sent.length === 0, JSON.stringify(sent));
  const before = await stored(page);
  await ask(page);
  check(
    `${label}: an answered question resolves at once without a box`,
    (await waitResult(page, 1000)) === 'nej' && (await boxes(page)) === 0,
  );
  check(
    `${label}: the stored answer did not change`,
    JSON.stringify(await stored(page)) === JSON.stringify(before),
  );
  check(
    `${label}: no page errors or violations after a no`,
    problems.length === 0 && (await page.evaluate(() => window.__violations.length)) === 0,
    problems.join(' | '),
  );
}

async function answeredYes(label, browser, server, opts) {
  server.reset();
  const { context, page, sent } = await newPage(browser, server.address, opts);
  const base = server.address;
  await openBox(page, base);
  await box(page).getByRole('button', { name: 'Ja tak' }).click();
  check(`${label}: Ja tak resolves ja`, (await waitResult(page)) === 'ja', await result(page));
  await page.waitForTimeout(700);
  const said2 = (await box(page).count())
    ? await box(page)
        .locator('.dialogue-tekst')
        .evaluate(el => el.textContent)
    : '';
  check(`${label}: Tælleren says the Ja tak line`, said2 === 'Tak. Så tæller jeg dig med.', said2);
  await page.waitForTimeout(1200);
  const tellerSent = [...sent];
  const tellerStored = shape(await stored(page));
  check(
    `${label}: Ja tak records one consent and one view`,
    tellerSent.filter(line => line.includes('samtykke.php')).length === 1 &&
      tellerSent.filter(line => line.includes('stat.php')).length === 1,
    JSON.stringify(tellerSent),
  );
  check(
    `${label}: the server holds one ja`,
    server.records().join() === 'ja|1',
    server.records().join(),
  );
  await page.waitForTimeout(3000);
  check(`${label}: the thanks box is gone`, (await boxes(page)) === 0);
  await context.close();
  return { tellerSent, tellerStored };
}

/** The browser takes nothing in, so the yes is lost, and Tælleren may not say that it counts. */
async function yesThatIsNotSaved(label, browser, server, opts) {
  for (const width of [opts.viewport?.width ?? 1440, 320]) {
    server.reset();
    const small = { viewport: { width, height: 700 }, screen: { width, height: 700 } };
    const { context, page, sent } = await newPage(browser, server.address, { ...opts, ...small });
    await context.addInitScript(() => {
      const { setItem } = Storage.prototype;
      Storage.prototype.setItem = function (...given) {
        if (this === localStorage) throw new DOMException('no', 'QuotaExceededError');
        return setItem.apply(this, given);
      };
    });
    await openBox(page, server.address);
    await box(page).getByRole('button', { name: 'Ja tak' }).click();
    await page.waitForTimeout(700);
    const heard = await page.evaluate(() => {
      const now = document.activeElement;
      const text = document.getElementById(now.getAttribute('aria-describedby'))?.textContent;
      return `${now.getAttribute('role')} ${text}`;
    });
    const isTrue = /^dialog Jeg tæller dig ikke med, for din browser kan ikke gemme dit\svalg\.$/;
    check(
      `${label} ${width}: a screen reader gets the whole line at once`,
      isTrue.test(heard),
      heard,
    );
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(8500);
    const said = (await box(page).count()) ? await box(page).innerText() : '';
    const isStill = /Jeg tæller dig ikke med, for din browser kan ikke gemme dit\svalg\./.test(
      said,
    );
    check(`${label} ${width}: it stays after a key and 9 seconds`, isStill, said);
    const lone = await lonelyLastWords(page, '.dialogue-tekst');
    check(`${label} ${width}: and leaves no word alone on a line`, !lone.length, lone);
    await page.screenshot({ path: path.join(shots, `${label}-lost-yes-${width}.png`) });
    const views = sent.filter(line => line.includes('stat.php'));
    check(`${label} ${width}: and nothing is counted`, !views.length, views.join());
    if (isStill) await box(page).getByRole('button', { name: 'Luk' }).click();
    await page.waitForTimeout(600);
    check(`${label} ${width}: and Luk closes it`, isStill && (await boxes(page)) === 0);
    await context.close();
  }
}

async function sameAsTheCardYes(label, browser, server, opts, { tellerSent, tellerStored }) {
  server.reset();
  const { context, page, sent } = await newPage(browser, server.address, { ...opts, quiet: false });
  const base = server.address;
  await page.goto(`${base}/indeks/`);
  await page.waitForSelector('section.samtykke:not([hidden]):not(.vent)', { timeout: 12000 });
  await page.waitForTimeout(900);
  await page.locator('section.samtykke').getByRole('button', { name: 'Ja tak' }).click();
  await page.waitForTimeout(1500);
  check(
    `${label}: Tælleren stores what the card stores`,
    JSON.stringify(shape(await stored(page))) === JSON.stringify(tellerStored),
    `${JSON.stringify(shape(await stored(page)))} vs ${JSON.stringify(tellerStored)}`,
  );
  check(
    `${label}: Tælleren sends what the card sends`,
    JSON.stringify(sent) === JSON.stringify(tellerSent),
    `${JSON.stringify(sent)} vs ${JSON.stringify(tellerSent)}`,
  );
  await context.close();
}

async function cardAnswersNo(label, browser, server, opts) {
  server.reset();
  const { context, page } = await newPage(browser, server.address, { ...opts, quiet: false });
  const base = server.address;
  await page.goto(`${base}/indeks/`);
  await page.waitForSelector('section.samtykke:not([hidden]):not(.vent)', { timeout: 12000 });
  await page.waitForTimeout(900);
  await page.locator('section.samtykke').getByRole('button', { name: 'Nej tak' }).click();
  await page.waitForTimeout(800);
  const cardNo = shape(await stored(page));
  await ask(page);
  check(
    `${label}: an answer from the card means no box here`,
    (await waitResult(page, 1000)) === 'nej' && (await boxes(page)) === 0,
  );
  await context.close();
  return cardNo;
}

async function sameAsTheCardNo(label, browser, server, opts, cardNo) {
  server.reset();
  const { context, page } = await newPage(browser, server.address, opts);
  const base = server.address;
  await openBox(page, base);
  await box(page).getByRole('button', { name: 'Nej tak' }).click();
  await page.waitForTimeout(500);
  check(
    `${label}: Nej tak stores what the card stores`,
    JSON.stringify(shape(await stored(page))) === JSON.stringify(cardNo),
    JSON.stringify([shape(await stored(page)), cardNo]),
  );
  await context.close();
}

async function privacySignalAnswers(label, browser, server, opts) {
  server.reset();
  const { context, page, sent } = await newPage(browser, server.address, { ...opts, gpc: true });
  const base = server.address;
  await page.goto(`${base}/indeks/`);
  await ask(page);
  check(
    `${label}: a privacy signal resolves at once without a box`,
    (await waitResult(page, 1000)) === 'nej' && (await boxes(page)) === 0,
  );
  await page.waitForTimeout(500);
  check(
    `${label}: a privacy signal stores and sends nothing`,
    sent.length === 0 && (await stored(page)) === null,
    JSON.stringify(sent),
  );
  await context.close();
}

async function tapFinishes(label, browser, server, opts) {
  server.reset();
  const { context, page } = await newPage(browser, server.address, opts);
  const base = server.address;
  await openBox(page, base);
  await page.locator('.dialogue').click({ position: { x: 20, y: 120 } });
  const done = await box(page)
    .locator('.dialogue-rest')
    .evaluate(el => el.textContent.length);
  check(`${label}: a tap finishes the typing`, done === 0, done);
  await context.close();
}

async function behaviour(label, browser, server, opts, phone) {
  await firstPage(label, browser, server, opts, phone);
  const teller = await answeredYes(label, browser, server, opts);
  await yesThatIsNotSaved(label, browser, server, opts);
  await sameAsTheCardYes(label, browser, server, opts, teller);
  const cardNo = await cardAnswersNo(label, browser, server, opts);
  await sameAsTheCardNo(label, browser, server, opts, cardNo);
  await privacySignalAnswers(label, browser, server, opts);
  await tapFinishes(label, browser, server, opts);
}

async function keyboardSuite(label, browser, server) {
  server.reset();
  const { context, page, problems, sent } = await newPage(browser, server.address, {});
  await page.goto(`${server.address}/indeks/`);
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const button = document.createElement('button');
    button.id = 'before-box';
    button.textContent = 'x';
    document.body.append(button);
    button.focus();
  });
  await ask(page);
  await waitBox(page);
  check(
    `${label}: keyboard: focus moves to the box`,
    await box(page).evaluate(el => document.activeElement === el),
  );
  await page.keyboard.press('Tab');
  check(
    `${label}: keyboard: Tab reaches Læs mere first, above the answers`,
    (await page.evaluate(() => document.activeElement.textContent)) === 'Læs mere',
  );
  await page.keyboard.press('Tab');
  check(
    `${label}: keyboard: then Ja tak`,
    (await page.evaluate(() => document.activeElement.textContent)) === 'Ja tak',
  );
  await page.keyboard.press('Tab');
  check(
    `${label}: keyboard: then Nej tak`,
    (await page.evaluate(() => document.activeElement.textContent)) === 'Nej tak',
  );
  await page.keyboard.press('Escape');
  await waitResult(page);
  await page.waitForTimeout(400);
  check(
    `${label}: keyboard: focus returns to where it was`,
    await page.evaluate(() => document.activeElement?.id === 'before-box'),
  );
  await ask(page);
  await waitBox(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  check(`${label}: keyboard: Enter on Nej tak answers nej`, (await waitResult(page)) === 'nej');
  check(`${label}: keyboard: nothing sent`, sent.length === 0);
  check(`${label}: keyboard: no page errors`, problems.length === 0, problems.join(' | '));
  await context.close();
}

async function viewSuite(label, browser, server, opts, extra = {}) {
  server.reset();
  const { context, page, problems } = await newPage(browser, server.address, opts);
  await openBox(page, server.address);
  await page.waitForTimeout(2800);
  const phone = Boolean(opts.isMobile);
  await layout(label, page, phone);
  if (extra.dark)
    check(
      `${label}: dark: the box uses the night palette`,
      (await box(page).evaluate(el => getComputedStyle(el).backgroundColor)) === 'rgb(30, 40, 67)',
    );
  if (extra.reduce) {
    const rest = await box(page)
      .locator('.dialogue-rest')
      .evaluate(el => el.textContent.length);
    check(
      `${label}: reduced motion: no typing`,
      rest === 0 && (await box(page).evaluate(el => getComputedStyle(el).animationName)) === 'none',
    );
  }
  if (extra.shot) {
    await page.screenshot({ path: path.join(shots, `dialog-test-${extra.shot}.png`) });
  }
  check(
    `${label}: 0 page errors and 0 violations`,
    problems.length === 0 && (await page.evaluate(() => window.__violations.length)) === 0,
    problems.join(' | '),
  );
  await context.close();
}

async function typingSuite(label, browser, server) {
  server.reset();
  const { context, page } = await newPage(browser, server.address, {});
  await page.goto(`${server.address}/indeks/`);
  await ask(page);
  await page.waitForSelector('.dialogue');
  const first = await page.locator('.dialogue-skrevet').evaluate(el => el.textContent.length);
  await page.waitForTimeout(300);
  const mid = await page.locator('.dialogue-skrevet').evaluate(el => el.textContent.length);
  check(`${label}: the text types itself out`, mid > first && mid < 230, `${first} ${mid}`);
  check(
    `${label}: the full text is in the page while typing`,
    (await page.locator('.dialogue-tekst').evaluate(el => el.textContent)).length > 200,
  );
  await page.keyboard.press('x');
  const rest = await page.locator('.dialogue-rest').evaluate(el => el.textContent.length);
  check(`${label}: a key finishes the typing`, rest === 0, rest);
  await context.close();
}

async function fitSuite(label, browser, server, base) {
  for (const [width, height] of [
    [390, 664],
    [375, 667],
  ])
    for (const dark of [false, true])
      for (const portrait of [true, false]) {
        const name = `${label} ${width}x${height}${dark ? ' dark' : ''}${portrait ? '' : ' without portrait'}`;
        server.reset();
        const { context, page, problems } = await newPage(browser, server.address, {
          ...base,
          dark,
          viewport: { width, height },
          screen: { width, height },
        });
        if (!portrait)
          await page.route('**/assets/gade.svg*', async route => {
            const response = await route.fetch();
            const text = (await response.text()).replace(
              /<symbol id="taeller"[\s\S]*?<\/symbol>/,
              '',
            );
            await route.fulfill({ response, body: text });
          });
        await page.goto(`${server.address}/indeks/`);
        await page.evaluate(() => {
          window.__detail = [];
          document.addEventListener('dialogue:open', event =>
            window.__detail.push(event.detail?.element === document.querySelector('.dialogue')),
          );
        });
        await ask(page);
        await waitBox(page);
        await page.waitForTimeout(2600);
        const fit = await box(page)
          .locator('.dialogue-krop')
          .evaluate(el => [el.scrollHeight, el.clientHeight]);
        check(
          `${name}: the whole question is on screen without scrolling`,
          fit[0] <= fit[1],
          JSON.stringify(fit),
        );
        const rect = await box(page).boundingBox();
        check(
          `${name}: the box stays under 62 percent`,
          rect && rect.height <= height * 0.62 + 1,
          JSON.stringify(rect),
        );
        const font = await box(page)
          .locator('.dialogue-tekst')
          .evaluate(el => parseFloat(getComputedStyle(el).fontSize));
        check(`${name}: the text is at least 16 px`, font >= 16, font);
        check(
          `${name}: the open event carries the box`,
          (await page.evaluate(() => window.__detail)).join() === 'true',
        );
        await layout(name, page, true);
        await page.screenshot({
          path: path.join(
            shots,
            `dialog-test-fit-${width}${dark ? '-dark' : ''}${portrait ? '' : '-no-portrait'}.png`,
          ),
        });
        check(`${name}: 0 page errors`, problems.length === 0, problems.join(' | '));
        await context.close();
      }
}

async function plainSuite(label, browser, server) {
  server.reset();
  const { context, page } = await newPage(browser, server.address, {});
  await page.route('**/assets/gade.svg*', async route => {
    const response = await route.fetch();
    const text = (await response.text())
      .replace(/<symbol id="taeller"[\s\S]*?<\/symbol>/, '')
      .replace(/<symbol id="herold"[\s\S]*?<\/symbol>/, '');
    await route.fulfill({ response, body: text });
  });
  check(`${label}: the box opens without a portrait`, await openBox(page, server.address));
  check(
    `${label}: no portrait is drawn`,
    (await box(page).locator('.dialogue-portraet').count()) === 0,
  );
  await layout(`${label} without portrait`, page, false);
  await page.screenshot({ path: path.join(shots, 'dialog-test-no-portrait.png') });
  await context.close();
}

async function mapSuite(label, browser, server, opts) {
  server.reset();
  const { context, page } = await newPage(browser, server.address, { ...opts, quiet: false });
  await page.goto(`${server.address}/kort/`);
  try {
    await page.waitForSelector('section.samtykke:not([hidden]):not(.vent)', { timeout: 15000 });
    await page.waitForTimeout(900);
    await page.locator('section.samtykke').getByRole('button', { name: 'Nej tak' }).click();
    await page.waitForTimeout(800);
  } catch {
    check(`${label}: the map's card appears`, false);
  }
  await page.goto(`${server.address}/indeks/`);
  await ask(page);
  check(
    `${label}: an answer on the map's card means no box`,
    (await waitResult(page, 1500)) === 'nej' && (await boxes(page)) === 0,
  );
  await context.close();
}

async function frontSuite(label, browser, server, opts) {
  server.reset();
  const { context, page, problems, sent } = await newPage(browser, server.address, {
    ...opts,
    quiet: false,
  });
  await page.goto(`${server.address}/`);
  const asked = await page.waitForSelector('.dialogue', { timeout: 12000 }).catch(() => null);
  if (!check(`${label}: front page: the box opens by itself`, asked)) {
    await context.close();
    return;
  }
  await page.waitForTimeout(800);
  check(
    `${label}: front page: nothing sent before an answer`,
    sent.length === 0,
    JSON.stringify(sent),
  );
  await box(page).getByRole('link', { name: 'Læs mere' }).click();
  await page.waitForTimeout(1800);
  check(
    `${label}: front page: Læs mere opens the Cookies policy`,
    (await page.locator('#privat-statistik').isVisible()) &&
      (await page.locator('#fane-cookies').getAttribute('aria-selected')) === 'true',
  );
  check(
    `${label}: front page: the box steps aside while the policy is open`,
    await box(page).evaluate(el => el.classList.contains('vent') && el.inert),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(2200);
  check(
    `${label}: front page: the box is back when the policy closes`,
    await box(page).evaluate(el => !el.classList.contains('vent') && !el.inert),
  );
  check(`${label}: front page: still nothing sent`, sent.length === 0, JSON.stringify(sent));
  await box(page).getByRole('button', { name: 'Nej tak' }).click();
  await page.waitForTimeout(600);
  check(`${label}: front page: Nej tak stores nej`, (await stored(page))?.valg === 'nej');
  check(
    `${label}: front page: no page errors`,
    problems.length === 0 && (await page.evaluate(() => window.__violations.length)) === 0,
    problems.join(' | '),
  );
  await context.close();
}

async function sessionSuite(label, browser, server, opts) {
  server.reset();
  const { context, page, sent } = await newPage(browser, server.address, { ...opts, quiet: false });
  await page.goto(`${server.address}/`);
  await ask(page);
  if (!(await waitBox(page, 12000))) {
    check(`${label}: session: the box opens at an explicit call`, false);
    await context.close();
    return;
  }
  const flagged = await page.evaluate(() => sessionStorage.getItem('bmo-samtykke-vist'));
  check(
    `${label}: session: an explicit call counts as shown this session`,
    flagged === '1',
    flagged,
  );
  await page.keyboard.press('Escape');
  check(`${label}: session: Escape at the gate resolves null`, (await waitResult(page)) === 'null');
  await page.waitForTimeout(9000);
  check(`${label}: session: no second box by itself after a close`, (await boxes(page)) === 0);
  check(
    `${label}: session: nothing stored or sent`,
    (await stored(page)) === null && sent.length === 0,
    JSON.stringify(sent),
  );
  await ask(page);
  check(`${label}: session: a later call opens it again`, await waitBox(page));
  await context.close();
  const next = await newPage(browser, server.address, { ...opts, quiet: false });
  await next.page.goto(`${server.address}/`);
  let asked = true;
  try {
    await next.page.waitForSelector('.dialogue', { timeout: 12000 });
  } catch {
    asked = false;
  }
  check(`${label}: session: a new session asks again`, asked);
  await next.context.close();
}

const narrow = (width, height) => ({ viewport: { width, height }, isMobile: true, hasTouch: true });
const CHROMIUM_VIEWS = [
  ['390', narrow(390, 844), { shot: '390' }],
  ['320', narrow(320, 568), { shot: '320' }],
  ['1440', {}, { shot: '1440' }],
  ['dark 390', { dark: true, ...narrow(390, 844) }, { dark: true, shot: '390-dark' }],
  ['dark 1440', { dark: true }, { dark: true, shot: '1440-dark' }],
  ['reduced motion', { reduce: true }, { reduce: true }],
];

const inChromium = async server => {
  const chrome = await chromium.launch({ args: [`--user-agent=${CHROME}`] });
  try {
    await behaviour('chromium', chrome, server, {}, false);
    await keyboardSuite('chromium', chrome, server);
    await typingSuite('chromium', chrome, server);
    await plainSuite('chromium', chrome, server);
    await fitSuite('chromium', chrome, server, { isMobile: true, hasTouch: true });
    await mapSuite('chromium', chrome, server, {});
    await frontSuite('chromium', chrome, server, {});
    await sessionSuite('chromium', chrome, server, {});
    for (const [view, options, extra] of CHROMIUM_VIEWS)
      await viewSuite(`chromium ${view}`, chrome, server, options, extra);
  } finally {
    await chrome.close();
  }
};

const inWebkit = async server => {
  const phone = { ...devices['iPhone 13'] };
  const small = { viewport: { width: 320, height: 568 }, screen: { width: 320, height: 568 } };
  const views = [
    ['390', phone, { shot: 'webkit-390' }],
    ['dark', { ...phone, dark: true }, { dark: true }],
    ['320', { ...phone, ...small }, {}],
  ];
  const safari = await webkit.launch();
  try {
    await behaviour('webkit-iphone', safari, server, phone, true);
    await typingSuite('webkit-iphone', safari, server);
    await plainSuite('webkit-iphone', safari, server);
    await fitSuite('webkit-iphone', safari, server, phone);
    for (const [view, options, extra] of views)
      await viewSuite(`webkit-iphone ${view}`, safari, server, options, extra);
  } finally {
    await safari.close();
  }
};

const server = await serveCounting();
try {
  await inChromium(server);
  await inWebkit(server);
} catch (error) {
  check('no exception', false, error?.stack ?? error);
}
finish();

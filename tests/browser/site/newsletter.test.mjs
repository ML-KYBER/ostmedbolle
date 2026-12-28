import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { AXE } from '../../support/axe.mjs';
import { chromium, webkit } from '../../support/browsers.mjs';
import { rowsOf } from '../../support/database.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { emptyFolder, serve } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const SHOTS = path.join(RESULTS, 'newsletter');

const { check, finish } = createSuite();
const data = emptyFolder('newsletter');
const { address } = await serve({ env: { BMO_DATA: data } });

const rowsIn = (table, columns) =>
  existsSync(path.join(data, 'nyhed.sqlite'))
    ? rowsOf(data, 'nyhed', `SELECT ${columns} FROM ${table}`)
    : [];
const signedUp = () => rowsIn('tilmeldt', 'noegle, kode, navn');
const waiting = () => rowsIn('venter', 'email, navn');

const mails = () => {
  const folder = path.join(data, 'post');
  if (!existsSync(folder)) return [];
  return readdirSync(folder).map(name => readFileSync(path.join(folder, name), 'utf8'));
};

/** The address in the mail, on the server of this suite. */
const linkInMail = () => {
  const text = mails()[0].split('\r\n\r\n')[2];
  const [link] = /https:\S+bekraeft=\S+/.exec(Buffer.from(text, 'base64').toString());
  return link.replace('https://ostmedbolle.dk', address);
};

// The third visit, half a minute into it, is when the card may come by itself.
const newPage = (browser, device = {}) =>
  openVisitor(browser, address, {
    device: { viewport: { width: 1280, height: 800 }, ...device },
    store: {
      'bmo-rum': '1',
      'bmo-by': '1',
      'bmo-besoeg': '2',
      'bmo-samtykke': { v: 1, valg: 'nej', tid: Date.now() },
    },
    session: { 'bmo-nyhed-tur': String(Date.now() - 31_000) },
    first: true,
  });

const card = page => page.locator('#nyhed');
const cardShows = page => card(page).isVisible();
const formError = page => page.locator('.nyhed-form .nyhed-fejl').innerText();
const focused = page => page.evaluate(() => document.activeElement.id);
const arrives = (page, timeout = 12_000) => card(page).waitFor({ state: 'visible', timeout });
const reload = page => page.reload({ waitUntil: 'load' });

const shot = async (page, name) => {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  await page.waitForTimeout(150);
};

const inside = (box, width, height) =>
  box !== null &&
  box.x >= 0 &&
  box.y >= 0 &&
  box.x + box.width <= width &&
  box.y + box.height <= height;

const theTeaser = async page => {
  const started = Date.now();
  await page.goto(`${address}/`, { waitUntil: 'load' });
  check('desktop: the card is hidden at first', !(await cardShows(page)));
  await page.waitForTimeout(3000);
  check('desktop: still hidden after three seconds', !(await cardShows(page)));
  await arrives(page);
  const waited = Date.now() - started;
  check('desktop: it comes in after about seven seconds', waited > 6500 && waited < 11_000, waited);
  await page.waitForTimeout(1300);
  check(
    'desktop: it arrives as the small teaser',
    (await card(page).getAttribute('class')).includes('lille') &&
      !(await page.locator('#nyhed-mail').isVisible()) &&
      (await page.locator('.nyhed-send').isVisible()),
  );
  check(
    'desktop: it does not take focus',
    await page.evaluate(() => document.activeElement === document.body),
  );
  const box = await card(page).boundingBox();
  check('desktop: the teaser sits inside the window', inside(box, 1280, 800), box);
  await shot(page, 'desktop-1-teaser');
};

const sendsBack = async (page, name, message) => {
  const said = await formError(page);
  check(name, said === message, said);
};

const theForm = async page => {
  const send = () => page.locator('.nyhed-send').click();
  await send();
  await page.waitForTimeout(700);
  check(
    'desktop: one click opens the form with the cursor in the name field',
    (await page.locator('#nyhed-mail').isVisible()) && (await focused(page)) === 'nyhed-fornavn',
  );
  await shot(page, 'desktop-2-form');
  await send();
  await sendsBack(page, 'desktop: an empty name gets a plain message', 'Skriv dit fornavn.');
  await page.locator('#nyhed-fornavn').fill('<b>1</b>');
  await page.locator('#nyhed-fornavn').press('Enter');
  const said = await formError(page);
  check(
    'desktop: a name that is not letters is refused in the form',
    said === 'Skriv dit fornavn med bogstaver.' && (await focused(page)) === 'nyhed-fornavn',
    said,
  );
  await page.locator('#nyhed-fornavn').fill('');
  await page.locator('#nyhed-fornavn').pressSequentially('  Anne-Sofie ');
  await send();
  await sendsBack(
    page,
    'desktop: an empty field gets a plain message',
    'Skriv en mailadresse, vi kan sende til.',
  );
  await page.locator('#nyhed-mail').pressSequentially('bmo-test-a@example.dk');
  check(
    'desktop: typing bmo in the field does not start the disco',
    !(await page.evaluate(() => document.documentElement.classList.contains('disco'))),
  );
  await page.locator('#nyhed-mail').press('Enter');
  await sendsBack(
    page,
    'desktop: without the tick it asks for it',
    'Sæt flueben, hvis du vil have nyhedsbrevet.',
  );
  check('desktop: nothing is stored yet', waiting().length === 0);
  await page.locator('.nyhed-ja').click({ position: { x: 12, y: 12 } });
  check('desktop: the label ticks the box', await page.locator('#nyhed-ja').isChecked());
  await shot(page, 'desktop-3-udfyldt');
};

const thePolicy = async page => {
  await page.locator('.nyhed-pol').click();
  await page.waitForSelector('#privat:not([hidden])', { timeout: 3000 });
  check(
    'policy: the link opens the privacy policy and the card steps aside',
    (await card(page).getAttribute('class')).includes('vent'),
  );
  await page.waitForTimeout(2200);
  const section = await page.locator('#privat-nyhed').boundingBox();
  check(
    'policy: the newsletter section is in view',
    section !== null && section.y >= 0 && section.y < 600,
    section,
  );
  await shot(page, 'desktop-4-politik');
  await page.locator('.retur').click();
  await page.waitForFunction(
    () => !document.getElementById('nyhed').classList.contains('vent'),
    null,
    { timeout: 5000 },
  );
  check(
    'policy: back on the front page the card returns with what was typed',
    (await page.locator('#nyhed-fornavn').inputValue()) === '  Anne-Sofie ' &&
      (await page.locator('#nyhed-mail').inputValue()) === 'bmo-test-a@example.dk' &&
      (await page.locator('#nyhed-ja').isChecked()),
  );
  await page.waitForTimeout(2000);
};

const waitHeading = (page, text, timeout) =>
  page.waitForFunction(
    heading => document.getElementById('nyhed-h').textContent === heading,
    text,
    { timeout },
  );

const signingUp = async page => {
  await page.locator('.nyhed-send').click();
  await waitHeading(page, 'Tjek din indbakke', 40_000);
  const answer = await page.locator('.nyhed-svar').innerText();
  check(
    'signup: the answer names the address and what is left to do',
    answer.includes('bmo-test-a@example.dk') && answer.includes('tryk på knappen'),
    answer,
  );
  const rows = waiting();
  check(
    'signup: the trimmed name and the address wait, off the list, and one mail is written',
    rows.length === 1 &&
      rows[0].email === 'bmo-test-a@example.dk' &&
      rows[0].navn === 'Anne-Sofie' &&
      signedUp().length === 0 &&
      mails().length === 1,
    rows,
  );
  const kept = () => page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  check(
    'signup: the browser remembers only that you signed up',
    (await page.evaluate(() => localStorage.getItem('bmo-nyhed'))) === '1' &&
      !(await kept()).includes('example.dk'),
  );
  await page.waitForTimeout(600);
  await shot(page, 'desktop-5-tak');
  await page.locator('#nyhed .shut').click();
  await page.waitForTimeout(500);
  check('signup: the cross closes the card', !(await cardShows(page)));
  await reload(page);
  await page.waitForTimeout(8500);
  check('signup: it does not come back on its own', !(await cardShows(page)));
};

const fromSignupOn = async browser => {
  const visitor = await newPage(browser);
  const { page, troubles } = visitor;
  await theTeaser(page);
  await theForm(page);
  await thePolicy(page);
  await signingUp(page);
  check('desktop: no console errors', !troubles.length, troubles);
  await visitor.close();
};

const PHONE = { width: 320, height: 568 };

/** The page behind the link under the policy that ships, which the test server gives to pages only. */
const linkPage = async (browser, options) => {
  const policy = (await fetch(`${address}/404.html`)).headers.get('content-security-policy');
  const context = await browser.newContext({ locale: 'da-DK', viewport: PHONE, ...options });
  const page = await context.newPage();
  const refused = [];
  page.on('console', message => {
    if (/Content.Security.Policy/i.test(message.text())) refused.push(message.text());
  });
  await page.route('**/api/nyhedsbrev.php?*', async route => {
    const response = await route.fetch();
    const headers = { ...response.headers(), 'content-security-policy': policy };
    await route.fulfill({ response, headers });
  });
  return { page, refused, close: () => context.close() };
};

const looksRight = (engine, state) => async browser => {
  for (const colorScheme of ['light', 'dark']) {
    const name = `${engine} ${state} ${colorScheme}`;
    const { page, refused, close } = await linkPage(browser, { colorScheme });
    await page.goto(linkInMail(), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const { sideways, background, font } = await page.evaluate(() => ({
      sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      background: getComputedStyle(document.documentElement).backgroundColor,
      font: document.fonts.check("1rem 'Caveat Brush'"),
    }));
    check(`${name}: no sideways scroll at 320`, sideways <= 0, sideways);
    const wanted = colorScheme === 'dark' ? 'rgb(20, 27, 47)' : 'rgb(249, 243, 232)';
    check(`${name}: the colours of the site`, background === wanted && font, background);
    await page.evaluate(AXE);
    const faults = await page.evaluate(() =>
      window.axe
        .run()
        .then(({ violations }) => violations.map(({ id, nodes }) => [id, nodes[0].html])),
    );
    check(`${name}: no faults for a screen reader`, faults.length === 0, faults);
    check(`${name}: nothing is refused by the policy`, refused.length === 0, refused);
    // Last: Playwright takes a picture in WebKit with a stylesheet that the policy refuses.
    await shot(page, `link-${name.replaceAll(' ', '-')}`);
    await close();
  }
};

const confirming = async browser => {
  const { page, refused, close } = await linkPage(browser, { javaScriptEnabled: false });
  await page.goto(linkInMail());
  check('confirm: opening the link does not sign up', signedUp().length === 0);
  const button = page.getByRole('button', { name: 'Ja, skriv mig op' });
  const box = await button.boundingBox();
  check('confirm: the button is a touch target', box.height >= 44, box);
  await button.click();
  await page.getByRole('heading', { name: 'Du står på listen' }).waitFor({ timeout: 5000 });
  const [row] = signedUp();
  check(
    'confirm: the button does, without a script',
    row?.noegle === 'bmo-test-a@example.dk' && row.navn === 'Anne-Sofie' && !waiting().length,
    row,
  );
  const leaving = await page.getByRole('link', { name: 'afmelde dig her' }).getAttribute('href');
  check('confirm: the page has the way off again', leaving === `/#afmeld=${row.kode}`, leaving);
  check('confirm: the policy lets the form through', refused.length === 0, refused);
  await shot(page, 'link-done');
  await close();
};

const anOldLink = async browser => {
  const { page, close } = await linkPage(browser, {});
  await page.goto(linkInMail());
  check(
    'an old link says that it no longer works',
    await page.getByRole('heading', { name: 'Linket virker ikke længere' }).isVisible(),
  );
  await shot(page, 'link-old');
  await close();
};

const dismissing = async page => {
  await page.keyboard.press('Tab');
  await page.locator('#nyhed .shut').click();
  await page.waitForTimeout(500);
  check('dismiss: the cross closes the teaser', !(await cardShows(page)));
  await reload(page);
  await page.waitForTimeout(8500);
  check('dismiss: it stays away for the rest of the session', !(await cardShows(page)));
};

const fromTheMenu = async page => {
  await page.locator('.brev').click();
  await page.waitForTimeout(900);
  check(
    'menu: the envelope opens the whole form',
    (await page.locator('#nyhed-mail').isVisible()) &&
      (await page.locator('.brev').getAttribute('aria-expanded')) === 'true',
  );
  await shot(page, 'desktop-7-form-moerk');
  await page.locator('#nyhed-mail').press('Escape');
  await page.waitForTimeout(500);
  check(
    'menu: Escape after a click closes it with no ring and focus not parked on the envelope',
    !(await cardShows(page)) &&
      (await page.evaluate(
        () =>
          !document.activeElement.classList.contains('brev') &&
          !document.querySelector(':focus-visible'),
      )),
  );
  await page.locator('.brev').focus();
  await page.keyboard.press('Enter');
  await arrives(page, 4000);
  await page.waitForTimeout(900);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  check(
    'menu: opened by keyboard, Escape gives focus back to the envelope',
    !(await cardShows(page)) &&
      (await page.evaluate(() => document.activeElement.classList.contains('brev'))),
  );
};

const inTheDark = async browser => {
  const visitor = await newPage(browser, { colorScheme: 'dark' });
  const { page, troubles } = visitor;
  await page.goto(`${address}/`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.setItem('bmo-mode', 'dark'));
  await reload(page);
  await arrives(page);
  await page.waitForTimeout(1300);
  await shot(page, 'desktop-6-teaser-moerk');
  await dismissing(page);
  await fromTheMenu(page);
  check('dark: no console errors', !troubles.length, troubles);
  await visitor.close();
};

const closedForMaintenance = async page => {
  await page.route('**/api/nyhedsbrev.php', route =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Vi er straks tilbage</h1>' }),
  );
  await page.evaluate(() => localStorage.setItem('bmo-nyhed', '1'));
  await page.locator('.nyhed-afmeld').click();
  await page.waitForTimeout(500);
  const said = await page.locator('.nyhed-af .nyhed-fejl').innerText();
  check(
    'unsubscribe: a page about maintenance is not a goodbye',
    said === 'Det gik ikke. Prøv igen om lidt.' &&
      (await page.locator('#nyhed-h').innerText()) === 'Afmeld nyhedsbrevet' &&
      (await page.evaluate(() => localStorage.getItem('bmo-nyhed'))) === '1',
    said,
  );
  await page.unroute('**/api/nyhedsbrev.php');
};

const unsubscribing = async browser => {
  const { kode } = signedUp()[0];
  const visitor = await newPage(browser);
  const { page, troubles } = visitor;
  await page.goto(`${address}/#afmeld=${kode}`, { waitUntil: 'load' });
  await arrives(page, 4000);
  check(
    'unsubscribe: the link opens the card at once and clears the address bar',
    (await page.locator('#nyhed-h').innerText()) === 'Afmeld nyhedsbrevet' &&
      (await page.evaluate(() => location.hash)) === '',
  );
  check('unsubscribe: nothing is removed before the click', signedUp().length === 1);
  await page.waitForTimeout(1000);
  await shot(page, 'desktop-8-afmeld');
  await closedForMaintenance(page);
  await page.locator('.nyhed-afmeld').click();
  await waitHeading(page, 'Du er afmeldt', 5000);
  check('unsubscribe: the address is gone from the server', signedUp().length === 0);
  await page.waitForTimeout(600);
  await shot(page, 'desktop-9-afmeldt');
  check('unsubscribe: no console errors', !troubles.length, troubles);
  await visitor.close();
};

const onAPhone = async browser => {
  const visitor = await newPage(browser, {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const { page, troubles } = visitor;
  await page.goto(`${address}/`, { waitUntil: 'load' });
  await arrives(page);
  await page.waitForTimeout(1300);
  const teaser = await card(page).boundingBox();
  check('phone: the teaser sits inside the screen', inside(teaser, 390, 844), teaser);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  check('phone: no sideways scroll', overflow <= 0, overflow);
  await shot(page, 'mobil-1-teaser');
  await page.locator('.nyhed-send').tap();
  await page.waitForTimeout(800);
  const form = await page.locator('#nyhed .card').boundingBox();
  check('phone: the form sits inside the screen', inside(form, 390, 844), form);
  const smallest = await page.evaluate(() =>
    Math.min(
      ...['nyhed-fornavn', 'nyhed-mail'].map(id =>
        parseFloat(getComputedStyle(document.getElementById(id)).fontSize),
      ),
    ),
  );
  check('phone: both fields are 16 px or more', smallest >= 16);
  const tick = await page.locator('.nyhed-ja').boundingBox();
  const send = await page.locator('.nyhed-send').boundingBox();
  check(
    'phone: the tick row and the button are touch targets',
    tick.height >= 44 && send.height >= 44,
    { tick: tick.height, send: send.height },
  );
  await shot(page, 'mobil-2-form');
  await page.locator('#nyhed .shut').tap();
  await page.waitForTimeout(500);
  check('phone: the cross closes it', !(await cardShows(page)));
  check('phone: no console errors', !troubles.length, troubles);
  await visitor.close();
};

for (const [engine, visits] of [
  [chromium, [fromSignupOn, inTheDark, looksRight('chromium', 'question')]],
  [webkit, [looksRight('webkit', 'question'), confirming, looksRight('webkit', 'used'), onAPhone]],
  [chromium, [looksRight('chromium', 'used'), unsubscribing, anOldLink]],
]) {
  const browser = await engine.launch();
  try {
    for (const visit of visits) await visit(browser);
  } catch (error) {
    check('run', false, error.stack);
  }
  await browser.close();
}
finish();

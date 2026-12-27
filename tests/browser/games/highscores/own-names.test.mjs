import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { lonelyLastWords } from '../../../support/last-line.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  CASES,
  KEY,
  OTHER,
  OWN_KEY,
  openPlayer,
  openTop,
  overflow,
  placeOf,
  shot,
  state,
  texts,
  topOf,
  namesBox,
  toBottom,
} from '../../../support/games/highscores-page.mjs';

const BASE = await siteAddress();
const { check, begin, finish } = createSuite();

const namesLayout = async (browser, label, options, dark, shotName) => {
  begin(label);
  const r = await openPlayer(browser, BASE, options, { fixture: true, store: OWN_KEY, dark });
  await openTop(r.page, BASE);
  const rowTop = await topOf(r.page, '.top-raekke');
  check(
    `${label}: heading Dine navne`,
    (await r.page.locator('.top-navne h3').textContent()) === 'Dine navne',
  );
  check(
    `${label}: one row per own name`,
    (await texts(r.page, '.top-mit')).join('|') === 'Kaj|Kajsa' &&
      (await texts(r.page, '.top-mine .nm-slip')).join('|') === 'Slip navnet|Slip navnet',
  );
  check(
    `${label}: the name is plain text, not a button`,
    (await r.page.locator('.top-mine .nm-pick').count()) === 0,
  );
  await toBottom(r.page);
  if (shotName) await shot(r.page, shotName);
  await r.page.locator('.top-har summary').click();
  await r.page.locator('.top-mine .nm-slip').first().click();
  await r.page.waitForTimeout(400);
  await toBottom(r.page);
  await fitsTheCard(r.page, label);
  check(
    `${label}: no focus ring after a click`,
    await r.page.evaluate(() => !document.querySelector('.top-view :focus-visible')),
  );
  await r.page.evaluate(() => document.querySelector('#spil .card').scrollTo(0, 0));
  const same = await topOf(r.page, '.top-raekke');
  check(
    `${label}: the first screen did not move`,
    Math.abs(same - rowTop) < 1,
    `${rowTop} ${same}`,
  );
  check(`${label}: no policy violations`, (await r.violations()).length === 0);
  check(`${label}: no page errors`, r.errors().length === 0, r.errors().join('\n'));
  await r.context.close();
};

const fitsTheCard = async (page, label) => {
  const box = await namesBox(page);
  check(
    `${label}: buttons and fields at least 44 px high`,
    [...box.slips, ...box.summary, ...box.hent, ...box.field].every(h => h >= 43.5) &&
      box.slips.length === 2 &&
      box.hent.length === 1,
    JSON.stringify(box),
  );
  check(
    `${label}: the card stays on the screen, nothing scrolls sideways`,
    box.cardBottom <= box.inner + 1 && box.docWide <= 0 && (await toBottom(page)) === 0,
    JSON.stringify(box),
  );
  const inside = await page.evaluate(() => {
    const box = document.querySelector('#spil .card').getBoundingClientRect();
    return [...document.querySelectorAll('.top-navne *')].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width && (r.left < box.left || r.right > box.right);
    }).length;
  });
  check(`${label}: the new part stays inside the card`, inside === 0, String(inside));
  await page.evaluate(() => document.querySelector('#spil .card').scrollTo(0, 0));
  const wide = await overflow(page);
  check(
    `${label}: nothing wider than the card`,
    wide.scroll <= 0 && wide.bad.length === 0,
    JSON.stringify(wide),
  );
  const lone = await lonelyLastWords(
    page,
    '.top-navne h3, .top-har summary, .top-har label, .top-hent, .nm-slip.sure, .top-mit',
  );
  check(`${label}: no word alone on a line`, lone.length === 0, JSON.stringify(lone));
};

const namesFlow = async (browser, label, options) => {
  begin(label);
  await releasing(browser, label, options);
  await recovering(browser, label, options);
};

const releasing = async (browser, label, options) => {
  const bare = await openPlayer(browser, BASE, options, { fixture: true });
  await openTop(bare.page, BASE);
  const bareTop = await topOf(bare.page, '.top-raekke');
  const faneTop = await topOf(bare.page, '.top-faner');
  check(
    `${label}: no names, no heading and no list, the code box stays`,
    (await bare.page.locator('.top-navne h3').isHidden()) &&
      (await bare.page.locator('.top-mine').isHidden()) &&
      (await bare.page.locator('.top-har summary').isVisible()) &&
      (await bare.page.locator('.top-har summary').textContent()) === 'Jeg har en navnekode',
  );
  await bare.context.close();

  const r = await openPlayer(browser, BASE, options, {
    fixture: true,
    store: OWN_KEY,
    handle: placeOf,
  });
  await openTop(r.page, BASE);
  check(
    `${label}: the board and tabs sit where they sit without names`,
    Math.abs((await topOf(r.page, '.top-raekke')) - bareTop) < 1 &&
      Math.abs((await topOf(r.page, '.top-faner')) - faneTop) < 1,
  );
  const first = r.page.locator('.top-mine .nm-slip').first();
  await first.click();
  check(
    `${label}: first press asks`,
    (await first.textContent()) === 'Slet navnet og dets scores?' &&
      (await r.page.evaluate(() => !document.querySelector('.top-view :focus-visible'))),
  );
  await released(r, first, label);
  await r.context.close();
};

const released = async (r, first, label) => {
  const before = r.log.gets.length;
  await first.click();
  await r.page.locator('.top-status:not([hidden])').waitFor();
  await r.page.waitForTimeout(400);
  check(
    `${label}: released: status line, one name left`,
    (await r.page.locator('.top-status').textContent()) === 'Navnet er slettet.' &&
      (await texts(r.page, '.top-mit')).join('|') === 'Kajsa',
  );
  const slip = r.log.posts.find(body => body.action === 'slip');
  check(
    `${label}: the slip request carries the name and the key`,
    slip && slip.navn === 'Kaj' && slip.kode === KEY && slip.game === 'fang',
    JSON.stringify(slip),
  );
  check(`${label}: the boards reloaded`, r.log.gets.length > before);
  const afterPlace = r.log.posts.filter(body => body.action === 'plads').pop();
  check(
    `${label}: the Du line reloaded with the names left`,
    JSON.stringify(afterPlace.navne) === '["Kajsa"]' &&
      (await r.page.locator('.top-du').textContent()) === 'Du: Kajsa, nr. 30 i dag',
    JSON.stringify(afterPlace),
  );
  check(
    `${label}: storage keeps the other name`,
    (await r.page.evaluate(() => localStorage.getItem('bmo-navne'))) === '["Kajsa"]',
  );
  const gamesBefore = r.log.gets.length;
  await r.page.locator('.top-gm[data-top="slange"]').click();
  await r.page.waitForTimeout(400);
  check(
    `${label}: other games load fresh after a release`,
    r.log.gets.length > gamesBefore && r.log.gets.includes('slange'),
  );
  check(
    `${label}: the key went only with the slip`,
    r.log.posts.filter(body => 'kode' in body).every(body => body.action === 'slip'),
  );
  check(`${label}: no page errors`, r.errors().length === 0, r.errors().join('\n'));
};

const recovering = async (browser, label, options) => {
  const handle = names => body => {
    if (body.action !== 'navne') return placeOf(body);
    return body.kode === KEY
      ? { json: { navne: names } }
      : { status: 400, json: { error: 'kode' } };
  };
  for (const [names, text, rowsText] of [
    [['Kaj'], 'Du har fået 1 navn tilbage.', 'Kaj'],
    [['Kaj', 'Kajsa'], 'Du har fået 2 navne tilbage.', 'Kaj|Kajsa'],
  ]) {
    const c = await openPlayer(browser, BASE, options, { fixture: true, handle: handle(names) });
    await openTop(c.page, BASE);
    await c.page.locator('.top-har summary').click();
    const send = async value => {
      await c.page.locator('.top-felt').fill(value);
      await c.page.locator('.top-hent').click();
      await c.page.waitForFunction(() => !document.querySelector('.top-hent').disabled);
      await c.page.waitForTimeout(200);
      return c.page.locator('.top-har .top-fund').textContent();
    };
    check(`${label}: a short code is refused`, (await send('abc')) === 'Koden passer ikke.');
    check(
      `${label}: an unknown code is refused`,
      (await send('WXYZ-2345-6789-ABCD')) === 'Koden passer ikke.' &&
        (await c.page.locator('.top-mine').isHidden()),
    );
    check(`${label}: recovery says ${text}`, (await send('abcd-efgh-jklm-npqr')) === text);
    await c.page.waitForTimeout(600);
    check(
      `${label}: the names appear (${rowsText}) and the Du line reloads`,
      (await texts(c.page, '.top-mit')).join('|') === rowsText &&
        (await c.page.locator('.top-navne h3').isVisible()) &&
        (await c.page.locator('.top-du').textContent()) === 'Du: Kaj, nr. 14 i dag',
    );
    const place = c.log.posts.filter(body => body.action === 'plads').pop();
    check(
      `${label}: the Du request holds the names and no key`,
      place && place.navne.join('|') === rowsText && !('kode' in place),
      JSON.stringify(place),
    );
    check(
      `${label}: the key went only with the recovery`,
      c.log.posts.filter(body => 'kode' in body).every(body => body.action === 'navne'),
    );
    check(`${label}: recovery, no page errors`, c.errors().length === 0, c.errors().join('\n'));
    await c.context.close();
  }
};

const namesKept = async (browser, label, options) => {
  begin(label);
  for (const [answer, text, rowsText, kept] of [
    [
      { json: { navne: ['Oluf', 'Kaj', 'Kajsa'] } },
      'Du har fået 1 navn tilbage.',
      'Oluf|Kaj|Kajsa',
      OTHER,
    ],
    [
      { status: 400, json: { error: 'graense' } },
      'Du kan højst have tre navne. Slip et navn først.',
      'Kaj|Kajsa',
      KEY,
    ],
  ]) {
    const c = await openPlayer(browser, BASE, options, {
      fixture: true,
      store: OWN_KEY,
      handle: body => (body.action === 'navne' ? answer : placeOf(body)),
    });
    await openTop(c.page, BASE);
    await c.page.locator('.top-har summary').click();
    await c.page.locator('.top-felt').fill(OTHER);
    await c.page.locator('.top-hent').click();
    await c.page.waitForFunction(() => !document.querySelector('.top-hent').disabled);
    await c.page.locator('.top-har .top-fund:not([hidden])').waitFor();
    const said = await c.page.locator('.top-har .top-fund').textContent();
    check(`${label}: with own names it says ${text}`, said === text, said);
    const rows = (await texts(c.page, '.top-mit')).join('|');
    const key = await c.page.evaluate(() => localStorage.getItem('bmo-navnekode'));
    check(`${label}: no own name is lost (${rowsText})`, rows === rowsText && key === kept, rows);
    const sent = c.log.posts.filter(body => body.action === 'navne').pop();
    check(
      `${label}: the own code goes along with the typed one`,
      sent && sent.med === KEY && sent.kode === OTHER,
      JSON.stringify(sent),
    );
    const lone = await lonelyLastWords(c.page, '.top-har .top-fund');
    check(`${label}: no word alone on a line`, lone.length === 0, JSON.stringify(lone));
    check(`${label}: no page errors`, c.errors().length === 0, c.errors().join('\n'));
    await c.context.close();
  }
};

const NOT_ANSWERS = [
  ['a page about maintenance', { contentType: 'text/html', body: '<h1>Vi er straks tilbage</h1>' }],
  ['an empty object', { json: {} }],
];

const namesWithoutAnAnswer = async (browser, label, options) => {
  begin(label);
  for (const [name, answer] of NOT_ANSWERS) {
    const { context, page } = await openPlayer(browser, BASE, options, {
      fixture: true,
      store: OWN_KEY,
      handle: body => (['slip', 'navne'].includes(body.action) ? answer : placeOf(body)),
    });
    await openTop(page, BASE);
    const kept = async () =>
      (await texts(page, '.top-mit')).join('|') === 'Kaj|Kajsa' &&
      (await page.evaluate(() => localStorage.getItem('bmo-navnekode'))) === KEY;
    const slip = page.locator('.top-mine .nm-slip').first();
    await slip.click();
    await slip.click();
    await page.locator('.top-status:not([hidden])').waitFor();
    const said = await page.locator('.top-status').textContent();
    check(`${name} releases no name`, said === 'Det lykkedes ikke. Prøv igen.', said);
    check(`${name} leaves names and code after a release`, await kept());
    await page.locator('.top-har summary').click();
    await page.locator('.top-felt').fill(OTHER);
    await page.locator('.top-hent').click();
    await page.locator('.top-har .top-fund:not([hidden])').waitFor();
    check(`${name} leaves names and code after a recovery`, await kept());
    await context.close();
  }
};

const namesKeyboard = async (browser, label, options) => {
  begin(label);
  const r = await openPlayer(browser, BASE, options, { fixture: true, store: OWN_KEY });
  await openTop(r.page, BASE);
  await r.page.locator('.top-mine .nm-slip').first().focus();
  await r.page.keyboard.press('Enter');
  check(`${label}: Enter asks`, (await r.page.locator('.top-mine .nm-slip.sure').count()) === 1);
  await r.page.keyboard.press('Enter');
  await r.page.locator('.top-status:not([hidden])').waitFor();
  await r.page.waitForTimeout(300);
  const next = await r.page.evaluate(() => ({
    cls: document.activeElement.className,
    name: document.activeElement.dataset.navn,
    ring: document.activeElement.matches(':focus-visible'),
  }));
  check(
    `${label}: focus goes to the next name's button, with a ring`,
    next.cls.includes('nm-slip') && next.name === 'Kajsa' && next.ring,
    JSON.stringify(next),
  );
  await r.page.keyboard.press('Enter');
  await r.page.keyboard.press('Enter');
  await r.page.waitForTimeout(400);
  const last = await r.page.evaluate(() => ({
    tag: document.activeElement.tagName,
    inBox: Boolean(document.activeElement.closest('.top-har')),
    ring: document.activeElement.matches(':focus-visible'),
  }));
  check(
    `${label}: with no name left, focus goes to the code disclosure`,
    last.tag === 'SUMMARY' && last.inBox && last.ring,
    JSON.stringify(last),
  );
  check(
    `${label}: nothing owned: no heading, no list`,
    (await r.page.locator('.top-navne h3').isHidden()) &&
      (await r.page.locator('.top-mine').isHidden()),
  );
  await r.page.keyboard.press('Escape');
  await r.page.waitForTimeout(1200);
  check(`${label}: Esc still steps back`, !(await state(r.page)).top && (await state(r.page)).open);
  await r.page.keyboard.press('Escape');
  await r.page.waitForTimeout(1200);
  check(`${label}: a second Esc closes the card`, !(await state(r.page)).open);
  check(`${label}: no page errors`, r.errors().length === 0, r.errors().join('\n'));
  await r.context.close();
};

const [narrow, phone, wide] = CASES.map(([, device]) => device);
const iphone = devices['iPhone 14'];
const desktop = await chromium.launch();
for (const [size, options] of CASES) {
  const picture = size === 'w1440' ? 'dine-navne-1440' : null;
  await namesLayout(desktop, `chromium ${size} names`, options, false, picture);
  await namesLayout(desktop, `chromium ${size} names dark`, options, true);
}
await namesFlow(desktop, 'chromium w390 names flow', phone);
for (const [label, options] of CASES) await namesKept(desktop, `${label} names kept`, options);
await namesWithoutAnAnswer(desktop, 'chromium w390 no answer', phone);
await namesKeyboard(desktop, 'chromium w1440 names keyboard', wide);
await desktop.close();
const safari = await webkit.launch();
for (const [label, device, dark, picture] of [
  ['webkit iphone names', iphone, false, 'dine-navne-iphone-light'],
  ['webkit iphone names dark', iphone, true, 'dine-navne-iphone-dark'],
  ['webkit w320 names', narrow, false],
  ['webkit w320 names dark', narrow, true],
  ['webkit w1440 names', wide, false],
])
  await namesLayout(safari, label, device, dark, picture);
await namesFlow(safari, 'webkit iphone names flow', iphone);
await namesKeyboard(safari, 'webkit names keyboard', wide);
await safari.close();
finish();

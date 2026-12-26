import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ROOT } from '../../../support/paths.mjs';
import { loadTown, openMenu } from '../../../support/games/cheese-page.mjs';
import { OWN, openPlayer, shot, texts, CASES } from '../../../support/games/highscores-page.mjs';

const BASE = await siteAddress();
const { check, begin, finish } = createSuite();

const openList = async (browser, options, extra, wait = 1100) => {
  const r = await openPlayer(browser, BASE, options, { store: OWN, ...extra });
  await loadTown(r.page, BASE);
  await openMenu(r.page);
  await r.page.locator('.topliste').click();
  await r.page.waitForTimeout(wait);
  return r;
};

const ownPlace = async (browser, label, options) => {
  begin(label);
  await duLine(browser, label, options);
  await noDuLine(browser, label, options);
};

const duLine = async (browser, label, options) => {
  const r = await openList(browser, options, { fixture: true });
  check(
    `${label}: Du line from the fixture, today`,
    (await r.page.locator('.top-du').textContent()) === 'Du: Kaj, nr. 14 i dag',
    await r.page.locator('.top-du').textContent(),
  );
  check(
    `${label}: the request carries game and own names, no key`,
    r.log.posts.length === 1 &&
      r.log.posts[0].action === 'plads' &&
      r.log.posts[0].game === 'fang' &&
      JSON.stringify(r.log.posts[0].navne) === '["Kaj","Kajsa"]' &&
      !('kode' in r.log.posts[0]),
    JSON.stringify(r.log.posts),
  );
  await r.page.locator('.top-fane[data-tab="all"]').click();
  await r.page.waitForTimeout(200);
  check(
    `${label}: Du line, all time`,
    (await r.page.locator('.top-du').textContent()) === 'Du: Kaj, nr. 41 altid',
  );
  await shot(r.page, `${label}-du`);
  check(`${label}: no page errors`, r.errors().length === 0, r.errors().join('\n'));
  await r.context.close();
};

const noDuLine = async (browser, label, options) => {
  const unplaced = await openList(browser, options, {
    fixture: true,
    place: { plads: [{ n: 'Kaj', day: null, all: { rank: 3, s: 5 } }] },
  });
  check(
    `${label}: no Du line for a tab the name has no place in`,
    await unplaced.page.locator('.top-du').isHidden(),
  );
  await unplaced.context.close();

  const refused = await openList(browser, options, { fixture: true, place: 'fail' });
  check(
    `${label}: a refused place request shows no Du line`,
    await refused.page.locator('.top-du').isHidden(),
  );
  check(
    `${label}: the list still shows`,
    (await refused.page.locator('.top-raekke').count()) === 10,
  );
  await refused.context.close();

  const scoreless = await openList(browser, options, {}, 1200);
  check(
    `${label}: a server with no scores for the names gives no Du line`,
    await scoreless.page.locator('.top-du').isHidden(),
  );
  check(
    `${label}: no scores for the names, no page errors`,
    scoreless.errors().length === 0,
    scoreless.errors().join('\n'),
  );
  await scoreless.context.close();
};

const sendRun = async page => {
  const start = await page.evaluate(() =>
    fetch('api/score.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start', game: 'ost' }),
    }).then(r => r.json()),
  );
  const played = JSON.parse(
    execFileSync(
      'node',
      [path.join(ROOT, 'tests/support/games/play.mjs'), 'ost', String(start.seed), 'quick'],
      { maxBuffer: 1 << 26 },
    ),
  );
  const version = await page.evaluate(() =>
    import('/assets/js/games/sim/core.js').then(m => m.SIM_VERSION),
  );
  await sendChunks(page, start, played, version);
  return start.token;
};

const sendChunks = async (page, start, played, version) => {
  const t0 = Date.now();
  for (const [seq, chunk] of played.chunks.entries()) {
    const due = t0 + (chunk.end / 240) * 1000;
    if (due > Date.now()) await page.waitForTimeout(due - Date.now());
    const body = {
      action: 'chunk',
      game: 'ost',
      token: start.token,
      seq,
      end: chunk.end,
      ev: chunk.ev,
    };
    if (seq === 0) body.head = { v: version, ...played.head };
    if (seq === played.chunks.length - 1) body.done = 1;
    await page.evaluate(
      body =>
        fetch('api/score.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      body,
    );
  }
};

const saveRealName = async (page, name) => {
  const token = await sendRun(page);
  return page.evaluate(
    async ({ token, name }) => {
      const keys = await import('/assets/js/scores/name-key.js');
      const key = keys.makeKey();
      const response = await fetch('api/score.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit', game: 'ost', token, name, kode: key }),
      });
      if (response.ok) keys.rememberName(key, name);
      return response.status;
    },
    { token, name },
  );
};

const openOst = async (page, wait = 1200) => {
  await loadTown(page, BASE);
  await openMenu(page);
  await page.locator('.topliste').click();
  await page.locator('.top-gm[data-top="ost"]').click();
  await page.waitForTimeout(wait);
};

const realPlace = async (browser, label, options) => {
  begin(label);
  const name = `Du${String(Date.now() % 100000)}`;
  const first = await openPlayer(browser, BASE, options, {});
  const sent = [];
  first.page.on('request', request => {
    if (request.method() === 'POST' && request.url().includes('/api/score.php'))
      sent.push(JSON.parse(request.postData() || '{}'));
  });
  await loadTown(first.page, BASE);
  const saved = await saveRealName(first.page, name);
  check(`${label}: the real server saved a new name`, saved === 200, String(saved));
  await first.page.evaluate(() => {
    const names = localStorage.getItem('bmo-navne');
    sessionStorage.clear();
    return names;
  });
  sent.length = 0;
  await openOst(first.page);
  const du = await first.page.locator('.top-du').textContent();
  const rank = (/nr\. (\d+) i dag$/.exec(du) || [])[1];
  check(`${label}: Du line from the real server`, du === `Du: ${name}, nr. ${rank} i dag`, du);
  await first.page.locator('.top-fane[data-tab="all"]').click();
  await first.page.waitForTimeout(200);
  check(
    `${label}: Du line, all time, real server`,
    (await first.page.locator('.top-du').textContent()) === `Du: ${name}, nr. ${rank} altid`,
  );
  const places = sent.filter(body => body.action === 'plads');
  check(
    `${label}: the real place request holds names and no key`,
    places.length >= 1 &&
      places.every(body => body.navne.includes(name) && !('kode' in body)) &&
      sent.every(body => !('kode' in body)),
    JSON.stringify(sent),
  );
  check(
    `${label}: real server, no page errors`,
    first.errors().length === 0,
    first.errors().join('\n'),
  );

  await otherBrowsers(browser, label, options, name, rank);
  await deleteRealName(first.page, label, name);
  await first.context.close();
};

const otherBrowsers = async (browser, label, options, name, rank) => {
  const seeded = await openPlayer(browser, BASE, options, {
    store: { 'bmo-navne': JSON.stringify(['Ukendtnavn', name]) },
  });
  await openOst(seeded.page);
  check(
    `${label}: names alone give the Du line in another browser, no key anywhere`,
    (await seeded.page.locator('.top-du').textContent()) === `Du: ${name}, nr. ${rank} i dag` &&
      (await seeded.page.evaluate(() => localStorage.getItem('bmo-navnekode'))) === null,
  );
  await seeded.context.close();

  const stranger = await openPlayer(browser, BASE, options, {
    store: { 'bmo-navne': JSON.stringify(['Ukendtnavn']) },
  });
  await openOst(stranger.page);
  check(
    `${label}: an unknown name gives no Du line`,
    await stranger.page.locator('.top-du').isHidden(),
  );
  await stranger.context.close();
};

const deleteRealName = async (page, label, name) => {
  await page.locator('.top-mine .nm-slip').first().click();
  await page.locator('.top-mine .nm-slip.sure').click();
  await page.locator('.top-status:not([hidden])').waitFor();
  await page.waitForTimeout(1200);
  const gone = await page.evaluate(async () => {
    const data = await fetch('api/score.php?g=ost').then(r => r.json());
    return [...data.day, ...data.all].map(row => row.n);
  });
  check(
    `${label}: deleted in Topliste, the score is gone from both lists`,
    !gone.includes(name) &&
      !(await texts(page, '.top-nn')).includes(name) &&
      (await page.locator('.top-du').isHidden()),
    JSON.stringify(gone),
  );
};

const [narrow, , wide] = CASES.map(([, device]) => device);
const iphone = devices['iPhone 14'];
const desktop = await chromium.launch();
await ownPlace(desktop, 'chromium w320 place', narrow);
await ownPlace(desktop, 'chromium w1440 place', wide);
await realPlace(desktop, 'chromium w1440 real', wide);
await desktop.close();
const safari = await webkit.launch();
await ownPlace(safari, 'webkit iphone place', iphone);
await realPlace(safari, 'webkit iphone real', iphone);
await safari.close();
finish();

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';

const shots = path.join(ROOT, 'previews', 'samtykke');
const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';
let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : `: ${detail}`}`);
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function startServer() {
  const port = await freePort();
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'samtykke-ui-'));
  const env = { ...process.env, BMO_DATA: data };
  execFileSync(
    'php',
    [
      '-r',
      'require "studio/app/config.php"; require "studio/app/stats.php"; $db = stats_db(true); $s = $db->prepare("INSERT INTO noegle (id, pk, sat) VALUES (1, ?, ?)"); $s->bindValue(1, sodium_crypto_scalarmult_base(random_bytes(32)), PDO::PARAM_LOB); $s->bindValue(2, time()); $s->execute();',
    ],
    { cwd: ROOT, env },
  );
  const child = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(ROOT, 'site'),
      path.join(ROOT, 'tests/support/router.php'),
    ],
    {
      env: { ...env, PHP_CLI_SERVER_WORKERS: '4' },
      stdio: 'ignore',
      detached: true,
    },
  );
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const reachable = await new Promise(resolve => {
      const socket = net.connect(port, '127.0.0.1', () => {
        socket.destroy();
        resolve(true);
      });
      socket.on('error', () => resolve(false));
    });
    if (reachable) break;
    await pause(100);
  }
  const query = (file, sql) =>
    fs.existsSync(path.join(data, file))
      ? execFileSync('sqlite3', [path.join(data, file), sql], { encoding: 'utf8' }).trim()
      : '';
  return {
    base: `http://127.0.0.1:${port}`,
    counts: () =>
      Object.fromEntries(
        query(
          'stat.sqlite',
          "SELECT felt || ':' || vaerdi, SUM(n) FROM taeller GROUP BY felt, vaerdi",
        )
          .split('\n')
          .filter(Boolean)
          .map(line => {
            const [key, n] = line.split('|');
            return [key, Number(n)];
          }),
      ),
    records: () =>
      query('samtykke.sqlite', 'SELECT valg, version FROM samtykke ORDER BY rowid')
        .split('\n')
        .filter(Boolean),
    reset: () => {
      execFileSync('sqlite3', [
        path.join(data, 'stat.sqlite'),
        'DELETE FROM taeller; DELETE FROM minut;',
      ]);
      if (fs.existsSync(path.join(data, 'samtykke.sqlite')))
        execFileSync('sqlite3', [path.join(data, 'samtykke.sqlite'), 'DELETE FROM samtykke;']);
    },
    stop() {
      process.kill(-child.pid, 'SIGTERM');
      fs.rmSync(data, { recursive: true, force: true });
    },
  };
}

async function newPage(browser, options = {}, init = null) {
  const { gpc, dark, ...rest } = options;
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent: CHROME,
    ...rest,
  });
  await context.addInitScript(
    ([gpcOn, darkOn]) => {
      try {
        if (!localStorage.getItem('bmo-rum')) localStorage.setItem('bmo-rum', '1');
        if (!localStorage.getItem('bmo-by')) localStorage.setItem('bmo-by', '1');
        if (darkOn) localStorage.setItem('bmo-mode', 'dark');
      } catch (error) {}
      if (gpcOn)
        Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {
          get: () => true,
          configurable: true,
        });
    },
    [Boolean(gpc), Boolean(dark)],
  );
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  const problems = [];
  const sent = [];
  page.on(
    'console',
    message =>
      message.type() === 'error' &&
      !(page.shooting && /Refused to apply a stylesheet/.test(message.text())) &&
      problems.push(message.text()),
  );
  page.on('pageerror', error => problems.push(`pageerror ${error.message}`));
  page.on('request', request => {
    const url = request.url();
    if (url.includes('/api/stat.php') || url.includes('/api/samtykke.php'))
      sent.push({
        url: new URL(url).pathname,
        body: request.postData() ?? '',
        frame: request.frame()?.parentFrame() ? 'ramme' : 'side',
      });
  });
  return { context, page, problems, sent };
}

const card = page => page.locator('section.samtykke');
const visible = async page => (await card(page).count()) > 0 && (await card(page).isVisible());
const shot = async (page, name) => {
  page.shooting = true;
  await page.screenshot({ path: path.join(shots, `${name}.png`), caret: 'initial' });
  await page.waitForTimeout(100);
  page.shooting = false;
};

const npc = page => page.locator('.dialogue').filter({ has: page.locator('.dialogue-knap') });
async function waitNpc(page, timeout = 15000) {
  try {
    await page.waitForSelector('.dialogue:not(.vent) .dialogue-knap', { timeout });
    await page.waitForTimeout(400);
    return true;
  } catch {
    return false;
  }
}

async function waitCard(page, timeout = 12000) {
  try {
    await page.waitForSelector('section.samtykke:not([hidden]):not(.vent)', { timeout });
    await page.waitForFunction(
      () =>
        document
          .querySelector('section.samtykke')
          .getAnimations({ subtree: true })
          .every(a => a.playState !== 'running'),
      null,
      { timeout: 3000 },
    );
    return true;
  } catch {
    return false;
  }
}

async function suite(browserType, label, server, phone) {
  const browser = await browserType.launch(phone ? {} : { args: [`--user-agent=${CHROME}`] });
  const base = server.base;
  const opts = phone ? { ...devices['iPhone 13'], userAgent: devices['iPhone 13'].userAgent } : {};
  try {
    server.reset();
    let { context, page, problems, sent } = await newPage(browser, opts);
    await page.goto(`${base}/`);
    await page.waitForTimeout(1200);
    check(`${label}: nothing is sent before an answer`, sent.length === 0, JSON.stringify(sent));
    check(`${label}: Tælleren asks on the front page`, await waitNpc(page));
    let box = npc(page);
    const yes = box.getByRole('button', { name: 'Ja tak' });
    const no = box.getByRole('button', { name: 'Nej tak' });
    const [a, b] = [await yes.boundingBox(), await no.boundingBox()];
    check(
      `${label}: both answers are the same size`,
      a && b && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1,
      JSON.stringify([a, b]),
    );
    check(`${label}: both answers sit in one row`, a && b && Math.abs(a.y - b.y) < 1);
    const colours = await Promise.all(
      [yes, no].map(button =>
        button.evaluate(el => getComputedStyle(el).backgroundColor + getComputedStyle(el).color),
      ),
    );
    check(`${label}: both answers look the same`, colours[0] === colours[1], colours.join(' / '));
    check(`${label}: both answers are at least 44 px tall`, a && a.height >= 44, a?.height);
    check(
      `${label}: neither answer is focused when the box opens`,
      await page.evaluate(() => !document.activeElement?.classList.contains('dialogue-knap')),
    );
    const text = await box.evaluate(el => el.textContent);
    check(
      `${label}: Tælleren says what, who and how to change it`,
      /Må vi tælle med/.test(text) &&
        /hvor mange der kigger forbi/.test(text) &&
        /kun holdet bag siden/.test(text) &&
        /altid ændre dit valg/.test(text) &&
        /Læs mere/.test(text),
      text,
    );
    check(
      `${label}: only the two answers count`,
      (await box.locator('.dialogue-knap').count()) === 2,
    );
    const fit = await box.boundingBox();
    const viewport = page.viewportSize();
    check(
      `${label}: the box fits on screen`,
      fit &&
        fit.x >= 0 &&
        fit.x + fit.width <= viewport.width &&
        fit.y + fit.height <= viewport.height,
      JSON.stringify(fit),
    );
    check(
      `${label}: no sideways scroll`,
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    );
    check(`${label}: nothing is sent while Tælleren asks`, sent.length === 0, JSON.stringify(sent));
    await shot(page, `${label}-forside`);
    await box.getByRole('link', { name: 'Læs mere' }).click();
    await page.waitForTimeout(1500);
    check(
      `${label}: Læs mere opens the policy on the Cookies tab`,
      (await page.locator('#privat-statistik').isVisible()) &&
        (await page.locator('#fane-cookies').getAttribute('aria-selected')) === 'true',
    );
    check(
      `${label}: Tælleren steps aside while the policy is open`,
      await page
        .locator('.dialogue')
        .first()
        .evaluate(el => el.classList.contains('vent') && el.inert),
    );
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1500);
    check(`${label}: Tælleren is back when the policy closes`, await waitNpc(page, 4000));
    await page.waitForTimeout(8500);
    check(
      `${label}: the newsletter card waits while Tælleren asks`,
      await page.locator('#nyhed').isHidden(),
    );
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    check(`${label}: Escape closes the box`, (await npc(page).count()) === 0);
    check(
      `${label}: Escape is not an answer`,
      (await page.evaluate(() => localStorage.getItem('bmo-samtykke'))) === null &&
        sent.length === 0,
      JSON.stringify(sent),
    );
    await context.close();
    ({ context, page, problems, sent } = await newPage(browser, opts));
    await page.goto(`${base}/`);
    await waitNpc(page);
    await npc(page).getByRole('button', { name: 'Nej tak' }).click();
    await page.waitForTimeout(800);
    check(`${label}: Nej tak closes the question`, (await npc(page).count()) === 0);
    check(`${label}: Nej tak sends nothing`, sent.length === 0, JSON.stringify(sent));
    check(
      `${label}: the answer is remembered`,
      (await page.evaluate(() => JSON.parse(localStorage.getItem('bmo-samtykke')))).valg === 'nej',
    );
    await page.reload();
    await page.waitForTimeout(3000);
    check(
      `${label}: no question after an answer`,
      !(await visible(page)) && (await npc(page).count()) === 0,
    );
    check(
      `${label}: the footer has no separate cookie button`,
      (await page.locator('.mini .stat, .mini [data-samtykke]').count()) === 0,
    );
    check(
      `${label}: the shield is named Privatliv og cookies`,
      (await page.locator('.mini .pol').getAttribute('aria-label')) === 'Privatliv og cookies',
    );
    await page.locator('.mini .pol').click();
    await page.waitForSelector('#privat:not([hidden])', { timeout: 3000 });
    await page.waitForTimeout(1800);
    const choice = page.locator('#cookies-valg');
    const settings = await choice.innerText();
    check(
      `${label}: the policy shows the current answer first`,
      /Cookies og statistik/.test(settings) && /Du sagde nej den/.test(settings),
      settings,
    );
    check(
      `${label}: the current answer is marked`,
      (await choice.getByRole('button', { name: 'Nej tak' }).getAttribute('aria-pressed')) ===
        'true' &&
        (await choice.getByRole('button', { name: 'Ja tak' }).getAttribute('aria-pressed')) ===
          'false',
    );
    const [pa, pb] = [
      await choice.getByRole('button', { name: 'Ja tak' }).boundingBox(),
      await choice.getByRole('button', { name: 'Nej tak' }).boundingBox(),
    ];
    check(
      `${label}: the policy's answers are the same size`,
      pa &&
        pb &&
        Math.abs(pa.width - pb.width) < 1 &&
        Math.abs(pa.height - pb.height) < 1 &&
        pa.height >= 44,
      JSON.stringify([pa, pb]),
    );
    const top = await choice.boundingBox();
    check(
      `${label}: the choice is on the first screen`,
      top && top.y + top.height <= page.viewportSize().height,
      JSON.stringify(top),
    );
    check(
      `${label}: the policy opens on the Privatliv tab`,
      (await page.locator('#privat-tekst').isVisible()) &&
        (await page.locator('#cookie-tekst').isHidden()),
    );
    await shot(page, `${label}-valg`);
    await page.locator('#fane-cookies').click();
    await page.waitForTimeout(500);
    check(
      `${label}: the Cookies tab shows the cookie policy`,
      (await page.locator('#privat-statistik').isVisible()) &&
        (await page.locator('#privat-tekst').isHidden()) &&
        (await page.locator('#fane-cookies').getAttribute('aria-selected')) === 'true',
    );
    const rings = await page
      .locator('#cookies-valg button, .faner button')
      .evaluateAll(list =>
        list.map(item => getComputedStyle(item).outlineStyle).filter(style => style !== 'none'),
      );
    check(
      `${label}: no ring on the marked answer or the tabs after a click`,
      rings.length === 0,
      rings.join(),
    );
    await shot(page, `${label}-cookies`);
    if (!phone) {
      await page.locator('#fane-cookies').focus();
      await page.keyboard.press('ArrowLeft');
      check(
        `${label}: arrow keys move between the tabs`,
        await page.evaluate(
          () =>
            document.activeElement?.id === 'fane-privatliv' &&
            document.activeElement.getAttribute('aria-selected') === 'true' &&
            !document.querySelector('#privat-tekst').hidden,
        ),
      );
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector('#privat', { state: 'hidden', timeout: 3000 }).catch(() => {});
    check(`${label}: Escape closes the policy`, await page.locator('#privat').isHidden());
    check(
      `${label}: still nothing sent`,
      sent.length === 0 && Object.keys(server.counts()).length === 0,
      JSON.stringify(sent),
    );
    check(`${label}: no page errors after a no`, problems.length === 0, problems.join(' | '));
    await page.goto('about:blank');
    await page.goto(`${base}/#cookies`);
    await page.waitForSelector('#privat:not([hidden])', { timeout: 4000 });
    await page.waitForTimeout(1500);
    check(
      `${label}: /#cookies opens the Cookies tab`,
      (await page.locator('#fane-cookies').getAttribute('aria-selected')) === 'true',
    );
    await page.locator('#cookies-valg').getByRole('button', { name: 'Ja tak' }).click();
    await page.waitForTimeout(1000);
    check(
      `${label}: Ja tak in the policy records the yes`,
      server.records().join() === 'ja|1',
      server.records().join(),
    );
    check(
      `${label}: the policy shows the new answer`,
      /Du sagde ja den/.test(await page.locator('#cookies-valg .valg-status').innerText()) &&
        (await page
          .locator('#cookies-valg')
          .getByRole('button', { name: 'Ja tak' })
          .getAttribute('aria-pressed')) === 'true',
    );
    check(
      `${label}: the policy stays open after an answer`,
      await page.locator('#privat').isVisible(),
    );
    await page.locator('#cookies-valg').getByRole('button', { name: 'Nej tak' }).click();
    await page.waitForTimeout(800);
    check(
      `${label}: Nej tak in the policy withdraws it`,
      server.records().join() === 'ja|1,nej|1',
      server.records().join(),
    );
    await context.close();

    server.reset();
    ({ context, page, problems, sent } = await newPage(browser, opts));
    await page.goto(`${base}/`);
    await waitNpc(page);
    await npc(page).getByRole('button', { name: 'Ja tak' }).click();
    await page.waitForTimeout(1200);
    const record = sent.filter(item => item.url === '/api/samtykke.php');
    const views = sent.filter(item => item.url === '/api/stat.php');
    check(
      `${label}: Ja tak stores one consent record`,
      record.length === 1 &&
        /"valg":"ja"/.test(record[0].body) &&
        server.records().join() === 'ja|1',
      JSON.stringify(record) + server.records(),
    );
    check(
      `${label}: the record id is not sent with statistics`,
      views.every(item => !item.body.includes(JSON.parse(record[0]?.body ?? '{}').id)),
    );
    check(
      `${label}: Ja tak counts this page`,
      views.length === 1 && server.counts()['side:forside'] === 1,
      JSON.stringify(server.counts()),
    );
    check(
      `${label}: a direct visit counts as a visit`,
      server.counts()['kilde:direkte'] === 1 && server.counts()['besoeg:'] === 1,
      JSON.stringify(server.counts()),
    );
    check(
      `${label}: the device is right`,
      server.counts()[`enhed:${phone ? 'telefon' : 'computer'}`] === 1,
      JSON.stringify(server.counts()),
    );
    if (!phone) {
      await page.keyboard.type('bmo');
      await page.waitForTimeout(400);
    }
    await page.goto(`${base}/indeks/`, { referer: `${base}/` });
    await page.waitForTimeout(2500);
    const after = server.counts();
    check(
      `${label}: the next page counts as a view, not a visit`,
      after['side:indeks'] === 1 && after['besoeg:'] === 1,
      JSON.stringify(after),
    );
    if (!phone)
      check(
        `${label}: the disco is sent when the page is left`,
        after['brug:disco'] === 1,
        JSON.stringify(after),
      );
    check(`${label}: no popup on the next page after a yes`, !(await visible(page)));
    await page.locator('[data-samtykke]').click();
    await waitCard(page);
    check(
      `${label}: the index page control opens the card`,
      /Du sagde ja den/.test(await card(page).innerText()),
    );
    await card(page).getByRole('button', { name: 'Nej tak' }).click();
    await page.waitForTimeout(800);
    check(
      `${label}: withdrawing is recorded`,
      server.records().join() === 'ja|1,nej|1',
      server.records().join(),
    );
    const before = JSON.stringify(server.counts());
    await page.goto(`${base}/regnskab/`, { referer: `${base}/indeks/` });
    await page.waitForTimeout(2500);
    check(
      `${label}: after withdrawing nothing more is counted`,
      JSON.stringify(server.counts()) === before,
      JSON.stringify(server.counts()),
    );
    check(`${label}: no page errors after a yes`, problems.length === 0, problems.join(' | '));
    await context.close();

    server.reset();
    ({ context, page, problems, sent } = await newPage(browser, { ...opts, gpc: true }));
    await page.goto(`${base}/`);
    await page.waitForTimeout(4000);
    check(`${label}: Global Privacy Control means no popup`, !(await visible(page)));
    await page.locator('.mini .pol').click();
    await page.waitForSelector('#privat:not([hidden])', { timeout: 3000 });
    await page.waitForTimeout(1500);
    check(
      `${label}: the policy explains the browser's signal`,
      /Din browser beder om ikke at blive talt med/.test(
        await page.locator('#cookies-valg').innerText(),
      ),
    );
    check(
      `${label}: and offers no answers`,
      await page.locator('#cookies-valg').getByRole('button', { name: 'Ja tak' }).isHidden(),
    );
    check(
      `${label}: Global Privacy Control sends nothing`,
      sent.length === 0,
      JSON.stringify(sent),
    );
    await context.close();

    server.reset();
    ({ context, page, problems, sent } = await newPage(browser, opts));
    await page.goto(`${base}/kort/`);
    check(`${label}: the popup appears on the map`, await waitCard(page, 15000));
    const dock = await page.locator('nav.knapper').boundingBox();
    const credits = await page.locator('.kredit').boundingBox();
    const popup = await card(page).boundingBox();
    const clear = (a, b) =>
      a.x + a.width <= b.x ||
      b.x + b.width <= a.x ||
      a.y + a.height <= b.y ||
      b.y + b.height <= a.y;
    check(
      `${label}: the popup sits above the map's buttons`,
      dock && popup && popup.y + popup.height <= dock.y + 1,
      JSON.stringify([popup, dock]),
    );
    check(
      `${label}: the popup leaves the credits and cookie button free`,
      credits && popup && clear(popup, credits),
      JSON.stringify([popup, credits]),
    );
    const kage = await page.locator('.kredit [data-samtykke]').boundingBox();
    const sizes = await page.evaluate(() =>
      [...document.querySelectorAll('.dok button')]
        .filter(b => b.offsetParent)
        .map(b => [b.getBoundingClientRect().left, b.getBoundingClientRect().right]),
    );
    check(
      `${label}: the map's cookie button is visible`,
      kage && kage.width >= 20,
      JSON.stringify(kage),
    );
    check(
      `${label}: the map's dock buttons do not overlap`,
      sizes.every((s, i) => i === 0 || s[0] >= sizes[i - 1][1] - 1.1),
      JSON.stringify(sizes),
    );
    await page.goto(`${base}/indeks/`);
    await page.waitForTimeout(3000);
    check(
      `${label}: an ignored popup does not come back in the same session`,
      !(await visible(page)),
    );
    check(`${label}: ignoring sends nothing`, sent.length === 0, JSON.stringify(sent));
    await page.goto(`${base}/kort/`);
    await page.locator('.kredit [data-samtykke]').click();
    check(`${label}: the map's cookie button opens the card`, await waitCard(page));
    await card(page).getByRole('button', { name: 'Ja tak' }).click();
    await page.waitForTimeout(1200);
    check(
      `${label}: a yes on the map counts the map`,
      server.counts()['side:kort'] === 1,
      JSON.stringify(server.counts()),
    );
    check(
      `${label}: no page errors on the map`,
      problems.filter(p => !/tiles|pmtiles|Failed to load resource/.test(p)).length === 0,
      problems.join(' | '),
    );
    await context.close();

    if (!phone) {
      server.reset();
      ({ context, page, problems, sent } = await newPage(browser, opts));
      await page.goto(`${base}/`);
      await waitNpc(page);
      await npc(page).getByRole('button', { name: 'Ja tak' }).click();
      await page.waitForTimeout(2200);
      await page
        .waitForFunction(() => !document.querySelector('.dialogue'), null, { timeout: 15000 })
        .catch(() => {});
      await page.locator('a[href="kort/"]').first().click();
      await page.waitForTimeout(6000);
      const frame = page
        .frames()
        .find(item => item.url().includes('/kort/') && item !== page.mainFrame());
      check(`${label}: the map opens in its frame`, Boolean(frame));
      check(
        `${label}: no popup inside the map frame`,
        frame ? (await frame.locator('section.samtykke').count()) === 0 : false,
      );
      check(
        `${label}: the map frame sends no page view`,
        sent.filter(item => item.frame === 'ramme').length === 0 && !server.counts()['side:kort'],
        JSON.stringify(sent),
      );
      await page.goto(`${base}/indeks/`, { referer: `${base}/` });
      await page.waitForTimeout(2000);
      check(
        `${label}: opening the map from the front page counts as use`,
        server.counts()['brug:kort'] === 1,
        JSON.stringify(server.counts()),
      );
      await context.close();
    }

    ({ context, page } = await newPage(browser, {
      ...opts,
      dark: true,
      ...(phone ? { viewport: { width: 320, height: 568 } } : {}),
    }));
    await page.goto(`${base}/`);
    await waitNpc(page);
    const small = await npc(page).boundingBox();
    const size = page.viewportSize();
    check(
      `${label}: dark, ${size.width} px: Tælleren's box fits`,
      small && small.x >= 0 && small.x + small.width <= size.width && small.y >= 0,
      JSON.stringify(small),
    );
    await shot(page, `${label}-moerk`);
    await page.evaluate(() => sessionStorage.clear());
    await page.goto(`${base}/kort/`);
    await waitCard(page, 15000);
    check(
      `${label}: dark: the map's card uses the night palette`,
      (await card(page)
        .locator('.samtykke-kort')
        .evaluate(el => getComputedStyle(el).backgroundColor)) === 'rgb(30, 40, 67)',
    );
    await shot(page, `${label}-kort`);
    await page.goto(`${base}/regnskab/`);
    await page.locator('[data-samtykke]').click();
    check(`${label}: the Wrapped control opens the card`, await waitCard(page));
    await context.close();
  } finally {
    await browser.close();
  }
}

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const server = await startServer();
  try {
    await suite(chromium, 'chromium', server, false);
    await suite(webkit, 'webkit-iphone', server, true);
  } catch (error) {
    check('no exception', false, error?.stack ?? error);
  } finally {
    server.stop();
  }
  console.log(`samtykke_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

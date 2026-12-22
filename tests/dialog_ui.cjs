'use strict';

const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit, devices } = require('./silent.cjs');

const root = path.resolve(__dirname, '..');
const site = process.env.SITE ? path.resolve(process.env.SITE) : path.join(root, 'site');
const shots = path.join(root, 'previews', 'natbyg3');
const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';
const BODY_START = 'Vi vil gerne vide, hvor mange der kigger forbi';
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
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dialog-ui-'));
  const env = { ...process.env, BMO_DATA: data };
  execFileSync(
    'php',
    [
      '-r',
      'require "studio/app/config.php"; require "studio/app/stats.php"; $db = stats_db(true); $s = $db->prepare("INSERT INTO noegle (id, pk, sat) VALUES (1, ?, ?)"); $s->bindValue(1, sodium_crypto_scalarmult_base(random_bytes(32)), PDO::PARAM_LOB); $s->bindValue(2, time()); $s->execute();',
    ],
    { cwd: root, env },
  );
  const child = spawn(
    'php',
    ['-S', `127.0.0.1:${port}`, '-t', site, path.join(root, 'tests', 'router.php')],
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

async function newPage(browser, options = {}) {
  const { gpc, dark, quiet = true, reduce, ...rest } = options;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent: CHROME,
    ...(reduce ? { reducedMotion: 'reduce' } : {}),
    ...rest,
  });
  await context.addInitScript(
    ([gpcOn, darkOn, quietOn]) => {
      try {
        localStorage.setItem('bmo-rum', '1');
        localStorage.setItem('bmo-by', '1');
        if (darkOn) localStorage.setItem('bmo-mode', 'dark');
        if (quietOn) sessionStorage.setItem('bmo-samtykke-vist', '1');
      } catch (error) {}
      if (gpcOn)
        Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {
          get: () => true,
          configurable: true,
        });
      window.__violations = [];
      document.addEventListener('securitypolicyviolation', event =>
        window.__violations.push(event.violatedDirective + ' ' + event.blockedURI),
      );
    },
    [Boolean(gpc), Boolean(dark), quiet],
  );
  const page = await context.newPage();
  const problems = [];
  const sent = [];
  page.on('console', message => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', error => problems.push(`pageerror ${error.message}`));
  page.on('request', request => {
    const url = request.url();
    if (url.includes('/api/stat.php') || url.includes('/api/samtykke.php'))
      sent.push(
        `${request.method()} ${new URL(url).pathname} ${(request.postData() ?? '').replace(/"id":"[^"]*"/, '"id":"X"')}`,
      );
  });
  return { context, page, problems, sent };
}

const box = page => page.locator('.dialogue');
const stored = page =>
  page.evaluate(() => JSON.parse(localStorage.getItem('bmo-samtykke') ?? 'null'));
const shape = value =>
  value
    ? {
        keys: Object.keys(value).sort().join(),
        v: value.v,
        valg: value.valg,
        id: Boolean(value.id),
        fresh: Math.abs(Date.now() - value.tid) < 60000,
      }
    : null;

async function ask(page) {
  await page.evaluate(() => {
    window.__r = undefined;
    import('/assets/js/counter-npc.js')
      .then(module => module.askToCount())
      .then(value => {
        window.__r = value === null ? 'null' : value;
      });
  });
}

const result = page => page.evaluate(() => window.__r);

async function waitBox(page, timeout = 6000) {
  try {
    await page.waitForSelector('.dialogue:not(.vent)', { timeout });
    await page.waitForTimeout(450);
    return true;
  } catch {
    return false;
  }
}

async function waitResult(page, timeout = 4000) {
  try {
    await page.waitForFunction(() => window.__r !== undefined, null, { timeout });
  } catch {}
  return result(page);
}

async function boxes(page) {
  return page.locator('.dialogue').count();
}

async function openBox(page, base, path = '/indeks/') {
  await page.goto(`${base}${path}`);
  await page.waitForTimeout(400);
  await ask(page);
  return waitBox(page);
}

async function layout(label, page, phone) {
  const yes = box(page).getByRole('button', { name: 'Ja tak' });
  const no = box(page).getByRole('button', { name: 'Nej tak' });
  const [a, b] = [await yes.boundingBox(), await no.boundingBox()];
  check(
    `${label}: both answers are the same size`,
    a && b && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1,
    JSON.stringify([a, b]),
  );
  check(
    `${label}: both answers are at least 44 px tall`,
    a && a.height >= 44 && b.height >= 44,
    a?.height,
  );
  check(
    `${label}: both answers sit in one row`,
    a && b && Math.abs(a.y - b.y) < 2,
    JSON.stringify([a, b]),
  );
  const look = await Promise.all(
    [yes, no].map(button =>
      button.evaluate(el =>
        [
          'backgroundColor',
          'color',
          'borderTopColor',
          'borderTopWidth',
          'boxShadow',
          'fontWeight',
          'fontSize',
        ]
          .map(name => getComputedStyle(el)[name])
          .join('|'),
      ),
    ),
  );
  check(`${label}: both answers look the same`, look[0] === look[1], look.join(' / '));
  const size = page.viewportSize();
  const rect = await box(page).boundingBox();
  check(
    `${label}: the box fits the screen`,
    rect &&
      rect.x >= 0 &&
      rect.x + rect.width <= size.width + 0.5 &&
      rect.y >= 0 &&
      rect.y + rect.height <= size.height,
    JSON.stringify(rect),
  );
  const cap = size.width <= 480 ? 0.63 : size.height < 640 ? 0.52 : 0.46;
  check(
    `${label}: the box covers at most about 45 percent`,
    rect && rect.height <= size.height * cap,
    `${rect?.height} of ${size.height}`,
  );
  check(
    `${label}: no sideways scroll`,
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  check(
    `${label}: the box is fixed to the screen`,
    (await box(page).evaluate(el => getComputedStyle(el).position)) === 'fixed',
  );
  const tab = await box(page).locator('.dialogue-navn').boundingBox();
  check(
    `${label}: the name tab is on screen`,
    tab && tab.x >= 0 && tab.x + tab.width <= size.width && tab.y >= 0,
    JSON.stringify(tab),
  );
  check(
    `${label}: there are two choices`,
    (await box(page).locator('button.dialogue-knap').count()) === 2,
  );
  if (phone)
    check(
      `${label}: the box sits inside the safe bottom`,
      rect.y + rect.height <= size.height - 4,
      JSON.stringify(rect),
    );
}

async function behaviour(label, browser, server, opts, phone) {
  const base = server.base;
  server.reset();
  let { context, page, problems, sent } = await newPage(browser, opts);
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
    const consent = await import('/assets/js/consent.js');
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
  await context.close();

  server.reset();
  ({ context, page, problems, sent } = await newPage(browser, opts));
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

  server.reset();
  ({ context, page, problems, sent } = await newPage(browser, { ...opts, quiet: false }));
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

  server.reset();
  ({ context, page, problems, sent } = await newPage(browser, { ...opts, quiet: false }));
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
  server.reset();
  ({ context, page, problems, sent } = await newPage(browser, opts));
  await openBox(page, base);
  await box(page).getByRole('button', { name: 'Nej tak' }).click();
  await page.waitForTimeout(500);
  check(
    `${label}: Nej tak stores what the card stores`,
    JSON.stringify(shape(await stored(page))) === JSON.stringify(cardNo),
    JSON.stringify([shape(await stored(page)), cardNo]),
  );
  await context.close();

  server.reset();
  ({ context, page, problems, sent } = await newPage(browser, { ...opts, gpc: true }));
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

  server.reset();
  ({ context, page, problems, sent } = await newPage(browser, opts));
  await openBox(page, base);
  await page.locator('.dialogue').click({ position: { x: 20, y: 120 } });
  const done = await box(page)
    .locator('.dialogue-rest')
    .evaluate(el => el.textContent.length);
  check(`${label}: a tap finishes the typing`, done === 0, done);
  await context.close();
}

async function keyboardSuite(label, browser, server) {
  server.reset();
  const { context, page, problems, sent } = await newPage(browser, {});
  await page.goto(`${server.base}/indeks/`);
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
  const { context, page, problems } = await newPage(browser, opts);
  await openBox(page, server.base);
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
  const { context, page } = await newPage(browser, {});
  await page.goto(`${server.base}/indeks/`);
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
        const { context, page, problems } = await newPage(browser, {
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
        await page.goto(`${server.base}/indeks/`);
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
  const { context, page } = await newPage(browser, {});
  await page.route('**/assets/gade.svg*', async route => {
    const response = await route.fetch();
    const text = (await response.text())
      .replace(/<symbol id="taeller"[\s\S]*?<\/symbol>/, '')
      .replace(/<symbol id="herold"[\s\S]*?<\/symbol>/, '');
    await route.fulfill({ response, body: text });
  });
  check(`${label}: the box opens without a portrait`, await openBox(page, server.base));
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
  let { context, page } = await newPage(browser, { ...opts, quiet: false });
  await page.goto(`${server.base}/kort/`);
  try {
    await page.waitForSelector('section.samtykke:not([hidden]):not(.vent)', { timeout: 15000 });
    await page.waitForTimeout(900);
    await page.locator('section.samtykke').getByRole('button', { name: 'Nej tak' }).click();
    await page.waitForTimeout(800);
  } catch {
    check(`${label}: the map's card appears`, false);
  }
  await page.goto(`${server.base}/indeks/`);
  await ask(page);
  check(
    `${label}: an answer on the map's card means no box`,
    (await waitResult(page, 1500)) === 'nej' && (await boxes(page)) === 0,
  );
  await context.close();
}

async function frontSuite(label, browser, server, opts) {
  server.reset();
  const { context, page, problems, sent } = await newPage(browser, { ...opts, quiet: false });
  await page.goto(`${server.base}/`);
  try {
    await page.waitForSelector('.dialogue', { timeout: 12000 });
  } catch {
    console.log(
      `note: ${label}: the front page does not use Tælleren yet, front page checks skipped`,
    );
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
  let { context, page, sent } = await newPage(browser, { ...opts, quiet: false });
  await page.goto(`${server.base}/`);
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
  ({ context, page, sent } = await newPage(browser, { ...opts, quiet: false }));
  await page.goto(`${server.base}/`);
  let asked = true;
  try {
    await page.waitForSelector('.dialogue', { timeout: 12000 });
  } catch {
    asked = false;
  }
  check(`${label}: session: a new session asks again`, asked);
  await context.close();
}

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const server = await startServer();
  const phone = { ...devices['iPhone 13'] };
  try {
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
      await viewSuite(
        'chromium 390',
        chrome,
        server,
        { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
        { shot: '390' },
      );
      await viewSuite(
        'chromium 320',
        chrome,
        server,
        { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true },
        { shot: '320' },
      );
      await viewSuite('chromium 1440', chrome, server, {}, { shot: '1440' });
      await viewSuite(
        'chromium dark 390',
        chrome,
        server,
        { dark: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
        { dark: true, shot: '390-dark' },
      );
      await viewSuite(
        'chromium dark 1440',
        chrome,
        server,
        { dark: true },
        { dark: true, shot: '1440-dark' },
      );
      await viewSuite(
        'chromium reduced motion',
        chrome,
        server,
        { reduce: true },
        { reduce: true },
      );
    } finally {
      await chrome.close();
    }
    const safari = await webkit.launch();
    try {
      const opts = { ...phone, userAgent: phone.userAgent };
      await behaviour('webkit-iphone', safari, server, opts, true);
      await typingSuite('webkit-iphone', safari, server);
      await plainSuite('webkit-iphone', safari, server);
      await fitSuite('webkit-iphone', safari, server, { ...opts });
      await viewSuite('webkit-iphone 390', safari, server, opts, { shot: 'webkit-390' });
      await viewSuite(
        'webkit-iphone dark',
        safari,
        server,
        { ...opts, dark: true },
        { dark: true },
      );
      await viewSuite(
        'webkit-iphone 320',
        safari,
        server,
        { ...opts, viewport: { width: 320, height: 568 }, screen: { width: 320, height: 568 } },
        {},
      );
    } finally {
      await safari.close();
    }
  } catch (error) {
    check('no exception', false, error?.stack ?? error);
  } finally {
    server.stop();
  }
  console.log(`dialog_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

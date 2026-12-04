'use strict';

const { spawn, spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const root = path.resolve(__dirname, '..');
const build = path.resolve(process.env.STUDIO_BUILD || path.join(root, 'studio', 'dist'));
const ONLY = process.env.STUDIO_ONLY || '';
let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : `: ${String(detail).slice(0, 300)}`}`);
}

async function step(name, fn) {
  try {
    await fn();
  } catch (error) {
    fail += 1;
    const where = String(error.stack)
      .split('\n')
      .filter(line => line.includes('studio_places.cjs'))
      .map(line => line.replace(/^.*studio_places\.cjs:/, '').replace(')', ''))
      .join(' ');
    console.log(`FAIL ${name}: ${String(error.message).split('\n')[0]} at ${where}`);
  }
}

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
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-places-'));
  const child = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(build, 'public'),
      path.join(root, 'tests', 'studio_router.php'),
    ],
    {
      env: {
        ...process.env,
        STUDIO_DATA: data,
        STUDIO_PORT: String(port),
        PHP_CLI_SERVER_WORKERS: '4',
      },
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
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const env = {
    ...process.env,
    STUDIO_TEST: '1',
    STUDIO_DATA: data,
    STUDIO_APP: path.join(build, 'app'),
  };
  return {
    base: `http://localhost:${port}`,
    data,
    env,
    token: execFileSync('php', [path.join(root, 'tests', 'studio_session.php'), 'Test A'], {
      env,
      encoding: 'utf8',
    }).trim(),
    stop() {
      process.kill(-child.pid, 'SIGTERM');
      fs.rmSync(data, { recursive: true, force: true });
    },
  };
}

function seed(server) {
  const text = execFileSync('node', [path.join(root, 'studio', 'places-to-json.mjs')], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-places-seed-'));
  const file = path.join(folder, 'steder.json');
  fs.writeFileSync(file, text);
  const result = spawnSync('php', [path.join(build, 'app', 'studio_admin.php'), 'importer', file], {
    env: server.env,
    encoding: 'utf8',
  });
  fs.rmSync(folder, { recursive: true, force: true });
  if (result.status !== 0)
    throw new Error(`importer: ${(result.stdout + result.stderr).slice(0, 160)}`);
}

async function api(server, handling, query = '', body = null) {
  const init = { headers: { 'Sec-Fetch-Site': 'same-origin', Cookie: `studio=${server.token}` } };
  if (body) {
    init.method = 'POST';
    init.headers.Origin = server.base;
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const reply = await fetch(`${server.base}/api.php?h=${handling}${query}`, init);
  return reply.json();
}

const place = (server, id) => api(server, 'sted', `&id=${id}`).then(reply => reply.sted);
const clockBy = (server, seconds) =>
  fs.writeFileSync(path.join(server.data, 'test-offset'), String(seconds));

function renewSession(server) {
  const code =
    "require getenv('STUDIO_APP') . '/start.php'; db_run('UPDATE session SET trin = ?', [now()]);";
  const result = spawnSync('php', ['-r', code], { env: server.env, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`renew: ${result.stderr}`);
}

async function poll(fn, ms = 5000) {
  const end = Date.now() + ms;
  let last;
  for (;;) {
    last = await fn();
    if (last) return last;
    if (Date.now() > end) return last;
    await new Promise(resolve => setTimeout(resolve, 80));
  }
}

async function newPage(browser, server, counters, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport });
  await context.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
  const page = await context.newPage();
  const problems = [];
  const dialogs = [];
  page.on('console', message => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', error => problems.push(`pageerror ${error.message}`));
  page.on('requestfailed', request => problems.push(`failed ${request.url()}`));
  page.on('response', response => {
    if (response.status() >= 500) problems.push(`http ${response.status()} ${response.url()}`);
  });
  page.on('dialog', dialog => {
    dialogs.push(dialog.message());
    dialog.dismiss();
  });
  await page.addInitScript(() => {
    window.violations = [];
    document.addEventListener('securitypolicyviolation', event => {
      window.violations.push(
        `${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber} ${event.sample}`,
      );
    });
  });
  await page.exposeFunction('studioRenew', async () => {
    renewSession(server);
    counters.renewals += 1;
    return true;
  });
  return { context, page, problems, dialogs };
}

async function open(page, server, hash) {
  await page.goto('about:blank');
  await page.goto(`${server.base}/${hash}`, { waitUntil: 'load' });
  await page.waitForSelector('body[data-klar]', { timeout: 8000 });
  await page.evaluate(async () => {
    const client = await import('/assets/js/api-client.js');
    client.onStepUp(() => window.studioRenew());
  });
}

const editor = page => page.locator('#indhold > section[data-skaerm="sted"]');
const list = page => page.locator('#indhold > section[data-skaerm="steder"]');
const toast = page => page.locator('#toast');
const byLabel = (page, label) => editor(page).getByLabel(label, { exact: true });

async function edit(page, label, value) {
  const field = byLabel(page, label);
  await field.fill(value);
  await field.blur();
}

async function ready(page, id) {
  await page.waitForSelector(`#indhold > section[data-skaerm="sted"] h1`, { timeout: 8000 });
  if (id) {
    await page.waitForSelector(`#indhold > section[data-skaerm="steder"] a[data-id="${id}"]`, {
      timeout: 8000,
    });
  }
}

async function undo(page) {
  await page.locator('#toast button', { hasText: 'Fortryd' }).click();
}

const hoursOf = async (server, id) => (await place(server, id)).t;

async function listSuite(engine, server, page) {
  const places = (await api(server, 'steder')).steder;
  await step(`${engine}: the list`, async () => {
    await open(page, server, '#steder');
    await list(page).locator('ul.raekker a.rad').first().waitFor({ timeout: 8000 });
    const rows = await list(page).locator('ul.raekker a.rad').count();
    check('list: one row per place', rows === places.length, `${rows} of ${places.length}`);
    check(
      'list: the title tag counts the places',
      (await list(page).locator('.titel .tag').innerText()) === `${places.length} steder`,
    );
    const input = list(page).locator('.soeg input');
    await input.fill('rondo');
    check('list: search finds a place', (await list(page).locator('a.rad').count()) === 1);
    check(
      'list: search finds on district too',
      (await (async () => {
        await input.fill('vesterbro');
        return list(page).locator('a.rad').count();
      })()) === places.filter(p => p.by === 'Vesterbro').length,
    );
    await input.fill('zzzz');
    check(
      'list: no match says so',
      (await list(page).locator('.tom').innerText()).includes('Ingen steder'),
    );
    await input.fill('');
    const chips = [
      ['Mangler åbningstider', places.filter(p => !p.tider).length],
      ['Lukket', places.filter(p => p.lukket).length],
      ['Skjult', 0],
      ['Uden anmeldelse', places.filter(p => p.besog === 0).length],
    ];
    for (const [label, expected] of chips) {
      await list(page).getByRole('button', { name: label, exact: true }).click();
      const count = await list(page).locator('ul.raekker a.rad').count();
      check(`list: filter ${label}`, count === expected, `${count} of ${expected}`);
      check(
        `list: filter ${label} is pressed`,
        (await list(page)
          .getByRole('button', { name: label, exact: true })
          .getAttribute('aria-pressed')) === 'true',
      );
    }
    await list(page).getByRole('button', { name: 'Alle', exact: true }).click();
    await list(page).getByRole('button', { name: 'Vesterbro', exact: true }).click();
    check(
      'list: district filter',
      (await list(page).locator('ul.raekker a.rad').count()) ===
        places.filter(p => p.by === 'Vesterbro').length,
    );
    await list(page).getByRole('button', { name: 'Vesterbro', exact: true }).click();
    check(
      'list: a second tap clears the district',
      (await list(page).locator('ul.raekker a.rad').count()) === places.length,
    );
    await open(page, server, '#hjem');
    await page.keyboard.press('/');
    await page.waitForSelector('#indhold > section[data-skaerm="steder"] .soeg input');
    check(
      'list: the / key focuses the search',
      await page.evaluate(() => document.activeElement?.closest('.soeg') !== null),
    );
  });
}

async function fieldsSuite(engine, server, page, id) {
  const bad = (label, value) =>
    step(`${engine}: ${label} ${value} is refused`, async () => {
      const before = await place(server, id);
      const field = byLabel(page, label);
      await field.fill(value);
      await field.blur();
      check(
        `${label} ${value}: marked invalid`,
        (await field.getAttribute('aria-invalid')) === 'true',
      );
      check(
        `${label} ${value}: a message shows`,
        (await field.locator('xpath=following-sibling::small').innerText()).length > 5,
      );
      const after = await place(server, id);
      check(`${label} ${value}: the server value is unchanged`, after.rev === before.rev);
    });

  await step(`${engine}: the editor opens`, async () => {
    await open(page, server, `#sted/${id}`);
    await ready(page, id);
    check('editor: h1 names the place', (await editor(page).locator('h1').innerText()) === 'Rondo');
    check(
      'editor: both panes side by side',
      await page.evaluate(() => {
        const a = document.querySelector('[data-skaerm="steder"]').getBoundingClientRect();
        const b = document.querySelector('[data-skaerm="sted"]').getBoundingClientRect();
        return a.right <= b.left + 1 && Math.abs(a.top - b.top) < 40;
      }),
    );
    check(
      'editor: the list marks the open place',
      (await list(page).locator(`a.rad[data-id="${id}"].aaben`).count()) === 1,
    );
    check('editor: name field', (await byLabel(page, 'Navn').inputValue()) === 'Rondo');
    check('editor: district field', (await byLabel(page, 'Bydel').inputValue()) === 'Nørrebro');
    check(
      'editor: the web address is shown locked',
      (await editor(page).locator('.slug').innerText()) === 'rondo',
    );
    check(
      'editor: the card shows the name',
      (await editor(page).locator('.o-navn').innerText()) === 'Rondo',
    );
  });

  await step(`${engine}: name`, async () => {
    const field = byLabel(page, 'Navn');
    await field.fill('Rondo live');
    check(
      'name: the card follows while typing',
      (await editor(page).locator('.o-navn').innerText()) === 'Rondo live',
    );
    await field.blur();
    check('name: saved', await poll(async () => (await place(server, id)).navn === 'Rondo live'));
    check('name: the toast says so', (await toast(page).innerText()).includes('Navn gemt'));
    check(
      'name: the toast offers undo',
      (await page.locator('#toast button', { hasText: 'Fortryd' }).count()) === 1,
    );
    check(
      'name: the list row follows',
      await poll(
        async () =>
          (await list(page).locator(`a.rad[data-id="${id}"] .navn`).innerText()) === 'Rondo live',
      ),
    );
    check(
      'name: the heading follows',
      (await editor(page).locator('h1').innerText()) === 'Rondo live',
    );
    check(
      'name: the slug stays on a published place',
      (await editor(page).locator('.slug').innerText()) === 'rondo',
    );
    await undo(page);
    check(
      'name: undo restores the value',
      await poll(async () => (await place(server, id)).navn === 'Rondo'),
    );
    check(
      'name: undo restores the field',
      await poll(async () => (await byLabel(page, 'Navn').inputValue()) === 'Rondo'),
    );
    await bad('Navn', '   ');
    await bad('Navn', 'x'.repeat(61));
  });

  await step(`${engine}: district`, async () => {
    await edit(page, 'Bydel', 'Frederiksberg');
    check(
      'district: saved',
      await poll(async () => (await place(server, id)).by === 'Frederiksberg'),
    );
    await undo(page);
    check('district: undo', await poll(async () => (await place(server, id)).by === 'Nørrebro'));
  });

  await step(`${engine}: position`, async () => {
    await bad('Breddegrad', 'abc');
    await bad('Breddegrad', '91');
    await bad('Længdegrad', '181');
    await edit(page, 'Breddegrad', '55,7');
    await edit(page, 'Længdegrad', '12.6');
    check(
      'position: both saved with a comma or a dot',
      await poll(async () => {
        const p = await place(server, id);
        return p.lat === 55.7 && p.lon === 12.6;
      }),
    );
    check(
      'position: the field shows a comma',
      (await byLabel(page, 'Længdegrad').inputValue()) === '12,6',
    );
  });

  await step(`${engine}: bun art`, async () => {
    await editor(page).getByRole('button', { name: 'Bolle 4', exact: true }).click();
    check('bun: saved', await poll(async () => (await place(server, id)).bun === 4));
    check(
      'bun: marked pressed',
      (await editor(page)
        .getByRole('button', { name: 'Bolle 4', exact: true })
        .getAttribute('aria-pressed')) === 'true',
    );
    check(
      'bun: the card shows it',
      await poll(async () =>
        (await editor(page).locator('.o-top img').getAttribute('src')).endsWith('bun-4.svg'),
      ),
    );
  });

  await step(`${engine}: links`, async () => {
    await edit(page, 'Hjemmeside', 'rondo.dk');
    check(
      'web: https added',
      await poll(async () => (await place(server, id)).web === 'https://rondo.dk'),
    );
    check(
      'web: the field shows it',
      (await byLabel(page, 'Hjemmeside').inputValue()) === 'https://rondo.dk',
    );
    await bad('Hjemmeside', 'http://rondo.dk');
    await bad('Menukort', 'ikke en adresse med mellemrum');
    await edit(page, 'Menukort', 'https://rondo.dk/menu');
    check(
      'menu: saved',
      await poll(async () => (await place(server, id)).menu === 'https://rondo.dk/menu'),
    );
    await edit(page, 'Hjemmeside', '');
    check('web: empty clears', await poll(async () => (await place(server, id)).web === null));
  });

  await step(`${engine}: closed and hidden`, async () => {
    const closed = editor(page).getByRole('switch');
    await closed.click();
    check('closed: saved', await poll(async () => (await place(server, id)).lukket === 1));
    check('closed: switch on', (await closed.getAttribute('aria-checked')) === 'true');
    check(
      'closed: the card carries the Lukket sticker',
      (await editor(page).locator('.o-top .tag').innerText()) === 'Lukket',
    );
    check(
      'closed: the list row is greyed',
      await poll(
        async () => (await list(page).locator(`a.rad[data-id="${id}"] img.graa`).count()) === 1,
      ),
    );
    await closed.click();
    check('closed: off again', await poll(async () => (await place(server, id)).lukket === 0));
    await editor(page).getByRole('button', { name: 'Skjul', exact: true }).first().click();
    check('hide: saved', await poll(async () => (await place(server, id)).skjult === 1));
    check(
      'hide: the list shows the badge',
      await poll(
        async () =>
          (await list(page).locator(`a.rad[data-id="${id}"] .tag`).innerText()) === 'Skjult',
      ),
    );
    check(
      'hide: the header says so',
      (await editor(page).locator('header.top .tag').innerText()) === 'Skjult',
    );
    await undo(page);
    check('hide: undo', await poll(async () => (await place(server, id)).skjult === 0));
    check(
      'hide: the badge goes',
      await poll(
        async () => (await list(page).locator(`a.rad[data-id="${id}"] .tag`).count()) === 0,
      ),
    );
  });

  await step(`${engine}: stale rev`, async () => {
    const current = await place(server, id);
    const other = await api(server, 'sted-gem', '', {
      sted: { id, rev: current.rev, navn: 'Andet navn' },
    });
    check(
      'stale: the other write landed',
      other.sted?.navn === 'Andet navn',
      JSON.stringify(other),
    );
    await edit(page, 'Navn', 'Mit navn');
    check(
      'stale: the toast says it was changed',
      await poll(async () => (await toast(page).innerText()).includes('ændret af en anden')),
      await toast(page).innerText(),
    );
    check(
      'stale: the row is reloaded',
      await poll(async () => (await byLabel(page, 'Navn').inputValue()) === 'Andet navn'),
    );
    check(
      'stale: the server keeps the other value',
      (await place(server, id)).navn === 'Andet navn',
    );
    await edit(page, 'Navn', 'Rondo');
    check(
      'stale: a second try with the new rev lands',
      await poll(async () => (await place(server, id)).navn === 'Rondo'),
    );
  });
}

async function hoursSuite(engine, server, page, id) {
  const day = name => editor(page).getByLabel(name, { exact: true });
  await step(`${engine}: opening hours`, async () => {
    check('hours: Monday starts closed', (await hoursOf(server, id))[0].length === 0);
    check('hours: three modes', (await editor(page).locator('.tider-ret .chip').count()) === 3);
    await editor(page).getByRole('button', { name: 'Åbn mandag', exact: true }).click();
    await day('Mandag fra').fill('20.00');
    await day('Mandag fra').blur();
    check('hours: half a row saves nothing', (await hoursOf(server, id))[0].length === 0);
    await day('Mandag til').fill('02.00');
    await day('Mandag til').blur();
    check(
      'hours: closing past midnight',
      await poll(async () => JSON.stringify((await hoursOf(server, id))[0]) === '[[1200,1560]]'),
      JSON.stringify((await hoursOf(server, id))[0]),
    );
    check(
      'hours: the row says it closes after midnight',
      await editor(page).locator('.efter:not([hidden])').first().isVisible(),
    );
    const before = (await place(server, id)).rev;
    for (const value of ['25.00', '12.99', 'abc']) {
      await day('Mandag fra').fill(value);
      await day('Mandag fra').blur();
      check(
        `hours: ${value} is refused on the field`,
        (await day('Mandag fra').getAttribute('aria-invalid')) === 'true',
      );
    }
    check('hours: refused input saves nothing', (await place(server, id)).rev === before);
    await day('Mandag fra').fill('2000');
    await day('Mandag fra').blur();
    check(
      'hours: four digits are read as a time',
      (await day('Mandag fra').inputValue()) === '20.00' &&
        (await day('Mandag fra').getAttribute('aria-invalid')) === null,
    );
    await day('Tirsdag fra').fill('20.00');
    await day('Tirsdag fra').blur();
    await day('Tirsdag til').fill('07.00');
    await day('Tirsdag til').blur();
    check(
      'hours: closing after 06.00 the next day is refused',
      (await day('Tirsdag til').getAttribute('aria-invalid')) === 'true' &&
        (await editor(page).getByText('Lukker senest 06.00 næste dag.').isVisible()),
    );
    await day('Tirsdag fra').fill('07.30');
    await day('Tirsdag fra').blur();
    await day('Tirsdag til').fill('17.00');
    await day('Tirsdag til').blur();
    await editor(page)
      .getByRole('button', { name: 'Tilføj en tid for tirsdag', exact: true })
      .click();
    await day('Tirsdag fra').nth(1).fill('18.00');
    await day('Tirsdag fra').nth(1).blur();
    await day('Tirsdag til').nth(1).fill('19.00');
    await day('Tirsdag til').nth(1).blur();
    await editor(page)
      .getByRole('button', { name: 'Tilføj en tid for tirsdag', exact: true })
      .click();
    await day('Tirsdag fra').nth(2).fill('21.00');
    await day('Tirsdag fra').nth(2).blur();
    await day('Tirsdag til').nth(2).fill('22.00');
    await day('Tirsdag til').nth(2).blur();
    check(
      'hours: three intervals on one day',
      await poll(
        async () =>
          JSON.stringify((await hoursOf(server, id))[1]) === '[[450,1020],[1080,1140],[1260,1320]]',
      ),
      JSON.stringify((await hoursOf(server, id))[1]),
    );
    check(
      'hours: no fourth interval is offered',
      (await editor(page)
        .getByRole('button', { name: 'Tilføj en tid for tirsdag', exact: true })
        .count()) === 0,
    );
    await editor(page)
      .getByRole('button', { name: 'Tilføj en tid for onsdag', exact: true })
      .click();
    await day('Onsdag fra').nth(1).fill('10.00');
    await day('Onsdag fra').nth(1).blur();
    await day('Onsdag til').nth(1).fill('11.00');
    await day('Onsdag til').nth(1).blur();
    check(
      'hours: overlapping intervals are refused',
      (await editor(page).getByText('Tiderne overlapper.').isVisible()) &&
        (await hoursOf(server, id))[2].length === 1,
    );
    await editor(page).getByRole('button', { name: 'Fjern tiden for onsdag' }).nth(1).click();
    await editor(page).getByRole('button', { name: 'Fjern tiden for onsdag' }).first().click();
    check(
      'hours: removing the last interval closes the day',
      await poll(async () => (await hoursOf(server, id))[2].length === 0),
    );
    check(
      'hours: a closed day shows Lukket',
      await editor(page).getByRole('button', { name: 'Åbn onsdag', exact: true }).isVisible(),
    );
    await editor(page).getByRole('button', { name: 'Samme hver dag', exact: true }).click();
    check(
      'hours: same every day copies the first open day',
      await poll(async () => {
        const t = await hoursOf(server, id);
        return t.every(item => JSON.stringify(item) === JSON.stringify(t[0])) && t[0].length > 0;
      }),
    );
    check(
      'hours: one row of fields for all days',
      (await editor(page).locator('.dag-blok').count()) === 1,
    );
    await day('Alle dage fra').fill('09.00');
    await day('Alle dage fra').blur();
    check(
      'hours: editing the shared row changes every day',
      await poll(async () => (await hoursOf(server, id)).every(item => item[0][0] === 540)),
    );
    await editor(page).getByRole('button', { name: 'Ved ikke', exact: true }).click();
    check(
      'hours: unknown saves null',
      await poll(async () => (await hoursOf(server, id)) === null),
    );
    check(
      'hours: the list says hours are missing',
      await poll(
        async () => (await list(page).locator(`a.rad[data-id="${id}"] .sub.mangler`).count()) === 1,
      ),
    );
    await undo(page);
    check(
      'hours: undo restores the week',
      await poll(async () => (await hoursOf(server, id)) !== null),
    );
    check(
      'hours: the editor shows the restored week',
      await poll(
        async () =>
          (await editor(page).locator('.dag-blok').count()) === 1 ||
          (await editor(page).locator('.dag-blok').count()) === 7,
      ),
    );
  });
}

async function engineRun(name, launcher) {
  const server = await startServer();
  const browser = await launcher.launch();
  const counters = { renewals: 0 };
  try {
    seed(server);
    const { context, page, problems, dialogs } = await newPage(browser, server, counters);
    const rondo = (await api(server, 'steder')).steder.find(item => item.navn === 'Rondo').id;
    if (!ONLY || ONLY === 'list') await listSuite(name, server, page);
    if (!ONLY || ONLY === 'fields') await fieldsSuite(name, server, page, rondo);
    if (!ONLY || ONLY === 'hours') await hoursSuite(name, server, page, rondo);
    check(`${name}: no page errors`, problems.length === 0, problems.join(' | '));
    check(`${name}: no dialogs`, dialogs.length === 0, dialogs.join(' | '));
    const violations = await page.evaluate(() => window.violations);
    check(`${name}: no policy violations`, violations.length === 0, violations.join(' | '));
    await context.close();
  } finally {
    await browser.close();
    server.stop();
  }
}

async function run() {
  await engineRun('webkit', webkit);
  await engineRun('chromium', chromium);
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail === 0 ? 0 : 1);
}

run().catch(error => {
  console.log(`places test failed: ${error.message}`);
  console.log(`ok ${ok}, fail ${fail + 1}`);
  process.exit(1);
});

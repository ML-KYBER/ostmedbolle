'use strict';

const { spawn, spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('./silent.cjs');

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
    renewSession(server);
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
  page.setDefaultTimeout(6000);
  const problems = [];
  const dialogs = [];
  page.on(
    'console',
    message =>
      message.type() === 'error' &&
      !/status of 40[39]/.test(message.text()) &&
      problems.push(message.text()),
  );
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
      await poll(async () => (await editor(page).locator('h1').innerText()) === 'Rondo live'),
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
    check(
      'name: the field stops at 60 characters',
      (await byLabel(page, 'Navn').getAttribute('maxlength')) === '60',
    );
  });

  await step(`${engine}: district`, async () => {
    await edit(page, 'Bydel', 'Frederiksberg');
    check(
      'district: saved',
      await poll(async () => (await place(server, id)).by === 'Frederiksberg'),
    );
    await undo(page);
    check('district: undo', await poll(async () => (await place(server, id)).by === 'Nørrebro'));
    check(
      'district: undo restores the field',
      await poll(async () => (await byLabel(page, 'Bydel').inputValue()) === 'Nørrebro'),
    );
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
      await poll(async () => (await byLabel(page, 'Længdegrad').inputValue()) === '12,6'),
    );
  });

  await step(`${engine}: bun art`, async () => {
    await editor(page).getByRole('button', { name: 'Bolle 4', exact: true }).click();
    check('bun: saved', await poll(async () => (await place(server, id)).bun === 4));
    check(
      'bun: marked pressed',
      await poll(
        async () =>
          (await editor(page)
            .getByRole('button', { name: 'Bolle 4', exact: true })
            .getAttribute('aria-pressed')) === 'true',
      ),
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
      await poll(
        async () => (await byLabel(page, 'Hjemmeside').inputValue()) === 'https://rondo.dk',
      ),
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
    check(
      'closed: switch on',
      await poll(async () => (await closed.getAttribute('aria-checked')) === 'true'),
    );
    check(
      'closed: the card carries the Lukket sticker',
      await poll(async () => (await editor(page).locator('.o-top .tag').innerText()) === 'Lukket'),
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
      await poll(
        async () => (await editor(page).locator('header.top .tag').innerText()) === 'Skjult',
      ),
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
    await open(page, server, `#sted/${id}`);
    await ready(page, id);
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
    await day('alle dage fra').fill('09.00');
    await day('alle dage fra').blur();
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

async function visitsSuite(engine, server, page, id) {
  await step(`${engine}: visits`, async () => {
    await open(page, server, `#sted/${id}`);
    await ready(page, id);
    const rows = editor(page).locator('.besog-liste > li');
    check('visits: both listed', (await rows.count()) === 2);
    const first = rows.nth(0);
    const panel = first.locator('.besog-ret');
    check('visits: closed at first', !(await panel.isVisible()));
    await first.locator('button.rad').click();
    check('visits: a click opens the visit', await panel.isVisible());
    check(
      'visits: aria-expanded follows',
      (await first.locator('button.rad').getAttribute('aria-expanded')) === 'true',
    );
    const visit = async () => (await place(server, id)).besog[0];
    const mark = (label, value) =>
      step(`${engine}: visit ${label} ${value} is refused`, async () => {
        const field = panel.getByLabel(label, { exact: true });
        const before = (await visit()).rev;
        await field.fill(value);
        await field.blur();
        check(
          `visit ${label} ${value}: marked invalid`,
          (await field.getAttribute('aria-invalid')) === 'true',
        );
        check(`visit ${label} ${value}: nothing saved`, (await visit()).rev === before);
      });
    await panel.getByLabel('Dato', { exact: true }).fill('2023-11-28');
    await panel.getByLabel('Dato', { exact: true }).blur();
    check('visit: date saved', await poll(async () => (await visit()).dato === '2023-11-28'));
    await mark('Dato', '2999-01-01');
    await panel.locator('[role="slider"][aria-label="Bollen"] .b').nth(2).click();
    check('visit: a grade saved', await poll(async () => (await visit()).bolle === 3));
    const after = await visit();
    check(
      'visit: the row shows the new BMO score',
      await poll(
        async () =>
          (await first.locator('button.rad .pille').innerText()) ===
          String(after.bmo.toFixed(1)).replace('.', ','),
      ),
      `${after.bmo} ${await first.locator('button.rad .pille').innerText()}`,
    );
    check(
      'visit: the score line follows',
      await poll(async () =>
        (await panel.locator('.visit-score').innerText()).includes(
          String(after.bmo.toFixed(1)).replace('.', ','),
        ),
      ),
    );
    await panel.getByLabel('Bolle med ost', { exact: true }).fill('36,5');
    await panel.getByLabel('Bolle med ost', { exact: true }).blur();
    check('visit: price saved', await poll(async () => (await visit()).pris === 36.5));
    await mark('Bolle med ost', 'x');
    await mark('Bolle med ost', '12,345');
    await panel.getByLabel('Med kaffe og sødt', { exact: true }).fill('');
    await panel.getByLabel('Med kaffe og sødt', { exact: true }).blur();
    check(
      'visit: price with coffee cleared',
      await poll(async () => (await visit()).prisKit === null),
    );
    await panel.getByLabel('Ostetype', { exact: true }).fill('Gouda');
    await panel.getByLabel('Ostetype', { exact: true }).blur();
    check('visit: cheese type saved', await poll(async () => (await visit()).ostetype === 'Gouda'));
    await mark('Link til Instagram', 'https://example.com/p/abcde');
    await panel
      .getByLabel('Link til Instagram', { exact: true })
      .fill('instagram.com/p/AbCdEf123/?utm=1');
    await panel.getByLabel('Link til Instagram', { exact: true }).blur();
    check(
      'visit: link normalised',
      await poll(async () => (await visit()).link === 'https://www.instagram.com/p/AbCdEf123/'),
    );
    check(
      'visit: the note is locked without keys',
      (await panel.locator('.hemmelig .laast').innerText()).includes('Låst'),
    );
    check(
      'visit: a button offers to unlock',
      (await panel.getByRole('button', { name: 'Lås op' }).count()) === 1,
    );
    const cardLater = editor(page).locator('.sted-c .offentlig .tidl');
    check('visit: the card shows the older visit', (await cardLater.count()) === 1);
    await panel.getByRole('button', { name: 'Skjul', exact: true }).click();
    check('visit: hidden', await poll(async () => (await visit()).skjult === 1));
    check(
      'visit: the row shows the badge',
      await poll(async () => await first.locator('button.rad .tag').isVisible()),
    );
    check(
      'visit: the card drops the hidden visit',
      await poll(async () => (await cardLater.count()) === 0),
    );
    await undo(page);
    check('visit: hide undone', await poll(async () => (await visit()).skjult === 0));
    check(
      'visit: the card shows it again',
      await poll(async () => (await cardLater.count()) === 1),
    );
    await panel.getByRole('button', { name: 'Slet', exact: true }).click();
    const sheet = page.getByRole('dialog');
    check('visit: delete asks first', await sheet.isVisible());
    check('visit: the sheet names what goes', (await sheet.innerText()).includes('papirkurven'));
    await sheet.getByRole('button', { name: 'Slet', exact: true }).click();
    check('visit: deleted', await poll(async () => (await place(server, id)).besog.length === 1));
    check(
      'visit: the row goes',
      await poll(async () => (await editor(page).locator('.besog-liste > li').count()) === 1),
    );
    const bin = (await api(server, 'papirkurv')).ting;
    check(
      'visit: it is in the bin',
      bin.some(item => item.type === 'besoeg'),
      JSON.stringify(bin),
    );
  });
}

async function scriptSuite(engine, server, page) {
  await step(`${engine}: a name with markup stays text`, async () => {
    const name = '<img src=x onerror=alert(1)>';
    const made = await api(server, 'sted-gem', '', {
      sted: { navn: name, by: '<b>Test</b>', lat: 55.7, lon: 12.5, bun: 2 },
    });
    check('markup: the place was made', Boolean(made.sted?.id), JSON.stringify(made));
    await api(server, 'besoeg-gem', '', {
      sted: made.sted.id,
      besoeg: {
        dato: '2024-01-02',
        bolle: 4,
        smor: 4,
        ost: 4,
        kaffe: 4,
        sodt: 4,
        ostetype: '<script>alert(2)</script>',
      },
    });
    await open(page, server, '#steder');
    await list(page).locator(`a.rad[data-id="${made.sted.id}"]`).waitFor();
    check(
      'markup: the list shows the text',
      (await list(page).locator(`a.rad[data-id="${made.sted.id}"] .navn`).innerText()) === name,
    );
    check(
      'markup: the district shows as text',
      (await list(page).locator(`a.rad[data-id="${made.sted.id}"] .sub`).innerText()).startsWith(
        '<b>Test</b>',
      ),
    );
    await open(page, server, `#sted/${made.sted.id}`);
    await ready(page, made.sted.id);
    check(
      'markup: the heading shows the text',
      (await editor(page).locator('h1').innerText()) === name,
    );
    check(
      'markup: the name field holds the text',
      (await byLabel(page, 'Navn').inputValue()) === name,
    );
    check(
      'markup: the card shows the text',
      (await editor(page).locator('.o-navn').innerText()) === name,
    );
    await editor(page).locator('.besog-liste button.rad').click();
    check(
      'markup: the cheese type holds the text',
      (await editor(page).getByLabel('Ostetype', { exact: true }).inputValue()) ===
        '<script>alert(2)</script>',
    );
    check(
      'markup: no element was made from it',
      (await page.locator('img[src="x"], #indhold script, #indhold b:text-is("Test")').count()) ===
        0,
    );
    await editor(page).getByRole('button', { name: 'Slet', exact: true }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Slet', exact: true }).click();
    await page.waitForFunction(() => location.hash === '#steder');
    await open(page, server, '#papirkurv');
    const row = page.locator('#indhold .raekker .rad .navn', { hasText: 'onerror' });
    await row.first().waitFor();
    check('markup: the bin shows the text', (await row.first().innerText()) === name);
    check(
      'markup: no element in the bin either',
      (await page.locator('img[src="x"]').count()) === 0,
    );
    const gone = (await api(server, 'papirkurv')).ting.find(item => item.navn === name);
    await api(server, 'gendan', '', { type: 'sted', id: gone.id });
    await api(server, 'slet', '', {
      type: 'sted',
      id: gone.id,
      rev: (await place(server, gone.id)).rev,
    });
  });
}

async function deleteSuite(engine, server, page, counters) {
  const find = async name => (await api(server, 'steder')).steder.find(item => item.navn === name);
  const remove = async () => {
    await editor(page).getByRole('button', { name: 'Slet', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Slet', exact: true }).click();
  };
  await step(`${engine}: delete with a fresh Face ID`, async () => {
    const target = await find('Goose Deli');
    await open(page, server, `#sted/${target.id}`);
    await ready(page, target.id);
    const before = counters.renewals;
    await editor(page).getByRole('button', { name: 'Slet', exact: true }).click();
    const sheet = page.getByRole('dialog');
    check(
      'delete: the sheet asks first',
      (await sheet.getByRole('heading').innerText()).includes('Goose Deli'),
    );
    check('delete: nothing is deleted yet', Boolean(await find('Goose Deli')));
    await sheet.getByRole('button', { name: 'Annuller', exact: true }).click();
    check(
      'delete: cancel keeps the place',
      Boolean(await find('Goose Deli')) && (await page.getByRole('dialog').count()) === 0,
    );
    await remove();
    check('delete: the place left the list', await poll(async () => !(await find('Goose Deli'))));
    check(
      'delete: no Face ID was asked for while fresh',
      counters.renewals === before,
      `${counters.renewals} ${before}`,
    );
    await page.waitForFunction(() => location.hash === '#steder');
    check('delete: the member lands on Steder', true);
    const bin = (await api(server, 'papirkurv')).ting.find(item => item.navn === 'Goose Deli');
    check(
      'delete: it is in the bin with 30 days',
      bin?.type === 'sted' && bin.dage === 30,
      JSON.stringify(bin),
    );
    check(
      'delete: the list row is gone',
      await poll(
        async () => (await list(page).locator(`a.rad[data-id="${target.id}"]`).count()) === 0,
      ),
    );
    check(
      'delete: the toast says where it went',
      (await toast(page).innerText()).includes('papirkurven'),
    );
    await undo(page);
    check('delete: undo brings it back', await poll(async () => Boolean(await find('Goose Deli'))));
    check(
      'delete: the row is back',
      await poll(
        async () => (await list(page).locator(`a.rad[data-id="${target.id}"]`).count()) === 1,
      ),
    );
  });
  await step(`${engine}: delete with a stale Face ID`, async () => {
    clockBy(server, 700);
    const target = await find('Il Buco');
    await open(page, server, `#sted/${target.id}`);
    await ready(page, target.id);
    const before = counters.renewals;
    await remove();
    check(
      'delete stale: the place left the list',
      await poll(async () => !(await find('Il Buco'))),
    );
    check(
      'delete stale: one Face ID round',
      counters.renewals === before + 1,
      `${counters.renewals} ${before}`,
    );
  });
  await step(`${engine}: a save with a stale Face ID`, async () => {
    clockBy(server, 1400);
    const target = await find('Rondo');
    await open(page, server, `#sted/${target.id}`);
    await ready(page, target.id);
    const before = counters.renewals;
    await edit(page, 'Navn', 'Rondo igen');
    check(
      'save stale: the save landed',
      await poll(async () => (await place(server, target.id)).navn === 'Rondo igen'),
    );
    check(
      'save stale: one Face ID round',
      counters.renewals === before + 1,
      `${counters.renewals} ${before}`,
    );
    await edit(page, 'Navn', 'Rondo');
    check(
      'save stale: the next save asks for nothing',
      (await poll(async () => (await place(server, target.id)).navn === 'Rondo')) &&
        counters.renewals === before + 1,
    );
  });
}

async function binSuite(engine, server, page) {
  await step(`${engine}: Papirkurv`, async () => {
    await open(page, server, '#papirkurv');
    const rows = page.locator('#indhold [data-skaerm="papirkurv"] .raekker .rad');
    await rows.first().waitFor();
    const bin = (await api(server, 'papirkurv')).ting;
    check(
      'bin: a row per thing',
      (await rows.count()) === bin.length,
      `${await rows.count()} ${bin.length}`,
    );
    check(
      'bin: the badge shows the days left',
      (await rows.first().locator('.dage b').innerText()) === '30',
    );
    check(
      'bin: a place says how many reviews',
      (await page.locator('#indhold .raekker .sub', { hasText: 'Sted' }).count()) >= 1,
    );
    const visitRow = rows.filter({ hasText: 'Anmeldelse,' });
    check('bin: the deleted visit is listed', (await visitRow.count()) === 1);
    await visitRow.getByRole('button', { name: /^Gendan/ }).click();
    check(
      'bin: the visit is back on its place',
      await poll(async () =>
        (await api(server, 'papirkurv')).ting.every(item => item.type !== 'besoeg'),
      ),
    );
    check(
      'bin: the row leaves the list',
      await poll(async () => (await rows.count()) === bin.length - 1),
    );
    check(
      'bin: the toast offers undo',
      (await page.locator('#toast button', { hasText: 'Fortryd' }).count()) === 1,
    );
    await undo(page);
    check(
      'bin: undo puts it back',
      await poll(async () =>
        (await api(server, 'papirkurv')).ting.some(item => item.type === 'besoeg'),
      ),
    );
    await rows
      .filter({ hasText: 'Anmeldelse,' })
      .getByRole('button', { name: /^Gendan/ })
      .click();
    await poll(async () =>
      (await api(server, 'papirkurv')).ting.every(item => item.type !== 'besoeg'),
    );
    const left = (await api(server, 'papirkurv')).ting.filter(item => item.type === 'sted');
    check('bin: places are waiting', left.length >= 1);
    for (const thing of left) {
      await rows
        .filter({ hasText: thing.navn })
        .getByRole('button', { name: /^Gendan/ })
        .click();
      check(
        'bin: a place is restored',
        await poll(async () =>
          (await api(server, 'steder')).steder.some(item => item.id === thing.id),
        ),
      );
    }
    check(
      'bin: Udgiv waits in the head after a restore',
      await poll(() => page.locator('#indhold .titel .udgiv-knap').isVisible()),
    );
    check(
      'bin: Udgiv is not under the toast',
      (await toast(page).isVisible()) && (await uncovered(page, '#indhold .titel .udgiv-knap')),
    );
    check('bin: a restore publishes nothing', (await page.locator('.udgiv-ark').count()) === 0);
    check(
      'bin: empty says so',
      await poll(async () => await page.locator('#indhold .tom-kort').isVisible()),
    );
    check(
      'bin: the empty card says so',
      (await page.locator('#indhold .tom-kort').innerText()).includes('Papirkurven er tom'),
    );
    check(
      'bin: the empty card has a 24px radius and centred body text',
      await page.locator('#indhold .tom-kort').evaluate(node => {
        const text = getComputedStyle(node.querySelector('p'));
        return (
          getComputedStyle(node).borderTopLeftRadius === '24px' &&
          text.textAlign === 'center' &&
          text.fontSize === '16px' &&
          node.querySelector('img') !== null
        );
      }),
    );
    check(
      'bin: intro and footnote are 14px',
      await page.evaluate(() =>
        ['#indhold .titel + .sub', '#indhold .note'].every(
          selector => getComputedStyle(document.querySelector(selector)).fontSize === '14px',
        ),
      ),
    );
    check(
      'bin: the footnote wraps pretty',
      await page.evaluate(
        () =>
          !CSS.supports('text-wrap', 'pretty') ||
          getComputedStyle(document.querySelector('#indhold .note')).textWrapStyle === 'pretty',
      ),
    );
  });
}

const uncovered = (view, selector) =>
  view.evaluate(query => {
    const node = document.querySelector(query);
    const box = node.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const toast = document.getElementById('toast').getBoundingClientRect();
    const apart =
      box.right <= toast.left ||
      box.left >= toast.right ||
      box.bottom <= toast.top ||
      box.top >= toast.bottom;
    return (hit === node || node.contains(hit)) && apart;
  }, selector);

async function polishSuite(engine, server, browser, counters, page, id) {
  await step(`${engine}: list at two-pane width`, async () => {
    const wide = await newPage(browser, server, counters, { width: 1280, height: 520 });
    const view = wide.page;
    await open(view, server, '#steder');
    await list(view).locator('ul.raekker a.rad').first().waitFor({ timeout: 8000 });
    const card = list(view).locator('.vaelg-sted');
    check('polish: an empty card asks for a place', await poll(() => card.isVisible()));
    check(
      'polish: the empty card says Vælg et sted',
      (await card.locator('h2').innerText()) === 'Vælg et sted',
    );
    const pills = await list(view)
      .locator('.pille')
      .evaluateAll(nodes =>
        nodes.map(node => [node.getBoundingClientRect().width, getComputedStyle(node).textAlign]),
      );
    check(
      'polish: score pills are 44px wide with centred digits',
      pills.length > 0 && pills.every(([width, align]) => width >= 43.5 && align === 'center'),
    );
    const all = list(view).locator('ul.raekker a.rad');
    const last = await all.nth(Math.floor((await all.count()) * 0.6)).getAttribute('data-id');
    await open(view, server, `#sted/${last}`);
    await ready(view, last);
    check('polish: the empty card goes when a place opens', !(await card.isVisible()));
    const seen = () =>
      view.evaluate(() => {
        const pane = document.querySelector('[data-skaerm="steder"]');
        const row = pane.querySelector('a.rad.aaben');
        if (!row) return false;
        const scroller = pane.querySelector('.liste-rul');
        const box = scroller.getBoundingClientRect();
        const top = pane.querySelector('.liste-top').getBoundingClientRect();
        const spot = row.getBoundingClientRect();
        const middle = box.top + box.height / 2;
        return (
          scroller.scrollTop > 0 &&
          spot.top >= box.top - 1 &&
          spot.bottom <= box.bottom + 1 &&
          Math.abs(spot.top + spot.height / 2 - middle) <= 3 &&
          top.bottom <= box.top + 1 &&
          pane.getBoundingClientRect().top <= top.top + 1
        );
      });
    check('polish: the open row is centred in the list, below the heading', await poll(seen));
    check(
      'polish: the open row is marked',
      await view.evaluate(() => {
        const row = document.querySelector('[data-skaerm="steder"] a.rad.aaben');
        return (
          row.getAttribute('aria-current') === 'true' &&
          getComputedStyle(row).backgroundColor !== 'rgba(0, 0, 0, 0)'
        );
      }),
    );
    check(
      'polish: no page errors at two-pane width',
      wide.problems.length === 0,
      wide.problems.join(' | '),
    );
    await wide.context.close();
  });
  await step(`${engine}: list on a phone`, async () => {
    const small = await newPage(browser, server, counters, { width: 390, height: 844 });
    const view = small.page;
    await open(view, server, '#steder');
    await list(view).locator('ul.raekker a.rad').first().waitFor({ timeout: 8000 });
    const rows = list(view).locator('.liste-rul > .chips');
    check(
      'polish: a Bydel label leads the district row',
      (await rows.nth(1).locator('.chips-etiket').innerText()) === 'Bydel',
    );
    const gaps = await view.evaluate(() => {
      const pane = document.querySelector('[data-skaerm="steder"]');
      const box = selector => pane.querySelector(selector).getBoundingClientRect();
      const search = box('.soeg');
      const first = box('.chips[aria-label="Filtre"] .chip');
      const second = box('.chips[aria-label="Bydele"] .chip');
      return [first.top - search.bottom, second.top - first.bottom];
    });
    check(
      'polish: equal gaps between search and the chip rows',
      Math.abs(gaps[0] - gaps[1]) < 1.5 && gaps[1] >= 8,
      gaps.join(' vs '),
    );
    const district = rows.nth(1);
    check(
      'polish: a scrolling row fades at the right edge',
      await poll(() => district.evaluate(node => node.hasAttribute('data-mer'))),
    );
    await district.evaluate(node => {
      node.scrollLeft = node.scrollWidth;
    });
    check(
      'polish: the fade goes at the end of the row',
      await poll(() => district.evaluate(node => !node.hasAttribute('data-mer'))),
    );
    const lines = await list(view)
      .locator('.tekst .sub')
      .evaluateAll(nodes =>
        nodes.every(
          node =>
            node.getBoundingClientRect().height <=
            2 * parseFloat(getComputedStyle(node).lineHeight) + 1,
        ),
      );
    check('polish: list detail lines stay within two lines', lines);
    check(
      'polish: no page errors on a phone',
      small.problems.length === 0,
      small.problems.join(' | '),
    );
    await small.context.close();
  });
  await step(`${engine}: a direct load at 1440`, async () => {
    const wide = await newPage(browser, server, counters, { width: 1440, height: 900 });
    const view = wide.page;
    await open(view, server, '#steder');
    await list(view).locator('ul.raekker a.rad').first().waitFor({ timeout: 8000 });
    const district = await list(view)
      .locator('.chips[aria-label="Bydele"] .chip')
      .evaluateAll(nodes => nodes.map(node => Math.round(node.getBoundingClientRect().top)));
    check(
      'direct: the district chips share one row',
      district.length > 1 && district.every(top => top === district[0]),
      district.join(','),
    );
    check(
      'direct: the district row fades while it scrolls',
      await list(view)
        .locator('.chips[aria-label="Bydele"]')
        .evaluate(node => node.scrollWidth <= node.clientWidth || node.hasAttribute('data-mer')),
    );
    const all = list(view).locator('ul.raekker a.rad');
    const target = await all.nth(Math.floor((await all.count()) * 0.8)).getAttribute('data-id');
    await open(view, server, `#sted/${target}`);
    await ready(view, target);
    const shown = () =>
      view.evaluate(() => {
        const scroller = document.querySelector('[data-skaerm="steder"] .liste-rul');
        const row = scroller.querySelector('a.rad.aaben');
        if (!row) return 'no open row';
        const box = scroller.getBoundingClientRect();
        const spot = row.getBoundingClientRect();
        const tint = getComputedStyle(row).backgroundColor;
        if (scroller.scrollTop === 0) return 'not scrolled';
        if (spot.top < box.top || spot.bottom > box.bottom) return 'outside the list box';
        if (tint === 'rgba(0, 0, 0, 0)') return 'no tint';
        return 'ok';
      });
    check(
      'direct: the open row is visible and tinted',
      await poll(async () => (await shown()) === 'ok'),
      await shown(),
    );
    await view.evaluate(() => {
      const scroller = document.querySelector('[data-skaerm="steder"] .liste-rul');
      const links = scroller.querySelectorAll('a.rad');
      links[links.length - 1].focus();
    });
    check(
      'direct: focus at the end of the list scrolls it away',
      await view.evaluate(() => {
        const scroller = document.querySelector('[data-skaerm="steder"] .liste-rul');
        const row = scroller.querySelector('a.rad.aaben').getBoundingClientRect();
        return row.bottom < scroller.getBoundingClientRect().top;
      }),
    );
    await view.keyboard.press('Tab');
    check(
      'direct: tabbing out brings the open row back',
      await poll(async () => (await shown()) === 'ok'),
      await shown(),
    );
    await view.evaluate(() => {
      document.querySelector('[data-skaerm="steder"] .liste-rul').scrollTop = 0;
    });
    const lastChip = list(view).locator('.chips[aria-label="Filtre"] .chip').last();
    await lastChip.focus();
    check(
      'direct: focus on the last status chip scrolls its row',
      await view.evaluate(
        () => document.querySelector('.chips[aria-label="Filtre"]').scrollLeft > 0,
      ),
    );
    await view.keyboard.press('Tab');
    check(
      'direct: tabbing out of the row brings it back to the start',
      await poll(() =>
        view.evaluate(() => document.querySelector('.chips[aria-label="Filtre"]').scrollLeft === 0),
      ),
    );
    const first = await view.evaluate(() => {
      const scroller = document.querySelector('[data-skaerm="steder"] .liste-rul');
      scroller.scrollTop = 0;
      const chip = scroller.querySelector('.chip').getBoundingClientRect();
      return chip.top - scroller.getBoundingClientRect().top;
    });
    check('direct: the first line sits clear of the top fade', first >= 7, String(first));
    const parts = await view.evaluate(() => {
      const box = node => node.getBoundingClientRect();
      const chips = [...document.querySelectorAll('[data-skaerm="sted"] .tider-valg .chip')];
      return {
        tops: chips.map(chip => Math.round(box(chip).top)),
        caption: box(document.querySelector('.sted-c > .sub')).left,
        card: box(document.querySelector('.sted-c .offentlig')).left,
      };
    });
    check(
      'direct: the three hours chips share one row',
      parts.tops.length === 3 && parts.tops.every(top => top === parts.tops[0]),
      parts.tops.join(','),
    );
    check(
      'direct: the caption starts at the card edge',
      Math.abs(parts.caption - parts.card) <= 1,
      `${parts.caption} ${parts.card}`,
    );
    check('direct: no page errors', wide.problems.length === 0, wide.problems.join(' | '));
    await wide.context.close();
  });
  await step(`${engine}: Udgiv clear of the save toast at 1440`, async () => {
    const wide = await newPage(browser, server, counters, { width: 1440, height: 900 });
    const view = wide.page;
    await open(view, server, `#sted/${id}`);
    await ready(view, id);
    const bun = (await place(server, id)).bun;
    await editor(view).locator('.bollevalg button[aria-pressed="false"]').first().click();
    check('polish: the save toast shows', await poll(() => toast(view).isVisible()));
    const udgiv = editor(view).locator('.top .udgiv-knap');
    check('polish: Udgiv shows beside the tag', await poll(() => udgiv.isVisible()));
    check(
      'polish: Udgiv is not under the toast',
      await uncovered(view, '[data-skaerm="sted"] .top .udgiv-knap'),
    );
    check(
      'polish: Udgiv sits left of Gemt',
      await view.evaluate(() => {
        const head = document.querySelector('[data-skaerm="sted"] .top');
        const left = head.querySelector('.udgiv-knap').getBoundingClientRect();
        const stamp = head.querySelector('.gemt').getBoundingClientRect();
        return left.right <= stamp.left;
      }),
    );
    await undo(view);
    check(
      'polish: the clear check leaves the data as it was',
      await poll(async () => (await place(server, id)).bun === bun),
    );
    await wide.context.close();
  });
  await step(`${engine}: editor polish`, async () => {
    await open(page, server, `#sted/${id}`);
    await ready(page, id);
    const stamp = editor(page).locator('.gemt');
    check(
      'polish: nothing says Gemt before the first save',
      (await stamp.innerText()).trim() === '',
    );
    check(
      'polish: the Placering header has no coordinates',
      (await editor(page).locator('.kort-hoved:has(h2:text-is("Placering")) .sub').count()) === 0,
    );
    const buns = await editor(page)
      .locator('.bollevalg button')
      .evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect()));
    check(
      'polish: six buns in one row, at least 44px',
      buns.length === 6 &&
        buns.every(
          box => Math.abs(box.top - buns[0].top) < 1 && box.width >= 43.5 && box.height >= 43.5,
        ),
      JSON.stringify(buns.map(box => [Math.round(box.top), Math.round(box.width)])),
    );
    const names = await editor(page).locator('.besog-liste button.rad .navn').allInnerTexts();
    check(
      'polish: visit rows show the long date with the year',
      names.length > 0 && names.every(text => /^\d{1,2}\. [a-zæøå]+ \d{4}$/i.test(text)),
      names.join(' | '),
    );
    const bun = (await place(server, id)).bun;
    const idle = editor(page).locator('.bollevalg button[aria-pressed="false"]').first();
    await idle.click();
    check(
      'polish: Gemt and the time show after a save',
      await poll(async () => /^Gemt \d{2}[.:]\d{2}$/.test((await stamp.innerText()).trim())),
      await stamp.innerText(),
    );
    const udgiv = editor(page).locator('.top .udgiv-knap');
    check(
      'polish: Udgiv waits in the head beside Gemt',
      (await poll(() => udgiv.isVisible())) && (await udgiv.innerText()) === 'Udgiv',
    );
    check(
      'polish: a save publishes nothing',
      (await page.locator('.udgiv-ark').count()) === 0 &&
        (await api(server, 'hjem')).udgivet === null,
    );
    await undo(page);
    check(
      'polish: the undo is applied',
      await poll(async () => (await place(server, id)).bun === bun),
    );
    check(
      'polish: the stamp survives the rebuild after an undo',
      await poll(
        async () =>
          (await editor(page)
            .locator('.bollevalg button')
            .nth(bun - 1)
            .getAttribute('aria-pressed')) === 'true' &&
          /^Gemt \d{2}[.:]\d{2}$/.test((await editor(page).locator('.gemt').innerText()).trim()),
      ),
    );
  });
}

const AUTHENTICATOR = {
  protocol: 'ctap2',
  ctap2Version: 'ctap2_1',
  transport: 'internal',
  hasResidentKey: true,
  hasUserVerification: true,
  isUserVerified: true,
  hasPrf: true,
  automaticPresenceSimulation: true,
};

async function faceIdCase() {
  const server = await startServer();
  const browser = await chromium.launch();
  try {
    seed(server);
    const invite = spawnSync(
      'php',
      [path.join(build, 'app', 'studio_admin.php'), 'inviter', 'Test B'],
      {
        env: server.env,
        encoding: 'utf8',
      },
    );
    const code = /#invit=([A-Za-z0-9_-]{43})/.exec(invite.stdout)?.[1];
    check('face id: the invite link is made', Boolean(code), invite.stdout);
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const problems = [];
    page.on('pageerror', error => problems.push(`pageerror ${error.message}`));
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: AUTHENTICATOR });
    await page.goto(`${server.base}/#invit=${code}`);
    await page.waitForSelector('#invit:not([hidden])', { timeout: 10000 });
    await page.click('#invit-knap');
    await page.waitForSelector('body[data-vis="app"]', { timeout: 15000 });
    await page.waitForSelector('body[data-klar]');
    const rondo = (await api(server, 'steder')).steder.find(item => item.navn === 'Rondo').id;
    const sheet = page.locator('.trin-ark');
    const openVisit = async () => {
      await page.goto(`${server.base}/#sted/${rondo}`);
      await ready(page, rondo);
      await editor(page).locator('.besog-liste > li').first().locator('button.rad').click();
    };

    await step('face id: a private note is sealed and kept', async () => {
      await openVisit();
      const area = editor(page).getByLabel('Privat note', { exact: true });
      await area.waitFor();
      check('face id: the note area is open when unlocked', await area.isEnabled());
      await area.fill('Mit private notat');
      await area.blur();
      check(
        'face id: the note is on the server as a sealed envelope',
        await poll(async () => {
          const note = (await place(server, rondo)).besog[0].note;
          return typeof note === 'string' && note.length > 20 && !note.includes('private');
        }),
      );
      check(
        'face id: the toast says the note is saved',
        await poll(async () => (await toast(page).innerText()).includes('Noten gemt')),
      );
    });

    await step('face id: a stale Face ID opens the sheet, cancel keeps the value', async () => {
      clockBy(server, 400);
      await edit(page, 'Navn', 'Rondo Face');
      await sheet.waitFor();
      check(
        'face id: the sheet asks',
        (await sheet.locator('h2').innerText()) === 'Bekræft med Face ID',
      );
      await sheet.getByRole('button', { name: 'Annuller' }).click();
      check(
        'face id: the message says it plainly',
        await poll(async () =>
          (await toast(page).innerText()).includes('Face ID blev ikke bekræftet'),
        ),
        await toast(page).innerText(),
      );
      check(
        'face id: the old value is back in the field',
        (await byLabel(page, 'Navn').inputValue()) === 'Rondo',
      );
      check('face id: nothing was saved', (await place(server, rondo)).navn === 'Rondo');
      await edit(page, 'Navn', 'Rondo Face');
      await sheet.waitFor();
      await sheet.getByRole('button', { name: 'Brug Face ID' }).click();
      check(
        'face id: the save lands after the virtual authenticator answers',
        await poll(async () => (await place(server, rondo)).navn === 'Rondo Face'),
      );
      check('face id: the sheet closes', await poll(async () => (await sheet.count()) === 0));
      await edit(page, 'Navn', 'Rondo');
      check(
        'face id: the next save asks for nothing',
        (await poll(async () => (await place(server, rondo)).navn === 'Rondo')) &&
          (await sheet.count()) === 0,
      );
    });

    await step('face id: Udgiv opens the sheet, Signer og udgiv publishes', async () => {
      await page.goto(`${server.base}/#sted/${rondo}`);
      await ready(page, rondo);
      const udgiv = editor(page).locator('.top .udgiv-knap');
      check(
        'face id: saves alone published nothing',
        (await api(server, 'hjem')).udgivet === null &&
          (await page.locator('.udgiv-ark').count()) === 0,
      );
      check('face id: Udgiv waits in the head', await poll(() => udgiv.isVisible()));
      await poll(async () => !(await toast(page).isVisible()), 14000);
      await udgiv.click();
      const ark = page.locator('.udgiv-ark');
      check(
        'face id: Udgiv opens the signing sheet',
        await poll(async () => {
          if (await sheet.count()) {
            await sheet.getByRole('button', { name: 'Brug Face ID' }).click();
          }
          return (await ark.count()) > 0;
        }, 15000),
      );
      check(
        'face id: the sheet names Rondo',
        (await ark.innerText()).includes('Rondo'),
        await ark.innerText(),
      );
      await ark.getByRole('button', { name: 'Signer og udgiv' }).click();
      check(
        'face id: Signer og udgiv publishes',
        await poll(async () => (await api(server, 'hjem')).udgivet !== null, 15000),
        await toast(page).innerText(),
      );
      check('face id: the button goes away', await poll(async () => !(await udgiv.isVisible())));
    });

    await step('face id: after a reload the note is locked until Lås op', async () => {
      await page.reload();
      await page.waitForSelector('body[data-klar]');
      await ready(page, rondo);
      await editor(page).locator('.besog-liste > li').first().locator('button.rad').click();
      const locked = editor(page).locator('.hemmelig .laast');
      await locked.waitFor();
      check('face id: locked says so', (await locked.innerText()).includes('Låst'));
      await editor(page).getByRole('button', { name: 'Lås op' }).click();
      await sheet.waitFor();
      await sheet.getByRole('button', { name: 'Brug Face ID' }).click();
      const area = editor(page).getByLabel('Privat note', { exact: true });
      await area.waitFor();
      check(
        'face id: the note reads back after unlocking',
        await poll(async () => (await area.inputValue()) === 'Mit private notat'),
        await area.inputValue(),
      );
    });
    check('face id: no page errors', problems.length === 0, problems.join(' | '));
    await context.close();
  } finally {
    await browser.close();
    server.stop();
  }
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
    if (!ONLY || ONLY === 'polish') {
      await polishSuite(name, server, browser, counters, page, rondo);
    }
    if (!ONLY || ONLY === 'fields') await fieldsSuite(name, server, page, rondo);
    if (!ONLY || ONLY === 'hours') await hoursSuite(name, server, page, rondo);
    if (!ONLY || ONLY === 'visits') await visitsSuite(name, server, page, rondo);
    if (!ONLY || ONLY === 'script') await scriptSuite(name, server, page);
    if (!ONLY || ONLY === 'delete') await deleteSuite(name, server, page, counters);
    if (!ONLY || ONLY === 'bin') await binSuite(name, server, page);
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
  if (ONLY !== 'faceid') {
    await engineRun('webkit', webkit);
    await engineRun('chromium', chromium);
  }
  if (!ONLY || ONLY === 'faceid') await faceIdCase();
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail === 0 ? 0 : 1);
}

run().catch(error => {
  console.log(`places test failed: ${error.stack}`);
  console.log(`ok ${ok}, fail ${fail + 1}`);
  process.exit(1);
});

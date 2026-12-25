import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit } from '../support/browsers.mjs';
import { ROOT } from '../support/paths.mjs';

const root = ROOT;
const build = path.resolve(process.env.STUDIO_BUILD || path.join(root, 'studio', 'dist'));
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

async function step(name, fn) {
  if (process.env.STUDIO_STEP && !name.includes(process.env.STUDIO_STEP)) return;
  try {
    await fn();
  } catch (error) {
    fail += 1;
    console.log(`FAIL ${name}: ${String(error.message).split('\n')[0]}`);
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
  const port = Number(process.env.STUDIO_PORT) || (await freePort());
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-shell-'));
  const child = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(build, 'public'),
      path.join(root, 'tests/support/studio-router.php'),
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
  const server = {
    base: `http://localhost:${port}`,
    port,
    data,
    stop() {
      process.kill(-child.pid, 'SIGTERM');
      fs.rmSync(data, { recursive: true, force: true });
    },
  };
  server.token = execFileSync(
    'php',
    [path.join(root, 'tests/support/studio-session.php'), 'Test A'],
    {
      env: {
        ...process.env,
        STUDIO_TEST: '1',
        STUDIO_DATA: data,
        STUDIO_APP: path.join(build, 'app'),
      },
      encoding: 'utf8',
    },
  ).trim();
  return server;
}

async function routeExists(server, handling) {
  const reply = await fetch(`${server.base}/api.php?h=${handling}`, {
    headers: { 'Sec-Fetch-Site': 'same-origin', Cookie: `studio=${server.token}` },
  });
  return reply.status !== 404;
}

const NOW = Math.floor(Date.now() / 1000);
const ME = {
  ok: true,
  inde: true,
  medlem: { id: 'm1', navn: 'Test A' },
  passkey: { id: 'p1', prf: true },
  trin: 5,
  udloeber: NOW + 3600,
};
const HOME = {
  ok: true,
  tal: {
    anmeldelser: 121,
    steder: 119,
    snit: 4.4,
    seneste: { navn: 'Kommuna Coffee x Arturel', dato: '2026-10-22', bmo: 3.9 },
  },
  venter: 2,
  udgivet: { nr: 7, tid: '2026-12-03T13:02:00Z' },
  log: [
    {
      nr: 11,
      tid: NOW - 4,
      navn: null,
      art: 'afvist',
      tekst: { grund: 'loft' },
      kaede: 'abababababab',
    },
    {
      nr: 10,
      tid: NOW - 5,
      navn: 'Test B',
      art: 'afvist',
      tekst: { grund: 'loft' },
      kaede: 'bcbcbcbcbcbc',
    },
    {
      nr: 9,
      tid: NOW - 6,
      navn: 'Test A',
      art: 'noegle',
      tekst: { passkey: 'p3', aftryk: '0123456789abcdef' },
      kaede: 'cdcdcdcdcdcd',
    },
    {
      nr: 8,
      tid: NOW - 8,
      navn: 'Test B',
      art: 'noegle',
      tekst: { hold: 'h1', passkey: 'p2', navn: 'Test B', enhed: 'iPad', retur: true },
      kaede: 'dededededede',
    },
    {
      nr: 7,
      tid: NOW - 10,
      navn: 'Test B',
      art: 'backup',
      tekst: { noegle: 'abcdef012345' },
      kaede: 'eeeeeeeeeeee',
    },
    {
      nr: 6,
      tid: NOW - 20,
      navn: null,
      art: 'backup',
      tekst: { fil: 'backup.bin', stoerrelse: 2048 },
      kaede: 'ffffffffffff',
    },
    {
      nr: 5,
      tid: NOW - 30,
      navn: 'Test A',
      art: 'noegle',
      tekst: { navn: 'Test B' },
      kaede: 'cccccccccccc',
    },
    {
      nr: 4,
      tid: NOW - 45,
      navn: 'Test A',
      art: 'noegle',
      tekst: { hold: 'h1' },
      kaede: 'dddddddddddd',
    },
    { nr: 3, tid: NOW - 60, navn: 'Test A', art: 'ind', tekst: {}, kaede: 'aaaaaaaaaaaa' },
    {
      nr: 2,
      tid: NOW - 90,
      navn: 'Test B',
      art: 'ret',
      tekst: { tabel: 'sted', raekke: 'aaaaaaaaaaaaaaaa', navn: 'Rondo', ny: 1 },
      kaede: 'bbbbbbbbbbbb',
    },
  ],
};

function mocks(page, table) {
  return page.route(
    url => url.pathname === '/api.php' && table[url.searchParams.get('h')] !== undefined,
    route => {
      const handling = new URL(route.request().url()).searchParams.get('h');
      if (typeof table[handling] === 'function') {
        table[handling](route);
        return;
      }
      route.fulfill({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify(table[handling]),
      });
    },
  );
}

async function open(browser, server, options = {}) {
  const context = await browser.newContext({ viewport: options.viewport, colorScheme: 'light' });
  if (options.real || options.table) {
    await context.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
  }
  const page = await context.newPage();
  const issues = [];
  const pending = new Set();
  const waiters = [];
  const done = request => {
    pending.delete(request);
    if (pending.size === 0) waiters.splice(0).forEach(resolve => resolve());
  };
  page.on('request', request => pending.add(request));
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  const idle = async () => {
    await page.evaluate(() => 0);
    const limit = Date.now() + 20000;
    while (pending.size > 0) {
      if (Date.now() > limit)
        throw new Error(`never finished: ${[...pending].map(request => request.url()).join(', ')}`);
      await new Promise(resolve => {
        waiters.push(resolve);
        setTimeout(resolve, 1000);
      });
    }
  };
  page.on(
    'console',
    message =>
      message.type() === 'error' &&
      !(options.allowHttp && message.text().startsWith('Failed to load resource')) &&
      issues.push(`console ${message.text()}`),
  );
  page.on('pageerror', error => issues.push(`pageerror ${error.message}`));
  page.on(
    'requestfailed',
    request => !options.allowFailed && issues.push(`failed ${request.url()}`),
  );
  page.on(
    'response',
    response =>
      response.status() >= 400 && !options.allowHttp && issues.push(`http ${response.status()}`),
  );
  await page.addInitScript(() => {
    window.violations = [];
    document.addEventListener('securitypolicyviolation', event => {
      window.violations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  if (options.table) await mocks(page, options.table);
  if (options.setup) await options.setup(context, page);
  await page.goto(`${server.base}/${options.hash || ''}`, { waitUntil: 'load' });
  return { context, page, issues, idle };
}

async function finish(label, handle) {
  const violations = await handle.page.evaluate(() => window.violations).catch(() => []);
  check(
    `${label}: no policy or Trusted Types violation`,
    violations.length === 0,
    violations.join(' | '),
  );
  check(
    `${label}: no console, page or network error`,
    handle.issues.length === 0,
    handle.issues.join(' | '),
  );
  await handle.context.close();
}

const stubbing =
  (files, aborts = []) =>
  async (context, page) => {
    await page.route('**/', async route => {
      const response = await route.fetch();
      const headers = { ...response.headers() };
      delete headers['content-security-policy'];
      const body = (await response.text()).replace(
        /<script type="importmap">.*?<\/script>/s,
        '<script type="importmap">{}</script>',
      );
      await route.fulfill({ response, headers, body });
    });
    for (const [pattern, code] of Object.entries(files)) {
      await page.route(pattern, route =>
        route.fulfill({ contentType: 'text/javascript', body: code }),
      );
    }
    for (const pattern of aborts) await page.route(pattern, route => route.abort());
  };

const screenIs = (page, name) =>
  page.waitForSelector(`#indhold > section[data-skaerm="${name}"]`, { timeout: 4000 });

async function current(page) {
  return page.evaluate(() => ({
    hash: location.hash,
    screens: [...document.querySelectorAll('#indhold > [data-skaerm]')].map(
      node => node.dataset.skaerm,
    ),
  }));
}

async function suite(label, browser, server, viewport, real) {
  const wideView = viewport.width >= 900;
  const table = { mig: ME, hjem: HOME, sikkerhed: { ok: false, fejl: 'server' } };

  await step(`${label}: boot logged out`, async () => {
    const handle = await open(browser, server, {
      viewport,
      table: { mig: { ok: true, inde: false } },
    });
    const { page } = handle;
    await page.waitForSelector('body[data-klar]');
    check(
      `${label}: logged out shows login`,
      (await page.locator('#login').isVisible()) && !(await page.locator('#app').isVisible()),
    );
    check(
      `${label}: data-vis is login`,
      (await page.evaluate(() => document.body.dataset.vis)) === 'login',
    );
    await finish(`${label} logged out`, handle);
  });

  await step(`${label}: boot logged in and Hjem`, async () => {
    const handle = await open(browser, server, { viewport, table });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForSelector('[data-skaerm="hjem"] .tal');
    check(
      `${label}: data-vis is app`,
      (await page.evaluate(() => document.body.dataset.vis)) === 'app',
    );
    check(
      `${label}: app shown, login hidden`,
      (await page.locator('#app').isVisible()) && !(await page.locator('#login').isVisible()),
    );
    check(
      `${label}: greeting`,
      (await page.locator('[data-skaerm="hjem"] h1').innerText()) === 'Hej Test A',
    );
    const text = await page.locator('[data-skaerm="hjem"]').innerText();
    for (const part of [
      '121',
      'anmeldelser',
      '119',
      'steder',
      '4,4',
      'Kommuna Coffee x Arturel',
      '22. okt.',
      '3,9',
      'Ændringer venter',
      'Udgiv nu',
      'Logbog',
      'Test A loggede ind med Face ID',
      'Test B oprettede Rondo',
      'Test A gav Test B adgang',
      'Test A lavede holdets nøgle',
      'Backup forseglet',
      'Backupnøglen blev gemt',
      'Test Bs iPad gav en nøgle tilbage, som ikke var holdets',
      'Test A fik en ny enhedsnøgle, fingeraftryk 0123 4567 89ab cdef',
      'For mange afvisninger for Test B i denne time, resten skrives ikke',
      'Mere end 60 forsøg i timen blev afvist. Flere skrives ikke ned i denne time.',
      'Telefonen er låst',
    ]) {
      check(`${label}: Hjem shows "${part}"`, text.includes(part));
    }
    const logText = await page.locator('[data-skaerm="hjem"] .log').innerText();
    check(
      `${label}: the Logbog shows no raw data`,
      !/[{}"]|undefined|null|\[object/.test(logText),
      logText,
    );
    check(`${label}: no vote block`, !text.includes('Folkets næste bolle'));
    check(
      `${label}: member chip`,
      (await page.locator('#medlem-chip').textContent()).includes('Test A'),
    );
    check(
      `${label}: status line without checks`,
      (await page.locator('#side-status').textContent()).includes('Se sikkerheden'),
    );
    check(
      `${label}: no green check in the status line before a check has run`,
      (await page.locator('#side-status .ok').count()) === 0,
    );
    check(
      `${label}: state.pending set`,
      await page.evaluate(
        async () => (await import('/assets/js/core/state.js')).state.pending === 2,
      ),
    );
    await page.evaluate(async () =>
      (await import('/assets/js/core/state.js')).update({ checks: { ok: 6, total: 8 } }),
    );
    check(
      `${label}: status line follows checks`,
      (await page.locator('#side-status').textContent()).includes('6 af 8 tjek er grønne') &&
        (await page.locator('#side-status .ok').count()) === 1,
    );
    const rhythm = await page.evaluate(() => {
      const card = [...document.querySelectorAll('[data-skaerm="hjem"] .kort')].find(node =>
        node.textContent.includes('Ændringer venter'),
      );
      const text = card.querySelector(':scope > p').getBoundingClientRect();
      const button = card.querySelector(':scope > .btn').getBoundingClientRect();
      const locked = [...document.querySelectorAll('[data-skaerm="hjem"] .kort')].find(node =>
        node.textContent.includes('Telefonen er låst'),
      );
      const lockButton = locked.querySelector(':scope > .btn');
      const lockRect = lockButton.getClientRects().length
        ? lockButton.getBoundingClientRect()
        : null;
      const lockText = locked.querySelector(':scope > p').getBoundingClientRect();
      return {
        gap: button.top - text.bottom,
        lockGap: lockRect ? lockRect.top - lockText.bottom : null,
        publishWidth: Math.round(button.width),
        lockWidth: lockRect ? Math.round(lockRect.width) : null,
        wrap: getComputedStyle(card.querySelector(':scope > p')).textWrapStyle,
      };
    });
    check(
      `${label}: button sits 12 px or more under the text`,
      rhythm.gap >= 11.5,
      String(rhythm.gap),
    );
    check(
      `${label}: Lås op has the same width as Udgiv nu`,
      rhythm.lockWidth === null || rhythm.lockWidth === rhythm.publishWidth,
      JSON.stringify(rhythm),
    );
    check(
      `${label}: Lås op sits 12 px or more under its text`,
      rhythm.lockGap === null || rhythm.lockGap >= 11.5,
      String(rhythm.lockGap),
    );
    check(`${label}: card text avoids a lone last word`, rhythm.wrap === 'pretty', rhythm.wrap);
    const stepUpExported = await page.evaluate(
      async () => typeof (await import('/assets/js/keys/sign-in.js')).stepUp === 'function',
    );
    check(
      `${label}: Lås op button follows the stepUp export`,
      (await page.locator('[data-skaerm="hjem"] button:has-text("Lås op")').isVisible()) ===
        stepUpExported,
    );
    const stack = () =>
      page.evaluate(() => {
        const nodes = [...document.querySelectorAll('[data-skaerm="hjem"] .stak > .kort')];
        const shown = nodes.filter(node => !node.hidden);
        const pending = nodes.find(node => node.textContent.includes('Ændringer venter'));
        const button = pending.querySelector(':scope > .btn');
        return {
          first: shown[0].querySelector('h2')?.textContent,
          dom: nodes.map(node => node.querySelector('h2')?.textContent ?? ''),
          buttonClass: button.className,
          head: pending.querySelector('.kort-hoved').textContent,
          tags: pending.querySelectorAll('.tag').length,
        };
      });
    const lockedStack = await stack();
    check(
      `${label}: locked, the locked card comes first`,
      lockedStack.first === 'Telefonen er låst' &&
        lockedStack.dom.indexOf('Telefonen er låst') < lockedStack.dom.indexOf('Ændringer venter'),
      JSON.stringify(lockedStack.dom),
    );
    check(
      `${label}: locked, Udgiv nu is the quiet button`,
      lockedStack.buttonClass.includes('papir') && !lockedStack.buttonClass.includes('ost'),
      lockedStack.buttonClass,
    );
    check(
      `${label}: the pending card has no count badge`,
      lockedStack.tags === 0 && lockedStack.head === 'Ændringer venter',
      JSON.stringify([lockedStack.tags, lockedStack.head]),
    );
    await page.evaluate(async () =>
      (await import('/assets/js/core/state.js')).update({ locked: false }),
    );
    check(
      `${label}: locked card leaves when unlocked`,
      !(await page.locator('[data-skaerm="hjem"]').innerText()).includes('Telefonen er låst'),
    );
    const openStack = await stack();
    check(
      `${label}: unlocked, Ændringer venter comes first with the main button`,
      openStack.first === 'Ændringer venter' &&
        openStack.buttonClass.includes('ost') &&
        !openStack.buttonClass.includes('papir'),
      JSON.stringify(openStack),
    );
    await page.evaluate(async () =>
      (await import('/assets/js/core/state.js')).update({ locked: true }),
    );
    check(
      `${label}: locked card returns when locked again`,
      (await page.locator('[data-skaerm="hjem"]').innerText()).includes('Telefonen er låst'),
    );
    check(
      `${label}: locked again, the locked card is first`,
      (await stack()).first === 'Telefonen er låst',
    );
    const reasons = [
      ['laast', null, 'Lås op med Face ID først.', true],
      ['venter', null, 'Bed et andet medlem om at give den adgang på Hjem.', true],
      ['motor', null, 'Denne browser kan ikke låse op endnu.', false],
      ['fejl', null, 'Det lykkedes ikke at låse op. Prøv igen.', true],
      ['falsk', null, 'er ikke holdets', true],
      ['aftryk', null, 'passer ikke med dem, denne enhed kender', false],
      ['laast', { id: 'p1', prf: false }, 'kræver en telefon med Face ID', false],
    ];
    for (const [reason, passkey, text, button] of reasons) {
      await page.evaluate(
        async ([lockReason, key]) => {
          const { update, state } = await import('/assets/js/core/state.js');
          update({ locked: true, lockReason, passkey: key ?? { id: 'p1', prf: true } });
          return state.locked;
        },
        [reason, passkey],
      );
      const card = await page.evaluate(() => {
        const node = [...document.querySelectorAll('[data-skaerm="hjem"] .kort')].find(item =>
          item.textContent.includes('Telefonen er låst'),
        );
        const action = node.querySelector(':scope > .btn');
        return {
          text: node.querySelector(':scope > p').textContent,
          shown: action.getClientRects().length > 0,
        };
      });
      check(
        `${label}: locked card for ${reason}${passkey ? ' without PRF' : ''} says its reason`,
        card.text.includes(text),
        card.text,
      );
      check(
        `${label}: locked card for ${reason}${passkey ? ' without PRF' : ''} ${button ? 'offers' : 'hides'} Lås op`,
        card.shown === (button && stepUpExported),
        JSON.stringify(card),
      );
    }
    await page.evaluate(async () => {
      const { update } = await import('/assets/js/core/state.js');
      update({ lockReason: null, passkey: { id: 'p1', prf: true } });
    });
    await finish(`${label} Hjem`, handle);

    const empty = await open(browser, server, {
      viewport,
      table: {
        mig: ME,
        hjem: {
          ...HOME,
          venter: 0,
          tal: { anmeldelser: 0, steder: 0, snit: null, seneste: null },
          log: [],
        },
      },
    });
    await empty.page.waitForSelector('[data-skaerm="hjem"] .tal');
    const emptyText = await empty.page.locator('[data-skaerm="hjem"]').innerText();
    check(
      `${label}: empty Hjem`,
      emptyText.includes('Alt er udgivet') &&
        emptyText.includes('Ingen endnu') &&
        !emptyText.includes('Udgiv nu'),
    );
    await finish(`${label} empty Hjem`, empty);
  });

  await step(`${label}: the checks load once the member is signed in`, async () => {
    let calls = 0;
    const answer = route => {
      calls += 1;
      const tjek = [
        'forbindelse',
        'login',
        'data',
        'e2e',
        'udgivelser',
        'logbog',
        'backup',
        'statistik',
      ].map((id, index) => ({
        id,
        ok: [0, 1, 2, 5].includes(index) ? true : index === 6 ? false : null,
        stat: 'Tjekket',
      }));
      route.fulfill({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({ ok: true, tjek, tid: NOW }),
      });
    };
    const handle = await open(browser, server, {
      viewport,
      table: {
        mig: ME,
        hjem: HOME,
        sikkerhed: answer,
        noegler: { ok: true, min: null, hold_nr: 0, signatur: null, mangler: [] },
      },
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForFunction(
      () => /4 af 8 tjek er grønne/.test(document.getElementById('side-status').textContent),
      null,
      { timeout: 6000 },
    );
    check(`${label}: the sidebar count is right on the first screen`, true);
    const lock = await page.evaluate(() => ({
      label: document
        .querySelector('[data-skaerm="hjem"] a.rund[href="#sikkerhed"]')
        .getAttribute('aria-label'),
      dot: document.querySelectorAll('[data-skaerm="hjem"] .rund .prik.advarsel').length,
    }));
    check(
      `${label}: Hjem's lock link carries the count and a warning dot`,
      lock.label === 'Sikkerhed: 4 af 8 tjek er grønne' && lock.dot === 1,
      JSON.stringify(lock),
    );
    check(`${label}: the checks were asked for once`, calls === 1, calls);
    await finish(`${label} checks after sign-in`, handle);
  });

  await step(`${label}: a failing check load leaves the first screen alone`, async () => {
    let calls = 0;
    const handle = await open(browser, server, {
      viewport,
      allowHttp: true,
      table: {
        mig: ME,
        hjem: HOME,
        sikkerhed: route => {
          calls += 1;
          route.fulfill({
            status: 500,
            contentType: 'application/json; charset=utf-8',
            body: '{"ok":false,"fejl":"server"}',
          });
        },
      },
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForSelector('[data-skaerm="hjem"] .tal');
    for (let attempt = 0; attempt < 50 && calls === 0; attempt += 1) await page.waitForTimeout(100);
    await page.waitForTimeout(300);
    check(
      `${label}: the failed load still shows Hjem and a plain status line`,
      calls === 1 &&
        (await page.locator('#side-status').textContent()).includes('Se sikkerheden') &&
        (await page.locator('[data-skaerm="hjem"] .tal').count()) === 1,
      calls,
    );
    check(
      `${label}: no page error from the failed load`,
      handle.issues.every(issue => !issue.startsWith('pageerror')),
      handle.issues.join(' | '),
    );
    await handle.context.close();
  });
  await step(`${label}: Udgiv nu handles locked, stopped, failed, unchanged and done`, async () => {
    const stub = `
import { LockedError } from '../keys/e2e-keys.js';
export async function publishNow() {
  window.calls = (window.calls || 0) + 1;
  const mode = window.mode;
  if (mode === 'locked') throw new LockedError('venter');
  if (mode === 'stopped') {
    const stopped = new Error('Udgivelsen blev afbrudt.');
    stopped.name = 'PublishStopped';
    throw stopped;
  }
  if (mode === 'net') throw new Error('net');
  if (mode === 'same') return { nr: 7, uaendret: true };
  return { nr: 8 };
}
`;
    const mine = { ...table, hjem: { ...HOME } };
    const handle = await open(browser, server, {
      viewport,
      table: mine,
      setup: stubbing({ '**/assets/js/publish/publish.js': stub }),
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForSelector('[data-skaerm="hjem"] .tal');
    await page.evaluate(() => {
      document.querySelector('[data-skaerm="hjem"]').dataset.mark = 'kept';
    });
    const press = async mode => {
      await page.evaluate(next => {
        window.mode = next;
        document.getElementById('toast').replaceChildren();
      }, mode);
      await page.click('[data-skaerm="hjem"] button:has-text("Udgiv nu")');
      await page.waitForTimeout(400);
      return page.evaluate(() => ({
        toast: document.getElementById('toast').textContent.trim(),
        note: [...document.querySelectorAll('[data-skaerm="hjem"] .kort p[role="status"]')]
          .filter(node => !node.hidden)
          .map(node => node.textContent),
        calls: window.calls,
        enabled: !document.querySelector('[data-skaerm="hjem"] .kort > button.btn:not([hidden])')
          ?.disabled,
        card: [...document.querySelectorAll('[data-skaerm="hjem"] .kort')].some(node =>
          node.textContent.includes('Ændringer venter'),
        ),
        text: document.querySelector('[data-skaerm="hjem"]').textContent,
      }));
    };
    const locked = await press('locked');
    check(
      `${label}: Udgiv nu, locked: the error's own message sits in the card, no toast`,
      locked.note.length === 1 &&
        locked.note[0].includes('venter på adgang') &&
        locked.toast === '',
      JSON.stringify([locked.note, locked.toast]),
    );
    const stopped = await press('stopped');
    check(
      `${label}: Udgiv nu, stopped: no extra toast or note, button free again`,
      stopped.toast === '' && stopped.note.length === 0 && stopped.enabled,
      JSON.stringify([stopped.toast, stopped.note, stopped.enabled]),
    );
    const failed = await press('net');
    check(
      `${label}: Udgiv nu, other failure: the general text`,
      failed.toast.includes('Det lykkedes ikke at udgive') && failed.enabled,
      failed.toast,
    );
    mine.hjem = { ...HOME, venter: 0 };
    const same = await press('same');
    check(
      `${label}: Udgiv nu, nothing new: no toast from Hjem, the card follows venter`,
      same.toast === '' && !same.card && same.text.includes('Alt er udgivet'),
      JSON.stringify([same.toast, same.card]),
    );
    mine.hjem = { ...HOME };
    await handle.idle();
    await page.reload();
    await screenIs(page, 'hjem');
    await page.waitForSelector('[data-skaerm="hjem"] button:has-text("Udgiv nu")');
    mine.hjem = { ...HOME, venter: 0 };
    const done = await press('done');
    check(
      `${label}: Udgiv nu, done: one toast "Udgivet", the card follows venter`,
      done.toast === 'Udgivet' && !done.card && done.calls === 1,
      JSON.stringify([done.toast, done.card, done.calls]),
    );
    await finish(`${label} Udgiv nu`, handle);
  });

  await step(`${label}: ten changes, one navigation`, async () => {
    const handle = await open(browser, server, { viewport, table });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(() => {
      window.marker = 'same page';
    });
    const route = [
      'steder',
      'mere',
      'papirkurv',
      'sikkerhed',
      'eksport',
      'hjem',
      'steder',
      'mere',
      'sikkerhed',
      'hjem',
    ];
    let wrong = [];
    for (const hash of route) {
      await page.evaluate(next => {
        location.hash = next;
      }, hash);
      await screenIs(page, hash);
      const now = await current(page);
      if (now.screens.length !== 1 || now.hash !== `#${hash}`)
        wrong.push(`${hash}: ${JSON.stringify(now)}`);
    }
    check(`${label}: every change shows exactly its screen`, wrong.length === 0, wrong.join(' | '));
    const entries = await page.evaluate(() => performance.getEntriesByType('navigation').length);
    check(`${label}: one navigation entry`, entries === 1, String(entries));
    check(
      `${label}: page never reloaded`,
      (await page.evaluate(() => window.marker)) === 'same page',
    );
    await finish(`${label} ten changes`, handle);
  });

  await step(`${label}: back, forward, deep link, unknown hash`, async () => {
    const handle = await open(browser, server, { viewport, table });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(() => {
      location.hash = '#steder';
    });
    await screenIs(page, 'steder');
    await page.evaluate(() => {
      location.hash = '#mere';
    });
    await screenIs(page, 'mere');
    await page.goBack();
    await screenIs(page, 'steder');
    check(`${label}: back`, (await current(page)).hash === '#steder');
    await page.goForward();
    await screenIs(page, 'mere');
    check(`${label}: forward`, (await current(page)).hash === '#mere');
    await page.waitForSelector('[data-skaerm="mere"] h1');
    await handle.idle();
    await page.reload();
    await screenIs(page, 'mere');
    check(`${label}: reload lands on the same screen`, (await current(page)).hash === '#mere');
    await finish(`${label} history`, handle);

    const deep = await open(browser, server, { viewport, table, hash: '#sikkerhed' });
    await screenIs(deep.page, 'sikkerhed');
    check(`${label}: deep link`, (await current(deep.page)).hash === '#sikkerhed');
    await finish(`${label} deep link`, deep);

    for (const bad of ['#findes-ikke', '#sted', '#ny/abc/9', '#constructor', '#hjem/extra']) {
      const unknown = await open(browser, server, { viewport, table, hash: bad });
      await screenIs(unknown.page, 'hjem');
      const now = await current(unknown.page);
      check(
        `${label}: unknown hash ${bad} lands on Hjem`,
        now.hash === '#hjem' && now.screens.length === 1,
        JSON.stringify(now),
      );
      await finish(`${label} unknown ${bad}`, unknown);
    }

    const ids = await open(browser, server, {
      viewport,
      table,
      hash: '#ny/abcdef0123456789abcdef0123456789/3',
    });
    await screenIs(ids.page, 'ny-detaljer');
    check(
      `${label}: draft route shows the step's own screen name and stays under #ny/`,
      (await current(ids.page)).hash.startsWith('#ny/'),
    );
    await finish(`${label} draft route`, ids);
  });

  await step(`${label}: sted beside steder at 1200 px and up`, async () => {
    const handle = await open(browser, server, {
      viewport,
      table,
      hash: '#steder',
      allowHttp: true,
    });
    const { page } = handle;
    await screenIs(page, 'steder');
    await page.evaluate(() => {
      document.querySelector('[data-skaerm="steder"]').dataset.mark = 'kept';
      location.hash = '#sted/abc123';
    });
    await screenIs(page, 'sted');
    const now = await current(page);
    const both = viewport.width >= 1200;
    check(
      `${label}: ${both ? 'both screens' : 'only the place'} on #sted/<id>`,
      JSON.stringify(now.screens) === JSON.stringify(both ? ['steder', 'sted'] : ['sted']),
      JSON.stringify(now.screens),
    );
    if (both)
      check(
        `${label}: the list was kept, not rebuilt`,
        (await page.locator('[data-skaerm="steder"]').getAttribute('data-mark')) === 'kept',
      );
    await page.evaluate(() => {
      location.hash = '#sted/def456';
    });
    await page.waitForFunction(() => location.hash === '#sted/def456');
    check(
      `${label}: still one place screen`,
      (await page.locator('#indhold > [data-skaerm="sted"]').count()) === 1,
    );
    await finish(`${label} sted`, handle);
  });

  await step(`${label}: focus and aria-current`, async () => {
    const handle = await open(browser, server, { viewport, table });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForFunction(() => document.activeElement?.tagName === 'H1');
    check(
      `${label}: focus on the Hjem heading`,
      (await page.evaluate(() => document.activeElement.textContent)) === 'Hej Test A',
    );
    const expected = {
      hjem: ['hjem', 'hjem'],
      steder: ['steder', 'steder'],
      mere: ['mere', 'hjaelp'],
      statistik: ['statistik', 'statistik'],
      nyhedsbrev: ['mere', 'nyhedsbrev'],
      sikkerhed: ['mere', 'sikkerhed'],
      papirkurv: ['mere', 'papirkurv'],
      eksport: ['mere', 'eksport'],
      ny: ['ny', null],
    };
    for (const [hash, [tab, side]] of Object.entries(expected)) {
      await page.evaluate(next => {
        location.hash = `#${next}`;
      }, hash);
      await page.waitForFunction(
        next =>
          document.querySelector('.faner [aria-current]')?.dataset.til === next ||
          document.querySelectorAll('.faner [aria-current]').length === 0,
        tab,
      );
      await page.waitForTimeout(40);
      const seen = await page.evaluate(() => ({
        tabs: [...document.querySelectorAll('.faner [aria-current]')].map(node => node.dataset.til),
        side: [...document.querySelectorAll('.side [aria-current]')].map(node => node.dataset.til),
        fane: document.body.dataset.fane,
      }));
      check(
        `${label}: #${hash} marks ${tab} in the tab bar and ${side} in the column`,
        JSON.stringify(seen.tabs) === JSON.stringify([tab]) &&
          JSON.stringify(seen.side) === JSON.stringify(side ? [side] : []) &&
          seen.fane === tab,
        JSON.stringify(seen),
      );
    }
    if (wideView) {
      const reached = await page.evaluate(() =>
        [...document.querySelectorAll('.side-nav a')].map(link => link.textContent.trim()),
      );
      check(
        `${label}: the sidebar lists the screens that exist and no Medlemmer`,
        JSON.stringify(reached) ===
          JSON.stringify([
            'Hjem',
            'Steder',
            'Statistik',
            'Nyhedsbrev',
            'Sikkerhed',
            'Papirkurv',
            'Eksport',
            'Hjælp',
          ]),
        JSON.stringify(reached),
      );
      for (const name of reached) {
        await page.locator('.side-nav a', { hasText: name }).click();
        await page.waitForTimeout(120);
        const marked = await page.evaluate(() => ({
          hash: location.hash,
          items: [...document.querySelectorAll('.side-nav [aria-current]')].map(node => ({
            name: node.textContent.trim(),
            to: node.getAttribute('href'),
          })),
        }));
        check(
          `${label}: opening ${name} marks exactly one sidebar item, and it points at the open page`,
          marked.items.length === 1 && marked.items[0].to === marked.hash,
          JSON.stringify(marked),
        );
      }
    }
    await page.evaluate(() => {
      location.hash = '#steder';
    });
    await page.waitForFunction(
      () => {
        const root = document.querySelector('#indhold > [data-skaerm="steder"]');
        const heading = root?.querySelector('h1, h2');
        return heading
          ? document.activeElement === heading
          : document.activeElement?.id === 'indhold';
      },
      null,
      { timeout: 3000 },
    );
    check(`${label}: Steder gets focus on its heading, or on the main area without one`, true);
    await finish(`${label} focus`, handle);
  });

  await step(`${label}: theme`, async () => {
    const handle = await open(browser, server, { viewport, table });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForSelector('[data-tema]', { state: 'attached' });
    await page.evaluate(() => document.querySelector('[data-tema]').click());
    check(
      `${label}: dark after the switch`,
      await page.evaluate(() => document.documentElement.classList.contains('dark')),
    );
    check(
      `${label}: saved as studio-tema`,
      (await page.evaluate(() => localStorage.getItem('studio-tema'))) === 'dark',
    );
    await handle.idle();
    await page.reload();
    await screenIs(page, 'hjem');
    check(
      `${label}: dark survives a reload`,
      await page.evaluate(() => document.documentElement.classList.contains('dark')),
    );
    await page.waitForSelector('[data-tema]', { state: 'attached' });
    await page.evaluate(() => document.querySelector('[data-tema]').click());
    await handle.idle();
    await page.reload();
    await screenIs(page, 'hjem');
    check(
      `${label}: light survives a reload`,
      !(await page.evaluate(() => document.documentElement.classList.contains('dark'))),
    );
    await finish(`${label} theme`, handle);
  });

  await step(`${label}: toast and undo`, async () => {
    const handle = await open(browser, server, {
      viewport,
      table,
      setup: (context, page) => page.clock.install(),
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(async () => {
      const shell = await import('/assets/js/core/shell.js');
      window.undone = 0;
      shell.notify('Sted slettet', {
        undo: () => {
          window.undone += 1;
        },
      });
    });
    const toast = page.locator('#toast');
    check(`${label}: toast text`, (await toast.innerText()).includes('Sted slettet'));
    check(`${label}: countdown starts at 10`, (await toast.locator('.ned').innerText()) === '10');
    await toast.evaluate(node => Promise.all(node.getAnimations().map(run => run.finished)));
    const box = await toast.boundingBox();
    const barTop = await page.evaluate(() => {
      const bar = document.querySelector('.faner');
      return bar && getComputedStyle(bar).display !== 'none'
        ? bar.getBoundingClientRect().top
        : innerHeight;
    });
    if (wideView)
      check(
        `${label}: toast at the bottom right on computers`,
        box.x + box.width > viewport.width - 40 && box.width < 500 && box.y > viewport.height / 2,
        JSON.stringify(box),
      );
    else
      check(
        `${label}: toast at the bottom at full width on phones, clear of the tab bar`,
        box.width > viewport.width - 30 &&
          box.y > viewport.height / 2 &&
          box.y + box.height <= barTop + 1,
        JSON.stringify(box),
      );
    await page.evaluate(() => {
      const button = document.querySelector('#toast .btn');
      button.click();
      button.click();
    });
    await page.waitForFunction(() =>
      document.querySelector('#toast')?.textContent.includes('Fortrudt'),
    );
    check(`${label}: undo ran once`, (await page.evaluate(() => window.undone)) === 1);
    await page.clock.fastForward(5000);
    check(`${label}: plain toast leaves by itself`, (await toast.innerText()) === '');
    await page.evaluate(async () => {
      const shell = await import('/assets/js/core/shell.js');
      shell.notify('En ting', {
        undo: () => {
          window.undone += 1;
        },
      });
    });
    await page.clock.fastForward(11000);
    check(
      `${label}: undo bar leaves after ten seconds without a call`,
      (await toast.innerText()) === '' && (await page.evaluate(() => window.undone)) === 1,
    );
    await finish(`${label} toast`, handle);
  });

  await step(`${label}: shortcuts`, async () => {
    const handle = await open(browser, server, { viewport, table });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(() => {
      const field = document.createElement('input');
      field.id = 'proeve';
      document.body.append(field);
      field.focus();
    });
    await page.keyboard.press('n');
    await page.keyboard.press('/');
    check(
      `${label}: N and / are typing inside a field`,
      !(await current(page)).hash.startsWith('#ny') && (await page.inputValue('#proeve')) === 'n/',
    );
    await page.evaluate(() => document.querySelector('#proeve').blur());
    await page.keyboard.press('/');
    await screenIs(page, 'steder');
    check(
      `${label}: / goes to Steder when no search is there`,
      (await current(page)).hash === '#steder',
    );
    await page.evaluate(() => {
      const holder = document.createElement('div');
      holder.className = 'soeg';
      const field = document.createElement('input');
      field.id = 'soeg-proeve';
      holder.append(field);
      document.querySelector('#indhold > [data-skaerm]').append(holder);
      field.blur();
      document.body.focus();
    });
    await page.keyboard.press('/');
    check(
      `${label}: / focuses the search field`,
      await page.evaluate(() =>
        document.activeElement.matches('.soeg input, input[type="search"]'),
      ),
    );
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('N');
    await page.waitForFunction(() => location.hash.startsWith('#ny'));
    check(`${label}: N starts a new review`, (await current(page)).hash.startsWith('#ny'));
    await page.evaluate(() => {
      document.querySelector('#ny-knap').click();
    });
    check(`${label}: the column button works too`, (await current(page)).hash.startsWith('#ny'));
    await finish(`${label} shortcuts`, handle);
  });

  await step(`${label}: sheets opened with the mouse`, async () => {
    const handle = await open(browser, server, { viewport, table });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(async () => {
      const { confirmSheet } = await import('/assets/js/core/shell.js');
      const { openStepUpSheet } = await import('/assets/js/keys/step-up-sheet.js');
      const add = (id, run) => {
        const button = document.createElement('button');
        button.id = id;
        button.textContent = id;
        button.addEventListener('click', run);
        document.querySelector('#indhold > [data-skaerm]').prepend(button);
      };
      add('proev-slet', () => confirmSheet({ title: 'Slet?', action: 'Slet' }));
      add('proev-face', () => openStepUpSheet(async () => true));
    });
    for (const id of ['proev-slet', 'proev-face']) {
      await page.locator(`#${id}`).click();
      await page.waitForSelector('.ark[role="dialog"]');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.ark[role="dialog"]'));
      const ring = await page.evaluate(() => document.querySelector(':focus-visible')?.id ?? null);
      check(`${label}: ${id}, Escape leaves no ring behind`, ring === null, ring);
    }
    await finish(`${label} sheets with the mouse`, handle);
  });

  await step(`${label}: confirm sheet`, async () => {
    const handle = await open(browser, server, { viewport, table });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(() => {
      const opener = document.createElement('button');
      opener.id = 'opener';
      opener.textContent = 'Slet';
      document.querySelector('#indhold > [data-skaerm]').append(opener);
      opener.focus();
      import('/assets/js/core/shell.js').then(shell => {
        window.sheet = shell
          .confirmSheet({
            title: 'Slet Rondo?',
            text: 'Den ligger 30 dage i Papirkurv.',
            action: 'Slet',
          })
          .then(value => {
            window.sheetResult = value;
          });
      });
    });
    await page.waitForSelector('.ark[role="dialog"]');
    check(
      `${label}: sheet is a labelled modal dialog`,
      await page.evaluate(() => {
        const sheet = document.querySelector('.ark');
        return (
          sheet.getAttribute('aria-modal') === 'true' &&
          document.getElementById(sheet.getAttribute('aria-labelledby')).textContent ===
            'Slet Rondo?'
        );
      }),
    );
    check(
      `${label}: focus is inside the sheet`,
      await page.evaluate(() => document.querySelector('.ark').contains(document.activeElement)),
    );
    check(
      `${label}: the page behind is inert`,
      await page.evaluate(() => document.getElementById('indhold').inert === true),
    );
    let stayed = true;
    for (let index = 0; index < 6; index += 1) {
      await page.keyboard.press(index % 2 ? 'Shift+Tab' : 'Tab');
      stayed =
        stayed &&
        (await page.evaluate(() =>
          document.querySelector('.ark').contains(document.activeElement),
        ));
    }
    check(`${label}: Tab stays inside the sheet`, stayed);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.sheetResult !== undefined);
    check(
      `${label}: Escape closes and answers no`,
      (await page.evaluate(() => window.sheetResult)) === false &&
        (await page.locator('.ark').count()) === 0,
    );
    check(
      `${label}: focus returns to the opener`,
      await page.evaluate(() => document.activeElement.id === 'opener'),
    );
    check(
      `${label}: the page is live again`,
      await page.evaluate(() => document.getElementById('indhold').inert === false),
    );
    await page.evaluate(() => {
      window.sheetResult = undefined;
      import('/assets/js/core/shell.js').then(shell => {
        shell.confirmSheet({ title: 'Slet?', action: 'Slet' }).then(value => {
          window.sheetResult = value;
        });
      });
    });
    await page.waitForSelector('.ark');
    await page.locator('.ark .btn.fare').click();
    await page.waitForFunction(() => window.sheetResult !== undefined);
    check(
      `${label}: the action button answers yes`,
      (await page.evaluate(() => window.sheetResult)) === true,
    );
    await page.evaluate(() => {
      window.sheetResult = undefined;
      window.attempts = 0;
      import('/assets/js/core/shell.js').then(shell => {
        shell
          .confirmSheet({
            title: 'Slet?',
            action: async () => {
              window.attempts += 1;
              if (window.attempts === 1) throw new Error('nej');
            },
          })
          .then(value => {
            window.sheetResult = value;
          });
      });
    });
    await page.waitForSelector('.ark');
    await page.locator('.ark .btn.fare').click();
    await page.waitForSelector('.ark [role="alert"]:not([hidden])');
    check(
      `${label}: a failing action keeps the sheet open with a message`,
      (await page.locator('.ark').count()) === 1,
    );
    await page.locator('.ark .btn.fare').click();
    await page.waitForFunction(() => window.sheetResult !== undefined);
    check(
      `${label}: a second try can succeed`,
      (await page.evaluate(() => window.sheetResult)) === true,
    );
    await page.evaluate(() => {
      window.sheetResult = undefined;
      import('/assets/js/core/shell.js').then(shell => {
        shell.confirmSheet({ title: 'Slet?', action: 'Slet' }).then(value => {
          window.sheetResult = value;
        });
      });
    });
    await page.waitForSelector('.ark');
    await page.keyboard.press('n');
    check(
      `${label}: N does nothing while a sheet is open`,
      !(await current(page)).hash.startsWith('#ny'),
    );
    await page.keyboard.press('Escape');
    await finish(`${label} sheet`, handle);
  });

  await step(`${label}: action bar`, async () => {
    const handle = await open(browser, server, { viewport, table });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(async () => {
      const shell = await import('/assets/js/core/shell.js');
      const button = document.createElement('button');
      button.className = 'btn fuld';
      button.textContent = 'Videre';
      shell.setActionBar(button);
    });
    check(
      `${label}: action bar shown`,
      (await page.locator('#handling').isVisible()) &&
        (await page.locator('#handling .btn').count()) === 1,
    );
    if (!wideView)
      check(`${label}: tab bar gives way on phones`, !(await page.locator('.faner').isVisible()));
    await page.evaluate(() => {
      location.hash = '#mere';
    });
    await screenIs(page, 'mere');
    check(
      `${label}: action bar cleared by a screen change`,
      !(await page.locator('#handling').isVisible()) &&
        (await page.locator('#handling').evaluate(node => node.childElementCount)) === 0,
    );
    if (!wideView) check(`${label}: tab bar back`, await page.locator('.faner').isVisible());
    await finish(`${label} action bar`, handle);
  });

  await step(`${label}: tab bar, fade and safe areas`, async () => {
    if (wideView) return;
    const handle = await open(browser, server, { viewport, table });
    const { page } = handle;
    await screenIs(page, 'hjem');
    const bar = await page.evaluate(() => {
      const box = node => {
        const rect = node.getBoundingClientRect();
        return { x: rect.x, w: rect.width, right: rect.right, top: rect.top, bottom: rect.bottom };
      };
      const faner = document.querySelector('.faner');
      const fade = getComputedStyle(document.body, '::after');
      return {
        faner: box(faner),
        plus: box(faner.querySelector('.plus')),
        hjem: box(faner.querySelector('[data-til="hjem"]')),
        steder: box(faner.querySelector('[data-til="steder"]')),
        statistik: box(faner.querySelector('[data-til="statistik"]')),
        mere: box(faner.querySelector('[data-til="mere"]')),
        fadeContent: fade.content,
        fadeHeight: parseFloat(fade.height),
        fadeImage: fade.backgroundImage,
        rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
      };
    });
    const centre = bar.faner.x + bar.faner.w / 2;
    check(
      `${label}: the plus sits dead centre of the bar`,
      Math.abs(bar.plus.x + bar.plus.w / 2 - centre) < 1.5,
      `${bar.plus.x + bar.plus.w / 2} vs ${centre}`,
    );
    const plusEdge = centre + 2.25 * bar.rem;
    const innerRight = bar.faner.right - 2 - 0.3 * bar.rem;
    const right = (bar.statistik.x + bar.statistik.w / 2 + bar.mere.x + bar.mere.w / 2) / 2;
    check(
      `${label}: Statistik and Mere fill the right half`,
      Math.abs(right - (plusEdge + innerRight) / 2) < 2 && bar.statistik.right <= bar.mere.x + 0.5,
      `${right} vs ${(plusEdge + innerRight) / 2}`,
    );
    const left = (bar.hjem.x + bar.hjem.w / 2 + bar.steder.x + bar.steder.w / 2) / 2;
    check(
      `${label}: Hjem and Steder fill the left half`,
      Math.abs(centre - left - (right - centre)) < 3,
      `${left} ${right}`,
    );
    check(
      `${label}: a fade sits above the bar`,
      bar.fadeContent !== 'none' &&
        bar.fadeHeight >= 6.5 * bar.rem &&
        bar.fadeImage.includes('linear-gradient'),
      JSON.stringify([bar.fadeContent, bar.fadeHeight]),
    );
    const insets = await page.evaluate(() => {
      document.documentElement.style.setProperty('--sab', '34px');
      const faner = document.querySelector('.faner').getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(document.getElementById('indhold')).paddingBottom);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return { gap: innerHeight - faner.bottom, pad, rem };
    });
    check(
      `${label}: the bar clears the home indicator`,
      insets.gap >= 34 + 0.75 * insets.rem - 1,
      JSON.stringify(insets),
    );
    check(
      `${label}: the content padding counts the home indicator`,
      insets.pad >= 34 + 6.8 * insets.rem - 1,
      JSON.stringify(insets),
    );
    await finish(`${label} tab bar`, handle);
  });

  await step(`${label}: top padding counts the status bar`, async () => {
    if (wideView) return;
    const notch = 47;
    const handle = await open(browser, server, { viewport, table, allowHttp: true });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(
      value => document.documentElement.style.setProperty('--sat', `${value}px`),
      notch,
    );
    const top = () =>
      page.evaluate(() => {
        const section = document.querySelector('#indhold > section');
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const tops = [...section.querySelectorAll('*')]
          .filter(
            node => node.getClientRects().length && getComputedStyle(node).position !== 'fixed',
          )
          .map(node => node.getBoundingClientRect().top);
        return {
          screen: section.dataset.skaerm,
          pad: parseFloat(getComputedStyle(document.getElementById('indhold')).paddingTop),
          rem,
          first: Math.min(...tops),
        };
      });
    for (const hash of [
      '#hjem',
      '#steder',
      '#papirkurv',
      '#sikkerhed',
      '#eksport',
      '#mere',
      '#ny',
    ]) {
      await page.evaluate(next => {
        location.hash = next;
      }, hash);
      await page.waitForFunction(
        name => document.querySelector('#indhold > section')?.dataset.skaerm.startsWith(name),
        hash.slice(1),
      );
      await page.waitForTimeout(150);
      const found = await top();
      check(
        `${label}: ${hash} starts below the status bar`,
        found.pad >= notch + 1.1 * found.rem - 1 && found.first >= notch - 1,
        JSON.stringify(found),
      );
    }
    await page.evaluate(async () => {
      location.hash = '#hjem';
      (await import('/assets/js/core/shell.js')).notify('Prøvebesked');
    });
    await page.waitForSelector('.toast');
    await page.waitForTimeout(500);
    const toast = await page.evaluate(
      () => document.querySelector('.toast').getBoundingClientRect().top,
    );
    check(`${label}: the toast sits below the status bar`, toast >= notch - 1, String(toast));
    await finish(`${label} top inset`, handle);
    const out = await open(browser, server, {
      viewport,
      table: { mig: { ok: true, inde: false } },
    });
    await out.page.waitForSelector('body[data-klar] #login');
    await out.page.evaluate(
      value => document.documentElement.style.setProperty('--sat', `${value}px`),
      notch,
    );
    const login = await out.page.evaluate(() => {
      const root = document.querySelector('#login');
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const tops = [...root.querySelectorAll('*')]
        .filter(node => node.getClientRects().length)
        .map(node => node.getBoundingClientRect().top);
      return {
        pad: parseFloat(getComputedStyle(root).paddingTop),
        rem,
        first: Math.min(...tops),
      };
    });
    check(
      `${label}: login starts below the status bar`,
      login.pad >= notch + 1.1 * login.rem - 1 && login.first >= notch - 1,
      JSON.stringify(login),
    );
    await finish(`${label} login top inset`, out);
  });

  await step(`${label}: no focus ring at load or after a pointer route change`, async () => {
    const out = await open(browser, server, {
      viewport,
      table: { mig: { ok: true, inde: false } },
    });
    await out.page.waitForSelector('body[data-klar]');
    const ringOut = await out.page.evaluate(() => {
      const el = document.querySelector(':focus-visible');
      return el && getComputedStyle(el).outlineStyle !== 'none' ? el.className : null;
    });
    check(`${label}: login has no ring at load`, ringOut === null, String(ringOut));
    await finish(`${label} login ring`, out);
    const handle = await open(browser, server, { viewport, table });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForFunction(() => document.activeElement?.tagName === 'H1');
    const ring = () =>
      page.evaluate(() => {
        const el = document.querySelector(':focus-visible');
        return el && getComputedStyle(el).outlineStyle !== 'none' ? el.className : null;
      });
    check(`${label}: Hjem has no ring at load`, (await ring()) === null);
    const link = wideView ? '.side-nav a[data-til="steder"]' : '.faner a[data-til="steder"]';
    await page.click(link);
    await screenIs(page, 'steder');
    await page.waitForTimeout(900);
    check(`${label}: no ring after a pointer route change`, (await ring()) === null);
    await page.click(wideView ? '.side-nav a[data-til="hjem"]' : '.faner a[data-til="hjem"]');
    await screenIs(page, 'hjem');
    await page.waitForTimeout(100);
    check(`${label}: no ring after going back to Hjem by pointer`, (await ring()) === null);
    if (wideView) {
      const radius = await page.evaluate(
        () => getComputedStyle(document.querySelector('.side-logo')).borderRadius,
      );
      check(`${label}: the logo link has a rounded shape`, parseFloat(radius) >= 16, radius);
    }
    await finish(`${label} ring`, handle);
  });

  await step(`${label}: crossing 1200 px keeps the action bar and the kept screens`, async () => {
    const stub = `
import { setActionBar } from '../core/shell.js';
import { h } from '../core/dom.js';
export function mount(root) {
  window.clicks = 0;
  root.append(h('h1', 'Prøve'), h('div', { style: { height: '3000px' } }));
  setActionBar(h('button#videre.btn.fuld.ost', { type: 'button', onclick: () => { window.clicks += 1; } }, 'Videre'));
}
`;
    const across =
      viewport.width >= 1200
        ? { width: 1100, height: viewport.height }
        : { width: 1300, height: viewport.height };
    const handle = await open(browser, server, {
      viewport,
      table,
      setup: stubbing({ '**/assets/js/review/review-flow.js': stub }),
      hash: '#ny/abcdef0123456789abcdef0123456789/2',
    });
    const { page } = handle;
    await page.waitForSelector('#handling #videre');
    await page.evaluate(() => {
      document.querySelector('#indhold > section').dataset.mark = 'kept';
      window.scrollTo(0, 400);
    });
    const bar = () =>
      page.evaluate(() => {
        const box = document.getElementById('handling');
        const button = box.querySelector('#videre');
        return {
          there: button !== null && !box.hidden && getComputedStyle(box).display !== 'none',
          flag: document.body.hasAttribute('data-handling'),
          kept: document.querySelector('#indhold > section')?.dataset.mark === 'kept',
          sections: document.querySelectorAll('#indhold > section').length,
          scroll: Math.round(scrollY),
          hash: location.hash,
        };
      });
    const clicks = () => page.evaluate(() => window.clicks);
    await page.click('#videre');
    check(`${label}: the step button works before resizing`, (await clicks()) === 1);
    let expected = 1;
    for (const [name, size] of [
      ['across 1200 px', across],
      ['back again', { width: viewport.width, height: viewport.height }],
    ]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(350);
      const now = await bar();
      check(
        `${label}: ${name}: the action bar is still there`,
        now.there && now.flag,
        JSON.stringify(now),
      );
      check(
        `${label}: ${name}: the step stays mounted, scroll and hash kept`,
        now.kept &&
          now.sections === 1 &&
          now.scroll >= 300 &&
          now.hash === '#ny/abcdef0123456789abcdef0123456789/2',
        JSON.stringify(now),
      );
      await page.click('#videre');
      expected += 1;
      check(`${label}: ${name}: the step button still works`, (await clicks()) === expected);
    }
    await finish(`${label} crossing`, handle);

    const place = await open(browser, server, {
      viewport,
      table,
      hash: '#sted/abc123',
      allowHttp: true,
    });
    await screenIs(place.page, 'sted');
    await place.page.evaluate(() => {
      document.querySelector('[data-skaerm="sted"]').dataset.mark = 'kept';
    });
    const panes = () =>
      place.page.evaluate(() => ({
        screens: [...document.querySelectorAll('#indhold > [data-skaerm]')].map(
          node => node.dataset.skaerm,
        ),
        kept: document.querySelector('#indhold > [data-skaerm="sted"]')?.dataset.mark === 'kept',
        hash: location.hash,
      }));
    let both = viewport.width >= 1200;
    for (const [name, size] of [
      ['across 1200 px', across],
      ['back again', { width: viewport.width, height: viewport.height }],
    ]) {
      await place.page.setViewportSize(size);
      both = size.width >= 1200;
      await place.page
        .waitForFunction(
          count => document.querySelectorAll('#indhold > [data-skaerm]').length === count,
          both ? 2 : 1,
          { timeout: 3000 },
        )
        .catch(() => null);
      const now = await panes();
      check(
        `${label}: #sted/<id> ${name}: ${both ? 'the list pane comes' : 'the list pane goes'}`,
        JSON.stringify(now.screens) === JSON.stringify(both ? ['steder', 'sted'] : ['sted']) &&
          now.kept &&
          now.hash === '#sted/abc123',
        JSON.stringify(now),
      );
    }
    await finish(`${label} panes`, place);
  });

  await step(`${label}: a screen that throws`, async () => {
    const throwing = {
      '**/assets/js/places/trash.js': "export function mount() { throw new Error('x'); }",
      '**/assets/js/pages/more.js': "export async function mount() { throw new Error('y'); }",
    };
    const setup = stubbing(throwing, ['**/assets/js/pages/export.js']);
    const handle = await open(browser, server, { viewport, table, setup, allowFailed: true });
    const { page } = handle;
    await screenIs(page, 'hjem');
    for (const hash of ['papirkurv', 'mere', 'eksport']) {
      await page.evaluate(next => {
        location.hash = `#${next}`;
      }, hash);
      await page.waitForSelector(`#indhold > [data-skaerm="${hash}"] .kort h2`);
      const text = await page.locator(`#indhold > [data-skaerm="${hash}"]`).innerText();
      check(`${label}: #${hash} shows an error card`, text.includes('Her gik noget galt'), text);
      check(
        `${label}: the shell survives #${hash}`,
        (await page.locator('#app').isVisible()) &&
          (await page.locator('#medlem-chip').count()) === 1,
      );
    }
    await page.evaluate(() => {
      location.hash = '#hjem';
    });
    await page.waitForSelector('#indhold > [data-skaerm="hjem"] h1');
    check(`${label}: Hjem works after the errors`, (await current(page)).screens.length === 1);
    await handle.context.close();
  });

  if (real) {
    await step(`${label}: real routes`, async () => {
      const handle = await open(browser, server, { viewport, real: true });
      const { page } = handle;
      await screenIs(page, 'hjem');
      await page.waitForSelector('[data-skaerm="hjem"] h1');
      check(
        `${label}: real mig and session show the app`,
        (await page.evaluate(() => document.body.dataset.vis)) === 'app',
      );
      check(
        `${label}: real greeting`,
        (await page.locator('[data-skaerm="hjem"] h1').innerText()) === 'Hej Test A',
      );
      await page
        .waitForSelector('[data-skaerm="hjem"] .tal, [data-skaerm="hjem"] .kort', { timeout: 5000 })
        .catch(() => null);
      await handle.idle();
      await page.reload();
      await screenIs(page, 'hjem');
      check(
        `${label}: real session survives a reload`,
        (await page.evaluate(() => document.body.dataset.vis)) === 'app',
      );
      await finish(`${label} real`, handle);
      const out = await open(browser, server, { viewport });
      await out.page.waitForSelector('body[data-klar]');
      check(
        `${label}: real mig without a cookie shows login`,
        (await out.page.evaluate(() => document.body.dataset.vis)) === 'login',
      );
      await finish(`${label} real logged out`, out);
    });
  }
}

async function besideTheNotch(browser, server) {
  for (const [width, height, part] of [
    [852, 393, '.faner'],
    [932, 430, '.side-nav .ik'],
  ]) {
    const handle = await open(browser, server, {
      viewport: { width, height },
      hash: '#hjem',
      table: { mig: ME, hjem: HOME },
    });
    const { context, page } = handle;
    const devtools = await context.newCDPSession(page);
    await devtools.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 59, right: 59 } });
    await screenIs(page, 'hjem');
    await page.waitForSelector('[data-skaerm="hjem"] .tal');
    const { left, right, cut } = await page.evaluate(selector => {
      const box = document.querySelector(selector).getBoundingClientRect();
      const tiles = [...document.querySelectorAll('.tal .m')];
      return {
        left: box.left,
        right: Math.max(box.right, ...tiles.map(tile => tile.getBoundingClientRect().right)),
        cut: tiles.filter(tile => tile.scrollWidth > tile.clientWidth).length,
      };
    }, part);
    check(`phone ${width} sideways: clear of the notch on the left`, left >= 59, left);
    check(`phone ${width} sideways: clear of the right edge`, right <= width - 56, right);
    check(`phone ${width} sideways: no tile cuts its text`, cut === 0, cut);
    await handle.context.close();
  }
}

(async () => {
  const server = await startServer();
  const real = { mig: await routeExists(server, 'mig'), hjem: await routeExists(server, 'hjem') };
  console.log(
    `routes: mig ${real.mig ? 'real' : 'mocked'}, hjem ${real.hjem ? 'real' : 'mocked'}, other screens: stubs or real as built`,
  );
  try {
    const chrome = await chromium.launch();
    try {
      await suite(
        'chromium 1440',
        chrome,
        server,
        { width: 1440, height: 900 },
        real.mig && real.hjem,
      );
      await suite('chromium 1100', chrome, server, { width: 1100, height: 700 }, false);
      await step('phone held sideways', () => besideTheNotch(chrome, server));
    } finally {
      await chrome.close();
    }
    const safari = await webkit.launch();
    try {
      await suite('webkit 390', safari, server, { width: 390, height: 844 }, real.mig && real.hjem);
    } finally {
      await safari.close();
    }
  } finally {
    server.stop();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail === 0 ? 0 : 1);
})();

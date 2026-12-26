import { setTimeout as pause } from 'node:timers/promises';
import { createStudioSuite } from '../../support/studio-suite.mjs';

export const { check, step: always, finish: report } = createStudioSuite();

export const step = (name, fn) =>
  process.env.STUDIO_STEP && !name.includes(process.env.STUDIO_STEP) ? null : always(name, fn);

export const NOW = Math.floor(Date.now() / 1000);

export const ME = {
  ok: true,
  inde: true,
  medlem: { id: 'm1', navn: 'Test A' },
  passkey: { id: 'p1', prf: true },
  trin: 5,
  udloeber: NOW + 3600,
};

export const HOME = {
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

export async function open(browser, server, options = {}) {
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
  // Quiet means nothing in flight and nothing new for a moment: a screen may ask for its pictures
  // just after the last answer.
  const idle = async () => {
    await page.evaluate(() => 0);
    const limit = Date.now() + 20000;
    do {
      while (pending.size > 0) {
        if (Date.now() > limit) {
          throw new Error(`never finished: ${[...pending].map(r => r.url()).join(', ')}`);
        }
        await new Promise(resolve => {
          waiters.push(resolve);
          setTimeout(resolve, 1000);
        });
      }
      await pause(200);
    } while (pending.size > 0);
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

export async function finish(label, handle) {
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

export const stubbing =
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

export const screenIs = (page, name) =>
  page.waitForSelector(`#indhold > section[data-skaerm="${name}"]`, { timeout: 4000 });

export async function current(page) {
  return page.evaluate(() => ({
    hash: location.hash,
    screens: [...document.querySelectorAll('#indhold > [data-skaerm]')].map(
      node => node.dataset.skaerm,
    ),
  }));
}

export const shared = {};

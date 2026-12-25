import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '../support/browsers.mjs';
import { ROOT } from '../support/paths.mjs';

const build = path.resolve(ROOT, process.env.STUDIO_BUILD || 'studio/dist');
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

const TEST_ACTIONS = `<?php
declare(strict_types=1);
return [
    'test-trin' => ['method' => 'POST', 'needs' => 'stepup', 'limit' => null, 'run' => static fn (array $b, ?array $s): array => ['tal' => $b['tal'] ?? null]],
];
`;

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

function portOpen(port) {
  return new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function trackPage(page, record) {
  page.on('request', request => {
    record.bodies.push(`${request.url()}\n${request.postData() ?? ''}`);
  });
  page.on('response', async response => {
    if (!response.url().includes('h=ud')) return;
    const headers = await response.allHeaders().catch(() => ({}));
    record.logout.push(headers['clear-site-data'] ?? '');
  });
  page.on('pageerror', error => record.errors.push(`${error.message} ${error.stack ?? ''}`));
  page.on('console', message => {
    if (message.type() === 'error') record.console.push(message.text());
  });
}

async function addAuthenticator(context, page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: AUTHENTICATOR,
  });
  return { cdp, authenticatorId };
}

async function main() {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-login-site-'));
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-login-data-'));
  for (const part of ['public', 'app']) {
    fs.cpSync(path.join(build, part), path.join(site, part), {
      recursive: true,
      filter: source => !path.basename(source).startsWith('._'),
    });
  }
  fs.writeFileSync(path.join(site, 'app/actions/zz-test.php'), TEST_ACTIONS);
  const port = Number(process.argv[2]) || (await freePort());
  if (await portOpen(port)) {
    console.log(`port ${port} is busy`);
    console.log('ok 0, fail 1');
    process.exit(1);
  }
  const server = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(site, 'public'),
      path.join(ROOT, 'tests/support/studio-router.php'),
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
  for (let attempt = 0; attempt < 100 && !(await portOpen(port)); attempt += 1) await pause(100);
  const base = `http://localhost:${port}`;

  let offset = 0;
  const advance = seconds => {
    offset += seconds;
    fs.writeFileSync(path.join(data, 'test-offset'), String(offset));
  };
  const cli = (...args) => {
    const run = spawnSync('php', [path.join(site, 'app/studio_admin.php'), ...args], {
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, STUDIO_DATA: data, STUDIO_TEST: '1' },
    });
    return { code: run.status, out: run.stdout ?? '' };
  };

  const record = {
    bodies: [],
    logout: [],
    errors: [],
    console: [],
    prf: [],
    violations: [],
    gets: 0,
  };
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.exposeBinding('__studioTest', (source, kind, value) => {
      if (kind === 'prf') record.prf.push(value);
      if (kind === 'violation') record.violations.push(value);
      if (kind === 'get') record.gets += 1;
    });
    await context.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', event =>
        window.__studioTest('violation', `${event.violatedDirective} ${event.blockedURI}`),
      );
      const container = navigator.credentials;
      if (!container) return;
      const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      const grab = credential => {
        const first = credential?.getClientExtensionResults?.()?.prf?.results?.first;
        if (first) {
          const bytes = ArrayBuffer.isView(first)
            ? new Uint8Array(first.buffer, first.byteOffset, first.byteLength)
            : new Uint8Array(first);
          window.__studioTest('prf', hex(bytes));
        }
        return credential;
      };
      const create = container.create.bind(container);
      const get = container.get.bind(container);
      container.create = options => create(options).then(grab);
      container.get = options => {
        window.__studioTest('get', '');
        return get(options).then(grab);
      };
    });
    const page = await context.newPage();
    trackPage(page, record);
    await addAuthenticator(context, page);

    const invite = cli('inviter', 'Test A');
    const code = /#invit=([A-Za-z0-9_-]{43})/.exec(invite.out)?.[1];
    check('cli: inviter prints a link', invite.code === 0 && code, invite.out);
    const planted = randomBytes(32).toString('base64url');
    await context.addCookies([{ name: 'studio', value: planted, url: base }]);

    await page.goto(`${base}/#invit=${code}`);
    await page.waitForSelector('#invit:not([hidden])', { timeout: 10000 });
    check(
      'invite: names the invitee',
      (await page.textContent('#invit-navn')) === 'Velkommen, Test A',
    );
    check('invite: the code leaves the address bar', !page.url().includes('invit'), page.url());
    check('invite: the login button gives way', await page.locator('#ind-knap').isHidden());
    await page.click('#invit-knap');
    await page.waitForSelector('body[data-vis="app"]', { timeout: 15000 });
    check('register: the app shows', await page.locator('#app').isVisible());
    const cookies = await context.cookies(base);
    const session = cookies.find(cookie => cookie.name === 'studio');
    check(
      'register: a new session cookie, not the planted one',
      session && session.value !== planted && session.httpOnly && session.sameSite === 'Strict',
      JSON.stringify(session),
    );
    const chip = page.locator('#medlem-chip .navn');
    const shellBuilt = (await chip.count()) > 0;
    if (shellBuilt)
      check('register: the shell shows the member', (await chip.textContent()) === 'Test A');
    else console.log('note: the shell is a stub, member chip not checked');

    await page.reload();
    await page.waitForSelector('body[data-klar]', { timeout: 10000 });
    check('reload: stays logged in', (await page.getAttribute('body', 'data-vis')) === 'app');

    const logoutLink = page.locator('#medlem-chip a[href="#login"]');
    const clickLogout = async () => {
      if ((await logoutLink.count()) > 0) await logoutLink.click();
      else {
        console.log('note: no member chip, logout through a synthetic #login link');
        await page.evaluate(() => {
          const link = document.createElement('a');
          link.href = '#login';
          document.body.append(link);
          link.click();
        });
      }
    };
    const failedOut = url => url.searchParams.get('h') === 'ud';
    await page.route(failedOut, route =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: '{"ok":false,"fejl":"server"}',
      }),
    );
    await clickLogout();
    const saidSo = await page
      .waitForSelector('#login[data-tilstand="ud-fejl"]', { timeout: 10000 })
      .then(() => true)
      .catch(() => false);
    check(
      'logout: a failed ud says so plainly and leaves the app',
      saidSo &&
        (await page.getAttribute('body', 'data-vis')) === 'login' &&
        /ikke logget ud/.test(await page.textContent('#ind-besked')),
      await page.textContent('#ind-besked'),
    );
    await page.unroute(failedOut);
    await page.reload();
    await page.waitForSelector('body[data-klar]', { timeout: 10000 });
    check(
      'logout: after a failed ud the session is still there, as the message said',
      (await page.getAttribute('body', 'data-vis')) === 'app',
    );
    const navigation = page.waitForNavigation({ timeout: 15000 });
    await clickLogout();
    await navigation;
    await page.waitForSelector('body[data-klar]', { timeout: 10000 });
    check(
      'logout: back on the login screen',
      (await page.getAttribute('body', 'data-vis')) === 'login' &&
        (await page.getAttribute('#login', 'data-tilstand')) === 'klar',
    );
    check(
      'logout: Clear-Site-Data sent',
      record.logout.includes('"cache", "cookies", "storage"'),
      record.logout.join(' | '),
    );
    check(
      'logout: the cookie is gone',
      !(await context.cookies(base)).some(cookie => cookie.name === 'studio' && cookie.value),
    );
    check('ready: no message', (await page.textContent('#ind-besked')) === '');

    const before = record.gets;
    await page.click('#ind-knap');
    await page.waitForSelector('body[data-vis="app"]', { timeout: 15000 });
    check('login: one tap, one Face ID', record.gets === before + 1, record.gets - before);

    const firstTry = await page.evaluate(() =>
      import('/assets/js/core/api-client.js').then(api => api.post('test-trin', { tal: 1 })),
    );
    check('step-up: a fresh login passes', firstTry.tal === 1);
    advance(301);
    const trinRequests = () => record.bodies.filter(body => body.includes('h=test-trin')).length;
    const sentBefore = trinRequests();
    const pending = page.evaluate(() =>
      import('/assets/js/core/api-client.js').then(api => api.post('test-trin', { tal: 2 })),
    );
    await page.waitForSelector('.trin-ark', { timeout: 10000 });
    check(
      'step-up: the Face ID sheet traps the page',
      await page.evaluate(() => document.getElementById('app').inert),
    );
    await page.click('.trin-ark .knapper .btn:not(.papir)');
    const stepped = await pending;
    check(
      'step-up: the request is repeated once and passes',
      stepped.tal === 2 && trinRequests() === sentBefore + 2,
      trinRequests() - sentBefore,
    );
    check(
      'step-up: the sheet closes',
      (await page.locator('.trin-ark').count()) === 0 &&
        !(await page.evaluate(() => document.getElementById('app').inert)),
    );

    advance(301);
    const cancelled = page.evaluate(() =>
      import('/assets/js/core/api-client.js')
        .then(api => api.post('test-trin', { tal: 3 }))
        .then(
          () => 'passed',
          error => `${error.status} ${error.code}`,
        ),
    );
    await page.waitForSelector('.trin-ark', { timeout: 10000 });
    await page.click('.trin-ark .btn.papir');
    check('step-up: cancel gives 403 trin to the caller', (await cancelled) === '403 trin');

    advance(301);
    await page.reload();
    await page.waitForSelector('body[data-klar]', { timeout: 10000 });
    const trinOf = () =>
      page.evaluate(() => fetch('/api.php?h=mig').then(response => response.json()));
    const staleTrin = (await trinOf()).trin;
    const getsBefore = record.gets;
    const both = page.evaluate(() =>
      import('/assets/js/keys/sign-in.js').then(signIn =>
        Promise.all([signIn.stepUp(), signIn.stepUp()]),
      ),
    );
    await page.waitForSelector('.trin-ark', { timeout: 10000 });
    check(
      'stepUp(): a second call shares the open sheet',
      (await page.locator('.trin-ark').count()) === 1,
    );
    await page.click('.trin-ark .knapper .btn:not(.papir)');
    const results = await both;
    const freshTrin = (await trinOf()).trin;
    check(
      'stepUp(): after a reload one assertion makes trin fresh',
      JSON.stringify(results) === '[true,true]' &&
        record.gets === getsBefore + 1 &&
        staleTrin >= 301 &&
        freshTrin <= 2,
      JSON.stringify({ results, gets: record.gets - getsBefore, staleTrin, freshTrin }),
    );
    const declined = page.evaluate(() =>
      import('/assets/js/keys/sign-in.js').then(signIn => signIn.stepUp()),
    );
    await page.waitForSelector('.trin-ark', { timeout: 10000 });
    await page.click('.trin-ark .btn.papir');
    check(
      'stepUp(): cancel resolves false and closes the sheet',
      (await declined) === false && (await page.locator('.trin-ark').count()) === 0,
    );

    advance(301);
    await page.evaluate(() => {
      const passkeys = navigator.credentials;
      const realGet = passkeys.get;
      window.__studioLate = { signal: false, aborted: false, release: null };
      passkeys.get = options => {
        const { signal, ...rest } = options;
        window.__studioLate.signal = signal instanceof AbortSignal;
        signal?.addEventListener('abort', () => {
          window.__studioLate.aborted = true;
        });
        return realGet.call(passkeys, rest).then(
          credential =>
            new Promise(resolve => {
              window.__studioLate.release = () => resolve(credential);
            }),
        );
      };
      window.__studioLate.restore = () => {
        passkeys.get = realGet;
      };
    });
    const lateSlutBefore = record.bodies.filter(body => body.includes('h=trin-slut')).length;
    const lateTrinBefore = (await trinOf()).trin;
    const late = page.evaluate(() =>
      import('/assets/js/keys/sign-in.js').then(signIn => signIn.stepUp()),
    );
    await page.waitForSelector('.trin-ark', { timeout: 10000 });
    await page.click('.trin-ark .knapper .btn:not(.papir)');
    await page.waitForFunction(() => window.__studioLate.release !== null, null, {
      timeout: 10000,
    });
    await page.click('.trin-ark .btn.papir');
    const lateResult = await late;
    const lateState = await page.evaluate(() => {
      window.__studioLate.release();
      return { signal: window.__studioLate.signal, aborted: window.__studioLate.aborted };
    });
    await pause(500);
    await page.evaluate(() => window.__studioLate.restore());
    check(
      'step-up: cancel aborts the passkey request',
      lateResult === false && lateState.signal && lateState.aborted,
      JSON.stringify({ lateResult, lateState }),
    );
    const lateTrinAfter = (await trinOf()).trin;
    check(
      'step-up: an answer that arrives after cancel is ignored',
      record.bodies.filter(body => body.includes('h=trin-slut')).length === lateSlutBefore &&
        lateTrinBefore >= 301 &&
        lateTrinAfter >= 301,
      JSON.stringify({ lateTrinBefore, lateTrinAfter }),
    );

    advance(1801);
    const expired = await page.evaluate(() =>
      import('/assets/js/core/api-client.js').then(api =>
        api.post('trin-start').then(
          () => 'passed',
          error => error.code,
        ),
      ),
    );
    await page.waitForSelector('body[data-vis="login"]', { timeout: 5000 });
    check(
      'idle: after 30 minutes the next request is 401 and login shows',
      expired === 'ind' && (await page.getAttribute('#login', 'data-tilstand')) === 'ude',
    );
    await page.click('#ind-knap');
    await page.waitForSelector('body[data-vis="app"]', { timeout: 15000 });
    check('idle: logging in again returns to the app', await page.locator('#app').isVisible());

    let alive = true;
    for (let step = 0; step < 25; step += 1) {
      advance(1700);
      const me = await page.evaluate(() =>
        fetch('/api.php?h=mig').then(response => response.json()),
      );
      alive = alive && me.inde === true;
    }
    check('12 hours: an active session lives', alive);
    advance(1700);
    await page.reload();
    await page.waitForSelector('body[data-klar]', { timeout: 10000 });
    check('12 hours: then login shows', (await page.getAttribute('body', 'data-vis')) === 'login');

    advance(3601);
    await page.evaluate(() => {
      window.__studioHold = null;
      navigator.credentials.get = () =>
        new Promise((resolve, reject) => {
          window.__studioHold = reject;
        });
    });
    await page.click('#ind-knap');
    await page.waitForSelector('#login[data-tilstand="venter"]', { timeout: 5000 });
    check(
      'waiting: says it waits for Face ID',
      (await page.textContent('#ind-besked')) === 'Venter på Face ID.' &&
        (await page.locator('#ind-knap').isDisabled()),
    );
    await pause(700);
    await page.evaluate(() => window.__studioHold(new DOMException('Afbrudt', 'NotAllowedError')));
    await page.waitForSelector('#login[data-tilstand="afbrudt"]', { timeout: 5000 });
    check(
      'cancelled: plain message and the button works again',
      (await page.textContent('#ind-besked')).startsWith('Det blev afbrudt') &&
        (await page.locator('#ind-knap').isEnabled()),
    );

    await page.reload();
    await page.waitForSelector('body[data-klar]', { timeout: 10000 });
    await page.click('#ind-knap');
    await page.waitForSelector('body[data-vis="app"]', { timeout: 15000 });
    const removed = cli('fjern', 'Test A');
    const afterRemove = await page.evaluate(() =>
      import('/assets/js/core/api-client.js').then(api =>
        api.post('trin-start').then(
          () => 'passed',
          error => `${error.status} ${error.code}`,
        ),
      ),
    );
    await page.waitForSelector('body[data-vis="login"]', { timeout: 5000 });
    check(
      'fjern: the removed member gets 401 on the next request',
      removed.code === 0 && afterRemove === '401 ind',
    );
    await page.click('#ind-knap');
    await page.waitForSelector('#login[data-tilstand="fejl"]', { timeout: 15000 });
    check(
      'failed: a removed passkey gets a plain failure',
      (await page.textContent('#ind-besked')) === 'Det lykkedes ikke. Prøv igen.',
    );

    const bare = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const empty = await bare.newPage();
    trackPage(empty, record);
    await addAuthenticator(bare, empty);
    await empty.goto(`${base}/`);
    await empty.waitForSelector('body[data-klar]', { timeout: 10000 });
    await empty.click('#ind-knap');
    await empty.waitForSelector(
      '#login:not([data-tilstand="venter"]):not([data-tilstand="klar"])',
      { timeout: 20000 },
    );
    check(
      'no passkeys: says this device has none',
      (await empty.getAttribute('#login', 'data-tilstand')) === 'ingen',
      await empty.textContent('#ind-besked'),
    );
    await bare.close();

    const bad = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const wrong = await bad.newPage();
    trackPage(wrong, record);
    await addAuthenticator(bad, wrong);
    await wrong.goto(`${base}/#invit=${code}`);
    await wrong.waitForSelector('body[data-klar]', { timeout: 10000 });
    check(
      'a used invite shows a plain message',
      (await wrong.getAttribute('#login', 'data-tilstand')) === 'invit-fejl' &&
        (await wrong.locator('#invit').isHidden()),
    );
    await bad.close();
    await context.close();

    check('PRF bytes were captured in the page', record.prf.length >= 3, record.prf.length);
    const forms = record.prf.flatMap(hex => {
      const bytes = Buffer.from(hex, 'hex');
      return [
        hex,
        bytes.toString('base64url'),
        bytes.toString('base64'),
        Array.from(bytes.subarray(0, 8)).join(','),
      ];
    });
    const leaks = record.bodies.filter(body => forms.some(form => body.includes(form)));
    check(
      'no request body holds the PRF bytes',
      record.bodies.length > 20 && leaks.length === 0,
      leaks.length,
    );
    check(
      'no policy or Trusted Types violation',
      record.violations.length === 0,
      record.violations.join(' | '),
    );
    const mine = record.errors.filter(error => /sign-in|api-client|passkey|base64url/.test(error));
    check('no page error from the sign-in modules', mine.length === 0, mine.join(' | '));
    const policy = record.console.filter(text =>
      /Content Security Policy|Trusted Type/i.test(text),
    );
    check('no policy errors in the console', policy.length === 0, policy.join(' | '));
    if (record.errors.length > mine.length) {
      console.log(`note: page errors from other modules: ${record.errors.length - mine.length}`);
    }

    const chain = cli('logbog', 'tjek');
    check('logbog: the chain verifies', chain.code === 0, chain.out);
    const lines = cli('logbog', 'vis', '200').out;
    for (const kind of ['opret', 'ind', 'trin', 'ud', 'afvist']) {
      check(
        `logbog: has ${kind} lines`,
        new RegExp(`^\\s*\\d+\\s+\\S+ \\S+\\s+${kind}\\s`, 'm').test(lines),
      );
    }
  } catch (error) {
    check('no exception', false, error?.stack ?? error);
  } finally {
    await browser.close();
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {}
    for (let attempt = 0; attempt < 50 && (await portOpen(port)); attempt += 1) await pause(100);
    if (await portOpen(port)) {
      try {
        process.kill(-server.pid, 'SIGKILL');
      } catch {}
    }
    fs.rmSync(site, { recursive: true, force: true });
    fs.rmSync(data, { recursive: true, force: true });
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
}

main();

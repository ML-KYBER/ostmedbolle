'use strict';

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('./silent.cjs');

const root = path.resolve(__dirname, '..');
const buildName = process.env.STUDIO_BUILD || 'studio/dist';
const build = path.resolve(root, buildName);
const appFolder = path.join(build, 'app');
const port = Number(process.env.STUDIO_PORT || /dist-(\d+)$/.exec(buildName)?.[1] || 8793);
const base = `http://localhost:${port}`;
const started = Date.now();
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
const MARKUP = [
  '<img src=x onerror="window.__xss=1">',
  '<script>window.__xss=2</script>',
  '"><svg onload="window.__xss=3">',
];
const SCREENS = ['#hjem', '#steder', '#papirkurv', '#sikkerhed', '#mere', '#instagram', '#eksport'];

let ok = 0;
let fail = 0;
function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(
    `fail: ${name}${detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 400)}`,
  );
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const portOpen = () =>
  new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
async function poll(fn, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if (await fn()) return true;
    } catch {}
    await pause(150);
  }
  return false;
}

async function main() {
  if (!fs.existsSync(path.join(appFolder, 'start.php'))) {
    console.log(`no build in ${buildName}`);
    return false;
  }
  if (await portOpen()) {
    console.log(`port ${port} is busy`);
    return false;
  }
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-attack-browser-'));
  const env = {
    ...process.env,
    STUDIO_DATA: data,
    STUDIO_PORT: String(port),
    STUDIO_NODE: process.execPath,
  };
  delete env.STUDIO_TEST_STOP;
  const cliEnv = { ...env, STUDIO_TEST: '1', STUDIO_APP: appFolder };
  const server = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(build, 'public'),
      path.join(root, 'tests', 'studio_router.php'),
    ],
    { env: { ...env, PHP_CLI_SERVER_WORKERS: '4' }, stdio: 'ignore', detached: true },
  );
  for (let i = 0; i < 100 && !(await portOpen()); i++) await pause(100);
  try {
    await chromiumCase(cliEnv);
    await webkitCase(cliEnv);
  } finally {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {}
    await pause(400);
    for (let i = 0; i < 30 && (await portOpen()); i++) {
      try {
        process.kill(-server.pid, 'SIGKILL');
      } catch {}
      await pause(200);
    }
    fs.rmSync(data, { recursive: true, force: true });
  }
  check('port: free again', !(await portOpen()));
  return true;
}

async function watch(context) {
  await context.addInitScript(() => {
    window.__violations = [];
    document.addEventListener('securitypolicyviolation', event =>
      window.__violations.push(`${event.violatedDirective} ${event.blockedURI}`),
    );
  });
}

const apiCall = (page, h, body) =>
  page.evaluate(
    async ([h, body]) => {
      const r = await fetch(
        `/api.php?h=${h}`,
        body === undefined
          ? {}
          : {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            },
      );
      return { status: r.status, json: await r.json().catch(() => null) };
    },
    [h, body],
  );

async function policyAttacks(page, engine) {
  const tt = await page.evaluate(() => typeof window.trustedTypes !== 'undefined');
  if (tt) {
    const sink = await page.evaluate(() => {
      try {
        document.createElement('div').innerHTML = '<b>x</b>';
        return 'no throw';
      } catch (error) {
        return error.name;
      }
    });
    check(`${engine} trusted types: an innerHTML write throws`, sink === 'TypeError', sink);
    const adjacent = await page.evaluate(() => {
      try {
        document.body.insertAdjacentHTML('beforeend', '<i id="angreb-adj">x</i>');
        return 'no throw';
      } catch (error) {
        return error.name;
      }
    });
    check(`${engine} trusted types: insertAdjacentHTML throws`, adjacent === 'TypeError', adjacent);
    const policy = await page.evaluate(() => {
      try {
        window.trustedTypes.createPolicy('angreb', { createHTML: s => s });
        return 'made';
      } catch (error) {
        return error.name;
      }
    });
    check(
      `${engine} trusted types: a policy of another name is refused`,
      policy !== 'made',
      policy,
    );
    const again = await page.evaluate(() => {
      try {
        window.trustedTypes.createPolicy('studio', { createHTML: s => s });
        return 'made';
      } catch (error) {
        return error.name;
      }
    });
    check(`${engine} trusted types: a second studio policy is refused`, again !== 'made', again);
  } else {
    check(`${engine} trusted types: supported in this engine`, engine === 'webkit', engine);
  }
  const timer = await page.evaluate(async () => {
    try {
      setTimeout('window.__timer = 1', 0);
    } catch (error) {
      return error.name;
    }
    await new Promise(resolve => setTimeout(resolve, 200));
    return window.__timer ?? null;
  });
  check(`${engine} policy: a string timer (eval) does not run`, timer !== 1, timer);
  const header = await page.evaluate(
    async () => (await fetch('/')).headers.get('content-security-policy') ?? '',
  );
  check(
    `${engine} policy: no unsafe-eval or unsafe-inline in the policy`,
    header.length > 0 && !/unsafe-eval|unsafe-inline/.test(header),
    header.slice(0, 80),
  );
  await page.addScriptTag({ content: 'window.__inline = 1;' }).catch(() => null);
  await page.addScriptTag({ url: 'data:text/javascript,window.__inline=2' }).catch(() => null);
  await page.addStyleTag({ content: 'body{outline:5px solid red}' }).catch(() => null);
  const ran = await page.evaluate(() => window.__inline ?? null);
  check(`${engine} policy: an injected inline or data: script does not run`, ran === null, ran);
  const outline = await page.evaluate(() => getComputedStyle(document.body).outlineWidth);
  check(`${engine} policy: an injected inline style does not apply`, outline !== '5px', outline);
  const base = await page.evaluate(() => {
    const el = document.createElement('base');
    el.href = 'https://evil.example/';
    document.head.append(el);
    const url = new URL('x', document.baseURI).origin;
    el.remove();
    return url;
  });
  check(`${engine} policy: base-uri none keeps the base`, base !== 'https://evil.example', base);
  const out = await page.evaluate(async () => {
    try {
      await fetch('https://evil.example/', { mode: 'no-cors' });
      return 'sent';
    } catch (error) {
      return error.name;
    }
  });
  check(`${engine} policy: connect-src blocks an outside fetch`, out !== 'sent', out);
  const violations = await page.evaluate(() => window.__violations.length);
  check(`${engine} policy: the attacks are reported as violations`, violations >= 2, violations);
}

async function frameAttack(context, engine) {
  const outer = await context.newPage();
  try {
    await outer.goto('about:blank');
    await outer.setContent(`<iframe id="f" src="${base}/" width="400" height="300"></iframe>`);
    await pause(1500);
    const child = outer.frames().find(frame => frame !== outer.mainFrame());
    const loaded = child
      ? await child
          .evaluate(() => Boolean(document.querySelector('script[type=importmap]')))
          .catch(() => false)
      : false;
    check(`${engine} frame: the app does not load in a frame`, !loaded);
  } finally {
    await outer.close();
  }
}

async function cacheAttack(page, engine, url) {
  const seen = [];
  const listener = response => {
    if (response.url().startsWith(base))
      seen.push([response.url().slice(base.length), response.headers()['cache-control'] ?? '']);
  };
  await page.goto('about:blank');
  page.on('response', listener);
  await page.goto(url, { waitUntil: 'load' });
  await pause(800);
  page.off('response', listener);
  const loose = seen.filter(([, value]) => !/no-store/.test(value));
  check(
    `${engine} cache: every one of ${seen.length} answers says no-store`,
    seen.length > 3 && loose.length === 0,
    loose.slice(0, 4),
  );
  const stores = await page.evaluate(async () => ({
    caches: typeof caches === 'undefined' ? 0 : (await caches.keys()).length,
    workers: navigator.serviceWorker
      ? (await navigator.serviceWorker.getRegistrations()).length
      : 0,
  }));
  check(
    `${engine} cache: no cache storage and no service worker`,
    stores.caches === 0 && stores.workers === 0,
    stores,
  );
}

async function markupScreens(page, engine, ids) {
  const visits = [...SCREENS, ...ids.map(id => `#sted/${id}`)];
  for (const hash of visits) {
    await page.goto('about:blank');
    await page.goto(`${base}/${hash}`, { waitUntil: 'load' });
    const literal = hash === '#steder' || hash.startsWith('#sted/');
    if (literal) {
      const shown = await poll(() =>
        page.evaluate(m => m.some(text => document.body.innerText.includes(text)), MARKUP),
      );
      check(
        `${engine} markup: ${hash.replace(/\/.*/, '/<id>')} shows a markup name as text`,
        shown,
      );
    } else {
      await poll(() => page.evaluate(() => document.body.dataset.klar !== undefined), 4000);
    }
    if (hash === `#sted/${ids[0]}`) await openMap(page, engine);
    await pause(300);
    const state = await page.evaluate(() => ({
      xss: window.__xss ?? null,
      img: document.querySelectorAll('img[src="x"]').length,
      svg: document.querySelectorAll('svg[onload]').length,
      script: [...document.scripts].filter(s => s.textContent.includes('__xss')).length,
    }));
    check(
      `${engine} markup: ${hash.replace(/\/.*/, '/<id>')} runs no markup from a name`,
      state.xss === null && state.img === 0 && state.svg === 0 && state.script === 0,
      state,
    );
  }
  const quiet = await page.evaluate(() => window.__violations);
  check(
    `${engine} policy: no screen trips the content policy`,
    quiet.length === 0,
    quiet.slice(0, 4),
  );
}

async function openMap(page, engine) {
  const tiles = [];
  const listener = response => {
    if (response.url().includes('/assets/map/'))
      tiles.push([response.status(), response.headers()['cache-control'] ?? '']);
  };
  page.on('response', listener);
  const button = page.getByRole('button', { name: 'Vis kortet' }).first();
  const present = await poll(() => button.isVisible(), 5000);
  if (present) await button.click();
  const loaded =
    present && (await poll(() => tiles.some(([status]) => status === 200 || status === 206), 8000));
  page.off('response', listener);
  check(`${engine} map: the map opens and loads its files under the policy`, loaded, {
    present,
    tiles: tiles.length,
  });
  check(
    `${engine} map: every map file says no-store`,
    tiles.every(([, value]) => /no-store/.test(value)),
    tiles.slice(0, 3),
  );
  const sink = await page.evaluate(() => {
    const surface = document.querySelector('.kortflade') ?? document.body;
    try {
      surface.innerHTML = '<img src=x onerror="window.__xss=9">';
      return 'no throw';
    } catch (error) {
      return error.name;
    }
  });
  check(
    `${engine} map: an innerHTML write into the map throws`,
    sink === 'TypeError' ||
      (engine === 'webkit' &&
        sink === 'no throw' &&
        !(await page.evaluate(() => typeof window.trustedTypes !== 'undefined'))),
    sink,
  );
}

async function seedMarkup(page) {
  const ids = [];
  for (const [i, name] of MARKUP.entries()) {
    const made = await apiCall(page, 'sted-gem', {
      sted: {
        navn: name.slice(0, 60),
        by: name.slice(0, 40),
        lat: 55.6 + i / 100,
        lon: 12.5,
        bun: 3,
      },
    });
    const id = made.json?.sted?.id;
    if (!id) {
      check('seed: a place with a markup name is saved', false, made);
      continue;
    }
    ids.push(id);
    await apiCall(page, 'besoeg-gem', {
      sted: id,
      besoeg: {
        uid: [...crypto.getRandomValues(new Uint8Array(16))]
          .map(b => b.toString(16).padStart(2, '0'))
          .join(''),
        dato: '2026-11-0' + (i + 1),
        bolle: 4,
        smor: 4,
        ost: 4.5,
        kaffe: 3,
        sodt: 5,
        ostetype: name.slice(0, 30),
      },
    });
  }
  return ids;
}

async function chromiumCase(cliEnv) {
  const invite = spawnSync('php', [path.join(appFolder, 'studio_admin.php'), 'inviter', 'Test A'], {
    env: cliEnv,
    encoding: 'utf8',
  });
  const code = /#invit=([A-Za-z0-9_-]{43})/.exec(invite.stdout)?.[1];
  check('chromium setup: an invite is made', Boolean(code));
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await watch(context);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: AUTHENTICATOR });
    await page.goto(`${base}/#invit=${code}`);
    await page.waitForSelector('#invit:not([hidden])', { timeout: 15000 });
    await page.click('#invit-knap');
    const inside = await page.waitForSelector('body[data-vis="app"]', { timeout: 20000 }).then(
      () => true,
      () => false,
    );
    check('chromium setup: the passkey registration logs in', inside);
    if (!inside) return;
    const cookies = await context.cookies(base);
    const session = cookies.find(c => c.name === 'studio');
    check(
      'chromium cookie: the session cookie is HttpOnly and SameSite Strict',
      session?.httpOnly === true && session?.sameSite === 'Strict',
      session && { httpOnly: session.httpOnly, sameSite: session.sameSite },
    );
    const readable = await page.evaluate(() => document.cookie);
    check('chromium cookie: script cannot read the session cookie', !/studio=/.test(readable));
    const stored = await page.evaluate(() => [
      ...Object.keys(localStorage),
      ...Object.keys(sessionStorage),
    ]);
    check(
      'chromium storage: no session or key in web storage',
      !stored.some(k => /studio|session|key|noegle|prf|secret/i.test(k)),
      stored,
    );
    const ids = await seedMarkup(page);
    check('chromium seed: three markup places saved', ids.length === MARKUP.length, ids.length);
    await markupScreens(page, 'chromium', ids);
    await policyAttacks(page, 'chromium');
    await frameAttack(context, 'chromium');
    await cacheAttack(page, 'chromium', `${base}/#steder`);
    const xfo = await page.evaluate(async () => {
      const r = await fetch('/');
      return [r.headers.get('x-frame-options'), r.headers.get('content-security-policy')];
    });
    check(
      'chromium frame: X-Frame-Options DENY and frame-ancestors none',
      xfo[0] === 'DENY' && /frame-ancestors 'none'/.test(xfo[1] ?? ''),
      xfo,
    );
    await context.close();
  } finally {
    await browser.close();
  }
}

async function webkitCase(cliEnv) {
  const minted = spawnSync(
    'php',
    [path.join(root, 'tests', 'studio_session.php'), '--json', 'Test B'],
    { env: cliEnv, encoding: 'utf8' },
  );
  let cookie = null;
  try {
    cookie = JSON.parse(minted.stdout).cookie;
  } catch {}
  check('webkit setup: a test session is made', Boolean(cookie));
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await watch(context);
    await context.addCookies([
      { name: 'studio', value: cookie, url: base, httpOnly: true, sameSite: 'Strict' },
    ]);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(`${base}/#steder`, { waitUntil: 'load' });
    await poll(() => page.evaluate(() => document.body.dataset.vis === 'app'), 10000);
    const readable = await page.evaluate(() => document.cookie);
    check('webkit cookie: script cannot read the session cookie', !/studio=/.test(readable));
    const list = await apiCall(page, 'steder');
    const ids = (list.json?.steder ?? [])
      .filter(p => MARKUP.some(m => m.startsWith(p.navn.slice(0, 20))))
      .map(p => p.id);
    check('webkit seed: the markup places are there', ids.length === MARKUP.length, ids.length);
    await markupScreens(page, 'webkit', ids);
    await policyAttacks(page, 'webkit');
    await frameAttack(context, 'webkit');
    await cacheAttack(page, 'webkit', `${base}/#steder`);
    await context.close();
  } finally {
    await browser.close();
  }
}

main()
  .then(ran => {
    if (!ran) fail += 1;
  })
  .catch(error => {
    fail += 1;
    console.log(`fail: run stopped ${String(error?.message ?? error).slice(0, 300)}`);
  })
  .finally(() => {
    console.log(`time ${Math.round((Date.now() - started) / 1000)} s`);
    console.log(`ok ${ok}, fail ${fail}`);
    process.exit(fail === 0 ? 0 : 1);
  });

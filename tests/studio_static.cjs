'use strict';

const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const root = path.resolve(__dirname, '..');
const build = path.resolve(process.env.STUDIO_BUILD || path.join(root, 'studio', 'dist'));
let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail ? `: ${detail}` : ''}`);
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

async function startServer(buildFolder, wantedPort) {
  const port = wantedPort || (await freePort());
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-static-'));
  const child = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(buildFolder, 'public'),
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
  return {
    base: `http://localhost:${port}`,
    stop() {
      process.kill(-child.pid, 'SIGTERM');
      fs.rmSync(data, { recursive: true, force: true });
    },
  };
}

const hooks = [
  'body[data-vis="login"]',
  'section#login button#ind-knap',
  'section#login p#ind-besked[role="status"]',
  'section#login div#invit[hidden] h2#invit-navn',
  'section#login div#invit[hidden] button#invit-knap',
  'section#login dl.lag',
  'div#app[hidden] aside.side button#ny-knap',
  'div#app[hidden] aside.side nav a[data-til]',
  'div#app[hidden] aside.side a#side-status',
  'div#app[hidden] aside.side div#medlem-chip',
  'div#app[hidden] main#indhold[tabindex="-1"]',
  'div#app[hidden] nav.faner a[data-til]',
  'div#app[hidden] div#handling[hidden]',
  'div#app[hidden] div#toast[role="status"][aria-live="polite"]',
];

async function openLogin(browser, base, options, setup) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const issues = [];
  const warnings = [];
  page.on('console', message => {
    if (message.type() === 'error') issues.push(`console ${message.text()}`);
    else if (message.type() === 'warning') warnings.push(message.text());
  });
  page.on('pageerror', error => issues.push(`pageerror ${error.message}`));
  page.on('requestfailed', request => issues.push(`requestfailed ${request.url()}`));
  page.on('response', response => {
    if (response.status() >= 400) issues.push(`http ${response.status()} ${response.url()}`);
  });
  await page.addInitScript(() => {
    window.violations = [];
    document.addEventListener('securitypolicyviolation', event => {
      window.violations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  if (setup) await page.addInitScript(setup);
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  return { context, page, issues, warnings };
}

async function checkLogin(label, browser, base, width, height, scheme) {
  const { context, page, issues, warnings } = await openLogin(browser, base, {
    viewport: { width, height },
    colorScheme: scheme,
  });
  try {
    const name = `${label} ${width}x${height} ${scheme}`;
    check(`${name}: no console, network or page error`, issues.length === 0, issues.join(' | '));
    if (warnings.length) console.log(`note ${name}: ${warnings.join(' | ')}`);
    const violations = await page.evaluate(() => window.violations);
    check(
      `${name}: no policy or Trusted Types violation`,
      violations.length === 0,
      violations.join(' | '),
    );

    check(`${name}: seven rows in dl.lag`, (await page.locator('dl.lag > div').count()) === 7);
    check(
      `${name}: seven terms and descriptions`,
      (await page.locator('dl.lag dt').count()) === 7 &&
        (await page.locator('dl.lag dd').count()) === 7,
    );
    const serverRow = await page
      .locator('dl.lag > div', { hasText: 'Data på serveren' })
      .locator('dd')
      .textContent();
    check(
      `${name}: the server row says what is sealed`,
      serverRow === 'Hvert indholdsfelt krypteret for sig med XChaCha20-Poly1305',
      serverRow,
    );

    const fonts = await page.evaluate(() =>
      [...document.fonts].map(face => `${face.family.replace(/['"]/g, '')}:${face.status}`),
    );
    check(`${name}: Caveat Brush loaded`, fonts.includes('Caveat Brush:loaded'), fonts.join(','));
    check(`${name}: DM Sans loaded`, fonts.includes('DM Sans:loaded'), fonts.join(','));

    const missing = [];
    for (const selector of hooks) {
      if ((await page.locator(selector).count()) === 0) missing.push(selector);
    }
    check(`${name}: hooks present`, missing.length === 0, missing.join(' | '));

    const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    check(`${name}: theme class follows the device`, dark === (scheme === 'dark'));
    const colour = await page.evaluate(() =>
      getComputedStyle(document.body).backgroundColor.replace(/\s/g, ''),
    );
    check(
      `${name}: page colour`,
      colour === (scheme === 'dark' ? 'rgb(20,27,47)' : 'rgb(249,243,232)'),
      colour,
    );
    const logoContent = await page.evaluate(
      () => getComputedStyle(document.querySelector('.login-top .logo')).content,
    );
    check(
      `${name}: logo follows the theme`,
      scheme === 'dark' ? logoContent.includes('bmo-logo-night') : !logoContent.includes('night'),
      logoContent,
    );

    check(
      `${name}: login is shown and the app is not`,
      (await page.locator('#login').isVisible()) && !(await page.locator('#app').isVisible()),
    );
    check(`${name}: login button is visible`, await page.locator('#ind-knap').isVisible());
    check(`${name}: invite block is hidden`, !(await page.locator('#invit').isVisible()));
    const button = await page.locator('#ind-knap').boundingBox();
    check(`${name}: login button is a touch target`, button !== null && button.height >= 44);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    check(`${name}: no sideways scroll`, overflow <= 0, String(overflow));

    const top = await page.locator('.login-top').boundingBox();
    const panel = await page.locator('.vaern').boundingBox();
    if (width >= 900)
      check(
        `${name}: two columns`,
        panel.x > top.x + top.width - 1 && Math.abs(panel.y - top.y) < 400,
        JSON.stringify({ top, panel }),
      );
    else {
      check(`${name}: the security card is tucked away`, panel === null, JSON.stringify(panel));
      const opener = await page.locator('#vaern-knap').boundingBox();
      check(
        `${name}: the security button is a touch target`,
        opener !== null && opener.height >= 44,
        JSON.stringify(opener),
      );
      const scroll = await page.evaluate(
        () => document.documentElement.scrollHeight - document.documentElement.clientHeight,
      );
      check(`${name}: login fits the screen without scrolling`, scroll <= 0, String(scroll));
      await page.locator('#vaern-knap').click();
      await page.waitForSelector('#vaern:modal', { timeout: 3000 });
      await page.waitForTimeout(900);
      const card = await page.locator('.vaern').boundingBox();
      check(
        `${name}: the security popup opens inside the screen`,
        card !== null &&
          card.x >= 0 &&
          card.x + card.width <= width &&
          card.y >= 0 &&
          card.y + card.height <= height,
        JSON.stringify(card),
      );
      check(
        `${name}: the popup lists seven layers`,
        (await page.locator('#vaern dl.lag > div').count()) === 7,
      );
      await page.locator('#vaern .shut').click();
      await page.waitForFunction(() => !document.getElementById('vaern').open, null, {
        timeout: 3000,
      });
      check(`${name}: the popup closes`, !(await page.locator('.vaern').isVisible()));
    }
    if (height >= 800 && width < 900)
      check(
        `${name}: login button above the fold`,
        button.y + button.height <= height,
        String(button.y + button.height),
      );
  } finally {
    await context.close();
  }
}

async function checkThemeChoice(label, browser, base) {
  const { context, page } = await openLogin(
    browser,
    base,
    { viewport: { width: 390, height: 844 }, colorScheme: 'light' },
    () => localStorage.setItem('studio-tema', 'dark'),
  );
  try {
    check(
      `${label}: saved theme wins over the device`,
      await page.evaluate(() => document.documentElement.classList.contains('dark')),
    );
  } finally {
    await context.close();
  }
}

async function checkIntegrity(label, browser, tamperedBase) {
  const bad = await openLogin(browser, tamperedBase, {
    viewport: { width: 390, height: 844 },
    colorScheme: 'light',
  });
  try {
    const refused = bad.issues.filter(issue => /dom\.js|integrity|digest/i.test(issue));
    check(
      `${label}: changed byte in a static import is refused`,
      refused.length > 0,
      bad.issues.join(' | '),
    );
    await bad.page
      .waitForFunction(() => document.documentElement.dataset.dyn, null, { timeout: 5000 })
      .catch(() => null);
    const dynamic = await bad.page.evaluate(
      () => document.documentElement.dataset.dyn || 'no answer',
    );
    check(
      `${label}: changed byte in a dynamic import is refused, an untouched one loads`,
      dynamic === 'format:refused state:loaded',
      dynamic,
    );
  } finally {
    await bad.context.close();
  }
}

async function main() {
  if (!fs.existsSync(path.join(build, 'public', 'index.html'))) {
    check('build exists', false, build);
    return;
  }
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-tamper-'));
  const servers = [];
  try {
    const tamperedBuild = path.join(scratch, 'build');
    fs.cpSync(build, tamperedBuild, { recursive: true });
    const assets = path.join(tamperedBuild, 'public', 'assets');
    for (const name of ['dom.js', 'format.js']) {
      const target = path.join(assets, 'js', name);
      const bytes = fs.readFileSync(target);
      if (bytes.length === 0) throw new Error(`${name} is empty`);
      const last = bytes.length - 1;
      bytes[last] = bytes[last] === 0x20 ? 0x0a : 0x20;
      fs.writeFileSync(target, bytes);
    }
    const probe = [
      'const result = [];',
      "for (const name of ['format', 'state']) {",
      '  try {',
      '    await import(`/assets/js/${name}.js`);',
      '    result.push(`${name}:loaded`);',
      '  } catch (error) {',
      '    result.push(`${name}:refused`);',
      '  }',
      '}',
      "document.documentElement.dataset.dyn = result.join(' ');",
      '',
    ].join('\n');
    fs.writeFileSync(path.join(assets, 'probe.js'), probe);
    const probeHash = createHash('sha384').update(probe).digest('base64');
    const indexFile = path.join(tamperedBuild, 'public', 'index.html');
    const page = fs.readFileSync(indexFile, 'utf8');
    fs.writeFileSync(
      indexFile,
      page.replace(
        '</head>',
        `<script type="module" src="/assets/probe.js" integrity="sha384-${probeHash}"></script></head>`,
      ),
    );

    const primary = await startServer(build, Number(process.env.STUDIO_PORT) || 0);
    servers.push(primary);
    const tampered = await startServer(tamperedBuild, 0);
    servers.push(tampered);

    for (const [label, engine] of [
      ['chromium', chromium],
      ['webkit', webkit],
    ]) {
      const browser = await engine.launch();
      try {
        for (const scheme of ['light', 'dark']) {
          await checkLogin(label, browser, primary.base, 390, 844, scheme);
          await checkLogin(label, browser, primary.base, 1440, 900, scheme);
        }
        await checkThemeChoice(label, browser, primary.base);
        await checkIntegrity(label, browser, tampered.base);
      } finally {
        await browser.close();
      }
    }
  } finally {
    for (const server of servers) server.stop();
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

main()
  .catch(error => {
    fail += 1;
    console.log(`FAIL run: ${error.stack || error.message}`);
  })
  .finally(() => {
    console.log(`ok ${ok}, fail ${fail}`);
    process.exit(fail ? 1 : 0);
  });

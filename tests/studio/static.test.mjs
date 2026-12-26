import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit } from '../support/browsers.mjs';
import { startStudio, studioBuild } from '../support/studio/server.mjs';
import { createStudioSuite } from '../support/studio/suite.mjs';

const { check, finish } = createStudioSuite();

const build = studioBuild();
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

const shared = {};

async function theLoginScreenIsDrawn() {
  shared.name = `${shared.label} ${shared.width}x${shared.height} ${shared.scheme}`;
  check(
    `${shared.name}: no console, network or page error`,
    shared.issues.length === 0,
    shared.issues.join(' | '),
  );
  if (shared.warnings.length) console.log(`note ${shared.name}: ${shared.warnings.join(' | ')}`);
  const violations = await shared.page.evaluate(() => window.violations);
  check(
    `${shared.name}: no policy or Trusted Types violation`,
    violations.length === 0,
    violations.join(' | '),
  );

  check(
    `${shared.name}: eight rows in dl.lag`,
    (await shared.page.locator('dl.lag > div').count()) === 8,
  );
  check(
    `${shared.name}: eight terms and descriptions`,
    (await shared.page.locator('dl.lag dt').count()) === 8 &&
      (await shared.page.locator('dl.lag dd').count()) === 8,
  );
  const serverRow = await shared.page
    .locator('dl.lag > div', { hasText: 'Data på serveren' })
    .locator('dd')
    .textContent();
  check(
    `${shared.name}: the server row says what is sealed`,
    serverRow === 'XChaCha20-Poly1305 pr.\u00a0felt',
    serverRow,
  );

  const fonts = await shared.page.evaluate(() =>
    [...document.fonts].map(face => `${face.family.replace(/['"]/g, '')}:${face.status}`),
  );
  check(
    `${shared.name}: Caveat Brush loaded`,
    fonts.includes('Caveat Brush:loaded'),
    fonts.join(','),
  );
  check(`${shared.name}: DM Sans loaded`, fonts.includes('DM Sans:loaded'), fonts.join(','));

  const missing = [];
  for (const selector of hooks) {
    if ((await shared.page.locator(selector).count()) === 0) missing.push(selector);
  }
  check(`${shared.name}: hooks present`, missing.length === 0, missing.join(' | '));

  const dark = await shared.page.evaluate(() =>
    document.documentElement.classList.contains('dark'),
  );
  check(`${shared.name}: theme class follows the device`, dark === (shared.scheme === 'dark'));
  const colour = await shared.page.evaluate(() =>
    getComputedStyle(document.body).backgroundColor.replace(/\s/g, ''),
  );
  check(
    `${shared.name}: page colour`,
    colour === (shared.scheme === 'dark' ? 'rgb(20,27,47)' : 'rgb(249,243,232)'),
    colour,
  );
  const logoContent = await shared.page.evaluate(
    () => getComputedStyle(document.querySelector('.login-top .logo')).content,
  );
  check(
    `${shared.name}: logo follows the theme`,
    shared.scheme === 'dark'
      ? logoContent.includes('bmo-logo-night')
      : !logoContent.includes('night'),
    logoContent,
  );

  check(
    `${shared.name}: login is shown and the app is not`,
    (await shared.page.locator('#login').isVisible()) &&
      !(await shared.page.locator('#app').isVisible()),
  );
  check(
    `${shared.name}: login button is visible`,
    await shared.page.locator('#ind-knap').isVisible(),
  );
  check(
    `${shared.name}: invite block is hidden`,
    !(await shared.page.locator('#invit').isVisible()),
  );
  shared.button = await shared.page.locator('#ind-knap').boundingBox();
  check(
    `${shared.name}: login button is a touch target`,
    shared.button !== null && shared.button.height >= 44,
  );
}

async function theLoginScreenBehaves() {
  const overflow = await shared.page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  check(`${shared.name}: no sideways scroll`, overflow <= 0, String(overflow));

  const top = await shared.page.locator('.login-top').boundingBox();
  const panel = await shared.page.locator('.vaern').boundingBox();
  if (shared.width >= 900)
    check(
      `${shared.name}: two columns`,
      panel.x > top.x + top.width - 1 && Math.abs(panel.y - top.y) < 400,
      JSON.stringify({ top, panel }),
    );
  else {
    check(
      `${shared.name}: the security card is tucked away`,
      panel === null,
      JSON.stringify(panel),
    );
    const opener = await shared.page.locator('#vaern-knap').boundingBox();
    check(
      `${shared.name}: the security button is a touch target`,
      opener !== null && opener.height >= 44,
      JSON.stringify(opener),
    );
    const scroll = await shared.page.evaluate(
      () => document.documentElement.scrollHeight - document.documentElement.clientHeight,
    );
    check(`${shared.name}: login fits the screen without scrolling`, scroll <= 0, String(scroll));
    await shared.page.locator('#vaern-knap').click();
    await shared.page.waitForSelector('#vaern:modal', { timeout: 3000 });
    await shared.page.waitForTimeout(900);
    const card = await shared.page.locator('.vaern').boundingBox();
    check(
      `${shared.name}: the security popup opens inside the screen`,
      card !== null &&
        card.x >= 0 &&
        card.x + card.width <= shared.width &&
        card.y >= 0 &&
        card.y + card.height <= shared.height,
      JSON.stringify(card),
    );
    check(
      `${shared.name}: the popup lists eight layers`,
      (await shared.page.locator('#vaern dl.lag > div').count()) === 8,
    );
    await shared.page.locator('#vaern .shut').click();
    await shared.page.waitForFunction(() => !document.getElementById('vaern').open, null, {
      timeout: 3000,
    });
    check(`${shared.name}: the popup closes`, !(await shared.page.locator('.vaern').isVisible()));
  }
  if (shared.height >= 800 && shared.width < 900)
    check(
      `${shared.name}: login button above the fold`,
      shared.button.y + shared.button.height <= shared.height,
      String(shared.button.y + shared.button.height),
    );
}

async function checkLogin(label, browser, base, width, height, scheme) {
  const { context, page, issues, warnings } = await openLogin(browser, base, {
    viewport: { width, height },
    colorScheme: scheme,
  });
  try {
    shared.label = label;
    shared.width = width;
    shared.height = height;
    shared.scheme = scheme;
    shared.issues = issues;
    shared.warnings = warnings;
    shared.page = page;
    await theLoginScreenIsDrawn();
    await theLoginScreenBehaves();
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
      dynamic === 'core/format:refused core/state:loaded',
      dynamic,
    );
  } finally {
    await bad.context.close();
  }
}

async function main() {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-tamper-'));
  const servers = [];
  try {
    const tamperedBuild = path.join(scratch, 'build');
    fs.cpSync(build, tamperedBuild, { recursive: true });
    const assets = path.join(tamperedBuild, 'public', 'assets');
    for (const name of ['core/dom.js', 'core/format.js']) {
      const target = path.join(assets, 'js', name);
      const bytes = fs.readFileSync(target);
      if (bytes.length === 0) throw new Error(`${name} is empty`);
      const last = bytes.length - 1;
      bytes[last] = bytes[last] === 0x20 ? 0x0a : 0x20;
      fs.writeFileSync(target, bytes);
    }
    const probe = [
      'const result = [];',
      "for (const name of ['core/format', 'core/state']) {",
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

    const primary = await startStudio();
    servers.push(primary);
    const tampered = await startStudio({ build: tamperedBuild });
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

await main().catch(error => check('the suite runs to the end', false, error.stack));
finish();

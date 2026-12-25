import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { SITE, ROOT } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/$/, '');
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};

const head = async pathname => {
  const response = await fetch(BASE + pathname, { redirect: 'manual' });
  return { status: response.status, location: response.headers.get('location') };
};

const rules = () => {
  const htaccess = fs.readFileSync(path.join(SITE, '.htaccess'), 'utf8');
  const router = fs.readFileSync(path.join(ROOT, 'tests/support/router.php'), 'utf8');
  const line = htaccess.split('\n').find(text => text.startsWith('RewriteRule ^jul'));
  const target = line && line.match(/^RewriteRule \S+ (\S+) \[([^\]]*)\]/);
  const served = router.match(/Location: (\/[^']*)', true, (\d+)/);
  return { line, target, served };
};

(async () => {
  const { line, target, served } = rules();
  check('htaccess has a rule for /jul', Boolean(line), String(line));
  check(
    'htaccess sends /jul to the tower',
    Boolean(target) && new URL(target[1]).pathname === '/taarnet/',
    String(target),
  );
  check(
    'htaccess redirect is temporary',
    Boolean(target) && /R=302/.test(target[2]),
    String(target),
  );
  check('router sends /jul to the tower', Boolean(served) && served[1] === '/taarnet/');
  check(
    'htaccess and router agree on target and status',
    Boolean(target && served) &&
      new URL(target[1]).pathname === served[1] &&
      target[2].includes(`R=${served[2]}`),
  );

  for (const pathname of ['/jul', '/jul/', '/jul/index.html', '/jul/jul.js', '/jul/doors.js']) {
    const answer = await head(pathname);
    check(
      `${pathname} answers 302 to /taarnet/`,
      answer.status === 302 && answer.location === '/taarnet/',
      JSON.stringify(answer),
    );
  }
  check(
    'htaccess drops the query string on the redirect',
    Boolean(target) && /\bQSD\b/.test(target[2]),
    String(target),
  );
  for (const pathname of ['/jul?dag=3', '/jul/?utm_source=x&dag=3', '/jul/jul.js?v=2']) {
    const answer = await head(pathname);
    check(
      `${pathname} answers 302 to /taarnet/ with no query`,
      answer.status === 302 && answer.location === '/taarnet/',
      JSON.stringify(answer),
    );
  }
  for (const pathname of ['/julekalender/', '/jul2/']) {
    const answer = await head(pathname);
    check(
      `${pathname} is not caught by the redirect`,
      answer.status === 404,
      JSON.stringify(answer),
    );
  }
  const tower = await head('/taarnet/');
  check('the tower answers 200', tower.status === 200, JSON.stringify(tower));

  for (const [engine, type, options] of [
    ['chromium', chromium, { viewport: { width: 1440, height: 900 } }],
    ['iphone', webkit, devices['iPhone 13']],
  ]) {
    const browser = await type.launch();
    const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
    await context.addInitScript(() =>
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() })),
    );
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
    await page.goto(`${BASE}/jul/`);
    await page.waitForSelector('#laerred', { timeout: 20000 });
    check(
      `${engine} /jul/ lands on /taarnet/`,
      new URL(page.url()).pathname === '/taarnet/',
      page.url(),
    );
    check(
      `${engine} the tower page is shown`,
      (await page.locator('h1').textContent()) === 'Bolletårnet',
    );
    check(`${engine} no page errors after the redirect`, errors.length === 0, errors.join(' | '));
    await context.close();
    await browser.close();
  }

  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

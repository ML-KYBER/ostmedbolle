import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';

const shots = path.join(ROOT, 'previews', 'nyhedsbrev');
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
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nyhed-ui-'));
  const child = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(ROOT, 'site'),
      path.join(ROOT, 'tests/support/router.php'),
    ],
    {
      env: { ...process.env, BMO_DATA: data, PHP_CLI_SERVER_WORKERS: '4' },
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
    base: `http://127.0.0.1:${port}`,
    data,
    rows: () =>
      fs.existsSync(path.join(data, 'nyhed.sqlite'))
        ? execFileSync(
            'sqlite3',
            [
              path.join(data, 'nyhed.sqlite'),
              'SELECT noegle, kode, navn FROM tilmeldt ORDER BY tid',
            ],
            { encoding: 'utf8' },
          )
            .trim()
            .split('\n')
            .filter(Boolean)
            .map(line => line.split('|'))
        : [],
    mails: () =>
      fs.existsSync(path.join(data, 'post'))
        ? fs.readdirSync(path.join(data, 'post')).filter(name => name.endsWith('.eml'))
        : [],
    stop() {
      process.kill(-child.pid, 'SIGTERM');
      fs.rmSync(data, { recursive: true, force: true });
    },
  };
}

async function newPage(browser, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
  await context.addInitScript(() => {
    try {
      if (!localStorage.getItem('bmo-rum')) localStorage.setItem('bmo-rum', '1');
      if (!localStorage.getItem('bmo-by')) localStorage.setItem('bmo-by', '1');
      if (!localStorage.getItem('bmo-besoeg')) localStorage.setItem('bmo-besoeg', '2');
      if (!sessionStorage.getItem('bmo-nyhed-tur'))
        sessionStorage.setItem('bmo-nyhed-tur', String(Date.now() - 31000));
      if (!localStorage.getItem('bmo-samtykke'))
        localStorage.setItem(
          'bmo-samtykke',
          JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }),
        );
    } catch (error) {}
  });
  const page = await context.newPage();
  const problems = [];
  page.on(
    'console',
    message =>
      message.type() === 'error' &&
      !(page.shooting && /^Refused to apply a stylesheet/.test(message.text())) &&
      problems.push(message.text()),
  );
  page.on('pageerror', error => problems.push(`pageerror ${error.message}`));
  return { context, page, problems };
}

const card = page => page.locator('#nyhed');
const shot = async (page, name) => {
  page.shooting = true;
  await page.screenshot({ path: path.join(shots, `${name}.png`) });
  await page.waitForTimeout(150);
  page.shooting = false;
};
const inside = (box, width, height) =>
  box !== null &&
  box.x >= 0 &&
  box.y >= 0 &&
  box.x + box.width <= width &&
  box.y + box.height <= height;

async function desktop(server) {
  const browser = await chromium.launch();
  try {
    const { context, page, problems } = await newPage(browser);
    const started = Date.now();
    await page.goto(`${server.base}/`, { waitUntil: 'load' });
    check('desktop: the card is hidden at first', !(await card(page).isVisible()));
    await page.waitForTimeout(3000);
    check('desktop: still hidden after three seconds', !(await card(page).isVisible()));
    await card(page).waitFor({ state: 'visible', timeout: 12000 });
    const waited = Date.now() - started;
    check(
      'desktop: it comes in after about seven seconds',
      waited > 6500 && waited < 11000,
      waited,
    );
    await page.waitForTimeout(1300);
    check(
      'desktop: it arrives as the small teaser',
      (await card(page).getAttribute('class')).includes('lille') &&
        !(await page.locator('#nyhed-mail').isVisible()) &&
        (await page.locator('.nyhed-send').isVisible()),
    );
    check(
      'desktop: it does not take focus',
      await page.evaluate(() => document.activeElement === document.body),
    );
    check(
      'desktop: the teaser sits inside the window',
      inside(await card(page).boundingBox(), 1280, 800),
      JSON.stringify(await card(page).boundingBox()),
    );
    await shot(page, 'desktop-1-teaser');

    await page.locator('.nyhed-send').click();
    await page.waitForTimeout(700);
    check(
      'desktop: one click opens the form with the cursor in the name field',
      (await page.locator('#nyhed-mail').isVisible()) &&
        (await page.evaluate(() => document.activeElement.id)) === 'nyhed-fornavn',
    );
    await shot(page, 'desktop-2-form');
    await page.locator('.nyhed-send').click();
    check(
      'desktop: an empty name gets a plain message',
      (await page.locator('.nyhed-form .nyhed-fejl').innerText()) === 'Skriv dit fornavn.',
      await page.locator('.nyhed-form .nyhed-fejl').innerText(),
    );
    await page.locator('#nyhed-fornavn').fill('<b>1</b>');
    await page.locator('#nyhed-fornavn').press('Enter');
    check(
      'desktop: a name that is not letters is refused in the form',
      (await page.locator('.nyhed-form .nyhed-fejl').innerText()) ===
        'Skriv dit fornavn med bogstaver.' &&
        (await page.evaluate(() => document.activeElement.id)) === 'nyhed-fornavn',
      await page.locator('.nyhed-form .nyhed-fejl').innerText(),
    );
    await page.locator('#nyhed-fornavn').fill('');
    await page.locator('#nyhed-fornavn').pressSequentially('  Anne-Sofie ');
    await page.locator('.nyhed-send').click();
    check(
      'desktop: an empty field gets a plain message',
      (await page.locator('.nyhed-form .nyhed-fejl').innerText()) ===
        'Skriv en mailadresse, vi kan sende til.',
      await page.locator('.nyhed-form .nyhed-fejl').innerText(),
    );
    await page.locator('#nyhed-mail').pressSequentially('bmo-test-a@example.dk');
    check(
      'desktop: typing bmo in the field does not start the disco',
      !(await page.evaluate(() => document.documentElement.classList.contains('disco'))),
    );
    await page.locator('#nyhed-mail').press('Enter');
    check(
      'desktop: without the tick it asks for it',
      (await page.locator('.nyhed-form .nyhed-fejl').innerText()) ===
        'Sæt flueben, hvis du vil have nyhedsbrevet.',
      await page.locator('.nyhed-form .nyhed-fejl').innerText(),
    );
    check('desktop: nothing is stored yet', server.rows().length === 0);
    await page.locator('.nyhed-ja').click({ position: { x: 12, y: 12 } });
    check('desktop: the label ticks the box', await page.locator('#nyhed-ja').isChecked());
    await shot(page, 'desktop-3-udfyldt');

    await page.locator('.nyhed-pol').click();
    await page.waitForSelector('#privat:not([hidden])', { timeout: 3000 });
    check(
      'policy: the link opens the privacy policy and the card steps aside',
      (await card(page).getAttribute('class')).includes('vent'),
    );
    await page.waitForTimeout(2200);
    const section = await page.locator('#privat-nyhed').boundingBox();
    check(
      'policy: the newsletter section is in view',
      section !== null && section.y >= 0 && section.y < 600,
      JSON.stringify(section),
    );
    await shot(page, 'desktop-4-politik');
    await page.locator('.retur').click();
    await page.waitForFunction(
      () => !document.getElementById('nyhed').classList.contains('vent'),
      null,
      { timeout: 5000 },
    );
    check(
      'policy: back on the front page the card returns with what was typed',
      (await page.locator('#nyhed-fornavn').inputValue()) === '  Anne-Sofie ' &&
        (await page.locator('#nyhed-mail').inputValue()) === 'bmo-test-a@example.dk' &&
        (await page.locator('#nyhed-ja').isChecked()),
    );
    await page.waitForTimeout(2000);

    await page.locator('.nyhed-send').click();
    await page.waitForFunction(
      () => document.getElementById('nyhed-h').textContent === 'Du står på listen',
      null,
      { timeout: 40000 },
    );
    const answer = await page.locator('.nyhed-svar').innerText();
    check(
      'signup: the answer names the address and says it is not connected yet',
      answer.includes('bmo-test-a@example.dk') && answer.includes('ikke koblet til endnu'),
      answer,
    );
    check(
      'signup: the server has the trimmed name and the address and wrote one mail',
      server.rows().length === 1 &&
        server.rows()[0][0] === 'bmo-test-a@example.dk' &&
        server.rows()[0][2] === 'Anne-Sofie' &&
        server.mails().length === 1,
      JSON.stringify(server.rows()),
    );
    check(
      'signup: the browser remembers only that you signed up',
      (await page.evaluate(() => localStorage.getItem('bmo-nyhed'))) === '1' &&
        !(
          await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
        ).includes('example.dk'),
    );
    await page.waitForTimeout(600);
    await shot(page, 'desktop-5-tak');
    await page.locator('#nyhed .shut').click();
    await page.waitForTimeout(500);
    check('signup: the cross closes the card', !(await card(page).isVisible()));
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(8500);
    check('signup: it does not come back on its own', !(await card(page).isVisible()));
    check('desktop: no console errors', problems.length === 0, problems.join(' | '));
    await context.close();

    const second = await newPage(browser, { colorScheme: 'dark' });
    await second.page.goto(`${server.base}/`, { waitUntil: 'load' });
    await second.page.evaluate(() => localStorage.setItem('bmo-mode', 'dark'));
    await second.page.reload({ waitUntil: 'load' });
    await card(second.page).waitFor({ state: 'visible', timeout: 12000 });
    await second.page.waitForTimeout(1300);
    await shot(second.page, 'desktop-6-teaser-moerk');
    await second.page.keyboard.press('Tab');
    await second.page.locator('#nyhed .shut').click();
    await second.page.waitForTimeout(500);
    check('dismiss: the cross closes the teaser', !(await card(second.page).isVisible()));
    await second.page.reload({ waitUntil: 'load' });
    await second.page.waitForTimeout(8500);
    check(
      'dismiss: it stays away for the rest of the session',
      !(await card(second.page).isVisible()),
    );
    await second.page.locator('.brev').click();
    await second.page.waitForTimeout(900);
    check(
      'menu: the envelope opens the whole form',
      (await second.page.locator('#nyhed-mail').isVisible()) &&
        (await second.page.locator('.brev').getAttribute('aria-expanded')) === 'true',
    );
    await shot(second.page, 'desktop-7-form-moerk');
    await second.page.locator('#nyhed-mail').press('Escape');
    await second.page.waitForTimeout(500);
    check(
      'menu: Escape after a click closes it with no ring and focus not parked on the envelope',
      !(await card(second.page).isVisible()) &&
        (await second.page.evaluate(
          () =>
            !document.activeElement.classList.contains('brev') &&
            !document.querySelector(':focus-visible'),
        )),
    );
    await second.page.locator('.brev').focus();
    await second.page.keyboard.press('Enter');
    await card(second.page).waitFor({ state: 'visible', timeout: 4000 });
    await second.page.waitForTimeout(900);
    await second.page.keyboard.press('Escape');
    await second.page.waitForTimeout(500);
    check(
      'menu: opened by keyboard, Escape gives focus back to the envelope',
      !(await card(second.page).isVisible()) &&
        (await second.page.evaluate(() => document.activeElement.classList.contains('brev'))),
    );
    check('dark: no console errors', second.problems.length === 0, second.problems.join(' | '));
    await second.context.close();

    const code = server.rows()[0][1];
    const third = await newPage(browser);
    await third.page.goto(`${server.base}/#afmeld=${code}`, { waitUntil: 'load' });
    await card(third.page).waitFor({ state: 'visible', timeout: 4000 });
    check(
      'unsubscribe: the link opens the card at once and clears the address bar',
      (await third.page.locator('#nyhed-h').innerText()) === 'Afmeld nyhedsbrevet' &&
        (await third.page.evaluate(() => location.hash)) === '',
    );
    check('unsubscribe: nothing is removed before the click', server.rows().length === 1);
    await third.page.waitForTimeout(1000);
    await shot(third.page, 'desktop-8-afmeld');
    await third.page.locator('.nyhed-afmeld').click();
    await third.page.waitForFunction(
      () => document.getElementById('nyhed-h').textContent === 'Du er afmeldt',
      null,
      { timeout: 5000 },
    );
    check('unsubscribe: the address is gone from the server', server.rows().length === 0);
    await third.page.waitForTimeout(600);
    await shot(third.page, 'desktop-9-afmeldt');
    check(
      'unsubscribe: no console errors',
      third.problems.length === 0,
      third.problems.join(' | '),
    );
    await third.context.close();
  } finally {
    await browser.close();
  }
}

async function phone(server) {
  const browser = await webkit.launch();
  try {
    const { context, page, problems } = await newPage(browser, {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await page.goto(`${server.base}/`, { waitUntil: 'load' });
    await card(page).waitFor({ state: 'visible', timeout: 12000 });
    await page.waitForTimeout(1300);
    check(
      'phone: the teaser sits inside the screen',
      inside(await card(page).boundingBox(), 390, 844),
      JSON.stringify(await card(page).boundingBox()),
    );
    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    check('phone: no sideways scroll', (await overflow()) <= 0, await overflow());
    await shot(page, 'mobil-1-teaser');
    await page.locator('.nyhed-send').tap();
    await page.waitForTimeout(800);
    check(
      'phone: the form sits inside the screen',
      inside(await page.locator('#nyhed .card').boundingBox(), 390, 844),
      JSON.stringify(await page.locator('#nyhed .card').boundingBox()),
    );
    check(
      'phone: both fields are 16 px or more',
      (await page.evaluate(() =>
        Math.min(
          ...['nyhed-fornavn', 'nyhed-mail'].map(id =>
            parseFloat(getComputedStyle(document.getElementById(id)).fontSize),
          ),
        ),
      )) >= 16,
    );
    const tick = await page.locator('.nyhed-ja').boundingBox();
    const send = await page.locator('.nyhed-send').boundingBox();
    check(
      'phone: the tick row and the button are touch targets',
      tick.height >= 44 && send.height >= 44,
      JSON.stringify({ tick: tick.height, send: send.height }),
    );
    await shot(page, 'mobil-2-form');
    await page.locator('#nyhed .shut').tap();
    await page.waitForTimeout(500);
    check('phone: the cross closes it', !(await card(page).isVisible()));
    check('phone: no console errors', problems.length === 0, problems.join(' | '));
    await context.close();
  } finally {
    await browser.close();
  }
}

async function main() {
  fs.mkdirSync(shots, { recursive: true });
  const server = await startServer();
  try {
    await desktop(server);
    await phone(server);
  } finally {
    server.stop();
  }
  console.log(`nyhed_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
}

main().catch(error => {
  console.log(`FAIL run: ${error.stack}`);
  process.exit(1);
});

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit, devices } from '../support/browsers.mjs';
import { ROOT } from '../support/paths.mjs';

const build = path.resolve(process.env.STUDIO_BUILD || path.join(ROOT, 'studio', 'dist'));
const SCENES = 13;
let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) passed += 1;
  else {
    failed += 1;
    console.log(`fail: ${name}${detail ? ` (${String(detail).slice(0, 300)})` : ''}`);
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
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-showcase-'));
  const child = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(build, 'public'),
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
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const up = await new Promise(resolve => {
      const socket = net.connect(port, '127.0.0.1', () => {
        socket.destroy();
        resolve(true);
      });
      socket.on('error', () => resolve(false));
    });
    if (up) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return {
    base: `http://localhost:${port}/`,
    token() {
      return execFileSync('php', [path.join(ROOT, 'tests/support/studio-session.php'), 'Test A'], {
        env: {
          ...process.env,
          STUDIO_TEST: '1',
          STUDIO_DATA: data,
          STUDIO_APP: path.join(build, 'app'),
        },
        encoding: 'utf8',
      }).trim();
    },
    stop() {
      process.kill(-child.pid, 'SIGTERM');
      fs.rmSync(data, { recursive: true, force: true });
    },
  };
}

async function openPage(browser, base, options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const issues = [];
  const requests = [];
  page.on('console', message => message.type() === 'error' && issues.push(message.text()));
  page.on('pageerror', error => issues.push(error.message));
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  await page.addInitScript(() => {
    window.violations = [];
    document.addEventListener('securitypolicyviolation', event =>
      window.violations.push(`${event.violatedDirective} ${event.blockedURI}`),
    );
  });
  await page.goto(base);
  await page.waitForSelector('body[data-klar]');
  await page.evaluate(() => document.fonts.ready);
  return { context, page, issues, requests };
}

const ringAnywhere = page =>
  page.evaluate(() => {
    const element = document.querySelector(':focus-visible');
    return element && getComputedStyle(element).outlineStyle !== 'none'
      ? element.outerHTML.slice(0, 80)
      : null;
  });
const activeIndex = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.fremvis-scene')].findIndex(scene =>
      scene.classList.contains('aktiv'),
    ),
  );
const isOpen = page => page.evaluate(() => document.getElementById('fremvis').open);
const waitClosed = page =>
  page.waitForFunction(() => !document.getElementById('fremvis').open, null, { timeout: 3000 });

async function openByClick(page) {
  await page.click('#fremvis-knap');
  await page.waitForSelector('#fremvis[open] .fremvis-scene.aktiv', { timeout: 6000 });
  await page.waitForTimeout(450);
}

async function checkPair(browser, base, label, options) {
  const { context, page } = await openPage(browser, base, options);
  try {
    const width = options.viewport.width;
    const [shield, eye, login] = await Promise.all(
      ['#vaern-knap', '#fremvis-knap', '#ind-knap'].map(selector =>
        page.locator(selector).boundingBox(),
      ),
    );
    if (width < 900) {
      check(`${label}: both buttons show`, shield && eye);
      check(
        `${label}: same width`,
        shield && eye && Math.abs(shield.width - eye.width) < 1,
        JSON.stringify({ shield, eye }),
      );
      check(`${label}: same height`, shield && eye && Math.abs(shield.height - eye.height) < 1);
      check(
        `${label}: a pair`,
        shield && eye && eye.y - (shield.y + shield.height) < 16 && Math.abs(shield.x - eye.x) < 1,
      );
      check(`${label}: touch target`, eye && eye.height >= 44);
    } else {
      check(`${label}: the shield button is hidden`, shield === null);
      check(
        `${label}: the new button sits under the login`,
        eye && login && eye.y > login.y + login.height,
        JSON.stringify({ eye, login }),
      );
      check(
        `${label}: centred under it`,
        eye && login && Math.abs(eye.x + eye.width / 2 - (login.x + login.width / 2)) < 2,
      );
    }
    const label2 = await page.locator('#fremvis-knap').textContent();
    check(`${label}: button text`, label2.trim() === 'Se, hvad Studio kan', label2);
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    check(`${label}: no sideways scroll on the login`, sideways <= 0, sideways);
    if (width === 320) {
      await openByClick(page);
      const wide = await page.evaluate(() => {
        const dialog = document.getElementById('fremvis');
        return Math.max(
          document.documentElement.scrollWidth - innerWidth,
          dialog.getBoundingClientRect().right - innerWidth,
        );
      });
      check(`${label}: no sideways scroll with the showcase open`, wide <= 0, wide);
      const dots = await page.locator('.fremvis-prikker').boundingBox();
      check(
        `${label}: the dots fit`,
        dots && dots.x >= 0 && dots.x + dots.width <= 320,
        JSON.stringify(dots),
      );
    }
  } finally {
    await context.close();
  }
}

const loneWords = page =>
  page.evaluate(() => {
    const blocks = new Map();
    const walk = document.createTreeWalker(document.getElementById('login'), NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      let block = node.parentElement;
      if (!node.textContent.trim() || !block.checkVisibility()) continue;
      while (getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
      if (!blocks.has(block)) blocks.set(block, []);
      for (const word of node.textContent.matchAll(/[^ \n\t]+/g)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        for (const box of range.getClientRects())
          blocks.get(block).push({ y: box.top + box.height / 2, text: word[0] });
      }
    }
    const lone = [];
    for (const words of blocks.values()) {
      const lines = [];
      for (const { y, text } of words) {
        if (lines.length && Math.abs(lines.at(-1).y - y) < 8) lines.at(-1).text += ` ${text}`;
        else lines.push({ y, text });
      }
      if (lines.length > 1 && lines.at(-1).text.split(/[ \u00a0]/).length < 2)
        lone.push(lines.map(line => line.text).join(' / '));
    }
    return lone;
  });

async function checkWords(browser, base, label) {
  for (const width of [320, 360, 390, 402, 430, 768, 1024, 1440]) {
    const { context, page } = await openPage(browser, base, { viewport: { width, height: 800 } });
    try {
      const login = await loneWords(page);
      check(`${label} ${width}: no word alone on the login's last lines`, !login.length, login);
      if (width >= 900) continue;
      await page.locator('#vaern-knap').click();
      await page.waitForTimeout(900);
      const list = await loneWords(page);
      check(`${label} ${width}: none in the protection list`, !list.length, list);
    } finally {
      await context.close();
    }
  }
}

async function checkProtection(browser, base, label, options) {
  const { context, page } = await openPage(browser, base, options);
  const list = page.locator('#vaern');
  const openedBy = async way => {
    if (way === 'key') {
      await page.locator('#vaern-knap').focus();
      await page.keyboard.press('Enter');
    } else await page.locator('#vaern-knap').click();
    await page.waitForSelector('#vaern:modal', { timeout: 3000 });
    await page.waitForTimeout(300);
  };
  const closed = () =>
    page.waitForFunction(() => !document.getElementById('vaern').open, null, { timeout: 3000 });
  try {
    await openedBy('click');
    check(`${label}: no ring in the protection list after a click`, !(await ringAnywhere(page)));
    await list.locator('.shut').click();
    await closed();
    check(`${label}: none after its close button`, !(await ringAnywhere(page)));
    await openedBy('click');
    await page.keyboard.press('Escape');
    await closed();
    check(`${label}: none after Escape`, !(await ringAnywhere(page)));
    await openedBy('key');
    check(
      `${label}: Enter puts focus inside the list, with a ring`,
      (await ringAnywhere(page)) &&
        (await list.evaluate(
          node => node !== document.activeElement && node.contains(document.activeElement),
        )),
    );
    await page.keyboard.press('Escape');
    await closed();
    check(
      `${label}: and Escape gives it back to the button`,
      await page.evaluate(() => document.activeElement?.id === 'vaern-knap'),
    );
  } finally {
    await context.close();
  }
}

async function checkFlow(browser, base, label, options, { phone }) {
  const { context, page, issues, requests } = await openPage(browser, base, options);
  try {
    check(
      `${label}: nothing of the showcase loads before the click`,
      !requests.some(file =>
        /showcase\.(js|css)$|showcase-(review|screens|more|frames|data)/.test(file),
      ),
      requests.filter(file => file.includes('showcase')).join(','),
    );
    const before = requests.length;
    await openByClick(page);
    check(`${label}: opens`, await isOpen(page));
    check(
      `${label}: click puts focus on the dialog`,
      await page.evaluate(() => document.activeElement?.id === 'fremvis'),
    );
    check(
      `${label}: no ring after a click`,
      (await ringAnywhere(page)) === null,
      await ringAnywhere(page),
    );
    check(`${label}: ${SCENES} scenes`, (await page.locator('.fremvis-scene').count()) === SCENES);
    check(`${label}: first scene active`, (await activeIndex(page)) === 0);
    check(
      `${label}: says the data is made up`,
      (await page.locator('#fremvis .fremvis-top .sub').textContent()) ===
        'Portalen er bygget og i luften. Navne og tal her er opdigtede.',
    );
    const demo = await page.evaluate(() => {
      const line = document.querySelector('#fremvis .fremvis-demo');
      const box = line.getBoundingClientRect();
      const dots = [...document.querySelectorAll('#fremvis .fremvis-prikker i')];
      const sentences = document.querySelectorAll(
        '#fremvis :is(.fremvis-top .sub, .fremvis-demo) > span',
      );
      return {
        text: line.textContent,
        link: line.querySelector('a').getAttribute('href'),
        inView: box.bottom <= document.getElementById('fremvis').getBoundingClientRect().bottom,
        underDots: dots.every(dot => dot.getBoundingClientRect().bottom < box.top),
        whole: [...sentences].every(span => span.getBoundingClientRect().height < 30),
      };
    });
    check(
      `${label}: says where to ask for a demo`,
      demo.text ===
        'Vil du have en demo af den rigtige portal? Skriv til kontakt@ostmedbolle.dk.' &&
        demo.link === 'mailto:kontakt@ostmedbolle.dk',
      JSON.stringify(demo),
    );
    check(
      `${label}: demo line under the dots, each sentence on one line`,
      demo.inView && demo.underDots && demo.whole,
      JSON.stringify(demo),
    );
    const scriptCover = await page.evaluate(() => {
      const map = JSON.parse(
        document.querySelector('script[type="importmap"]').textContent,
      ).integrity;
      const scripts = performance
        .getEntriesByType('resource')
        .map(entry => new URL(entry.name).pathname)
        .filter(file => file.endsWith('.js'));
      const style = document.getElementById('fremvis-stil');
      return {
        missing: scripts.filter(
          file =>
            !map[file] &&
            file !== '/assets/js/core/theme-early.js' &&
            file !== '/assets/js/core/site-transition.js',
        ),
        styleIntegrity: Boolean(style.integrity),
      };
    });
    check(
      `${label}: every script is in the integrity list`,
      scriptCover.missing.length === 0,
      scriptCover.missing.join(','),
    );
    check(`${label}: the stylesheet carries integrity`, scriptCover.styleIntegrity);

    for (let index = 1; index < SCENES; index += 1) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(phone ? 450 : 80);
      if ((await activeIndex(page)) !== index) {
        check(`${label}: arrow key reaches scene ${index}`, false, await activeIndex(page));
        break;
      }
    }
    check(`${label}: arrow keys reach the last scene`, (await activeIndex(page)) === SCENES - 1);
    check(
      `${label}: next is off on the last`,
      await page.locator('.fremvis-pil.naeste').isDisabled(),
    );
    await page.keyboard.press('Home');
    await page.waitForTimeout(phone ? 500 : 80);
    check(`${label}: Home goes back`, (await activeIndex(page)) === 0);

    let dotsOk = true;
    for (let index = SCENES - 1; index >= 0; index -= 1) {
      await page.locator('.fremvis-prikker button').nth(index).click();
      await page.waitForTimeout(phone ? 500 : 60);
      if ((await activeIndex(page)) !== index) dotsOk = false;
    }
    check(`${label}: every scene by dot`, dotsOk);

    const messages = await page.evaluate(() =>
      [...document.querySelectorAll('#fremvis .fv-toast')].map(toast => {
        const screen = toast.offsetParent;
        const bar = screen.querySelector('.faner');
        const barTop = bar?.offsetHeight ? bar.offsetTop : screen.clientHeight;
        return {
          share: toast.offsetHeight / screen.clientHeight,
          gap: barTop - toast.offsetTop - toast.offsetHeight,
        };
      }),
    );
    check(
      `${label}: the messages are slim and clear of the tab bar`,
      messages.length === 2 && messages.every(({ share, gap }) => share < 0.15 && gap >= 0),
      JSON.stringify(messages),
    );

    if (!phone) {
      let listOk = true;
      for (let index = 0; index < SCENES; index += 1) {
        await page.locator('.fremvis-liste button').nth(index).click();
        if ((await activeIndex(page)) !== index) listOk = false;
        const current = await page
          .locator('.fremvis-liste button')
          .nth(index)
          .getAttribute('aria-current');
        if (current !== 'step') listOk = false;
      }
      check(`${label}: every scene by the list`, listOk);
      await page.locator('.fremvis-liste button').first().click();
      let swipeOk = true;
      for (let index = 1; index < SCENES; index += 1) {
        const box = await page.locator('.fremvis-scene.aktiv .fremvis-scene-skaerm').boundingBox();
        await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2, { steps: 4 });
        await page.mouse.up();
        if ((await activeIndex(page)) !== index) swipeOk = false;
      }
      check(`${label}: every scene by swipe`, swipeOk, await activeIndex(page));
      await page.locator('.fremvis-liste button').first().click();
      await page.mouse.move(400, 400);
      await page.mouse.wheel(120, 0);
      await page.waitForTimeout(100);
      check(`${label}: a sideways scroll moves on`, (await activeIndex(page)) === 1);
      const listVisible = await page.locator('.fremvis-liste').isVisible();
      check(`${label}: scene names as a list`, listVisible);
      const texts = await page.evaluate(() =>
        [...document.querySelectorAll('.fremvis-tekst')].map(
          node => node.getBoundingClientRect().height,
        ),
      );
      check(
        `${label}: scene text boxes do not change size`,
        new Set(texts.map(Math.round)).size === 1,
        texts.join(','),
      );
    } else {
      check(`${label}: no list on phones`, !(await page.locator('.fremvis-liste').isVisible()));
      let swipeOk = true;
      for (let index = 1; index < SCENES; index += 1) {
        await page.evaluate(target => {
          const track = document.querySelector('.fremvis-spor');
          track.scrollTo({ left: target * track.clientWidth, behavior: 'instant' });
        }, index);
        await page.waitForTimeout(260);
        if ((await activeIndex(page)) !== index) swipeOk = false;
        const dot = await page
          .locator('.fremvis-prikker button')
          .nth(index)
          .getAttribute('aria-current');
        if (dot !== 'step') swipeOk = false;
      }
      check(`${label}: every scene by swipe`, swipeOk, await activeIndex(page));
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll('.fremvis-tekst')].map(node =>
          Math.round(node.getBoundingClientRect().height),
        ),
      );
      check(
        `${label}: scene text boxes are equally tall`,
        new Set(rows).size === 1,
        rows.join(','),
      );
    }

    const frames = await page.evaluate(() =>
      [...document.querySelectorAll('.fv-ramme')].every(
        node => node.inert && node.getAttribute('aria-hidden') === 'true',
      ),
    );
    check(`${label}: screens are pictures, not controls`, frames);
    const overflow = await page.evaluate(() => {
      const dialog = document.getElementById('fremvis').getBoundingClientRect();
      return [...document.querySelectorAll('.fremvis-scene.aktiv .fv-ramme')]
        .map(node => node.getBoundingClientRect())
        .filter(box => box.left < dialog.left - 1 || box.right > dialog.right + 1).length;
    });
    check(`${label}: the screen fits the dialog`, overflow === 0);

    await page.keyboard.press('Escape');
    await waitClosed(page);
    check(`${label}: Esc closes`, !(await isOpen(page)));
    check(
      `${label}: Esc after a click shows no ring`,
      (await ringAnywhere(page)) === null,
      await ringAnywhere(page),
    );
    const scenesLeft = await page.locator('.fremvis-scene').count();
    check(`${label}: closing clears the screens`, scenesLeft === 0);

    await openByClick(page);
    await page.locator('.fremvis-luk').click();
    await waitClosed(page);
    check(`${label}: the close button closes`, !(await isOpen(page)));
    if (!phone) {
      await openByClick(page);
      await page.mouse.click(8, 8);
      await waitClosed(page);
      check(`${label}: a click outside closes`, !(await isOpen(page)));
    }

    await page.locator('#fremvis-knap').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('#fremvis[open] .fremvis-scene.aktiv', { timeout: 6000 });
    await page.waitForTimeout(300);
    const ring = await ringAnywhere(page);
    check(
      `${label}: keyboard open shows the ring inside`,
      ring !== null &&
        (await page.evaluate(() =>
          document.getElementById('fremvis').contains(document.activeElement),
        )),
      ring,
    );
    await page.keyboard.press('Escape');
    await waitClosed(page);
    check(
      `${label}: keyboard close gives focus back`,
      await page.evaluate(() => document.activeElement?.id === 'fremvis-knap'),
    );
    check(`${label}: with its ring`, (await ringAnywhere(page)) !== null);

    if (phone) {
      await openByClick(page);
      await page
        .locator('.fremvis-prikker button')
        .nth(SCENES - 1)
        .click();
      await page.waitForTimeout(700);
      await page.locator('.fremvis-slut button').click();
      await waitClosed(page);
      await page.waitForSelector('#vaern:modal', { timeout: 3000 }).catch(() => {});
      check(
        `${label}: the last button opens the protection list`,
        await page.evaluate(() => document.getElementById('vaern').matches(':modal')),
      );
      check(`${label}: and no ring on its close button`, !(await ringAnywhere(page)));
    }

    const api = requests.slice(before).filter(file => file.endsWith('/api.php'));
    check(`${label}: no request to api.php`, api.length === 0, api.join(','));
    const violations = await page.evaluate(() => window.violations);
    check(`${label}: no console or page errors`, issues.length === 0, issues.join(' | '));
    check(`${label}: no policy violations`, violations.length === 0, violations.join(' | '));
  } finally {
    await context.close();
  }
}

async function checkCalm(browser, base, label, options) {
  const { context, page, issues } = await openPage(browser, base, {
    ...options,
    reducedMotion: 'reduce',
  });
  try {
    await openByClick(page);
    const all = await page.evaluate(() =>
      [...document.querySelectorAll('.fremvis-scene')].every(scene =>
        scene.classList.contains('spil'),
      ),
    );
    check(`${label}: every scene stands finished`, all);
    await page.locator('.fremvis-prikker button').nth(10).click();
    await page.waitForTimeout(200);
    const running = await page.evaluate(() => {
      const dialog = document.getElementById('fremvis');
      return document
        .getAnimations()
        .filter(
          animation =>
            dialog.contains(animation.effect?.target) && animation.playState === 'running',
        )
        .map(
          animation =>
            `${animation.animationName || animation.transitionProperty} on ${animation.effect.target.className}`,
        )
        .join(', ');
    });
    check(`${label}: no running animation`, running === '', running);
    const counter = await page.locator('.fv-fortryd .ned').textContent();
    await page.waitForTimeout(1200);
    check(
      `${label}: the undo counter stands still`,
      (await page.locator('.fv-fortryd .ned').textContent()) === counter,
    );
    const hidden = await page.evaluate(
      () =>
        [...document.querySelectorAll('.fremvis-scene.aktiv .fv-ramme *')].filter(
          node =>
            getComputedStyle(node).opacity === '0' && !node.closest('.fv-konfetti, .fv-faceid'),
        ).length,
    );
    check(`${label}: nothing waits hidden`, hidden === 0, hidden);
    check(`${label}: no errors`, issues.length === 0, issues.join(' | '));
  } finally {
    await context.close();
  }
}

async function trouble(browser, base, label, options, blocked, opens) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const thrown = [];
  page.on('pageerror', error => thrown.push(error.message));
  await context.route(
    url => blocked.includes(new URL(url).pathname),
    route => route.abort(),
  );
  await page.goto(base);
  await page.waitForSelector('body[data-klar]');
  await page.click('#fremvis-knap');
  await page.waitForFunction(
    () =>
      document.getElementById('fremvis').open ||
      document.getElementById('ind-besked').textContent !== '',
    null,
    { timeout: 6000 },
  );
  await page.waitForTimeout(300);
  const state = await page.evaluate(() => ({
    open: document.getElementById('fremvis').open,
    busy: document.getElementById('fremvis-knap').hasAttribute('aria-busy'),
    note: document.getElementById('ind-besked').textContent,
    scenes: document.querySelectorAll('#fremvis .fremvis-scene').length,
  }));
  if (opens) {
    check(`${label}: opens without them`, state.open && state.scenes === SCENES, state);
    check(`${label}: no message`, state.note === '', state.note);
  } else {
    check(`${label}: stays shut`, !state.open, state);
    check(
      `${label}: says so in one line`,
      state.note === 'Fremvisningen kunne ikke hentes. Genindlæs siden og prøv igen.',
      state.note,
    );
  }
  check(`${label}: the button is free again`, !state.busy);
  check(`${label}: no uncaught error`, thrown.length === 0, thrown.join(' | '));
  if (!opens) {
    await context.unrouteAll();
    await page.click('#fremvis-knap');
    const again = await page
      .waitForSelector('#fremvis[open] .fremvis-scene.aktiv', { timeout: 6000 })
      .then(() => true)
      .catch(() => false);
    if (blocked[0].endsWith('.css'))
      check(
        `${label}: the next tap loads it`,
        again &&
          (await page.evaluate(
            () => getComputedStyle(document.getElementById('fremvis')).display === 'grid',
          )),
      );
  }
  await context.close();
}

async function checkEdges(phone, base, iphone, token) {
  for (const [what, blocked, opens] of [
    ['showcase.js', ['/assets/js/showcase/showcase.js'], false],
    ['showcase.css', ['/assets/css/showcase.css'], false],
    ['card pictures', ['/assets/art/bmo-logo.webp', '/assets/art/bun-1.svg'], true],
  ])
    await trouble(
      phone,
      base,
      `webkit failed ${what}`,
      { ...iphone, viewport: { width: 390, height: 844 } },
      blocked,
      opens,
    );

  {
    const { context, page, issues } = await openPage(phone, base, {
      ...iphone,
      viewport: { width: 390, height: 844 },
    });
    await page.dblclick('#fremvis-knap');
    await page.waitForSelector('#fremvis[open] .fremvis-scene.aktiv', { timeout: 6000 });
    await page.waitForTimeout(600);
    check(
      'webkit double click: opens once',
      (await page.locator('#fremvis .fremvis-scene').count()) === SCENES &&
        (await page.locator('dialog:modal').count()) === 1,
    );
    const said = await page.evaluate(async () => {
      const status = document.querySelector('.fremvis-status');
      const texts = [];
      const watch = new MutationObserver(() => texts.push(status.textContent));
      watch.observe(status, { childList: true, characterData: true, subtree: true });
      document.querySelectorAll('.fremvis-prikker button')[12].click();
      await new Promise(resolve => setTimeout(resolve, 1600));
      watch.disconnect();
      return texts;
    });
    check(
      'webkit phone: a jump to the last scene is said once',
      said.length === 1 && said[0] === 'Hjemmeskærm og nat, 13 af 13',
      JSON.stringify(said),
    );
    check('webkit double click: no errors', issues.length === 0, issues.join(' | '));
    await context.close();
  }

  for (const early of [false, true]) {
    const name = `webkit sign-in with the showcase ${early ? 'still loading' : 'open'}`;
    const context = await phone.newContext({ ...iphone, viewport: { width: 390, height: 844 } });
    await context.addCookies([{ name: 'studio', value: token, url: base }]);
    let release;
    const held = new Promise(resolve => {
      release = resolve;
    });
    let deliver;
    const slow = new Promise(resolve => {
      deliver = resolve;
    });
    if (early) {
      await context.route('**/assets/js/showcase/showcase-screens.js', async route => {
        await slow;
        await route.continue();
      });
    }
    await context.route(
      url => new URL(url).pathname === '/api.php' && new URL(url).searchParams.get('h') === 'mig',
      async route => {
        await held;
        await route.continue();
      },
    );
    const page = await context.newPage();
    const thrown = [];
    page.on('pageerror', error => thrown.push(error.message));
    await page.goto(base);
    await page.waitForSelector('#fremvis-knap', { state: 'visible', timeout: 8000 });
    await page.click('#fremvis-knap');
    if (!early)
      await page.waitForSelector('#fremvis[open] .fremvis-scene.aktiv', { timeout: 6000 });
    release();
    await page.waitForSelector('body[data-vis="app"]', { timeout: 8000 });
    deliver();
    await page.waitForTimeout(early ? 1500 : 600);
    const after = await page.evaluate(() => ({
      showcase: document.getElementById('fremvis').open,
      modal: document.querySelectorAll('dialog:modal').length,
      inert: !!document.querySelector('#app [inert], #app[inert]'),
    }));
    check(`${name}: no dialog left`, !after.showcase && after.modal === 0, JSON.stringify(after));
    await page.click('.faner a[href="#steder"]');
    const moved = await page
      .waitForSelector('[data-skaerm="steder"]', { timeout: 6000 })
      .then(() => true)
      .catch(() => false);
    check(`${name}: the app is usable`, moved && !after.inert);
    check(`${name}: no uncaught error`, thrown.length === 0, thrown);
    await context.close();
  }

  for (const [width, height] of [
    [932, 430],
    [844, 390],
  ]) {
    const { context, page, issues } = await openPage(phone, base, {
      ...iphone,
      viewport: { width, height },
    });
    await openByClick(page);
    const out = await page.evaluate(() => {
      const parts = [
        ...document.querySelectorAll(
          '#fremvis .fremvis-pil, #fremvis .fremvis-luk, #fremvis-titel, #fremvis .fremvis-prikker button',
        ),
      ];
      return parts
        .filter(part => {
          const box = part.getBoundingClientRect();
          return (
            !part.checkVisibility() ||
            box.width < 1 ||
            box.left < 0 ||
            box.top < 0 ||
            box.right > innerWidth ||
            box.bottom > innerHeight
          );
        })
        .map(part => part.className || part.id);
    });
    check(
      `webkit landscape ${width}x${height}: arrows, title, dots and close inside the window`,
      out.length === 0,
      out.join(','),
    );
    const stage = await page.evaluate(() => {
      const box = document.querySelector('.fremvis-scene.aktiv .fv-ramme').getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight;
    });
    check(`webkit landscape ${width}x${height}: the screen fits in height`, stage);
    check(
      `webkit landscape ${width}x${height}: no errors`,
      issues.length === 0,
      issues.join(' | '),
    );
    await context.close();
  }
}

async function run() {
  if (!fs.existsSync(path.join(build, 'public', 'index.html'))) {
    console.log(`fail: build missing at ${build}`);
    console.log('ok 0, fail 1');
    process.exit(1);
  }
  const server = await startServer();
  try {
    const desk = await chromium.launch();
    for (const [width, height] of [
      [1280, 800],
      [1920, 1080],
    ]) {
      await checkPair(desk, server.base, `chromium ${width}`, { viewport: { width, height } });
    }
    for (const scheme of ['light', 'dark']) {
      await checkFlow(
        desk,
        server.base,
        `chromium 1440 ${scheme}`,
        { viewport: { width: 1440, height: 900 }, colorScheme: scheme },
        { phone: false },
      );
    }
    await checkCalm(desk, server.base, 'chromium calm', { viewport: { width: 1440, height: 900 } });
    await checkWords(desk, server.base, 'chromium');
    await checkProtection(desk, server.base, 'chromium 800', {
      viewport: { width: 800, height: 800 },
    });
    await desk.close();

    const phone = await webkit.launch();
    const iphone = devices['iPhone 14'];
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [768, 1024],
    ]) {
      await checkPair(phone, server.base, `webkit ${width}`, {
        ...iphone,
        viewport: { width, height },
      });
    }
    for (const scheme of ['light', 'dark']) {
      await checkFlow(
        phone,
        server.base,
        `webkit iphone ${scheme}`,
        { ...iphone, viewport: { width: 390, height: 844 }, colorScheme: scheme },
        { phone: true },
      );
    }
    await checkCalm(phone, server.base, 'webkit calm', {
      ...iphone,
      viewport: { width: 390, height: 844 },
    });
    await checkEdges(phone, server.base, iphone, server.token());
    await checkWords(phone, server.base, 'webkit');
    await checkProtection(phone, server.base, 'webkit iphone', iphone);
    await phone.close();
  } finally {
    server.stop();
  }
  console.log(`ok ${passed}, fail ${failed}`);
  process.exit(failed ? 1 : 0);
}

run().catch(error => {
  console.log(`fail: ${error.stack}`);
  console.log(`ok ${passed}, fail ${failed + 1}`);
  process.exit(1);
});

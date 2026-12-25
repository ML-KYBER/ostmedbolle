import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8796').replace(/\/+$/, '');
const SHOTS = path.join(ROOT, 'previews/natbyg');
const TODAY = new Date('2026-12-11T10:30:00+01:00');
const TOMORROW = new Date('2026-12-12T10:30:00+01:00');
let ok = 0,
  fail = 0;
const check = (name, pass, detail = '') => {
  if (pass) ok++;
  else {
    fail++;
    console.log('FAIL', name, detail);
  }
};
const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const newPage = async (browser, options, time, { stubShare = false } = {}) => {
  const context = await browser.newContext(options);
  await context.addInitScript(
    ({ stub, tid }) => {
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      if (!localStorage.getItem('bmo-samtykke'))
        localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid }));
      document.addEventListener('securitypolicyviolation', e =>
        console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`),
      );
      if (stub) {
        window.__shared = [];
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async data => {
            window.__shared.push(data);
          },
        });
      } else if ('share' in navigator) {
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      }
    },
    { stub: stubShare, tid: time.getTime() },
  );
  const page = await context.newPage();
  page.problems = [];
  page.on('console', m => {
    if (m.type() === 'error' && !page.shooting) page.problems.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => page.problems.push(e.message.slice(0, 200)));
  page.on('response', r => {
    if (r.status() >= 400 && !r.url().includes('/api/steder.php'))
      page.problems.push(`${r.status()} ${r.url()}`);
  });
  await page.clock.setFixedTime(time);
  return page;
};

const openMap = async (page, hash = '') => {
  await page.goto(`${BASE}/kort/${hash}`);
  await page.waitForSelector('html.klar', { timeout: 30000 });
};

const guessByName = async (page, name, viaKeyboard = false) => {
  const input = page.locator('.gaet-input');
  await input.fill('');
  await input.pressSequentially(name, { delay: 5 });
  const option = page
    .locator('.gaet-valg b')
    .filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) });
  await option.first().waitFor({ timeout: 5000 });
  if (viaKeyboard) {
    const options = await page.locator('.gaet-valg b').allTextContents();
    for (let i = 0; i <= options.indexOf(name); i++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
  } else await option.first().click();
};

(async () => {
  const logic = await import(pathToFileURL(path.join(ROOT, 'site/kort/js/guess/guess-logic.js')));
  const { steder } = await import(pathToFileURL(path.join(ROOT, 'site/kort/steder.js')));
  const day = logic.dayNumber(TODAY);
  const answer = logic.answerFor(day, steder);
  const others = logic
    .candidatesOf(steder)
    .filter(
      place =>
        place.slug !== answer.slug &&
        !steder.some(o => o !== place && o.navn.toLowerCase().includes(place.navn.toLowerCase())),
    )
    .map(place => place.navn);
  const hart = others.includes('Hart') ? 'Hart' : others[0];
  const misses = [hart, ...others.filter(name => name !== hart).slice(0, 5)];
  check('test day is 11', day === 11);

  for (const [label, engine, options, mobile] of [
    [
      'chromium desktop',
      chromium,
      {
        viewport: { width: 1440, height: 900 },
        permissions: ['clipboard-read', 'clipboard-write'],
      },
      false,
    ],
    ['webkit iPhone', webkit, devices['iPhone 13'], true],
  ]) {
    const browser = await engine.launch();
    const moreButton = mobile ? '#merek-mobil' : '#merek';
    const sheet = page => page.locator('#sted');
    const view = page => page.locator('#sted .gaet');
    const shot = async (page, name) => {
      page.shooting = true;
      await page.waitForFunction(() =>
        document.getAnimations().every(a => a.playState !== 'running'),
      );
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(SHOTS, `gaet-${name}.png`) });
      await page.waitForTimeout(400);
      page.shooting = false;
    };

    let page = await newPage(browser, options, TODAY, { stubShare: mobile });
    await openMap(page);
    await page.click(moreButton);
    await page.waitForSelector('#sted.ind .mere-menu');
    const cards = await page.locator('.mere-kort .quiz-ind b').allTextContents();
    check(
      label + ' card after Bolleruten',
      cards.indexOf('Gæt bollen') === cards.indexOf('Bolleruten') + 1,
      cards.join('|'),
    );
    await page.locator('.gaet-ind').click();
    await page.waitForSelector('#sted .gaet');
    check(label + ' title', (await view(page).locator('h2').textContent()) === 'Gæt bollen');
    check(label + ' address', (await page.evaluate(() => location.hash)) === '#gaet-bollen');
    check(
      label + ' back to Udforsk button',
      (await view(page).locator('.tilbage').textContent()).includes('Udforsk'),
    );
    check(
      label + ' no answer on the page',
      !(await view(page).textContent()).includes(answer.navn),
    );
    check(label + ' no rows yet', (await page.locator('.gaet-raekke').count()) === 0);

    await page.locator('.gaet-input').pressSequentially('Hart', { delay: 5 });
    await page.waitForSelector('.gaet-valg');
    check(label + ' suggestions shown', (await page.locator('.gaet-valg').count()) >= 1);
    check(
      label + ' suggestions keyboard roles',
      (await page.locator('.gaet-input').getAttribute('aria-expanded')) === 'true',
    );
    check(
      label + ' text field shows an orange border and no outline',
      await page.evaluate(() => {
        const field = document.querySelector('.gaet-input');
        const style = getComputedStyle(field);
        return (
          field.matches(':focus-visible') &&
          (style.outlineStyle === 'none' || parseFloat(style.outlineWidth) === 0) &&
          style.borderTopColor === 'rgb(255, 99, 44)'
        );
      }),
    );
    await page.keyboard.press('Escape');
    check(
      label + ' escape closes only the list',
      (await page.locator('.gaet-valg').count()) === 0 && (await view(page).count()) === 1,
    );
    await page.locator('.gaet-input').fill('');
    if (!mobile) {
      await page.locator('.gaet-input').pressSequentially('Hart', { delay: 5 });
      await page.waitForSelector('.gaet-valg');
      await page.keyboard.press('Tab');
      check(
        label + ' Tab from the field reaches an enabled Gæt button',
        await page.evaluate(
          () =>
            document.activeElement?.classList.contains('gaet-send') &&
            !document.activeElement.disabled,
        ),
      );
      await page.locator('.gaet-input').fill('');
    }
    await guessByName(page, hart, !mobile);
    await page.waitForSelector('.gaet-raekke');
    check(label + ' one row', (await page.locator('.gaet-raekke').count()) === 1);
    check(label + ' five tiles', (await page.locator('.gaet-raekke .gaet-felt').count()) === 5);
    const tileStates = await page
      .locator('.gaet-raekke .gaet-felt')
      .evaluateAll(tiles => tiles.map(t => t.className));
    check(
      label + ' tiles carry a state',
      tileStates.every(c => /gaet-(ret|taet|forkert)/.test(c)),
      tileStates.join('|'),
    );
    const labels = await page.locator('.gaet-raekke .gaet-felt small').allTextContents();
    check(label + ' tile labels', labels.join() === 'Afstand,Pris,Score,Ost,Besøgt', labels.join());
    check(
      label + ' tile words',
      (await page.locator('.gaet-ord').allTextContents()).every(t => t.length > 1),
    );
    check(
      label + ' distance tile has a direction',
      /(↑|↗|→|↘|↓|↙|←|↖)/.test(await page.locator('.gaet-felt').first().textContent()),
    );
    check(
      label + ' counter moves',
      (await view(page).locator('.q-trin').textContent()) === 'Gæt 2 af 6',
    );
    await page.locator('.gaet-input').pressSequentially(hart, { delay: 5 });
    await page.waitForTimeout(150);
    const repeated = await page
      .locator('.gaet-valg b')
      .filter({ hasText: new RegExp(`^${escapeRegExp(hart)}$`) })
      .count();
    check(label + ' no place twice', repeated === 0);
    await page.locator('.gaet-input').fill('');
    await page.locator('.gaet-input').pressSequentially('zzzzqq', { delay: 5 });
    check(label + ' no match message', await page.locator('.gaet-ingen').isVisible());
    await page.locator('.gaet-input').fill('');

    for (const name of misses.slice(1, 5)) await guessByName(page, name);
    check(label + ' five rows', (await page.locator('.gaet-raekke').count()) === 5);
    check(
      label + ' no answer card before the end',
      (await page.locator('.gaet-svar').count()) === 0,
    );
    check(label + ' answer still hidden', !(await view(page).textContent()).includes(answer.navn));
    await shot(page, mobile ? 'iphone-mid' : 'desk-mid');
    await guessByName(page, misses[5]);
    await page.waitForSelector('.gaet-svar');
    check(label + ' six rows', (await page.locator('.gaet-raekke').count()) === 6);
    check(
      label + ' answer card name',
      (await page.locator('.gaet-svar-navn').textContent()) === answer.navn,
    );
    check(
      label + ' lost wording',
      (await page.locator('.gaet-kicker').textContent()) === 'Dagens bolle var',
    );
    check(
      label + ' Se stedet button',
      (await page.getByRole('button', { name: 'Se stedet' }).count()) === 1,
    );
    check(
      label + ' Del button',
      (await page.getByRole('button', { name: 'Del', exact: true }).count()) === 1,
    );
    check(label + ' input gone', (await page.locator('.gaet-input').count()) === 0);
    check(
      label + ' a tap on the last guess leaves no focus on the answer',
      await page.evaluate(() => !document.activeElement?.classList.contains('gaet-svar-navn')),
    );
    check(
      label + ' countdown',
      /^Næste bolle om (\d+ t )?\d+ min$/.test(
        await page.locator('.gaet-nedtaelling').textContent(),
      ),
      await page.locator('.gaet-nedtaelling').textContent(),
    );
    check(
      label + ' countdown value',
      (await page.locator('.gaet-nedtaelling').textContent()) === 'Næste bolle om 13 t 30 min',
    );
    check(
      label + ' stats line',
      (await page.locator('.gaet-stat').textContent()) === 'Spillet 1, vundet 0, stime 0',
    );
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bmo-gaet')));
    check(
      label + ' saved game',
      saved.day === 11 &&
        saved.guesses.length === 6 &&
        saved.done &&
        !saved.won &&
        saved.played === 1,
      JSON.stringify(saved),
    );
    await page.waitForTimeout(500);
    await shot(page, mobile ? 'iphone' : 'desk');

    await page.getByRole('button', { name: 'Del', exact: true }).click();
    await page.waitForTimeout(300);
    let shared;
    if (mobile) shared = (await page.evaluate(() => window.__shared))[0]?.text;
    else {
      check(
        label + ' share button says copied',
        (await page.locator('.gaet-svar .alt').textContent()) === 'Kopieret',
      );
      shared = await page.evaluate(() => navigator.clipboard.readText());
    }
    const shareLines = (shared || '').split('\n');
    check(label + ' share header', shareLines[0] === 'Gæt bollen #11 X/6', shareLines[0]);
    check(
      label + ' share rows',
      shareLines.slice(1, -1).length === 6 &&
        shareLines.slice(1, -1).every(l => [...l].length === 5),
    );
    check(label + ' share link', shareLines.at(-1) === 'https://ostmedbolle.dk/kort/#gaet-bollen');

    await page.reload();
    await page.waitForSelector('html.klar', { timeout: 30000 });
    await page.waitForSelector('#sted .gaet-svar');
    check(
      label + ' reload restores the board',
      (await page.locator('.gaet-raekke').count()) === 6 &&
        (await page.locator('.gaet-svar-navn').textContent()) === answer.navn,
    );
    check(
      label + ' reload opens the view by hash',
      (await page.evaluate(() => location.hash)) === '#gaet-bollen',
    );

    await page.getByRole('button', { name: 'Se stedet' }).click();
    await page.waitForSelector('#sted .kort h2', { state: 'attached' });
    check(
      label + ' Se stedet opens the place card',
      (await page.locator('#sted .kort h2').textContent()) === answer.navn,
    );

    await openMap(page, '#gaet-bollen');
    await page.waitForSelector('#sted.ind .gaet');
    check(
      label + ' direct link opens the view',
      (await view(page).locator('h2').textContent()) === 'Gæt bollen',
    );
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#sted .mere-menu');
    check(
      label + ' escape returns to Udforsk',
      (await page.locator('.mere-menu h2').textContent()) === 'Udforsk BMO',
    );
    check(
      label + ' escape does not drop focus on the page',
      await page.evaluate(() => document.activeElement !== document.body),
    );
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    check(label + ' second escape closes', await sheet(page).evaluate(s => s.hidden));
    await page.click(moreButton);
    await page.locator('.gaet-ind').click();
    await page.waitForSelector('#sted .gaet');
    await view(page).locator('.tilbage').click();
    await page.waitForSelector('#sted .mere-menu');
    check(label + ' back button returns to Udforsk', true);
    check(
      label + ' back button by click leaves no focus ring',
      await page.evaluate(
        () => !document.activeElement || !document.activeElement.matches(':focus-visible'),
      ),
    );
    await page.locator('.gaet-ind').click();
    await page.waitForSelector('#sted .gaet');
    await view(page).locator('.tilbage').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('#sted .mere-menu');
    check(
      label + ' back button by keyboard does not drop focus on the page',
      await page.evaluate(() => document.activeElement !== document.body),
    );
    await page.locator('.gaet-ind').click();
    await page.waitForSelector('#sted .gaet');
    await page.locator('#sted .x').click();
    await page.waitForTimeout(700);
    check(
      label + ' Luk by click leaves no focus on the Udforsk button',
      await page.evaluate(id => document.activeElement?.id !== id, moreButton.slice(1)),
    );
    await page.click(moreButton);
    await page.locator('.gaet-ind').click();
    await page.waitForSelector('#sted .gaet');
    await page.locator('#sted .x').focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    check(
      label + ' Luk by keyboard returns focus to the Udforsk button',
      await page.evaluate(id => document.activeElement?.id === id, moreButton.slice(1)),
    );

    await page.clock.setFixedTime(TOMORROW);
    await openMap(page, '#gaet-bollen');
    await page.waitForSelector('#sted .gaet-input');
    check(
      label + ' new day resets the board',
      (await page.locator('.gaet-raekke').count()) === 0 &&
        (await view(page).locator('.q-trin').textContent()) === 'Gæt 1 af 6',
    );
    check(
      label + ' new day keeps the stats',
      (await page.locator('.gaet-stat').textContent()) === 'Spillet 1, vundet 0, stime 0',
    );
    check(
      label + ' no violations or errors (lost run)',
      page.problems.length === 0,
      page.problems.join(' || '),
    );
    await page.context().close();

    page = await newPage(browser, options, TODAY, { stubShare: mobile });
    await openMap(page, '#gaet-bollen');
    await page.waitForSelector('#sted .gaet-input');
    await guessByName(page, misses[0]);
    await guessByName(page, answer.navn, true);
    await page.waitForSelector('.gaet-svar');
    check(
      label + ' focus lands on the answer after the last guess by keyboard',
      await page.evaluate(() => document.activeElement?.classList.contains('gaet-svar-navn')),
    );
    check(
      label + ' win wording',
      (await page.locator('.gaet-kicker').textContent()) === 'Rigtigt! Dagens bolle er',
    );
    check(
      label + ' win shows the answer',
      (await page.locator('.gaet-svar-navn').textContent()) === answer.navn,
    );
    check(
      label + ' last row is all right',
      (await page.locator('.gaet-raekke').first().locator('.gaet-ret').count()) === 5,
    );
    check(
      label + ' win stats',
      (await page.locator('.gaet-stat').textContent()) === 'Spillet 1, vundet 1, stime 1',
    );
    await page.getByRole('button', { name: 'Del', exact: true }).click();
    await page.waitForTimeout(300);
    const wonShare = mobile
      ? (await page.evaluate(() => window.__shared))[0]?.text
      : await page.evaluate(() => navigator.clipboard.readText());
    check(
      label + ' win share',
      (wonShare || '').startsWith('Gæt bollen #11 2/6\n') && wonShare.includes('🟧🟧🟧🟧🟧'),
      wonShare,
    );
    check(
      label + ' no violations or errors (won run)',
      page.problems.length === 0,
      page.problems.join(' || '),
    );
    await page.context().close();

    const small = mobile
      ? {
          viewport: { width: 320, height: 640 },
          deviceScaleFactor: 2,
          hasTouch: true,
          isMobile: false,
        }
      : null;
    if (small) {
      page = await newPage(browser, small, TODAY, { stubShare: true });
      await openMap(page, '#gaet-bollen');
      await page.waitForSelector('#sted .gaet-input');
      for (const name of misses.slice(0, 3)) await guessByName(page, name);
      await page.waitForTimeout(600);
      const overflow = await page
        .locator('#sted .indhold')
        .evaluate(el => el.scrollWidth - el.clientWidth);
      check(label + ' 320 no sideways scroll', overflow <= 1, overflow);
      const tileFit = await page
        .locator('.gaet-felt')
        .evaluateAll(tiles =>
          tiles.every(t =>
            [...t.querySelectorAll('small, b, .gaet-ord')].every(
              e => e.scrollWidth <= t.clientWidth + 1,
            ),
          ),
        );
      check(label + ' 320 tiles fit their text', tileFit);
      await shot(page, '320');
      check(
        label + ' 320 no violations or errors',
        page.problems.length === 0,
        page.problems.join(' || '),
      );
      await page.context().close();
    }
    page = await newPage(browser, options, TODAY, { stubShare: mobile });
    await openMap(page, '#gaet-bollen');
    await page.waitForSelector('#sted .gaet-input');
    await page.locator('.gaet-input').click();
    await page.keyboard.type('a');
    await page.waitForSelector('.gaet-valg');
    await page.waitForFunction(() =>
      document.getAnimations().every(a => a.playState !== 'running'),
    );
    const closeBox = await page.locator('#sted .x').boundingBox();
    await page.mouse.move(closeBox.x + closeBox.width / 2, closeBox.y + closeBox.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(700);
    check(
      label + ' one press on x closes the card while the suggestions are open',
      await page.evaluate(() => !document.querySelector('#sted').classList.contains('ind')),
    );
    await page.context().close();
    page = await newPage(browser, options, TODAY, { stubShare: mobile });
    await openMap(page, '#gaet-bollen');
    await page.waitForSelector('#sted .gaet-input');
    await guessByName(page, misses[0]);
    check(label + ' stale tab has a row', (await page.locator('.gaet-raekke').count()) === 1);
    await page.clock.setFixedTime(TOMORROW);
    await guessByName(page, misses[1]);
    await page.waitForTimeout(300);
    check(
      label + ' guess after midnight starts a fresh board',
      (await page.locator('.gaet-raekke').count()) === 0 &&
        (await view(page).locator('.q-trin').textContent()) === 'Gæt 1 af 6',
    );
    const staleSaved = await page.evaluate(() => JSON.parse(localStorage.getItem('bmo-gaet')));
    check(
      label + ' new day saved',
      staleSaved.day === 12 && staleSaved.guesses.length === 0,
      JSON.stringify(staleSaved),
    );
    await page.context().close();
    await browser.close();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

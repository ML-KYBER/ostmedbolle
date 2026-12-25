import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8796').replace(/\/$/, '');
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const TEARDOWN =
  /Importing a module script failed|ViewTransition|Transition was skipped|Loading was canceled/;

const open = async (browser, options, dark = false) => {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  const sent = [];
  await context.addInitScript(dark => {
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-holger-hej', '1');
    localStorage.setItem('bmo-lulu', '1');
    localStorage.setItem('bmo-vogter', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    sessionStorage.setItem('bmo-nyhed-vist', '1');
    if (dark) localStorage.setItem('bmo-mode', 'dark');
  }, dark);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => !TEARDOWN.test(e.message) && errors.push(e.message.slice(0, 200)));
  page.on('request', request => request.url().includes('api/stat.php') && sent.push(request.url()));
  return { context, page, errors, sent };
};

const panelBoxes = (page, id) =>
  page.evaluate(id => {
    const dialog = document.getElementById(id);
    const card = dialog.querySelector('.card').getBoundingClientRect();
    const rows = [...dialog.querySelectorAll('ol > li')].map(li => ({
      x: li.offsetLeft,
      y: li.offsetTop,
      w: li.offsetWidth,
      h: li.offsetHeight,
    }));
    return {
      card: { x: card.x, y: card.y, w: card.width, h: card.height },
      rows,
      scrolls:
        dialog.querySelector('.card').scrollHeight > dialog.querySelector('.card').clientHeight + 1,
      view: { w: innerWidth, h: innerHeight },
    };
  }, id);

const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));
const openPanel = async (page, id) => {
  await page.evaluate(
    i => import('/assets/js/street/street.js').then(m => m.walkTo(i)),
    id === 'spil' ? 5 : 4,
  );
  await page.waitForTimeout(2200);
  await page.locator(`button[data-gade="#${id}"]`).click();
  await filmOver(page);
  await page.waitForTimeout(1600);
};

const lastLines = (page, id) =>
  page.evaluate(id => {
    const out = [];
    for (const small of document.querySelectorAll(`#${id} .gm small`)) {
      const words = [];
      const walker = document.createTreeWalker(small, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const match of node.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          words.push(Math.round(range.getBoundingClientRect().top));
        }
      }
      const last = Math.max(...words);
      out.push([words.length, words.filter(top => Math.abs(top - last) < 9).length]);
    }
    return out;
  }, id);

const desktop = async (browser, label, width, height, dark) => {
  const { context, page, errors } = await open(browser, { viewport: { width, height } }, dark);
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await page.waitForTimeout(1500);
  for (const id of ['spil', 'sange']) {
    const name = `${label} ${id}`;
    await openPanel(page, id);
    check(
      `${name}: no focus ring after a real click`,
      await page.evaluate(
        id =>
          !document.querySelector(`#${id} :focus-visible`) &&
          !document.getElementById(id).matches(':focus-visible'),
        id,
      ),
    );
    const data = await panelBoxes(page, id);
    const { card, rows, view } = data;
    check(
      `${name}: the card fits the window`,
      card.x >= 0 && card.y >= 0 && card.x + card.w <= view.w && card.y + card.h <= view.h,
      JSON.stringify(card),
    );
    check(`${name}: nothing scrolls inside the card`, !data.scrolls);
    check(`${name}: the card is wider than the old 374 px`, card.w > 600, card.w);
    check(
      `${name}: two columns`,
      rows.length >= 4 && Math.abs(rows[0].y - rows[1].y) < 20 && rows[1].x > rows[0].x + 100,
    );
    const ordered = rows.every((row, n) => n === 0 || row.y > rows[n - 1].y - 20);
    check(
      `${name}: reading order top to bottom, left to right`,
      ordered && rows[2].y > rows[0].y + 20,
    );
    check(`${name}: row count`, rows.length === (id === 'spil' ? 5 : 4), rows.length);
    if (id === 'spil')
      check(
        `${name}: no description ends on a lone word`,
        (await lastLines(page, id)).every(([count, tail]) => count < 2 || tail >= 2),
        JSON.stringify(await lastLines(page, id)),
      );
    if (id === 'sange') {
      await page.locator('#sange li:nth-child(2) .track').click();
      await page.waitForTimeout(1500);
      const player = await page.evaluate(() => {
        const cover = document.querySelector('#sang .omslag').getBoundingClientRect();
        const title = document.querySelector('#sang h2').getBoundingClientRect();
        const bar = document.querySelector('#sang .seek').getBoundingClientRect();
        const buttons = document.querySelector('#sang .styr').getBoundingClientRect();
        const card = document.querySelector('#sange .card');
        return {
          cover,
          title,
          bar,
          buttons,
          coverMid: cover.y + cover.height / 2,
          colMid: (title.y + buttons.bottom) / 2,
          scrolls: card.scrollHeight > card.clientHeight + 1,
          cardBox: card.getBoundingClientRect(),
        };
      });
      check(
        `${name}: the cover is left of the name, bar and buttons`,
        player.cover.right <= player.title.left &&
          player.cover.right <= player.bar.left &&
          player.cover.right <= player.buttons.left,
        JSON.stringify(player),
      );
      check(
        `${name}: the cover is about 15 rem`,
        player.cover.width > 200 && player.cover.width < 300,
        player.cover.width,
      );
      check(
        `${name}: the column is centred on the cover`,
        Math.abs(player.coverMid - player.colMid) < 30,
        JSON.stringify([player.coverMid, player.colMid]),
      );
      check(
        `${name}: the open song fits without scrolling`,
        !player.scrolls && player.cardBox.bottom <= height && player.cardBox.top >= 0,
      );
    }
    await page.evaluate(id => document.getElementById(id).close(), id);
    await page.waitForTimeout(400);
  }
  check(`${label}: no page errors`, errors.length === 0, errors.join(' | '));
  await context.close();
};

const phone = async (browser, label, device) => {
  const { context, page, errors } = await open(browser, devices[device]);
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await page.waitForTimeout(1500);
  for (const id of ['spil', 'sange']) {
    await openPanel(page, id);
    const { card, rows } = await panelBoxes(page, id);
    if (id === 'spil')
      check(
        `${label}: no description ends on a lone word`,
        (await lastLines(page, id)).every(([count, tail]) => count < 2 || tail >= 2),
        JSON.stringify(await lastLines(page, id)),
      );
    check(
      `${label} ${id}: a phone keeps one column`,
      rows.every(row => Math.abs(row.x - rows[0].x) < 4),
    );
    check(`${label} ${id}: the card stays at most 22 rem`, card.w <= 372, card.w);
    await page.evaluate(id => document.getElementById(id).close(), id);
    await page.waitForTimeout(400);
  }
  check(`${label}: no page errors`, errors.length === 0, errors.join(' | '));
  await context.close();
};

const consentCard = async (browser, label, options) => {
  for (const path of ['/indeks/', '/bydel/']) {
    const { context, page, errors, sent } = await open(browser, options);
    await context.addInitScript(() => {
      localStorage.removeItem('bmo-samtykke');
    });
    await page.goto(`${BASE}${path}`);
    const shown = await page
      .waitForSelector('section.samtykke:not([hidden]):not(.vent)', { timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    check(`${label} ${path}: the consent card shows`, shown);
    if (!shown) {
      await context.close();
      continue;
    }
    await page.waitForTimeout(1500);
    const lay = await page.evaluate(() => {
      const top = el => {
        let sum = 0;
        for (
          let node = el;
          node && !node.classList.contains('samtykke-kort');
          node = node.offsetParent
        )
          sum += node.offsetTop;
        return sum;
      };
      const [yes, no] = [...document.querySelectorAll('.samtykke-valg')];
      const more = document.querySelector('.samtykke-mere');
      return {
        moreEnd: top(more) + more.offsetHeight,
        yesTop: top(yes),
        noTop: top(no),
        yesW: yes.offsetWidth,
        noW: no.offsetWidth,
        yesH: yes.offsetHeight,
        noH: no.offsetHeight,
      };
    });
    const yes = { height: lay.yesH };
    const no = { height: lay.noH };
    check(
      `${label} ${path}: Læs mere sits above both answers`,
      lay.moreEnd <= Math.min(lay.yesTop, lay.noTop) + 1,
      JSON.stringify(lay),
    );
    check(
      `${label} ${path}: the answers are one row, equal size`,
      lay.yesTop === lay.noTop && lay.yesW === lay.noW && lay.yesH === lay.noH,
      JSON.stringify(lay),
    );
    check(
      `${label} ${path}: neither answer is pressed or focused`,
      await page.evaluate(() =>
        [...document.querySelectorAll('.samtykke-valg')].every(
          button =>
            button.getAttribute('aria-pressed') !== 'true' && document.activeElement !== button,
        ),
      ),
    );
    check(`${label} ${path}: nothing sent before a yes`, sent.length === 0, sent.join(','));
    check(
      `${label} ${path}: the answers stay on one line each`,
      yes.height < 58 && no.height < 58,
      `${yes.height} ${no.height}`,
    );
    const inside = await page.evaluate(() => {
      const card = document.querySelector('.samtykke-kort').getBoundingClientRect();
      return (
        card.top >= 0 && card.bottom <= innerHeight && card.right <= innerWidth && card.left >= 0
      );
    });
    check(`${label} ${path}: the card fits`, inside);
    check(`${label} ${path}: consent no page errors`, errors.length === 0, errors.join(' | '));
    await context.close();
  }
};

const privacyButtons = async (browser, label, options) => {
  const { context, page, errors } = await open(browser, options);
  await page.goto(`${BASE}/#cookies`);
  await page.waitForTimeout(3500);
  const heights = await page.evaluate(() =>
    [...document.querySelectorAll('.privat .valg-knap')]
      .filter(button => button.offsetWidth)
      .map(button => button.getBoundingClientRect().height),
  );
  check(`${label}: the privacy answers are visible`, heights.length === 2, JSON.stringify(heights));
  check(
    `${label}: "Nej tak" stays on one line`,
    heights.every(height => height < 58),
    JSON.stringify(heights),
  );
  check(`${label}: privacy no page errors`, errors.length === 0, errors.join(' | '));
  await context.close();
};

const gate = async browser => {
  const { context, page } = await open(browser, { viewport: { width: 1517, height: 784 } }, true);
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await page.waitForTimeout(1500);
  const glow = await page.evaluate(
    () => getComputedStyle(document.querySelector('.gade .borg'), '::after').content,
  );
  check('night: the castle gate has a light', glow !== 'none' && glow !== 'normal', glow);
  await context.close();
  const day = await open(browser, { viewport: { width: 1517, height: 784 } }, false);
  await day.page.goto(`${BASE}/`);
  await day.page.waitForSelector('.gade .uk');
  await day.page.waitForTimeout(1500);
  const none = await day.page.evaluate(
    () => getComputedStyle(document.querySelector('.gade .borg'), '::after').content,
  );
  check('day: no extra gate light', none === 'none' || none === 'normal', none);
  await day.context.close();
};

const bollard = async (browser, width, height) => {
  const { context, page } = await open(browser, { viewport: { width, height } });
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await page.waitForTimeout(1500);
  for (const stop of [0, 6, 9, 12, 14]) {
    await page.evaluate(i => import('/assets/js/street/street.js').then(m => m.walkTo(i)), stop);
    await page.waitForTimeout(1500);
    const lone = await page.evaluate(() => {
      const fore = document.querySelector('.gade-forgrund');
      if (getComputedStyle(fore).visibility === 'hidden') return 0;
      const shown = [...fore.children].filter(prop => {
        const box = prop.getBoundingClientRect();
        return getComputedStyle(prop).display !== 'none' && box.right > 0 && box.left < innerWidth;
      });
      return shown.length > 0 && shown.every(prop => prop.matches('.pullert')) ? shown.length : 0;
    });
    check(`${width}x${height} stop ${stop}: no bollard standing alone`, lone === 0, lone);
  }
  await context.close();
};

const tellerFade = async (browser, label, options) => {
  const { context, page } = await open(browser, options);
  await context.addInitScript(() => localStorage.removeItem('bmo-samtykke'));
  await page.goto(`${BASE}/`);
  await page.evaluate(() => localStorage.removeItem('bmo-samtykke'));
  await page.reload();
  const shown = await page
    .waitForSelector('.dialogue:not(.vent) .dialogue-knap', { timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  check(`${label}: Tælleren asks`, shown);
  if (shown) {
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `previews/nat4/paneler/teller-${label.replace(/ /g, '')}.png` });
    const state = await page.evaluate(() => {
      const body = document.querySelector('.dialogue-krop');
      const box = document.querySelector('.dialogue').getBoundingClientRect();
      const yes = [...document.querySelectorAll('.dialogue-knap')].map(button =>
        button.getBoundingClientRect(),
      );
      return {
        cut: body.scrollHeight > body.clientHeight + 4,
        fade:
          getComputedStyle(body).maskImage !== 'none' ||
          getComputedStyle(body).webkitMaskImage !== 'none',
        rulle: body.classList.contains('rulle'),
        buttons: yes.length === 2 && yes.every(b => b.bottom <= innerHeight && b.top >= box.top),
        sameRow: yes.length === 2 && Math.abs(yes[0].y - yes[1].y) < 1,
        text: body.textContent,
      };
    });
    check(`${label}: both answers visible, in one row`, state.buttons && state.sameRow);
    check(
      `${label}: when the text is cut, it fades`,
      !state.cut || (state.rulle && state.fade),
      JSON.stringify(state),
    );
    check(
      `${label}: the whole question is still in the text`,
      /Må vi tælle med/.test(state.text) && /altid ændre dit valg/.test(state.text),
    );
  }
  await context.close();
};

const legend = async (browser, label, device) => {
  const { context, page, errors } = await open(browser, devices[device]);
  await page.goto(`${BASE}/galaksen/`);
  await page.waitForTimeout(4500);
  await page.evaluate(() => document.getElementById('forklaring-knap').click());
  await page.waitForTimeout(2500);
  const data = await page.evaluate(() => {
    const sheet = document.getElementById('forklaring').getBoundingClientRect();
    const sun = [...document.querySelectorAll('.ring-navn.sol')]
      .map(el => el.getBoundingClientRect())
      .find(box => box.width);
    return { sheetTop: sheet.top, sunBottom: sun ? sun.bottom : null };
  });
  check(
    `${label}: the sun's label sits above the legend`,
    data.sunBottom !== null && data.sunBottom < data.sheetTop,
    JSON.stringify(data),
  );
  check(`${label}: no page errors`, errors.length === 0, errors.join(' | '));
  await context.close();
};

(async () => {
  const chrome = await chromium.launch();
  for (const [width, height] of [
    [1280, 720],
    [1517, 784],
    [1920, 1080],
  ]) {
    await desktop(chrome, `${width}x${height}`, width, height, false);
    await desktop(chrome, `${width}x${height} dark`, width, height, true);
  }
  await gate(chrome);
  for (const [width, height] of [
    [1280, 720],
    [1517, 784],
    [1920, 1080],
  ])
    await bollard(chrome, width, height);
  await consentCard(chrome, 'chromium 1517', { viewport: { width: 1517, height: 784 } });
  await chrome.close();
  const safari = await webkit.launch();
  for (const device of ['iPhone 13', 'iPhone SE']) {
    await phone(safari, device, device);
    await consentCard(safari, device, devices[device]);
    await tellerFade(safari, device, devices[device]);
    await legend(safari, device, device);
  }
  await privacyButtons(safari, 'iPhone SE', devices['iPhone SE']);
  await safari.close();
  console.log(`paneler_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

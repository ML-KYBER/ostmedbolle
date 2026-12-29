import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { filmOver } from '../../support/town/house-film.mjs';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';
import { press, walkToDoor } from '../../support/town/walk.mjs';

const BASE = await siteAddress();

const { check, finish } = createSuite();
const SEEN = ['bmo-rum', 'bmo-by', 'bmo-herold', 'bmo-holger-hej', 'bmo-lulu', 'bmo-vogter'];

const consent = (now = new Date()) => ({ v: 1, valg: 'nej', tid: now.getTime() });

const fresh = async (browser, options, { ask = false, records = {} } = {}) => {
  const best = Object.entries(records).map(([game, value]) => [
    `bmo-${game}-rekord`,
    String(value),
  ]);
  const seen = SEEN.map(flag => [flag, '1']);
  const { context, page } = await openVisitor(browser, BASE, {
    device: { ...options, serviceWorkers: 'block' },
    store: Object.fromEntries([...seen, ...best, ...(ask ? [] : [['bmo-samtykke', consent()]])]),
    session: { 'bmo-nyhed-vist': '1' },
    first: true,
  });
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await sleep(1600);
  return { context, page };
};

const landscape = async (browser, engine, width, height) => {
  const tag = `${engine} ${width}x${height}`;
  const { context, page } = await fresh(browser, {
    ...devices['iPhone 13'],
    viewport: { width, height },
    screen: { width, height },
  });
  const box = await page.evaluate(() => {
    const rect = selector => {
      const b = document.querySelector(selector).getBoundingClientRect();
      return [b.width, b.height, b.top, b.bottom];
    };
    const style = getComputedStyle(document.querySelector('.skygge-port'), '::before');
    return {
      castle: rect('.univers-kort > li.borg'),
      shadow: rect('.univers-kort > li.skyggeborg'),
      crest: rect('main > .logo'),
      hit: [parseFloat(style.width), parseFloat(style.height)],
    };
  });
  check(
    `${tag} short landscape: the castles keep at least 11rem`,
    box.castle[0] >= 175 && box.shadow[0] >= 175,
    JSON.stringify(box),
  );
  check(
    `${tag} short landscape: the gates reach a 44 px tap area`,
    box.hit[0] >= 44 && box.hit[1] >= 44,
    JSON.stringify(box.hit),
  );
  await page.locator('.by-chip').tap();
  await sleep(900);
  const list = await page.evaluate(() => {
    const card = document.querySelector('.by-kort');
    const { top, bottom } = card.getBoundingClientRect();
    const edge = parseFloat(getComputedStyle(card, '::after').bottom);
    return {
      top,
      bottom,
      height: innerHeight,
      atTheEdge: Math.abs(edge + parseFloat(getComputedStyle(card).paddingBottom)) < 0.5,
      footer: getComputedStyle(document.querySelector('footer')).opacity,
    };
  });
  check(
    `${tag} short landscape: the places list uses the free height, the footer steps aside`,
    list.bottom - list.top >= 150 && list.bottom <= list.height && list.footer === '0',
    JSON.stringify(list),
  );
  check(
    `${tag} short landscape: the fade sits on the card's bottom edge`,
    list.atTheEdge,
    JSON.stringify(list),
  );
  await context.close();
};

const games = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options, {
    records: { fang: 3, slange: 12, ost: 40, vende: 8, brud: 120 },
  });
  await walkToDoor(page, '.h-kasino');
  await sleep(2400);
  await press(page, phone, 'button[data-gade="#spil"]');
  await filmOver(page);
  await sleep(1800);
  const list = await page.evaluate(() => {
    const lines = element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return new Set([...range.getClientRects()].map(r => Math.round(r.top))).size;
    };
    const rows = [...document.querySelectorAll('#spil li')].map(li => ({
      top: Math.round(li.offsetTop),
      height: li.offsetHeight,
      title: lines(li.querySelector('.gm b')),
      record: lines(li.querySelector('.gm span')),
    }));
    return rows;
  });
  check(
    `${tag} games: titles and records stay on one line`,
    list.every(row => row.title === 1 && row.record === 1),
    JSON.stringify(list),
  );
  const sameRow = list.filter((row, n) =>
    list.some((other, m) => n !== m && other.top === row.top),
  );
  check(
    `${tag} games: cards side by side have one height`,
    sameRow.every(row =>
      sameRow.filter(other => other.top === row.top).every(other => other.height === row.height),
    ),
    JSON.stringify(list),
  );
  await context.close();
};

const scrollFade = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options);
  await press(page, phone, '.by-chip');
  await sleep(600);
  const fade = await page.evaluate(() => {
    const card = document.querySelector('.by-kort');
    const scrolls = card.scrollHeight > card.clientHeight + 4;
    return {
      scrolls,
      marked: card.classList.contains('rul-ned'),
      after: getComputedStyle(card, '::after').content,
    };
  });
  check(
    `${tag} places list: a card that scrolls shows a fade at the bottom`,
    !fade.scrolls || (fade.marked && fade.after !== 'none'),
    JSON.stringify(fade),
  );
  await page.evaluate(() => {
    const card = document.querySelector('.by-kort');
    card.scrollTop = card.scrollHeight;
  });
  await sleep(300);
  check(
    `${tag} places list: the fade is gone at the end`,
    await page.evaluate(() => !document.querySelector('.by-kort').classList.contains('rul-ned')),
  );
  await context.close();
};

const cheeseTotal = async browser => {
  const totals = [];
  for (const size of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    { width: 1100, height: 700 },
  ]) {
    const { context, page } = await fresh(browser, { viewport: size });
    totals.push(
      await page.evaluate(
        () =>
          document
            .querySelector('.by-chip')
            .getAttribute('aria-label')
            .match(/(\d+) af (\d+) oste/)?.[2],
      ),
    );
    await page.setViewportSize({ width: 800, height: 600 });
    await sleep(800);
    totals.push(
      await page.evaluate(
        () =>
          document
            .querySelector('.by-chip')
            .getAttribute('aria-label')
            .match(/(\d+) af (\d+) oste/)?.[2],
      ),
    );
    await context.close();
  }
  check(
    `cheese total is the same at every window size`,
    new Set(totals).size === 1 && totals[0] !== undefined,
    totals.join(),
  );
};

const thanks = async (browser, options, tag, phone) => {
  const { context, page } = await fresh(browser, options, { ask: true });
  await page.evaluate(() => {
    import('/assets/js/town/counter.js').then(module => module.askToCount());
  });
  await page.waitForSelector('.dialogue-knap');
  await sleep(1200);
  await press(page, phone, '.dialogue-knap[data-valg=ja]');
  await sleep(900);
  const seen = await page.evaluate(() => {
    const arrow = document.querySelector('.gade-pil.hoejre');
    const box = document.querySelector('.dialogue');
    return {
      arrow: getComputedStyle(arrow).visibility,
      box: Boolean(box),
      text: box?.textContent ?? '',
    };
  });
  check(
    `${tag} thanks box: no arrow peeks out beside it`,
    seen.box && seen.arrow === 'hidden',
    JSON.stringify(seen),
  );
  await sleep(2400);
  check(
    `${tag} thanks box: the arrows are back when it is gone`,
    await page.evaluate(
      () =>
        !document.querySelector('.dialogue') &&
        getComputedStyle(document.querySelector('.gade-pil.hoejre')).visibility !== 'hidden',
    ),
  );
  await context.close();
};

const footerHidden = async browser => {
  const { context, page } = await fresh(
    browser,
    { viewport: { width: 1440, height: 900 } },
    { ask: true },
  );
  await page.evaluate(() => {
    import('/assets/js/town/counter.js').then(module => module.askToCount());
  });
  await page.waitForSelector('.dialogue');
  await sleep(120);
  const state = await page.evaluate(() => ({
    flag: document.documentElement.classList.contains('dialog-fod'),
    footer: getComputedStyle(document.querySelector('footer')).opacity,
  }));
  check(
    `desk: the motto and mini menu step aside when the box covers them`,
    state.flag && Number(state.footer) < 0.6,
    JSON.stringify(state),
  );
  await context.close();
};

const tooltip = async browser => {
  const { context, page } = await fresh(browser, { viewport: { width: 1440, height: 900 } });
  const info = await page.evaluate(() => {
    const read = () => {
      const mode = document.querySelector('.mini .mode');
      const tip = getComputedStyle(mode, '::after');
      const motto = document.querySelector('footer .motto').getBoundingClientRect();
      const m = mode.getBoundingClientRect();
      return { text: tip.content, bottom: m.top - parseFloat(tip.bottom), motto: motto.top };
    };
    const light = read();
    document.querySelector('.mini .mode').click();
    return { light, dark: read() };
  });
  await sleep(2600);
  const after = await page.evaluate(
    () => getComputedStyle(document.querySelector('.mini .mode'), '::after').content,
  );
  check(
    `desk: the mode tooltip names the mode it switches to`,
    /Mørk/.test(info.light.text) && /Lys/.test(after),
    `${info.light.text} ${after}`,
  );
  check(
    `desk: the tooltip sits above the motto`,
    info.light.bottom <= info.light.motto,
    JSON.stringify(info.light),
  );
  await context.close();
};

const privacyFade = async browser => {
  const { context, page } = await fresh(browser, { viewport: { width: 1440, height: 900 } });
  await page.locator('.pol').click();
  await sleep(1500);
  const head = await page.evaluate(async () => {
    const sheet = document.querySelector('.privat');
    const row = document.querySelector('.privat-top');
    const style = getComputedStyle(row);
    sheet.scrollTop = 420;
    await new Promise(resolve => setTimeout(resolve, 120));
    return {
      image: style.backgroundImage.slice(0, 15),
      position: style.position,
      stays: Math.round(row.getBoundingClientRect().top - sheet.getBoundingClientRect().top),
    };
  });
  check(
    `desk: the title and the x stay on top, and the text fades out under them`,
    head.image === 'linear-gradient' && head.position === 'sticky' && head.stays <= 3,
    JSON.stringify(head),
  );
  await context.close();
};

const touchTargets = async browser => {
  const { context, page } = await fresh(browser, { ...devices['iPhone 13'] });
  const hit = await page.evaluate(() =>
    [...document.querySelectorAll('.mini .mode')].map(mode => {
      const s = getComputedStyle(mode, '::before');
      return [parseFloat(s.width), parseFloat(s.height)];
    }),
  );
  check(
    `iphone: mini menu buttons reach a 44 px tap area`,
    hit.every(([w, h]) => w >= 44 && h >= 44),
    JSON.stringify(hit),
  );
  await context.close();
};

const REPOSITORY = 'https://github.com/ML-KYBER/ostmedbolle';

const codeLink = async browser => {
  const { context, page } = await fresh(browser, { viewport: { width: 1440, height: 900 } });
  await context.route('https://github.com/**', route => route.fulfill({ body: 'GitHub' }));
  const code = page.locator('.mini .kode');
  const colors = () =>
    page.evaluate(() =>
      ['.kode', '.brev'].map(name => {
        const button = document.querySelector(`.mini ${name}`);
        const { fill, stroke } = getComputedStyle(button.querySelector('svg'));
        return [getComputedStyle(button).backgroundColor, fill, stroke].join(' ');
      }),
    );
  const day = await colors();
  await page.locator('.mini .mode').first().click();
  await page.waitForSelector('html.dark');
  const night = await colors();
  check(
    `desk: GitHub's cat has the colours of the envelope beside it, by day and by night`,
    day[0] === day[1] && night[0] === night[1] && day[0] !== night[0],
    JSON.stringify([day, night]),
  );
  const [opened] = await Promise.all([context.waitForEvent('page'), code.click()]);
  await opened.waitForURL(REPOSITORY);
  check(
    `desk: the GitHub button opens the repository beside the town`,
    opened.url() === REPOSITORY && page.url() === `${BASE}/`,
    `${opened.url()} ${page.url()}`,
  );
  await context.close();
};

const sizes404 = async (browser, tag, options) => {
  const { context, page } = await openVisitor(browser, BASE, { device: options, first: true });
  await page.goto(`${BASE}/404.html`);
  const info = await page.evaluate(() => {
    const nul = document.querySelector('.nul').getBoundingClientRect();
    const four = document.querySelector('.code span[aria-hidden]').getBoundingClientRect();
    return { nul: nul.width, four: four.width };
  });
  check(
    `${tag} 404: the bun is as wide as a digit`,
    info.nul >= info.four * 0.6,
    JSON.stringify(info),
  );
  const pushed = await page.evaluate(async () => {
    const bun = document.querySelector('.nul');
    bun.style.animation = 'none';
    bun.getBoundingClientRect();
    bun.style.animation = '';
    let furthest = 0;
    const end = performance.now() + 800;
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame);
      scrollTo(500, 0);
      furthest = Math.max(furthest, scrollX);
    }
    return furthest;
  });
  check(`${tag} 404: it stays put while the bun rolls in`, pushed === 0, pushed);
  await context.close();
};

const FIRST_SCREENS = {
  '/boersen/': ['h1', '#tape', '#hjaelp-knap', '#tavle-h', '#sektor-h'],
  '/bydel/': ['h1', '#tabel-h', '#mod-h'],
  '/bag/': ['#scene', '#panel', '#fase-aaben .fase-titel', '.sm-knap', '#lyd'],
  '/taarnet/': ['h1', '#laerred', '#bund', '#knapper'],
  '/indeks/': ['h1', '#tjek-h', '#ing-h'],
  '/horoskop/': ['h1', '#tegn', '.saadan'],
};

// The horoscope's text changes every day, and its height with it. This is an ordinary day.
const ORDINARY_DAY = new Date('2026-12-28T12:00:00Z');

// Somebody new to the street who has only answered about statistics.
const quietPage = async (browser, device, blocked) => {
  const { context, page } = await openVisitor(browser, BASE, {
    device: { ...device, serviceWorkers: 'block' },
    store: { 'bmo-samtykke': consent(ORDINARY_DAY) },
    now: ORDINARY_DAY,
    first: true,
  });
  if (blocked) await page.route(blocked, route => route.abort());
  return { context, page };
};

const holdsStill = async (browser, engine) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 600, height: 700 },
    { width: 1440, height: 800 },
  ]) {
    const tag = `${engine} ${viewport.width}`;
    for (const [path, selectors] of Object.entries(FIRST_SCREENS)) {
      const name = path.replaceAll('/', '');
      const tops = [];
      for (const blocked of [new RegExp(`/${name}/${name}\\.js`), null]) {
        const { context, page } = await quietPage(browser, { viewport }, blocked);
        await page.goto(`${BASE}${path}`);
        await page.evaluate(() => document.fonts.ready);
        await sleep(blocked ? 500 : 1500);
        tops.push(
          await page.evaluate(
            ([selectors, height]) =>
              selectors.map(selector => {
                const { top } = document.querySelector(selector).getBoundingClientRect();
                return Math.round(Math.min(top, height));
              }),
            [selectors, viewport.height],
          ),
        );
        if (blocked && name === 'indeks')
          check(
            `${tag} indeks: no empty card while the numbers load`,
            await page.evaluate(() =>
              [...document.querySelectorAll('.blok')].every(
                card =>
                  card.querySelector('h2').textContent ||
                  getComputedStyle(card).visibility === 'hidden',
              ),
            ),
          );
        await context.close();
      }
      const [early, done] = tops;
      check(
        `${tag} ${name}: the first screen stays put while the page loads`,
        early.every((top, index) => Math.abs(top - done[index]) <= 3),
        JSON.stringify({ selectors, early, done }),
      );
    }
  }
  const galaxy = await quietPage(
    browser,
    { viewport: { width: 390, height: 844 } },
    /caveat-brush/,
  );
  await galaxy.page.goto(`${BASE}/galaksen/`);
  await sleep(700);
  const rows = await galaxy.page.evaluate(() =>
    ['h1', '.sog-knap', '.sm-knap'].map(selector => {
      const { top, height } = document.querySelector(`.topbar ${selector}`).getBoundingClientRect();
      return Math.round(top + height / 2);
    }),
  );
  check(
    `${engine} galaksen: one row in the bar before the font is there`,
    Math.max(...rows) - Math.min(...rows) <= 6,
    JSON.stringify(rows),
  );
  await galaxy.context.close();
  const map = await quietPage(browser, { viewport: { width: 390, height: 844 } });
  await map.page.route(/\/kort\/kort\.js/, () => {});
  await map.page.goto(`${BASE}/kort/`, { waitUntil: 'commit' });
  await sleep(2300);
  const sign = await map.page.evaluate(() => {
    const top = document.querySelector('.top');
    return { opacity: getComputedStyle(top).opacity, text: top.querySelector('.tal').textContent };
  });
  check(
    `${engine} kort: the sign shows while the map loads`,
    sign.opacity === '1' && sign.text === 'Bager boller',
    JSON.stringify(sign),
  );
  await map.context.close();
};

const BAG_SIZES = [
  [320, 640],
  [390, 844],
  [600, 700],
  [600, 900],
  [768, 1024],
  [1024, 768],
  [1440, 900],
  [568, 320],
  [667, 375],
  [844, 390],
];

const bagShift = async (browser, engine) => {
  const stand = page =>
    page.evaluate(() => {
      const top = selector => document.querySelector(selector).getBoundingClientRect();
      return ['#scene', '#panel', '#fase-aaben .fase-titel', '#bestilling-aaben'].map(selector => {
        const { top: y, height } = top(selector);
        return [selector, Math.round(y * 100) / 100, Math.round(height * 100) / 100];
      });
    });
  for (const [width, height] of BAG_SIZES) {
    const tag = `${engine} ${width}x${height}`;
    const stands = [];
    for (const blocked of [true, false]) {
      const options =
        engine === 'webkit'
          ? { ...devices['iPhone 13'], viewport: { width, height }, screen: { width, height } }
          : { viewport: { width, height } };
      const { context, page } = await quietPage(browser, options, blocked && /\/bag\/bag\.js/);
      await page.goto(`${BASE}/bag/`);
      await page.evaluate(() => document.fonts.ready);
      if (!blocked) {
        await page.waitForSelector('.dialogue-knap[data-valg="start"]', { timeout: 20000 });
        await page.waitForFunction(
          () => document.querySelector('.dialogue-rest')?.textContent === '',
          null,
          { timeout: 8000 },
        );
        await page.waitForSelector('#bestilling-aaben .bestilling-sted', { timeout: 15000 });
      }
      await sleep(blocked ? 500 : 1200);
      const stood = await stand(page);
      if (!blocked) {
        const spot = await page.evaluate(() => {
          const rect = selector => document.querySelector(selector)?.getBoundingClientRect();
          const card = rect('#bestilling-aaben');
          const box = rect('.dialogue');
          return { card: card.bottom, box: box.top };
        });
        check(
          `${tag} bag: the order card ends above the opening dialogue`,
          width >= 1024 || height < 400 || spot.card <= spot.box + 0.5,
          JSON.stringify(spot),
        );
      }
      stands.push(stood);
      await context.close();
    }
    const [early, done] = stands;
    const moved = early.map(([selector, y, h], index) => [
      selector,
      Math.abs(y - done[index][1]),
      Math.abs(h - done[index][2]),
    ]);
    check(
      `${tag} bag: nothing on the first screen moves when bag.js loads`,
      moved.every(([, dy, dh]) => dy < 1 && dh < 1),
      JSON.stringify({ early, done }),
    );
  }
};

/** The site through a slow line: the map's page answers at once, and its text comes 1.5 s later. */
const slowMap = async () => {
  const { hostname, port } = new URL(BASE);
  const line = http.createServer((request, response) => {
    const { url, method, headers } = request;
    const ask = http.request({ hostname, port, path: url, method, headers }, answer => {
      response.writeHead(answer.statusCode, answer.headers);
      response.flushHeaders();
      setTimeout(() => answer.pipe(response), url === '/kort/' ? 1500 : 0);
    });
    request.pipe(ask);
  });
  await new Promise(done => line.listen(0, '127.0.0.1', done));
  return { address: `http://127.0.0.1:${line.address().port}`, line };
};

const mapOnASlowLine = async browser => {
  const { address, line } = await slowMap();
  const visitor = await openVisitor(browser, address, {
    device: desktop,
    store: Object.fromEntries(SEEN.map(flag => [flag, '1'])),
  });
  const { page, troubles } = visitor;
  await page.goto(`${address}/`);
  await page.waitForSelector('.gade.spil .by-chip');
  await sleep(1500);
  await page.locator('.univers-kort .borg .uk').first().click();
  const opened = await page.waitForSelector('.kortlag.vis', { timeout: 9000 }).then(
    () => true,
    () => false,
  );
  check('chromium: the gate opens a map whose page is slow to come', opened, troubles);
  await visitor.close();
  line.closeAllConnections();
  line.close();
};

const crown = async (browser, tag, options) => {
  const { context, page } = await fresh(browser, options);
  await page.waitForSelector('.by-chip');
  const at = await page.evaluate(() => {
    const { offsetTop, offsetHeight, offsetLeft, offsetWidth } =
      document.querySelector('main > .logo');
    const chip = document.querySelector('.by-chip').getBoundingClientRect();
    const roofs = [...document.querySelectorAll('.univers-kort > li > .hus .facade use')].map(
      use => {
        const drawn = use.getBBox();
        const screen = use.getScreenCTM();
        return screen.d * drawn.y + screen.f;
      },
    );
    return {
      logo: [offsetTop, offsetTop + offsetHeight].map(Math.round),
      middle: Math.round(offsetLeft + offsetWidth / 2 - innerWidth / 2),
      chip: [chip.top, chip.bottom].map(Math.round),
      roofs: roofs.length,
      roof: Math.round(Math.min(...roofs)),
    };
  });
  await context.close();
  return { tag, at, low: Math.max(at.logo[1], at.chip[1]) };
};

const crownClear = async (browser, engine) => {
  for (const [width, height] of [
    [1024, 600],
    [1313, 616],
    [1366, 650],
    [1366, 690],
    [1280, 720],
    [1536, 730],
    [1440, 760],
  ]) {
    const { tag, at, low } = await crown(browser, `${engine} ${width}x${height}`, {
      viewport: { width, height },
    });
    check(
      `${tag}: the logo and the chip clear every roof`,
      at.roofs >= 11 && low <= at.roof,
      JSON.stringify(at),
    );
  }
};

const boardAir = page =>
  page.evaluate(() => {
    const pen = document.createElement('canvas').getContext('2d');
    const rowsOf = board => {
      const rows = new Map();
      const texts = document.createTreeWalker(board, NodeFilter.SHOW_TEXT);
      while (texts.nextNode())
        [...texts.currentNode.data].forEach((letter, i) => {
          const range = document.createRange();
          range.setStart(texts.currentNode, i);
          range.setEnd(texts.currentNode, i + 1);
          const box = range.getBoundingClientRect();
          if (!box.width) return;
          const top = Math.round(box.top);
          const row = rows.get(top) ?? { text: '', top: box.top, left: box.left, right: 0 };
          row.text += letter;
          if (letter.trim()) row.right = box.right;
          rows.set(top, row);
        });
      return [...rows.values()];
    };
    return [...document.querySelectorAll('.gade .hus span')].map(board => {
      const { fontWeight, fontSize, fontFamily } = getComputedStyle(board);
      pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
      const box = board.getBoundingClientRect();
      const rows = rowsOf(board);
      const ink = rows.map(row => {
        const { fontBoundingBoxAscent, actualBoundingBoxAscent, actualBoundingBoxDescent } =
          pen.measureText(row.text);
        const line = row.top + fontBoundingBoxAscent;
        return [line - actualBoundingBoxAscent, line + actualBoundingBoxDescent];
      });
      const above = Math.min(...ink.map(([top]) => top)) - box.top;
      const below = box.bottom - Math.max(...ink.map(([, bottom]) => bottom));
      const beside = Math.min(...rows.flatMap(row => [row.left - box.left, box.right - row.right]));
      return {
        text: board.textContent.trim().slice(0, 12),
        rows: rows.length,
        air: +Math.min(above, below).toFixed(1),
        share: +(Math.min(above, below) / box.height).toFixed(3),
        beside: +beside.toFixed(1),
      };
    });
  });

const boards = async (browser, engine) => {
  const { context, page } = await fresh(browser, desktop);
  await page.evaluate(() => document.fonts.ready);
  const high = await boardAir(page);
  const usual = Math.min(...high.map(board => board.share));
  for (const [width, height] of [
    [1366, 650],
    [1313, 616],
    [1024, 600],
    [844, 390],
    [667, 375],
  ]) {
    await page.setViewportSize({ width, height });
    await sleep(400);
    const low = await boardAir(page);
    const tight = low.filter(
      ({ rows, share, air, beside }) => rows > 3 || air < 4 || beside < 3 || share < usual * 0.7,
    );
    check(
      `${engine} ${width}x${height}: every text on a house has air on its board`,
      low.length === high.length && !tight.length,
      JSON.stringify([usual, tight]),
    );
  }
  await context.close();
};

const crownResized = async (browser, engine) => {
  const { context, page } = await fresh(browser, desktop);
  await page.waitForSelector('.by-chip');
  await walkToDoor(page, '.h-taarnet', true);
  const seen = [];
  for (const height of [800, 770, 766, 740, 700, 740, 766, 770, 800]) {
    await page.setViewportSize({ width: 1280, height });
    await sleep(500);
    seen.push(
      await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const logo = document.querySelector('main > .logo');
        const chip = rect('.by-chip');
        const walker = rect('.bollenaut');
        const door = rect('.h-taarnet .doerblad');
        return {
          crown: [logo.offsetLeft, logo.offsetTop, logo.offsetWidth, chip.left, chip.top].join(),
          off: Math.abs(walker.left + walker.width / 2 - door.left - door.width / 2),
        };
      }),
    );
  }
  const crowns = seen.map(at => at.crown);
  const [high, , low] = crowns;
  check(
    `${engine}: a window that is made lower moves the logo and the chip once, and back again`,
    high !== low &&
      crowns.join('|') === [high, high, low, low, low, low, low, high, high].join('|'),
    crowns.join(' | '),
  );
  check(
    `${engine}: the walker stays at his door meanwhile`,
    seen.every(at => at.off <= 3),
    seen.map(at => at.off.toFixed(1)).join(),
  );
  await context.close();
};

const crownStays = async (browser, tag, options, logo, chip) => {
  const { at } = await crown(browser, tag, options);
  const near = (a, b) => a.every((value, i) => Math.abs(value - b[i]) <= 1);
  check(
    `${tag}: the logo and the chip hang in the middle, where they always have`,
    near(at.logo, logo) && near(at.chip, chip) && Math.abs(at.middle) <= 1,
    JSON.stringify(at),
  );
};

const phone = { ...devices['iPhone 13'] };
const desktop = { viewport: { width: 1440, height: 900 } };
const inChrome = async () => {
  const chrome = await chromium.launch();
  await games(chrome, desktop, 'chromium 1440', false);
  await scrollFade(chrome, { viewport: { width: 1440, height: 600 } }, 'chromium 1440', false);
  await cheeseTotal(chrome);
  await footerHidden(chrome);
  await tooltip(chrome);
  await privacyFade(chrome);
  await sizes404(chrome, 'chromium', desktop);
  await holdsStill(chrome, 'chromium');
  await bagShift(chrome, 'chromium');
  await mapOnASlowLine(chrome);
  await crownClear(chrome, 'chromium');
  await crownResized(chrome, 'chromium');
  await boards(chrome, 'chromium');
  await crownStays(chrome, 'chromium 1440x900', desktop, [13, 158], [174, 213]);
  await chrome.close();
};

const inSafari = async () => {
  const safari = await webkit.launch();
  for (const [width, height] of [
    [667, 331],
    [844, 340],
    [932, 378],
  ])
    await landscape(safari, 'webkit', width, height);
  await thanks(safari, phone, 'webkit iphone', true);
  await scrollFade(safari, phone, 'webkit iphone', true);
  await touchTargets(safari);
  await codeLink(safari);
  await boards(safari, 'webkit');
  const upright = { ...phone, viewport: { width: 390, height: 844 } };
  await crownStays(safari, 'webkit 390x844', upright, [10, 108], [122, 166]);
  await sizes404(safari, 'webkit iphone', phone);
  await holdsStill(safari, 'webkit');
  await bagShift(safari, 'webkit');
  await safari.close();
};

await Promise.all([inChrome(), inSafari()]);
finish();

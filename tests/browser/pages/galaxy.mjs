import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8795').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'natbyg');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
let ok = 0,
  fail = 0,
  current = '';
const counts = {};
const SCENE_CHECKS = 115;
const check = (name, passed, info = '') => {
  counts[current] = (counts[current] || 0) + 1;
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const open = async (browser, options, label, noWebgl = false) => {
  const context = await browser.newContext(options);
  if (noWebgl || process.env.NO_WEBGL) await context.addInitScript(() => (window.__noWebgl = true));
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
    if (window.__noWebgl) {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return /webgl/.test(kind) ? null : original.call(this, kind, ...rest);
      };
    }
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  });
  await context.route(/\/galaksen\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': POLICY },
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  page.on('response', r => {
    if (r.status() >= 400 && !r.url().includes('/api/')) errors.push(r.status() + ' ' + r.url());
  });
  page.__errors = errors;
  return { context, page, errors };
};

const fallbackSuite = async (page, label, errors) => {
  const list = page.locator('#uden-webgl');
  check(label + ' fallback list shown', await list.isVisible());
  check(label + ' fallback text', (await list.textContent()).includes('Galaksen kræver WebGL'));
  check(
    label + ' fallback links to map',
    (await list.locator('.fald-top a').getAttribute('href')).endsWith('/kort/'),
  );
  const { cards, rings, places } = await page.evaluate(async () => {
    const { steder } = await import('/kort/js/places/place-data.js');
    const link = (card, start) => card.querySelector(`a[href^="${start}"]`)?.getAttribute('href');
    return {
      cards: [...document.querySelectorAll('.fald-kort')].map(card => ({
        slug: card.id.slice(2),
        map: link(card, '/kort/#'),
        tower: link(card, '/taarnet/#'),
      })),
      rings: [...document.querySelectorAll('#fald-ringe > section')].map(ring => ({
        name: ring.querySelector('h3').textContent,
        places: ring.querySelectorAll('.fald-kort').length,
      })),
      places: steder.filter(({ besog }) => besog[0].bmo != null).map(({ slug }) => slug),
    };
  });
  check(
    label + ' fallback holds a card for every place',
    cards
      .map(({ slug }) => slug)
      .sort()
      .join() === places.sort().join(),
    `${cards.length} of ${places.length}`,
  );
  check(
    label + ' fallback cards link to the map and the tower',
    cards.every(
      ({ slug, map, tower }) => map === `/kort/#${slug}` && tower === `/taarnet/#${slug}`,
    ),
  );
  check(
    label + ' fallback is told ring by ring',
    rings.length > 8 && rings.every(ring => ring.name && ring.places > 0),
    JSON.stringify(rings.slice(0, 4)),
  );
  check(
    label + ' fallback drawing has a dot for every place',
    (await list.locator('#fald-galakse svg circle').count()) === places.length + rings.length + 1,
  );
  check(
    label + ' fallback keeps the cookie link',
    await list.locator('.fod [data-samtykke]').isVisible(),
  );
  await page.goto(`${BASE}/`);
  await page.goto(`${BASE}/galaksen/#hart`);
  await page.waitForSelector('#n-hart');
  check(
    label + ' fallback: a linked place is shown at once',
    await page.evaluate(() => {
      const { top, bottom } = document.querySelector('#n-hart').getBoundingClientRect();
      return document.activeElement.id === 'n-hart' && top >= 0 && bottom <= innerHeight;
    }),
  );
  check(
    label + ' fallback hides the scene and the sheets',
    !(await page.locator('#galakse').isVisible()) && !(await page.locator('.bund').isVisible()),
  );
  check(label + ' lost-context card stays hidden', !(await page.locator('#tabt').isVisible()));
  const toggle = page.locator('.sm-knap');
  check(label + ' menu button is there', await toggle.isVisible());
  await toggle.click();
  await page.waitForTimeout(300);
  check(
    label + ' menu opens with its entries',
    (await page.locator('.sm-kort a').count()) >= 5 &&
      (await toggle.getAttribute('aria-expanded')) === 'true',
  );
  await page.keyboard.press('Escape');
  check(
    label + ' menu closes with Escape',
    (await toggle.getAttribute('aria-expanded')) === 'false',
  );
  check(
    label + ' fallback: no content policy violations',
    (await page.evaluate(() => window.__csp)).length === 0,
  );
  check(label + ' fallback: no page errors', errors.length === 0, errors.join(' / '));
};

const guarded = async (page, action) => {
  const kept = await page.evaluate(() => window.__csp.length),
    errors = page.__errors,
    known = errors.length;
  await action();
  await sleep(150);
  await page.evaluate(count => (window.__csp.length = count), kept);
  errors.length = known;
};

const ready = async page => {
  await page.goto(`${BASE}/galaksen/`);
  await page.waitForFunction(
    () =>
      Number(document.querySelector('#galakse')?.dataset.planeter) > 0 ||
      !document.querySelector('#uden-webgl').hidden,
    null,
    { timeout: 30000 },
  );
  return Number(await page.locator('#galakse').getAttribute('data-planeter')) > 0;
};

const valgt = page => page.locator('#galakse').getAttribute('data-valgt');

const compactView = page => page.evaluate(() => innerWidth < 700 || innerHeight <= 520);

const openSearch = async page => {
  if (await compactView(page)) {
    if ((await page.locator('#sog-knap').getAttribute('aria-expanded')) !== 'true')
      await page.click('#sog-knap');
    await page.waitForTimeout(250);
  }
};

const pickHart = async page => {
  await openSearch(page);
  await page.fill('#sog-felt', 'Hart');
  await page.waitForSelector('#forslag button[data-slug="hart"]');
  await page.evaluate(() => (window.__rest = null));
  await page.click('#forslag button[data-slug="hart"]');
};

const settled = page =>
  page.waitForFunction(
    () => {
      const mark = document.querySelector('.maerke.valgt');
      if (!mark || Number(mark.style.opacity) === 0) return false;
      const box = mark.getBoundingClientRect(),
        now = [box.left + box.width / 2, box.top],
        before = window.__rest,
        card = document.querySelector('#sted'),
        left = card && !card.hidden ? card.getBoundingClientRect().left : 0,
        centre = left > innerWidth / 2 ? left / 2 : innerWidth / 2;
      window.__rest = now;
      return (
        Boolean(before) &&
        Math.abs(now[0] - centre) < 30 &&
        Math.hypot(now[0] - before[0], now[1] - before[1]) < 1.5
      );
    },
    null,
    { timeout: 40000, polling: 500 },
  );

const markerState = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.maerke')]
      .filter(n => Number(n.style.opacity) > 0)
      .map(n => n.textContent + n.style.transform)
      .join('|'),
  );

const markerPositions = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.ring-navn')]
      .filter(n => Number(n.style.opacity) > 0.05)
      .map(n => {
        const box = n.getBoundingClientRect();
        return [n.textContent, Math.round(box.left + box.width / 2), Math.round(box.top)];
      }),
  );

const sameView = (before, now) => {
  const shared = before.filter(m => now.some(n => n[0] === m[0]));
  return (
    shared.length >= 3 &&
    shared.every(m => {
      const n = now.find(x => x[0] === m[0]);
      return Math.abs(n[1] - m[1]) <= 6 && Math.abs(n[2] - m[2]) <= 6;
    })
  );
};

const waitForView = async (page, before) => {
  for (let i = 0; i < 50; i++) {
    if (sameView(before, await markerPositions(page))) return true;
    await page.waitForTimeout(500);
  }
  return false;
};

const stableMarkers = async page => {
  let last = await markerPositions(page);
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(500);
    const now = await markerPositions(page);
    if (sameView(last, now) && now.length === last.length) return now;
    last = now;
  }
  return last;
};

const overlap = (a, b) =>
  a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;

const rectOf = (page, selector) =>
  page.evaluate(sel => {
    const node = document.querySelector(sel);
    if (!node) return null;
    const box = node.getBoundingClientRect();
    return {
      left: box.left,
      right: box.right,
      top: box.top,
      bottom: box.bottom,
      width: box.width,
      height: box.height,
    };
  }, selector);

const visibleLabels = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.maerke, .ring-navn')]
      .filter(node => Number(node.style.opacity) > 0.05)
      .map(node => {
        const box = node.getBoundingClientRect();
        return {
          text: node.textContent,
          left: box.left,
          right: box.right,
          top: box.top,
          bottom: box.bottom,
          selected: node.classList.contains('valgt'),
        };
      }),
  );

const hudBoxes = page =>
  page.evaluate(() =>
    [
      '#topbar .hjem',
      '#topbar h1',
      '#topbar .sog',
      '#topbar .sm',
      '#sted',
      '#forklaring',
      '.knapper',
      '.fod',
    ]
      .map(sel => {
        const node = document.querySelector(sel);
        if (!node || node.hidden) return null;
        const box = node.getBoundingClientRect();
        return box.width > 0 && box.height > 0
          ? { sel, left: box.left, right: box.right, top: box.top, bottom: box.bottom }
          : null;
      })
      .filter(Boolean),
  );

const labelsClear = async (page, label, name, skip = []) => {
  const labels = await visibleLabels(page),
    boxes = (await hudBoxes(page)).filter(box => !skip.includes(box.sel)),
    hits = [];
  for (const mark of labels)
    for (const box of boxes) if (overlap(mark, box)) hits.push(`${mark.text} under ${box.sel}`);
  check(
    label + ' ' + name + ': no label under a surface',
    hits.length === 0,
    hits.slice(0, 4).join(),
  );
};

const lastLineWords = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#forklaring p > span:last-child')].map(node => {
      const text = node.firstChild,
        words = [];
      let at = 0;
      for (const word of text.textContent.split(/(\s+)/)) {
        if (word.trim()) {
          const range = document.createRange();
          range.setStart(text, at);
          range.setEnd(text, at + word.length);
          words.push(Math.round(range.getBoundingClientRect().top));
        }
        at += word.length;
      }
      const lastTop = words[words.length - 1];
      return words.filter(top => top === lastTop).length;
    }),
  );

const touchDrag = async (client, fingers, steps, dx, dy) => {
  const send = (type, points) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((point, id) => ({ x: point.x, y: point.y, id })),
    });
  await send('touchStart', fingers);
  for (let i = 1; i <= steps; i++)
    await send(
      'touchMove',
      fingers.map(point => ({ x: point.x + (dx * i) / steps, y: point.y + (dy * i) / steps })),
    );
  await send('touchEnd', []);
};

const touchPinch = async (client, centre, from, to, steps) => {
  const send = (type, points) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((point, id) => ({ x: point.x, y: point.y, id })),
    });
  const pair = gap => [
    { x: centre.x - gap / 2, y: centre.y },
    { x: centre.x + gap / 2, y: centre.y },
  ];
  await send('touchStart', pair(from));
  for (let i = 1; i <= steps; i++) await send('touchMove', pair(from + ((to - from) * i) / steps));
  await send('touchEnd', []);
};

const ringReport = page =>
  page.evaluate(() => {
    const rings = [...document.querySelectorAll('.ring-navn:not(.sol)')],
      shown = rings.filter(node => Number(node.style.opacity) > 0.05),
      faint = [...document.querySelectorAll('.maerke')].filter(
        node =>
          !node.classList.contains('valgt') &&
          Number(node.style.opacity) > 0.05 &&
          Number(node.style.opacity) < 0.55,
      );
    return {
      total: rings.length,
      shown: shown.length,
      missing: rings.filter(node => !shown.includes(node)).map(node => node.textContent),
      faint: faint.map(node => node.textContent),
    };
  });

const stopped = (page, ms = 20000) =>
  page.waitForFunction(() => document.querySelector('#galakse').dataset.loeb === 'nej', null, {
    timeout: ms,
    polling: 250,
  });

const phoneSuite = async (browser, label, options, chromiumTouch, shot) => {
  const { context, page, errors } = await open(browser, options, label);
  await ready(page);
  await page.waitForTimeout(3500);
  const width = options.viewport.width,
    height = options.viewport.height;

  check(
    label + ' phone: legend collapsed on load',
    !(await page.locator('#forklaring').isVisible()),
  );
  check(
    label + ' phone: legend pill is the Forklaring button',
    (await page.locator('#forklaring-knap').textContent()) === 'Forklaring',
  );
  check(
    label + ' phone: search field collapsed to an icon',
    !(await page.locator('#sog-felt').isVisible()) && (await page.locator('#sog-knap').isVisible()),
  );
  const icon = await rectOf(page, '#sog-knap');
  check(
    label + ' phone: search icon is a touch target',
    icon.width >= 40 && icon.height >= 40,
    JSON.stringify(icon),
  );
  const pixels = await page.evaluate(() => {
    const canvas = document.querySelector('#laerred');
    return canvas.width / canvas.clientWidth;
  });
  check(label + ' phone: pixel ratio capped at 2', pixels <= 2.01 && pixels >= 1, pixels);
  check(
    label + ' phone: canvas blocks page gestures',
    (await page.evaluate(
      () => getComputedStyle(document.querySelector('#laerred')).touchAction,
    )) === 'none',
  );
  const header = await hudBoxes(page);
  check(
    label + ' phone: header fits the width',
    header
      .filter(box => box.sel.startsWith('#topbar'))
      .every(box => box.right <= width + 0.5 && box.left >= -0.5),
    JSON.stringify(header.filter(box => box.right > width)),
  );
  await labelsClear(page, label, 'overview');
  const rings390 = await ringReport(page);
  check(
    label + ' phone: every ring label survives in the overview',
    rings390.missing.length === 0,
    JSON.stringify(rings390),
  );
  const sunBefore = await page.evaluate(
    () => document.querySelector('.ring-navn.sol').style.opacity,
  );
  check(label + ' phone: the sun is labelled', Number(sunBefore) > 0.5, sunBefore);

  await page.click('#forklaring-knap');
  await page.waitForTimeout(500);
  const legend = await rectOf(page, '#forklaring');
  check(
    label + ' phone: legend sheet at most 45 percent of the height',
    legend.height <= height * 0.45 + 1,
    `${legend.height} of ${height}`,
  );
  check(
    label + ' phone: legend sheet sits at the bottom',
    legend.bottom <= height + 0.5 && legend.top > height * 0.4,
  );
  check(
    label + ' phone: legend button open state',
    (await page.locator('#forklaring-knap').getAttribute('aria-expanded')) === 'true',
  );
  await labelsClear(page, label, 'legend open');
  check(
    label + ' phone: legend lines do not end on a lone word',
    (await lastLineWords(page)).every(count => count >= 2),
    JSON.stringify(await lastLineWords(page)),
  );
  check(
    label + ' phone: legend explains the price tag',
    (await page.locator('#forklaring').textContent()).includes('Prisen står også ved navnet'),
  );
  await page.click('#forklaring-knap');
  check(
    label + ' phone: legend closes with its button',
    !(await page.locator('#forklaring').isVisible()),
  );
  await page.click('#forklaring-knap');
  await page.keyboard.press('Escape');
  check(
    label + ' phone: legend closes with Escape',
    !(await page.locator('#forklaring').isVisible()),
  );
  await page.click('#forklaring-knap');
  await page.mouse.click(width / 2, 150);
  await page.waitForTimeout(200);
  check(
    label + ' phone: legend closes on a tap outside',
    !(await page.locator('#forklaring').isVisible()),
  );
  await page.click('#forklaring-knap');
  const grab = await rectOf(page, '#forklaring .greb');
  await page.mouse.move(grab.left + grab.width / 2, grab.top + 10);
  await page.mouse.down();
  await page.mouse.move(grab.left + grab.width / 2, grab.top + 110, { steps: 6 });
  await page.mouse.up();
  check(
    label + ' phone: legend closes on a swipe down',
    !(await page.locator('#forklaring').isVisible()),
  );

  await page.click('#sog-knap');
  await page.waitForTimeout(300);
  check(label + ' phone: search expands on tap', await page.locator('#sog-felt').isVisible());
  check(
    label + ' phone: search state',
    (await page.locator('#sog-knap').getAttribute('aria-expanded')) === 'true',
  );
  await page.fill('#sog-felt', 'ha');
  await page.waitForSelector('#forslag button');
  await page.waitForTimeout(200);
  const list = await rectOf(page, '#forslag'),
    bar = await rectOf(page, '#topbar .sog');
  check(
    label + ' phone: results sit under the field',
    list.top >= bar.bottom - 1 && list.right <= width + 0.5 && list.left >= -0.5,
    JSON.stringify(list),
  );
  check(
    label + ' phone: results are a short list',
    (await page.locator('#forslag button').count()) <= 6 && list.height < height * 0.5,
  );
  await labelsClear(page, label, 'search open');
  await shot(page, 'iphone-search');
  await page.keyboard.press('Escape');
  check(
    label + ' phone: search collapses on Escape',
    !(await page.locator('#sog-felt').isVisible()),
  );
  await page.click('#sog-knap');
  await page.mouse.click(width / 2, height * 0.45);
  await page.waitForTimeout(250);
  check(
    label + ' phone: search collapses on a tap outside',
    !(await page.locator('#sog-felt').isVisible()),
  );

  await pickHart(page);
  check(label + ' phone: a search result selects the planet', (await valgt(page)) === 'hart');
  check(
    label + ' phone: search collapses after a result',
    !(await page.locator('#sog-felt').isVisible()),
  );
  check(label + ' phone: the HUD sheet is open', await page.locator('#sted').isVisible());
  await settled(page);
  await page.waitForTimeout(500);
  const sheet = await rectOf(page, '#sted'),
    mark = (await visibleLabels(page)).find(item => item.selected);
  check(
    label + ' phone: HUD sheet at the bottom',
    sheet.bottom <= height + 0.5 && sheet.height <= height * 0.45 + 1,
    JSON.stringify(sheet),
  );
  check(label + ' phone: the label shows the price', /kr\.$/.test(mark.text), mark.text);
  const columns = await page.evaluate(() => {
    const tops = sel =>
      [...document.querySelectorAll(sel)].map(node => Math.round(node.getBoundingClientRect().top));
    return {
      labels: tops('#sted dt'),
      values: tops('#sted dd'),
      tilt: getComputedStyle(document.querySelector('#sted')).transform,
    };
  });
  check(
    label + ' phone: Pris, Ost and Besøgt sit on one line',
    new Set(columns.labels).size === 1 &&
      new Set(columns.values).size === 1 &&
      columns.tilt === 'none',
    JSON.stringify(columns),
  );
  const topbarBottom = (await rectOf(page, '#topbar')).bottom;
  check(
    label + ' phone: the label clears the header',
    mark.top >= topbarBottom,
    `${mark.top} ${topbarBottom}`,
  );
  check(
    label + ' phone: the planet label is in the free area above the sheet',
    mark.bottom < sheet.top,
    `${mark.bottom} ${sheet.top}`,
  );
  await labelsClear(page, label, 'planet selected');
  const buttons = await rectOf(page, '.knapper');
  check(
    label + ' phone: bottom buttons stay under the sheet',
    buttons.top >= sheet.bottom - 1 && !overlap(mark, buttons),
  );
  check(
    label + ' phone: the HUD gives way to the legend',
    await (async () => {
      await page.click('#forklaring-knap');
      return (
        (await valgt(page)) === '' &&
        !(await page.locator('#sted').isVisible()) &&
        (await page.locator('#forklaring').isVisible())
      );
    })(),
  );
  await page.click('#forklaring-knap');
  await pickHart(page);
  await settled(page);
  const free = await page.evaluate(() => innerWidth - 12);
  await page.mouse.click(free, 160);
  await page.waitForTimeout(300);
  check(
    label + ' phone: a tap on empty space deselects',
    (await valgt(page)) === '' && !(await page.locator('#sted').isVisible()),
    await valgt(page),
  );
  await pickHart(page);
  await settled(page);
  await page.keyboard.press('Escape');
  check(label + ' phone: HUD closes with Escape', (await valgt(page)) === '');
  await pickHart(page);
  await settled(page);
  const handle = await rectOf(page, '#sted .greb');
  await page.mouse.move(handle.left + handle.width / 2, handle.top + 10);
  await page.mouse.down();
  await page.mouse.move(handle.left + handle.width / 2, handle.top + 110, { steps: 6 });
  await page.mouse.up();
  check(
    label + ' phone: HUD closes on a swipe down',
    (await valgt(page)) === '' && !(await page.locator('#sted').isVisible()),
  );
  check(
    label + ' phone: no page scroll',
    await page.evaluate(() => scrollY === 0 && document.scrollingElement.scrollTop === 0),
  );

  await page.click('#til-solen');
  await page.waitForTimeout(2500);
  await page.touchscreen.tap(width / 2, height * 0.45);
  await page.waitForTimeout(400);
  check(label + ' phone: a touch tap on nothing keeps the overview', (await valgt(page)) === '');

  await page.click('#rundtur');
  await page.waitForFunction(() => document.querySelector('#galakse').dataset.valgt !== '', null, {
    timeout: 8000,
  });
  const stop = await valgt(page);
  await page.mouse.move(width / 2, 140);
  await page.mouse.down();
  await page.mouse.move(width / 2 + 40, 160, { steps: 4 });
  await page.mouse.up();
  check(
    label + ' phone: a touch pauses the tour',
    (await page.locator('#rundtur').textContent()) === 'Fortsæt',
  );
  await sleep(7000);
  check(label + ' phone: a paused tour stays put', (await valgt(page)) === stop);
  await page.click('#rundtur');
  check(
    label + ' phone: the button resumes the tour',
    (await page.locator('#rundtur').textContent()) === 'Stop',
  );
  let next = await valgt(page);
  for (let i = 0; i < 16 && next === stop; i++) {
    await sleep(500);
    next = await valgt(page);
  }
  check(label + ' phone: the resumed tour moves on', next !== stop, `${stop} ${next}`);
  await page.click('#rundtur');
  await page.click('#til-solen');

  if (chromiumTouch) {
    const client = await context.newCDPSession(page);
    await page.waitForTimeout(2500);
    const sun = () => page.evaluate(() => document.querySelector('.ring-navn.sol').style.transform);
    const rings = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.ring-navn')].map(n => n.style.transform).join('|'),
      );
    const before = await rings();
    await touchDrag(client, [{ x: width / 2, y: height * 0.35 }], 8, 0, 120);
    await page.waitForTimeout(800);
    check(label + ' touch: one finger orbits', (await rings()) !== before);
    check(
      label + ' touch: a drag leaves the page where it is',
      await page.evaluate(() => scrollY === 0 && document.scrollingElement.scrollTop === 0),
    );
    await page.click('#til-solen');
    await page.waitForTimeout(2500);
    const near = Number(await page.locator('#galakse').getAttribute('data-afstand'));
    await touchPinch(client, { x: width / 2, y: height * 0.4 }, 80, 240, 8);
    await page.waitForTimeout(2500);
    const closer = Number(await page.locator('#galakse').getAttribute('data-afstand'));
    check(
      label + ' touch: spreading two fingers zooms in',
      closer < near * 0.85,
      `${near} ${closer}`,
    );
    await page.click('#til-solen');
    await page.waitForTimeout(2500);
    const panFrom = await sun();
    await touchDrag(
      client,
      [
        { x: width / 2 - 40, y: height * 0.4 },
        { x: width / 2 + 40, y: height * 0.4 },
      ],
      8,
      70,
      0,
    );
    await page.waitForTimeout(800);
    const panTo = await sun();
    const x = text => Number(/translate\(([-\d.]+)px/.exec(text)[1]);
    check(
      label + ' touch: two fingers pan',
      Math.abs(x(panTo) - x(panFrom)) > 15,
      `${panFrom} ${panTo}`,
    );
    await page.click('#til-solen');
    await page.waitForTimeout(1500);
  }

  await page.waitForTimeout(500);
  await stopped(page, 30000);
  check(label + ' phone: the idle loop stops by itself', true);
  const frozen = await page.locator('#galakse').getAttribute('data-billeder');
  await sleep(1500);
  check(
    label + ' phone: no frames while idle',
    (await page.locator('#galakse').getAttribute('data-billeder')) === frozen,
    frozen,
  );
  check(
    label + ' phone: nothing is drawn after a quiet stop',
    (await page.locator('#galakse').getAttribute('data-loeb')) === 'nej',
  );
  await page.mouse.move(width / 2, 200);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(400);
  check(
    label + ' phone: input restarts the loop',
    (await page.locator('#galakse').getAttribute('data-loeb')) === 'ja' ||
      Number(await page.locator('#galakse').getAttribute('data-billeder')) > Number(frozen),
  );
  check(
    label + ' phone: no content policy violations',
    (await page.evaluate(() => window.__csp)).length === 0,
    JSON.stringify(await page.evaluate(() => window.__csp)),
  );
  check(label + ' phone: no page errors', errors.length === 0, errors.join(' / '));
  await context.close();

  const narrow = await open(browser, { ...options, viewport: { width: 320, height: 640 } }, label);
  await ready(narrow.page);
  await narrow.page.waitForTimeout(3000);
  const narrowBoxes = await hudBoxes(narrow.page);
  check(
    label + ' 320: header fits the width',
    narrowBoxes
      .filter(box => box.sel.startsWith('#topbar'))
      .every(box => box.right <= 320.5 && box.left >= -0.5),
    JSON.stringify(narrowBoxes.filter(box => box.right > 320)),
  );
  const title = await rectOf(narrow.page, '#topbar h1');
  check(label + ' 320: the title stays on one line', title.height < 40, title.height);
  await labelsClear(narrow.page, label, '320 overview');
  const ringNames = (await visibleLabels(narrow.page)).filter(
    item => item.text.length > 2 && !item.selected,
  );
  const ringOverlaps = [];
  ringNames.forEach((a, i) =>
    ringNames.slice(i + 1).forEach(b => overlap(a, b) && ringOverlaps.push(`${a.text}/${b.text}`)),
  );
  check(label + ' 320: labels do not pile up', ringOverlaps.length === 0, ringOverlaps.join());
  await narrow.page.click('#forklaring-knap');
  await narrow.page.waitForTimeout(400);
  const narrowLegend = await rectOf(narrow.page, '#forklaring');
  check(
    label + ' 320: legend sheet at most 45 percent',
    narrowLegend.height <= 640 * 0.45 + 1,
    narrowLegend.height,
  );
  check(
    label + ' 320: legend lines do not end on a lone word',
    (await lastLineWords(narrow.page)).every(count => count >= 2),
    JSON.stringify(await lastLineWords(narrow.page)),
  );
  await narrow.page.click('#forklaring-knap');
  await pickHart(narrow.page);
  await settled(narrow.page);
  await narrow.page.waitForTimeout(400);
  const narrowMark = (await visibleLabels(narrow.page)).find(item => item.selected),
    narrowTop = (await rectOf(narrow.page, '#topbar')).bottom,
    narrowSheet = await rectOf(narrow.page, '#sted');
  check(
    label + ' 320: the Hart label clears the header',
    narrowMark.top >= narrowTop,
    `${narrowMark.top} ${narrowTop}`,
  );
  check(label + ' 320: the Hart label sits above the sheet', narrowMark.bottom < narrowSheet.top);
  await labelsClear(narrow.page, label, '320 planet selected');
  check(
    label + ' 320: no horizontal overflow',
    await narrow.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  check(label + ' 320: no page errors', narrow.errors.length === 0, narrow.errors.join(' / '));
  await narrow.context.close();

  for (const [name, w, h] of [
    ['', 844, 390],
    ['small', 667, 375],
  ]) {
    const land = await open(browser, { ...options, viewport: { width: w, height: h } }, label);
    await ready(land.page);
    await land.page.waitForTimeout(3000);
    const topBoxes = await hudBoxes(land.page);
    check(
      label + ` landscape ${w}: top bar usable`,
      topBoxes
        .filter(box => box.sel.startsWith('#topbar'))
        .every(box => box.right <= w + 0.5 && box.bottom <= 80),
      JSON.stringify(topBoxes),
    );
    check(
      label + ` landscape ${w}: search is an icon`,
      !(await land.page.locator('#sog-felt').isVisible()) &&
        (await land.page.locator('#sog-knap').isVisible()),
    );
    await land.page.click('#forklaring-knap');
    await land.page.waitForTimeout(1000);
    const side = await rectOf(land.page, '#forklaring'),
      row = await rectOf(land.page, '.knapper');
    check(
      label + ` landscape ${w}: legend sheet inside the screen`,
      side.right <= w + 0.5 && side.bottom <= h + 0.5 && side.top >= 50,
      JSON.stringify(side),
    );
    check(
      label + ` landscape ${w}: legend does not cover the buttons`,
      !overlap(side, row),
      JSON.stringify([side, row]),
    );
    await labelsClear(land.page, label, `landscape ${w} legend`);
    await land.page.click('#forklaring-knap');
    await pickHart(land.page);
    await settled(land.page);
    await land.page.waitForTimeout(500);
    const card = await rectOf(land.page, '#sted'),
      pill = (await visibleLabels(land.page)).find(item => item.selected);
    check(
      label + ` landscape ${w}: HUD sheet inside the screen`,
      card.right <= w + 0.5 && card.bottom <= h + 0.5 && card.top >= 50,
      JSON.stringify(card),
    );
    check(
      label + ` landscape ${w}: the planet label is left of the sheet`,
      pill.right < card.left,
      `${pill.right} ${card.left}`,
    );
    await labelsClear(land.page, label, `landscape ${w} planet`);
    if (name === '') await shot(land.page, 'landscape');
    check(
      label + ` landscape ${w}: no page errors`,
      land.errors.length === 0,
      land.errors.join(' / '),
    );
    await land.context.close();
  }

  const calm = await open(browser, { ...options, reducedMotion: 'reduce' }, label);
  await ready(calm.page);
  await calm.page.waitForTimeout(800);
  await stopped(calm.page, 8000);
  const calmFrames = await calm.page.locator('#galakse').getAttribute('data-billeder');
  await sleep(2000);
  check(
    label + ' reduced motion: the loop is stopped after two quiet seconds',
    (await calm.page.locator('#galakse').getAttribute('data-billeder')) === calmFrames &&
      (await calm.page.locator('#galakse').getAttribute('data-loeb')) === 'nej',
    calmFrames,
  );
  await calm.page.click('#rundtur');
  await calm.page.waitForTimeout(700);
  const cut = await calm.page.evaluate(() => {
    const node = document.querySelector('.maerke.valgt');
    if (!node) return null;
    const box = node.getBoundingClientRect();
    return { x: box.left + box.width / 2, op: Number(node.style.opacity) };
  });
  check(
    label + ' reduced motion: the tour starts with a cut',
    cut && cut.op > 0.5 && Math.abs(cut.x - width / 2) < 40,
    JSON.stringify(cut),
  );
  const cutFrom = await valgt(calm.page);
  let cutTo = cutFrom;
  for (let i = 0; i < 16 && cutTo === cutFrom; i++) {
    await sleep(500);
    cutTo = await valgt(calm.page);
  }
  check(label + ' reduced motion: the tour moves on', cutTo !== cutFrom);
  await calm.page.click('#rundtur');
  await stopped(calm.page, 8000);
  check(
    label + ' reduced motion: the loop stops again after a cut',
    (await calm.page.locator('#galakse').getAttribute('data-loeb')) === 'nej',
  );
  check(
    label + ' reduced motion: no page errors',
    calm.errors.length === 0,
    calm.errors.join(' / '),
  );
  await calm.context.close();
};

(async () => {
  const expected = async page =>
    page.evaluate(
      async () =>
        (await import('/kort/steder.js?v=7')).steder.filter(p => p.besog[0].bmo != null).length,
    );

  for (const [label, engine, options, launch] of [
    [
      'chromium desktop',
      chromium,
      { viewport: { width: 1440, height: 900 } },
      {
        args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
      },
    ],
    ['webkit iPhone', webkit, devices['iPhone 13'], {}],
    [
      'chromium Pixel',
      chromium,
      devices['Pixel 7'],
      {
        args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
      },
    ],
  ]) {
    if (process.argv[3] && !label.includes(process.argv[3])) continue;
    const phone = label.includes('iPhone') || label.includes('Pixel'),
      suffix = label.includes('Pixel') ? 'pixel' : phone ? 'iphone' : 'desk',
      shot = (page, name) =>
        suffix === 'pixel'
          ? Promise.resolve()
          : guarded(page, () =>
              page.screenshot({ path: path.join(SHOTS, `galaksen2-${name}.png`) }),
            );
    current = label;
    const browser = await engine.launch(launch);
    const { context, page, errors } = await open(browser, options, label);
    const webgl = await ready(page);
    if (!webgl) {
      check(label + ' WebGL is available', !label.startsWith('chromium'), 'fallback shown');
      await fallbackSuite(page, label, errors);
      if (!label.startsWith('chromium'))
        console.log(`${label}: WebGL missing, ${SCENE_CHECKS} scene checks not run`);
      await shot(page, suffix);
    } else {
      await page.waitForTimeout(3500);
      const count = Number(await page.locator('#galakse').getAttribute('data-planeter'));
      check(label + ' planet count', count === (await expected(page)) && count > 100, count);
      check(label + ' legend exists', (await page.locator('#forklaring p').count()) === 3);
      if (phone) {
        check(label + ' legend closed on phone', !(await page.locator('#forklaring').isVisible()));
        await shot(page, `${suffix}-start`);
        await page.click('#forklaring-knap');
      }
      check(label + ' legend visible', await page.locator('#forklaring').isVisible());
      check(
        label + ' legend button state',
        (await page.locator('#forklaring-knap').getAttribute('aria-expanded')) === 'true',
      );
      const names = await page.evaluate(() =>
        [...document.querySelectorAll('.ring-navn')].map(n => n.textContent),
      );
      check(
        label + ' ring labels',
        names.includes('Resten af Danmark') &&
          names.includes('Verden') &&
          names.includes('Nørrebro'),
        names.join(),
      );
      if (!phone) {
        const report = await ringReport(page);
        check(
          label + ' every ring label survives in the overview',
          report.total > 5 && report.missing.length === 0,
          JSON.stringify(report),
        );
        check(
          label + ' place labels stay readable',
          report.faint.length === 0,
          report.faint.join(),
        );
      }
      await shot(page, phone ? `${suffix}-legend` : `${suffix}-overblik`);
      if (phone) await page.click('#forklaring-knap');

      const overviewBefore = await stableMarkers(page);
      await pickHart(page);
      check(label + ' search selects hart', (await valgt(page)) === 'hart');
      check(
        label + ' focus is on the card after a search pick',
        await page.evaluate(() => document.activeElement === document.querySelector('#sted')),
      );
      check(
        label + ' one main landmark holds the card',
        (await page.locator('main').count()) === 1 &&
          (await page.locator('main #sted').count()) === 1 &&
          (await page.locator('header main, main header').count()) === 0,
      );
      await page.keyboard.press('Escape');
      check(label + ' Escape closes the card', (await valgt(page)) === '');
      check(
        label + ' a click pick then Escape leaves no focus on the search',
        await page.evaluate(
          () =>
            !['sog-felt', 'sog-knap'].includes(document.activeElement && document.activeElement.id),
        ),
      );
      check(
        label + ' Escape empties the search field',
        (await page.locator('#sog-felt').inputValue()) === '',
      );
      check(
        label + ' Escape takes the camera back to the view from before',
        await waitForView(page, overviewBefore),
      );
      await openSearch(page);
      await page.fill('#sog-felt', 'Hart');
      await page.waitForSelector('#forslag button[data-slug="hart"]');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('#galakse').dataset.valgt === 'hart');
      await page.keyboard.press('Escape');
      check(label + ' keyboard pick then Escape closes the card', (await valgt(page)) === '');
      check(
        label + ' keyboard pick then Escape returns focus to the search',
        await page.evaluate(() =>
          ['sog-felt', 'sog-knap'].includes(document.activeElement && document.activeElement.id),
        ),
        await page.evaluate(() => document.activeElement && document.activeElement.id),
      );
      await pickHart(page);
      check(label + ' search selects hart again', (await valgt(page)) === 'hart');
      check(label + ' card name', (await page.locator('#k-navn').textContent()) === 'Hart');
      check(
        label + ' card score text',
        /^BMO-score \d,\d$/.test(await page.locator('#k-score').textContent()),
        await page.locator('#k-score').textContent(),
      );
      check(
        label + ' card price',
        /^\d+(,\d)? kr\.$/.test(await page.locator('#k-pris').textContent()),
      );
      check(
        label + ' map link',
        ((await page.locator('#k-kort').getAttribute('href')) || '').endsWith('/kort/#hart'),
      );
      check(
        label + ' map link text',
        (await page.locator('#k-kort').textContent()) === 'Se på kortet',
      );
      check(
        label + ' review link',
        ((await page.locator('#k-anmeldelse').getAttribute('href')) || '').includes(
          'instagram.com',
        ),
      );
      await settled(page);
      await page.waitForTimeout(400);
      const aim = await page.evaluate(() => {
        const box = document.querySelector('.maerke.valgt').getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.bottom + 30 };
      });
      await shot(page, phone ? `${suffix}-planet` : suffix);
      if (phone) await page.setViewportSize({ width: 320, height: 640 });
      if (phone) {
        await page.waitForTimeout(500);
        await shot(page, suffix === 'iphone' ? '320' : 'pixel-320');
        await page.setViewportSize(options.viewport);
      }

      await page.click('#luk');
      check(label + ' close empties selection', (await valgt(page)) === '');
      check(label + ' close hides card', !(await page.locator('#sted').isVisible()));

      await page.mouse.click(aim.x, aim.y);
      await page.waitForTimeout(300);
      check(label + ' tap on planet selects it', (await valgt(page)) === 'hart', await valgt(page));

      await page.click('#til-solen');
      check(label + ' til solen empties selection', (await valgt(page)) === '');
      check(
        label + ' til solen view',
        (await page.locator('#galakse').getAttribute('data-visning')) === 'overblik',
      );
      await page.waitForTimeout(2500);
      await page.mouse.move(300, 300);
      if (!phone) await page.mouse.wheel(0, 400);
      await page.mouse.down();
      await page.mouse.move(400, 340, { steps: 5 });
      await page.mouse.up();
      check(label + ' drag does not select', (await valgt(page)) === '');

      await page.click('#rundtur');
      await page.waitForFunction(
        () => document.querySelector('#galakse').dataset.valgt !== '',
        null,
        { timeout: 8000 },
      );
      const first = await valgt(page);
      check(
        label + ' tour starts',
        first.length > 0 && (await page.locator('#rundtur').textContent()) === 'Stop',
      );
      let second = first;
      for (let i = 0; i < 16 && second === first; i++) {
        await sleep(500);
        second = await valgt(page);
      }
      check(
        label + ' tour changes selection within eight seconds',
        second !== first,
        `${first} ${second}`,
      );
      await page.click('#rundtur');
      check(label + ' stop label', (await page.locator('#rundtur').textContent()) === 'Rundtur');
      const frozen = await valgt(page);
      await sleep(7500);
      check(label + ' stop ends tour', (await valgt(page)) === frozen);

      const violations = await page.evaluate(() => window.__csp);
      check(
        label + ' no content policy violations',
        violations.length === 0,
        JSON.stringify(violations),
      );
    }
    check(label + ' no page errors', errors.length === 0, errors.join(' / '));
    await context.close();

    if (webgl) {
      const still = await open(browser, { ...options, reducedMotion: 'reduce' }, label);
      await ready(still.page);
      await still.page.waitForTimeout(800);
      await pickHart(still.page);
      await settled(still.page);
      const before = await markerState(still.page);
      await still.page.waitForTimeout(1500);
      const after = await markerState(still.page);
      check(
        label + ' reduced motion keeps planets in place',
        before.length > 20 && before === after,
        before.slice(0, 80),
      );
      check(
        label + ' reduced motion no violations',
        (await still.page.evaluate(() => window.__csp)).length === 0,
      );
      check(
        label + ' reduced motion no page errors',
        still.errors.length === 0,
        still.errors.join(' / '),
      );
      await still.context.close();

      const live = await open(browser, options, label);
      await ready(live.page);
      await live.page.waitForTimeout(3500);
      await openSearch(live.page);
      await live.page.fill('#sog-felt', 'Hart');
      await live.page.waitForSelector('#forslag button[data-slug="hart"]');
      await live.page.click('#forslag button[data-slug="hart"]');
      await settled(live.page);
      const early = await markerState(live.page);
      await live.page.waitForTimeout(2500);
      const late = await markerState(live.page);
      check(label + ' planets orbit without reduced motion', early !== late);
      await live.context.close();

      const keys = await open(browser, options, label);
      await ready(keys.page);
      await keys.page.waitForTimeout(3000);
      const rings = () =>
        keys.page.evaluate(() =>
          [...document.querySelectorAll('.ring-navn')].map(n => n.style.transform).join('|'),
        );
      await keys.page.evaluate(() => document.activeElement.blur());
      let base = await rings();
      for (let i = 0; i < 25; i++) {
        await sleep(700);
        const again = await rings();
        if (again === base) break;
        base = again;
      }
      await openSearch(keys.page);
      await keys.page.focus('#sog-felt');
      await keys.page.keyboard.press('ArrowRight');
      await keys.page.keyboard.press('ArrowRight');
      await keys.page.waitForTimeout(1200);
      check(
        label + ' arrow keys in the search field do not turn the camera',
        (await rings()) === base,
      );
      await keys.page.fill('#sog-felt', 'ha');
      await keys.page.waitForSelector('#forslag button');
      await keys.page.focus('#forslag button');
      await keys.page.keyboard.press('ArrowDown');
      await keys.page.waitForTimeout(800);
      check(
        label + ' arrow keys in the result list do not turn the camera',
        (await rings()) === base,
      );
      await keys.page.keyboard.press('Escape');
      if ((await keys.page.locator('#sog-knap').getAttribute('aria-expanded')) === 'true')
        await keys.page.click('#sog-knap');
      await keys.page.click('.sm-knap');
      await keys.page.waitForTimeout(300);
      await keys.page.keyboard.press('ArrowRight');
      await keys.page.keyboard.press('ArrowLeft');
      await keys.page.waitForTimeout(800);
      check(
        label + ' arrow keys in the site menu do not turn the camera',
        (await rings()) === base,
      );
      await keys.page.keyboard.press('Escape');
      const sheetKeys = await keys.page.evaluate(() =>
        ['#sted', '#forklaring'].map(selector => {
          const event = new KeyboardEvent('keydown', {
            key: 'ArrowDown',
            bubbles: true,
            cancelable: true,
          });
          document.querySelector(selector).dispatchEvent(event);
          return event.defaultPrevented;
        }),
      );
      check(
        label + ' arrow keys in a sheet are left to the sheet',
        sheetKeys.every(prevented => !prevented),
        JSON.stringify(sheetKeys),
      );
      await keys.page.evaluate(() => document.activeElement.blur());
      await keys.page.mouse.move(5, 5);
      await keys.page.keyboard.press('ArrowRight');
      await keys.page.keyboard.press('ArrowRight');
      await keys.page.waitForTimeout(1200);
      check(label + ' arrow keys on the page still turn the camera', (await rings()) !== base);

      await keys.page.evaluate(() => {
        const canvas = document.querySelector('#laerred'),
          gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        window.__lose = gl.getExtension('WEBGL_lose_context');
        window.__lose.loseContext();
      });
      await keys.page.waitForSelector('#tabt', { state: 'visible', timeout: 5000 });
      check(
        label + ' lost context: the card says the galaxy went out',
        (await keys.page.locator('#tabt h2').textContent()) ===
          'Galaksen gik ud, genindlæs siden' &&
          (await keys.page.locator('#genindlaes').isVisible()),
      );
      await keys.page.waitForTimeout(500);
      check(
        label + ' lost context: the loop is stopped',
        (await keys.page.locator('#galakse').getAttribute('data-loeb')) === 'nej',
      );
      const listed = await keys.page.evaluate(() => ({
        places: document.querySelectorAll('#fald-ringe .fald-kort').length,
        list: document.querySelector('#uden-webgl').getBoundingClientRect().top,
        card: document.querySelector('#tabt').getBoundingClientRect().bottom,
      }));
      check(
        label + ' lost context: every place is listed under the message',
        listed.places === (await expected(keys.page)) &&
          listed.list >= listed.card - 1 &&
          (await keys.page.locator('#uden-webgl').isVisible()) &&
          !(await keys.page.locator('#galakse').isVisible()),
        JSON.stringify(listed),
      );
      await keys.page.evaluate(() => window.__lose.restoreContext());
      await keys.page.waitForSelector('#tabt', { state: 'hidden', timeout: 5000 });
      await keys.page.waitForTimeout(1500);
      check(
        label + ' restored context: the list is gone and the galaxy is back',
        !(await keys.page.locator('#uden-webgl').isVisible()) &&
          (await keys.page.locator('#laerred').isVisible()) &&
          (await keys.page.locator('.knapper').isVisible()),
      );
      check(
        label + ' restored context: the loop runs again',
        (await keys.page.locator('#galakse').getAttribute('data-loeb')) === 'ja',
      );
      check(
        label + ' restored context: the sun label is back',
        await keys.page.evaluate(
          () => Number(document.querySelector('.ring-navn.sol').style.opacity) > 0.5,
        ),
      );
      check(
        label + ' keys and lost context: no violations',
        (await keys.page.evaluate(() => window.__csp)).length === 0,
      );
      check(
        label + ' keys and lost context: no page errors',
        keys.errors.length === 0,
        keys.errors.join(' / '),
      );
      await keys.context.close();
    }
    if (webgl && !label.includes('Pixel')) {
      const bare = await open(browser, options, label, true);
      await ready(bare.page);
      await fallbackSuite(bare.page, `${label} without WebGL`, bare.errors);
      await bare.context.close();
    }
    if (webgl && phone) await phoneSuite(browser, label, options, label.includes('Pixel'), shot);
    await browser.close();
  }
  for (const [name, count] of Object.entries(counts)) console.log(`${name}: ${count} checks`);
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

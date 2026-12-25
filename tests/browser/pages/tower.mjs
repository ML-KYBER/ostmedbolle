import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS, SITE } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8904').replace(/\/$/, '');
const ONLY = process.argv[3];
const SHOTS = path.join(RESULTS, 'byg7/wp96a');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const GL = {
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
};
const WIDTHS = [
  [320, 640],
  [393, 852],
  [768, 1024],
  [1440, 900],
];

let ok = 0,
  fail = 0,
  current = '';
const counts = {};
const check = (name, passed, info = '') => {
  counts[current] = (counts[current] || 0) + 1;
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const site = file => import(pathToFileURL(path.join(SITE, file)).href);

const grade = value => value.toFixed(1).replace('.', ',');

const open = async (browser, options, extra = {}) => {
  const context = await browser.newContext(options);
  await context.addInitScript(
    ({ noWebgl, seeds, stubs }) => {
      window.__csp = [];
      if (stubs.includes('audio')) {
        window.__sounds = 0;
        for (const kind of ['OscillatorNode', 'AudioBufferSourceNode']) {
          const proto = window[kind]?.prototype;
          if (!proto) continue;
          const original = proto.start;
          proto.start = function (...rest) {
            window.__sounds++;
            return original.apply(this, rest);
          };
        }
      }
      if (stubs.includes('share')) {
        window.__shared = null;
        Object.defineProperty(navigator, 'canShare', {
          configurable: true,
          value: data => Boolean(data && data.files && data.files.length),
        });
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async data => {
            const out = { title: data.title, text: data.text, url: data.url };
            const file = data.files && data.files[0];
            if (file) {
              const bytes = new Uint8Array(await file.arrayBuffer());
              let binary = '';
              for (let i = 0; i < bytes.length; i += 8192)
                binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
              const picture = await createImageBitmap(file);
              out.file = {
                name: file.name,
                type: file.type,
                size: file.size,
                sig: Array.from(bytes.slice(0, 8)),
                w: picture.width,
                h: picture.height,
                b64: btoa(binary),
              };
            }
            window.__shared = out;
          },
        });
      }
      if (stubs.includes('abort')) {
        window.__shareCalls = 0;
        window.__copied = null;
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async () => {
            window.__shareCalls++;
            throw new DOMException('cancelled', 'AbortError');
          },
        });
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async text => {
              window.__copied = text;
            },
          },
        });
      }
      if (stubs.includes('gate')) {
        const resume = AudioContext.prototype.resume;
        window.__resumeCalls = [];
        AudioContext.prototype.resume = function () {
          const active = navigator.userActivation ? navigator.userActivation.isActive : true;
          window.__resumeCalls.push(active);
          return active ? resume.call(this) : new Promise(() => {});
        };
      }
      if (stubs.includes('copy')) {
        window.__copied = null;
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async text => {
              window.__copied = text;
            },
          },
        });
      }
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(
          `${e.violatedDirective} ${e.blockedURI} ${e.sourceFile || ''}:${e.lineNumber || 0} ${(e.sample || '').slice(0, 60)}`,
        ),
      );
      if (noWebgl) {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
          return /webgl/.test(kind) ? null : original.call(this, kind, ...rest);
        };
      }
      if (location.protocol === 'about:') return;
      const put = (key, value) => {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
      };
      put('bmo-rum', '1');
      put('bmo-by', '1');
      put('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      for (const [key, value] of Object.entries(seeds)) put(key, value);
    },
    { noWebgl: Boolean(extra.noWebgl), seeds: extra.seeds || {}, stubs: extra.stubs || '' },
  );
  await context.route(/\/taarnet\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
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

const ready = async (page, hash = '') => {
  await page.goto(`${BASE}/taarnet/${hash}`);
  await page.waitForFunction(
    () =>
      Number(document.querySelector('#taarn')?.dataset.nicher) > 0 ||
      !document.querySelector('#uden-webgl').hidden,
    null,
    { timeout: 40000 },
  );
  await page.waitForTimeout(600);
  return Number(await page.locator('#taarn').getAttribute('data-nicher')) > 0;
};

const attr = (page, name) => page.locator('#taarn').getAttribute(`data-${name}`);

const jump = async (page, index) => {
  await page.evaluate(i => {
    const tower = window.bolletaarn;
    tower.walker.goTo(tower.layout.slotOf(i), { instant: true });
  }, index);
  await page.waitForFunction(i => window.bolletaarn.page.focusIndex === i, index, {
    timeout: 8000,
  });
  await page.waitForTimeout(250);
};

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

const linesOf = (page, selector) =>
  page.evaluate(sel => {
    const shown = node => {
      const box = node.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== 'hidden';
    };
    return [...document.querySelectorAll(sel)].filter(shown).map(node => {
      const words = [],
        walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        let at = 0;
        for (const word of text.textContent.split(/(\s+)/)) {
          if (word.trim()) {
            const range = document.createRange();
            range.setStart(text, at);
            range.setEnd(text, at + word.length);
            const box = range.getClientRects()[0];
            if (box) words.push(box.top);
          }
          at += word.length;
        }
      }
      words.sort((a, b) => a - b);
      const lines = [];
      for (const top of words) {
        if (lines.length && top - lines[lines.length - 1].top < 8) lines[lines.length - 1].count++;
        else lines.push({ top, count: 1 });
      }
      return { text: node.textContent.trim().slice(0, 40), lines: lines.map(line => line.count) };
    });
  }, selector);

const orphans = async (page, selector) =>
  (await linesOf(page, selector))
    .filter(item => item.lines.length > 1 && item.lines.some(count => count < 2))
    .map(item => `${item.text} ${JSON.stringify(item.lines)}`);

const smallTargets = (page, minimum = 43.5) =>
  page.evaluate(min => {
    const skip = '#alle, .usynlig, #consent, [data-samtykke-kort], .sm-kort a';
    return [...document.querySelectorAll('button, a[href], input, [role="button"], [tabindex="0"]')]
      .filter(node => !node.closest(skip))
      .filter(node => {
        const box = node.getBoundingClientRect(),
          style = getComputedStyle(node);
        return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && !node.inert;
      })
      .filter(node => {
        const box = node.getBoundingClientRect();
        return Math.min(box.width, box.height) < min;
      })
      .map(node => {
        const box = node.getBoundingClientRect();
        return `${node.tagName}#${node.id}.${node.className} ${Math.round(box.width)}x${Math.round(box.height)}`;
      });
  }, minimum);

const overlaps = (a, b) =>
  a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;

const noIssues = (name, page, errors) => {
  return page
    .evaluate(() => window.__csp)
    .then(csp => {
      check(name + ': no policy violations', csp.length === 0, csp.join(' / '));
      check(name + ': no page errors', errors.length === 0, errors.join(' / '));
    });
};

const cardChecks = async (page, label, niche) => {
  const card = page.locator('#sted');
  check(label + ' card is open', await card.isVisible());
  check(label + ' card name', (await page.locator('#k-navn').textContent()) === niche.name);
  check(label + ' card district', (await page.locator('#k-by').textContent()) === niche.area);
  check(
    label + ' card total',
    (await page.locator('#k-score').textContent()) === `BMO-score ${grade(niche.total)}`,
  );
  const grades = await page.locator('.karakterer strong').allTextContents();
  check(
    label + ' card three grades',
    grades.length === 3 &&
      grades[0] === (Number.isFinite(niche.bun) ? grade(niche.bun) : 'ikke oplyst') &&
      grades[1] === (Number.isFinite(niche.butter) ? grade(niche.butter) : 'ikke oplyst') &&
      grades[2] === (Number.isFinite(niche.cheese) ? grade(niche.cheese) : 'ikke oplyst'),
    grades.join('|'),
  );
  check(
    label + ' card cheese',
    (await page.locator('#k-ost').textContent()) === (niche.cheeseType ?? 'ikke oplyst'),
  );
  const price = await page.locator('#k-pris').textContent();
  check(
    label + ' card price',
    niche.price == null ? price === 'ikke oplyst' : price === `${niche.price} kr.`,
    price,
  );
  check(
    label + ' card date',
    /^\d{1,2}\. [a-zæøå]+ \d{4}$/.test(await page.locator('#k-dato').textContent()),
  );
  check(label + ' card closed tag', (await page.locator('#k-lukket').isVisible()) === niche.closed);
  const earlier = await page.locator('#k-tidligere li').count();
  check(label + ' card earlier visits', earlier === niche.earlier.length, String(earlier));
  check(
    label + ' link to the map',
    (await page.locator('#k-kort').getAttribute('href')) === `/kort/#${niche.slug}`,
  );
  check(
    label + ' link to the galaxy',
    (await page.locator('#k-galakse').getAttribute('href')) === `/galaksen/#${niche.slug}`,
  );
  const review = page.locator('#k-anmeldelse');
  check(
    label + ' link to the post',
    (await review.getAttribute('href')) === niche.link &&
      (await review.getAttribute('target')) === '_blank' &&
      /noopener/.test(await review.getAttribute('rel')),
  );
  check(
    label + ' card is in the hash and on the stage',
    (await attr(page, 'kort')) === niche.slug && (await attr(page, 'fokus')) === niche.slug,
  );
};

const guessSeed = async () => {
  const { encodeSeed } = await site('bag/bake/seed.js');
  const { DEFAULTS } = await site('bag/bake/options.js');
  return encodeSeed({ ...DEFAULTS, dough: 2, proof: 7, minutes: 18, butter: 2, cheese: 1 });
};

const mainSuite = async (browser, label, options, shot, data) => {
  const phone = options.isMobile || false;
  const { niches, expected } = data;
  const { context, page, errors } = await open(browser, options);
  const webgl = await ready(page);
  check(label + ' WebGL is on', webgl);
  if (!webgl) return context.close();

  check(
    label + ' as many niches as places',
    (await attr(page, 'nicher')) === String(expected) && niches.length === expected,
    `${await attr(page, 'nicher')} / ${expected}`,
  );
  check(
    label + ' the screen reader list holds every niche',
    (await page.locator('#alle li').count()) === expected,
  );
  const hidden = await rectOf(page, '#alle');
  check(label + ' the list is not seen', hidden.width <= 2 && hidden.height <= 2);
  check(
    label + ' robots meta keeps the page out',
    (await page.locator('meta[name=robots]').getAttribute('content')) === 'noindex',
  );
  check(
    label + ' the title says Bolletårnet',
    (await page.locator('h1').textContent()) === 'Bolletårnet',
  );
  check(
    label + ' the start shows no plate at the door',
    !(await page.locator('#plade').isVisible()),
  );
  check(
    label + ' step down is off at the door',
    (await page.locator('#trin-ned').getAttribute('aria-disabled')) === 'true',
  );
  await shot(page, 'start');

  const lowest = niches[0],
    highest = niches[niches.length - 1],
    twoVisits = niches.find(niche => niche.earlier.length),
    closed = niches.find(niche => niche.closed);
  const look = [
    ['lowest', lowest, 'laveste'],
    ['highest', highest, 'hoejeste'],
    ['two visits', twoVisits, 'to-besog'],
    ['closed', closed, 'lukket'],
  ];
  for (const [name, niche, file] of look) {
    await jump(page, niche.index);
    const plate = page.locator('#plade'),
      name1 = `${label} ${name}`;
    check(name1 + ' plate is shown', await plate.isVisible());
    check(
      name1 + ' plate holds the place and the total',
      (await page.locator('#plade-navn').textContent()) === niche.name &&
        (await page.locator('#plade-score').textContent()) === grade(niche.total),
    );
    const box = await rectOf(page, '#plade'),
      size = page.viewportSize();
    if (phone)
      check(
        name1 + ' plate stands in the calm lowest fifth',
        box.top >= size.height * 0.74 && box.bottom <= size.height,
        JSON.stringify(box),
      );
    else {
      const walkerX = size.width / 2;
      check(
        name1 + ' plate stands near him',
        Math.abs((box.left + box.right) / 2 - walkerX) < 140 &&
          box.top > size.height * 0.55 &&
          box.top < size.height * 0.85,
        JSON.stringify(box),
      );
    }
    await shot(page, 'plade-' + file);
    await plate.click();
    await page.waitForTimeout(700);
    await cardChecks(page, name1, niche);
    const card = await rectOf(page, '#sted'),
      focus = await page.evaluate(i => window.bolletaarn.scene.screenOf(i), niche.index);
    const lifted = await page.evaluate(() => document.querySelector('#taarn').style.transform);
    const reach = focus.scale * 0.28,
      bunBox = { top: focus.y - reach, bottom: focus.y + reach };
    const shift = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(lifted);
    const dy = shift ? Number(shift[2]) : 0,
      dx = shift ? Number(shift[1]) : 0;
    const seen = {
      left: focus.x + dx - reach,
      right: focus.x + dx + reach,
      top: bunBox.top + dy,
      bottom: bunBox.bottom + dy,
    };
    check(
      name1 + ' the bun stays in sight beside the card',
      !overlaps(seen, card) && seen.top > 60 && seen.left > 0 && seen.right < size.width,
      JSON.stringify({ seen, card }),
    );
    await shot(page, 'kort-' + file);
    if (phone) {
      const close = await rectOf(page, '#luk');
      check(
        name1 + ' the cross sits on the card corner',
        close && Math.abs(close.right - card.right) < 24 && Math.abs(close.top - card.top) < 26,
        JSON.stringify({ close, card }),
      );
      await page.click('#luk');
    } else {
      check(name1 + ' no cross on a computer', !(await page.locator('#luk').isVisible()));
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(250);
    check(name1 + ' the card closes', !(await page.locator('#sted').isVisible()));
    check(name1 + ' the plate is back', await page.locator('#plade').isVisible());
  }

  await jump(page, lowest.index);
  await page.locator('#plade').click();
  await page.waitForTimeout(400);
  const outside = phone ? { x: 60, y: 160 } : { x: 60, y: 520 };
  await page.mouse.click(outside.x, outside.y);
  await page.waitForTimeout(400);
  check(label + ' a tap outside closes the card', !(await page.locator('#sted').isVisible()));

  const phoneOrDesk = async () => {
    if (phone && (await page.locator('#sog-knap').getAttribute('aria-expanded')) !== 'true')
      await page.click('#sog-knap');
  };
  await phoneOrDesk();
  await page.fill('#sog-felt', 'Hart');
  await page.waitForSelector('#forslag button[data-slug="hart"]');
  const hits = await page.locator('#forslag button').allTextContents();
  check(
    label + ' search finds the place',
    hits.some(text => text.startsWith('Hart')),
    hits.join('|'),
  );
  await shot(page, 'soeg');
  await page.click('#forslag button[data-slug="hart"]');
  await page.waitForFunction(() => document.querySelector('#taarn').dataset.kort === 'hart', null, {
    timeout: 30000,
  });
  check(
    label + ' a hit walks him there and opens the card',
    (await attr(page, 'fokus')) === 'hart',
  );
  check(
    label + ' the hit shows in the hash',
    await page
      .waitForFunction(() => location.hash === '#hart', null, { timeout: 3000 })
      .then(() => true)
      .catch(() => false),
  );
  await phoneOrDesk();
  await page.fill('#sog-felt', 'vesterbro');
  await page.waitForSelector('#forslag button');
  const district = await page.locator('#forslag button span').allTextContents();
  check(
    label + ' search by district',
    district.length >= 2 && district.every(text => text === 'Vesterbro'),
    district.join('|'),
  );
  await page.fill('#sog-felt', 'zzzzqq');
  await page.waitForTimeout(200);
  check(label + ' no hits shows no list', !(await page.locator('#forslag').isVisible()));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  await page.evaluate(() => window.bolletaarn.page.closeCard());
  await jump(page, lowest.index);
  await page
    .waitForFunction(
      () => location.hash === '#' + document.querySelector('#taarn').dataset.fokus,
      null,
      { timeout: 4000 },
    )
    .catch(() => {});
  const hashNow = await page.evaluate(() => location.hash);
  check(label + ' the hash follows the niche in focus', hashNow === `#${lowest.slug}`, hashNow);
  await page.click('#trin-op');
  await page.waitForFunction(
    slug => document.querySelector('#taarn').dataset.fokus !== slug,
    lowest.slug,
    { timeout: 15000 },
  );
  await page.waitForTimeout(1500);
  const nextSlug = await attr(page, 'fokus');
  check(
    label + ' one step up lands on the next niche',
    nextSlug === niches[1].slug,
    `${nextSlug} vs ${niches[1].slug}`,
  );
  check(
    label + ' and the hash follows',
    await page
      .waitForFunction(slug => location.hash === '#' + slug, nextSlug, { timeout: 3000 })
      .then(() => true)
      .catch(() => false),
  );
  await page.click('#trin-ned');
  await page
    .waitForFunction(slug => document.querySelector('#taarn').dataset.fokus === slug, lowest.slug, {
      timeout: 15000,
    })
    .catch(() => {});
  check(label + ' one step down is back', (await attr(page, 'fokus')) === lowest.slug);

  await page.click('#til-toppen');
  await page.waitForFunction(
    () =>
      Number(document.querySelector('#taarn').dataset.slot) >
      Number(document.querySelector('#taarn').dataset.top) - 0.2,
    null,
    { timeout: 60000 },
  );
  check(
    label + ' the second button now says Gå ned',
    (await page.locator('#til-toppen').textContent()) === 'Gå ned',
  );
  check(
    label + ' step up is off at the top',
    (await page.locator('#trin-op').getAttribute('aria-disabled')) === 'true',
  );
  await shot(page, 'toppen');
  await page.click('#til-toppen');
  await page.waitForFunction(
    () => Number(document.querySelector('#taarn').dataset.slot) < 0.3,
    null,
    { timeout: 60000 },
  );
  check(
    label + ' Gå ned walks back to the door',
    (await page.locator('#til-toppen').textContent()) === 'Til toppen',
  );

  await page.click('#forklaring-knap');
  await page.waitForTimeout(300);
  const items = await page.locator('#forklaring-liste li').count();
  check(
    label + ' the legend opens with eight rows',
    (await page.locator('#forklaring').isVisible()) && items === 8,
    String(items),
  );
  check(
    label + ' every row has a drawing and a line',
    (await page.locator('#forklaring-liste li svg').count()) === 8 &&
      (await page.locator('#forklaring-liste li p').allTextContents()).every(
        text => text.length > 20,
      ),
  );
  check(
    label + ' the button says it is open',
    (await page.locator('#forklaring-knap').getAttribute('aria-expanded')) === 'true',
  );
  await shot(page, 'forklaring');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  check(label + ' Esc closes the legend', !(await page.locator('#forklaring').isVisible()));

  await page.click('#rundtur');
  const stops = [];
  const wanted = data.stops;
  const started = Date.now();
  let lastLabel = '',
    lastAt = started;
  const gaps = [];
  for (let i = 0; i < wanted.length; i++) {
    await page
      .waitForFunction(
        want => document.querySelector('#tur-tekst').textContent === want,
        wanted[i].line,
        { timeout: 90000 },
      )
      .catch(() => {});
    const now = Date.now();
    stops.push({
      label: await page.locator('#tur-navn').textContent(),
      line: await page.locator('#tur-tekst').textContent(),
      focus: await attr(page, 'fokus'),
    });
    if (lastLabel) gaps.push(now - lastAt);
    lastLabel = stops[stops.length - 1].label;
    lastAt = now;
    if (i === 1) await shot(page, 'rundtur');
  }
  check(
    label + ' Rundtur shows eight stops with their lines',
    stops.length === 8 &&
      stops.every((stop, i) => stop.line === wanted[i].line && stop.label === wanted[i].label),
    JSON.stringify(stops.map(stop => stop.line)),
  );
  check(
    label + ' each stop stands at its niche',
    stops.every((stop, i) => stop.focus === niches[wanted[i].index].slug),
    JSON.stringify(stops.map(stop => stop.focus)),
  );
  check(
    label + ' Rundtur waits about five seconds at a stop',
    gaps.every(gap => gap >= 4500),
    JSON.stringify(gaps),
  );
  check(
    label + ' the button says Stop during the tour',
    (await page.locator('#rundtur').textContent()) === 'Stop',
  );
  await page
    .waitForFunction(() => document.querySelector('#rundtur').textContent === 'Rundtur', null, {
      timeout: 20000,
    })
    .catch(() => {});
  check(
    label + ' the tour ends by itself after the last stop',
    (await page.locator('#rundtur').textContent()) === 'Rundtur' &&
      !(await page.locator('#tur-linje').isVisible()),
  );

  await page.click('#rundtur');
  await page.waitForTimeout(1500);
  check(
    label + ' the tour is running again',
    (await page.locator('#rundtur').getAttribute('aria-pressed')) === 'true',
  );
  const size = page.viewportSize();
  await page.mouse.move(size.width / 2, size.height * 0.3);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(300);
  check(
    label + ' any touch stops the tour',
    (await page.locator('#rundtur').textContent()) === 'Rundtur' &&
      !(await page.locator('#tur-linje').isVisible()),
  );

  await noIssues(label + ' main flow', page, errors);
  await context.close();
};

const deepLinkSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const { context, page, errors } = await open(browser, options);
  const target = niches.find(niche => niche.slug === 'berta') || niches[niches.length - 1];
  await ready(page, `#${target.slug}`);
  await page.waitForTimeout(800);
  check(label + ' deep link opens at the niche', (await attr(page, 'fokus')) === target.slug);
  check(
    label + ' deep link opens its card',
    (await page.locator('#sted').isVisible()) &&
      (await page.locator('#k-navn').textContent()) === target.name,
  );
  check(
    label + ' the hash stays',
    (await page.evaluate(() => location.hash)) === `#${target.slug}`,
  );
  await page.evaluate(() => window.bolletaarn.page.closeCard());
  await page.click('#trin-ned');
  await page.waitForTimeout(2500);
  const slug = await attr(page, 'fokus');
  check(
    label + ' walking out changes the hash',
    slug !== target.slug && (await page.evaluate(() => location.hash)) === `#${slug}`,
    slug,
  );
  await page.goto('about:blank');
  await page.goto(`${BASE}/taarnet/#ikke-et-sted`);
  await page.waitForTimeout(1500);
  check(
    label + ' an unknown link opens the door with no card',
    !(await page.locator('#sted').isVisible()) && (await attr(page, 'fokus')) === '',
  );
  await page.goto('about:blank');
  await page.goto(`${BASE}/taarnet/#%E0%A4%A`);
  await page.waitForTimeout(1500);
  check(label + ' a broken link opens the door too', (await attr(page, 'nicher')) !== '0');
  await noIssues(label + ' deep link', page, errors);
  await context.close();
};

const tracesSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const rated = niches[Math.floor(niches.length / 2)];
  const seeds = {
    'bmo-bedom': JSON.stringify({ [rated.slug]: { k: [4, 4, 4], pris: 30, bmo: 4, kit: 'x' } }),
    'bmo-bag': await guessSeed(),
  };
  const { context, page, errors } = await open(browser, options, { seeds });
  await ready(page);
  const traces = await page.evaluate(() => ({
    flags: window.bolletaarn.page.traces.flags(),
    guest: window.bolletaarn.page.traces.guestSlot(),
  }));
  check(label + ' a flag stands for the rated place', traces.flags === 1);
  check(
    label + ' the latest bake stands on the guest plinth',
    traces.guest > 0,
    String(traces.guest),
  );
  await jump(page, rated.index);
  await page.waitForTimeout(500);
  await shot(page, 'spor-flag');
  const { score } = await site('bag/bake/rules.js');
  const { decodeSeed } = await site('bag/bake/seed.js');
  const total = score(decodeSeed(seeds['bmo-bag'])).total;
  const ahead = niches.find(niche => niche.total >= total);
  await jump(page, ahead.index);
  await page.waitForTimeout(500);
  await shot(page, 'spor-gaest');
  await page.evaluate(() => {
    localStorage.setItem('bmo-bedom', JSON.stringify({}));
    localStorage.setItem('bmo-bag', 'ikke noget');
    window.bolletaarn.page.traces.refresh();
  });
  const cleared = await page.evaluate(() => ({
    flags: window.bolletaarn.page.traces.flags(),
    guest: window.bolletaarn.page.traces.guestSlot(),
  }));
  check(
    label + ' empty or broken storage clears the traces',
    cleared.flags === 0 && cleared.guest === -1,
    JSON.stringify(cleared),
  );
  await noIssues(label + ' traces', page, errors);
  await context.close();
};

const fallbackSuite = async (browser, label, options, shot, data) => {
  const { niches, expected } = data;
  const { context, page, errors } = await open(browser, options, { noWebgl: true });
  const webgl = await ready(page, '#berta');
  check(
    label + ' the fallback shows without WebGL',
    !webgl && (await page.locator('#uden-webgl').isVisible()),
  );
  const cards = await page.locator('.fald-kort').count();
  check(label + ' fallback holds a card for every niche', cards === expected, String(cards));
  const names = await page.locator('.fald-kort h3').allTextContents();
  check(
    label + ' fallback cards are in tower order',
    names.join('|') === niches.map(niche => niche.name).join('|'),
  );
  const linkCounts = await page.evaluate(() =>
    [...document.querySelectorAll('.fald-kort')].map(card => [
      card.querySelector('a[href^="/kort/#"]')?.getAttribute('href'),
      card.querySelector('a[href^="/galaksen/#"]')?.getAttribute('href'),
      card.querySelector('a[target="_blank"]')?.getAttribute('href'),
    ]),
  );
  check(
    label + ' every fallback card has the three links',
    linkCounts.every(
      ([map, galaxy, post], i) =>
        map === `/kort/#${niches[i].slug}` &&
        galaxy === `/galaksen/#${niches[i].slug}` &&
        post === niches[i].link,
    ),
  );
  check(
    label + ' a drawn tower stands on top',
    (await page.locator('#fald-taarn svg').count()) === 1,
  );
  check(
    label + ' the scene and the buttons are gone',
    !(await page.locator('#taarn').isVisible()) && !(await page.locator('#bund').isVisible()),
  );
  check(
    label + ' the page can scroll',
    await page.evaluate(() => document.documentElement.scrollHeight > innerHeight * 3),
  );
  check(
    label + ' the deep link lands on its card',
    (await page.evaluate(() => document.activeElement.id)) === 'n-berta',
  );
  check(label + ' no lost context card shows', !(await page.locator('#tabt').isVisible()));
  await shot(page, 'uden-webgl');
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(200);
  await shot(page, 'uden-webgl-liste');
  const toggle = page.locator('.sm-knap');
  check(label + ' the menu button works', await toggle.isVisible());
  await toggle.click();
  await page.waitForTimeout(300);
  check(label + ' the menu opens', (await page.locator('.sm-kort a').count()) >= 5);
  await page.keyboard.press('Escape');
  check(
    label + ' fallback text has no lone word',
    (await orphans(page, '.fald-top h2, .fald-top p, .fald-kort h3, .fald-fakta')).length === 0,
    (await orphans(page, '.fald-top h2, .fald-top p, .fald-kort h3, .fald-fakta'))
      .slice(0, 4)
      .join(' / '),
  );
  check(
    label + ' fallback targets are 44 px',
    (await smallTargets(page)).length === 0,
    (await smallTargets(page)).slice(0, 4).join(' / '),
  );
  await noIssues(label + ' fallback', page, errors);
  await context.close();
};

const stillSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const { context, page, errors } = await open(browser, { ...options, reducedMotion: 'reduce' });
  await ready(page);
  check(
    label + ' the stage knows about reduced motion',
    await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
  );
  await page.click('#trin-op');
  await page.waitForTimeout(500);
  const progress = await page.evaluate(() => window.bolletaarn.scene.progress);
  check(
    label + ' a step is instant and lands on a niche',
    Number.isInteger(progress) && progress > 0,
    String(progress),
  );
  check(
    label + ' the focus follows at once',
    (await attr(page, 'fokus')) === niches[0].slug || (await attr(page, 'fokus')) !== '',
  );
  check(
    label + ' the scene does not glide',
    (await page.evaluate(
      () => getComputedStyle(document.querySelector('#taarn')).transitionDuration,
    )) === '0s',
  );
  await page.click('#til-toppen');
  await page.waitForTimeout(1500);
  const top = await page.evaluate(() => [
    window.bolletaarn.scene.progress,
    window.bolletaarn.layout.topSlot,
  ]);
  check(label + ' To the top goes there without a walk', top[0] === top[1], JSON.stringify(top));
  await page.click('#til-toppen');
  await page.waitForTimeout(1500);
  check(
    label + ' Gå ned returns to the door',
    (await page.evaluate(() => window.bolletaarn.scene.progress)) === 0,
  );
  await page.click('#rundtur');
  await page.waitForFunction(
    () => document.querySelector('#tur-tekst').textContent.length > 0,
    null,
    { timeout: 15000 },
  );
  check(
    label + ' Rundtur still tells its first stop',
    (await page.locator('#tur-tekst').textContent()) === data.stops[0].line,
  );
  await page.click('#rundtur');
  await noIssues(label + ' reduced motion', page, errors);
  await context.close();
};

const keyboardSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const { context, page, errors } = await open(browser, options);
  await ready(page);
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Tab');
  let id = await page.evaluate(() => document.activeElement.id);
  for (let i = 0; i < 4 && id !== 'laerred'; i++) {
    await page.keyboard.press('Tab');
    id = await page.evaluate(() => document.activeElement.id);
  }
  check(label + ' Tab reaches the tower', id === 'laerred', id);
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(1200);
  }
  const slug = await attr(page, 'fokus');
  check(label + ' arrows walk him up', slug === niches[1].slug, slug);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(1500);
  check(label + ' an arrow back walks him down', (await attr(page, 'fokus')) === niches[0].slug);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  check(label + ' Enter opens the card', await page.locator('#sted').isVisible());
  check(
    label + ' the card takes the focus',
    await page.evaluate(() => document.activeElement.id === 'sted'),
  );
  if (label.includes('webkit')) {
    await page.keyboard.press('Escape');
    await noIssues(label + ' keyboard', page, errors);
    return context.close();
  }
  await page.keyboard.press('Tab');
  check(
    label + ' Tab goes to the share button in the card',
    (await page.evaluate(() => document.activeElement.id)) === 'k-del',
  );
  await page.keyboard.press('Tab');
  check(
    label + ' the next Tab goes to the first link in the card',
    (await page.evaluate(() => document.activeElement.id)) === 'k-kort',
  );
  await shot(page, 'tastatur-kort');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check(label + ' Esc closes the card', !(await page.locator('#sted').isVisible()));
  check(
    label + ' the focus goes back to the tower',
    (await page.evaluate(() => document.activeElement.id)) === 'laerred',
  );
  await page.keyboard.press('End');
  await page.waitForTimeout(500);
  const bar = [];
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press('Tab');
    bar.push(
      await page.evaluate(() => document.activeElement.id || document.activeElement.className),
    );
  }
  check(
    label + ' Tab reaches the buttons',
    ['trin-ned', 'plade', 'trin-op', 'rundtur', 'til-toppen', 'forklaring-knap'].every(name =>
      bar.includes(name),
    ),
    bar.join(','),
  );
  await page.focus('#forklaring-knap');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  check(label + ' Enter opens the legend', await page.locator('#forklaring').isVisible());
  await page.keyboard.press('Escape');
  check(label + ' Esc closes it', !(await page.locator('#forklaring').isVisible()));
  await page.focus('#sog-knap').catch(() => {});
  if (await page.locator('#sog-knap').isVisible()) {
    await page.keyboard.press('Enter');
    await page.keyboard.type('hart');
    await page.keyboard.press('ArrowDown');
    check(
      label + ' arrow keys move through the hits',
      await page.evaluate(() => document.activeElement.closest('#forslag') !== null),
    );
    const before = await attr(page, 'slot');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(600);
    check(label + ' arrow keys in the list do not walk him', (await attr(page, 'slot')) === before);
    await page.keyboard.press('Escape');
  }
  await noIssues(label + ' keyboard', page, errors);
  await context.close();
};

const themeSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const { context, page, errors } = await open(browser, options);
  await ready(page);
  check(
    label + ' light is day',
    await page.evaluate(
      () =>
        !document.documentElement.classList.contains('dark') &&
        window.bolletaarn.scene.night === false,
    ),
  );
  const dayCard = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--card-bg').trim(),
  );
  const other = await context.newPage();
  await other.goto(`${BASE}/taarnet/`);
  await other.evaluate(() => localStorage.setItem('bmo-mode', 'dark'));
  await page
    .waitForFunction(() => document.documentElement.classList.contains('dark'), null, {
      timeout: 5000,
    })
    .catch(() => {});
  await page.waitForTimeout(500);
  check(
    label + ' the page follows a change made in another tab',
    await page.evaluate(() => document.documentElement.classList.contains('dark')),
  );
  check(
    label + ' dark is night on the stage',
    await page.evaluate(() => window.bolletaarn.scene.night === true),
  );
  check(
    label + ' the menu button goes to its night look',
    await page.evaluate(() => document.querySelector('.sm').classList.contains('sm-nat')),
  );
  await jump(page, niches[Math.floor(niches.length / 2)].index);
  await shot(page, 'nat-plade');
  await page.evaluate(() => window.bolletaarn.page.openCard(window.bolletaarn.page.focusIndex));
  await page.waitForTimeout(700);
  const nightCard = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--card-bg').trim(),
  );
  check(
    label + ' the card changes colour at night',
    nightCard !== dayCard &&
      (await page.evaluate(
        () => getComputedStyle(document.querySelector('#sted')).backgroundColor,
      )) !== 'rgb(255, 249, 238)',
  );
  await shot(page, 'nat-kort');
  await page.click('#forklaring-knap');
  await page.waitForTimeout(300);
  await shot(page, 'nat-forklaring');
  await other.evaluate(() => localStorage.setItem('bmo-mode', 'light'));
  await page
    .waitForFunction(() => !document.documentElement.classList.contains('dark'), null, {
      timeout: 5000,
    })
    .catch(() => {});
  await page.waitForTimeout(400);
  check(
    label + ' and back to day',
    await page.evaluate(
      () =>
        window.bolletaarn.scene.night === false &&
        !document.querySelector('.sm').classList.contains('sm-nat'),
    ),
  );
  await other.close();
  await noIssues(label + ' theme', page, errors);
  await context.close();
};

const detailSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const { context, page, errors } = await open(browser, options);
  await ready(page);
  const size = page.viewportSize();
  const phone = options.isMobile || false;

  await jump(page, 3);
  check(
    label + ' default state: 44 px targets',
    (await smallTargets(page)).length === 0,
    (await smallTargets(page)).join(' / '),
  );
  await page.evaluate(() => window.bolletaarn.page.openCard(window.bolletaarn.page.focusIndex));
  await page.waitForTimeout(500);
  check(
    label + ' card open: 44 px targets',
    (await smallTargets(page)).length === 0,
    (await smallTargets(page)).join(' / '),
  );
  await page.evaluate(() => window.bolletaarn.page.closeCard());
  await page.click('#forklaring-knap');
  await page.waitForTimeout(300);
  check(
    label + ' legend open: 44 px targets',
    (await smallTargets(page)).length === 0,
    (await smallTargets(page)).join(' / '),
  );
  await page.click('#forklaring-knap');
  if (phone) {
    await page.click('#sog-knap');
    await page.fill('#sog-felt', 'ha');
    await page.waitForSelector('#forslag button');
    check(
      label + ' search open: 44 px targets',
      (await smallTargets(page)).length === 0,
      (await smallTargets(page)).join(' / '),
    );
    await page.keyboard.press('Escape');
  } else {
    await page.fill('#sog-felt', 'ha');
    await page.waitForSelector('#forslag button');
    check(
      label + ' search open: 44 px targets',
      (await smallTargets(page)).length === 0,
      (await smallTargets(page)).join(' / '),
    );
    await page.keyboard.press('Escape');
  }
  await page.click('.sm-knap');
  await page.waitForTimeout(300);
  check(label + ' the menu opens over the page', (await page.locator('.sm-kort a').count()) >= 5);
  await shot(page, 'menu');
  await page.keyboard.press('Escape');

  const results = [];
  for (const [width, height] of WIDTHS) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    const lone = [];
    for (const niche of niches) {
      await page.evaluate(i => {
        window.bolletaarn.page.plate.show(window.bolletaarn.tower.niches[i]);
        window.bolletaarn.page.openCard(i);
      }, niche.index);
      lone.push(
        ...(await orphans(page, '#k-navn, #k-by, #k-ost, #k-dato, #k-tidligere li, .links .knap')),
      );
      await page.evaluate(() => window.bolletaarn.page.closeCard());
      await page.evaluate(
        i => window.bolletaarn.page.plate.show(window.bolletaarn.tower.niches[i]),
        niche.index,
      );
      lone.push(...(await orphans(page, '.plade-navn')));
    }
    await page.evaluate(stops => {
      document.querySelector('#tur-linje').hidden = false;
      for (const stop of stops) {
        document.querySelector('#tur-navn').textContent = stop.label;
        document.querySelector('#tur-tekst').textContent = stop.line;
        window.__tour = (window.__tour || []).concat([stop.line]);
      }
    }, data.stops);
    const tourLines = [];
    for (const stop of data.stops) {
      await page.evaluate(s => {
        document.querySelector('#tur-navn').textContent = s.label;
        document.querySelector('#tur-tekst').textContent = s.line;
      }, stop);
      tourLines.push(...(await orphans(page, '#tur-navn, #tur-tekst')));
    }
    await page.evaluate(() => (document.querySelector('#tur-linje').hidden = true));
    await page.click('#forklaring-knap');
    await page.waitForTimeout(250);
    lone.push(...(await orphans(page, '#forklaring h2, #forklaring strong, #forklaring p')));
    await page.click('#forklaring-knap');
    await page.evaluate(() => window.bolletaarn.page.closeCard());
    await page.evaluate(() => window.bolletaarn.page.plate.show(null));
    check(
      `${label} no word alone on a line at ${width}`,
      lone.length === 0 && tourLines.length === 0,
      [...lone, ...tourLines].slice(0, 6).join(' / '),
    );
    const bar = await rectOf(page, '.topbar');
    check(
      `${label} the page has no sideways overflow at ${width}`,
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    );
    results.push(bar);
    await shot(page, `bredde-${width}`);
  }
  await page.setViewportSize(size);

  await page.evaluate(() => window.bolletaarn.page.lock(true));
  await page.waitForTimeout(300);
  check(
    label + ' lock hides the page controls',
    !(await page.locator('#knapper').isVisible()) && !(await page.locator('#sog').isVisible()),
  );
  await page.evaluate(() => window.bolletaarn.page.lock(false));
  await page.waitForTimeout(300);
  check(label + ' unlock brings them back', await page.locator('#knapper').isVisible());

  await page.evaluate(() => {
    const canvas = document.querySelector('#laerred'),
      gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    window.__lose = gl.getExtension('WEBGL_lose_context');
    window.__lose.loseContext();
  });
  await page.waitForSelector('#tabt', { state: 'visible', timeout: 5000 });
  check(
    label + ' lost context: the card says the tower went out',
    (await page.locator('#tabt h2').textContent()) === 'Tårnet gik ud, genindlæs siden' &&
      (await page.locator('#genindlaes').isVisible()),
  );
  const listed = await page.evaluate(() => ({
    items: document.querySelectorAll('#fald-liste li').length,
    list: document.querySelector('#uden-webgl').getBoundingClientRect().top,
    card: document.querySelector('#tabt').getBoundingClientRect().bottom,
    tower: getComputedStyle(document.querySelector('#taarn')).display,
    cardPosition: getComputedStyle(document.querySelector('#tabt')).position,
  }));
  check(
    label + ' lost context: the list of places shows under the message',
    (await page.locator('#uden-webgl').isVisible()) &&
      listed.items === (await page.evaluate(() => window.bolletaarn.tower.niches.length)) &&
      listed.list >= listed.card - 1 &&
      listed.cardPosition !== 'fixed' &&
      listed.tower === 'none',
    JSON.stringify(listed),
  );
  await shot(page, 'tabt');
  await page.evaluate(() => window.__lose.restoreContext());
  await page.waitForSelector('#tabt', { state: 'hidden', timeout: 5000 });
  check(label + ' restored context: the card is gone', !(await page.locator('#tabt').isVisible()));
  check(
    label + ' restored context: the list is gone and the tower is back',
    !(await page.locator('#uden-webgl').isVisible()) &&
      (await page.locator('#knapper').isVisible()) &&
      (await page.locator('#laerred').isVisible()),
  );
  await noIssues(label + ' details', page, errors);
  await context.close();
};

const insideView = (box, size) =>
  box &&
  box.left >= -0.5 &&
  box.top >= -0.5 &&
  box.right <= size.width + 0.5 &&
  box.bottom <= size.height + 0.5;

const NIGHT = { 'bmo-mode': 'dark' };
const HAT = { 'bmo-hat': 'viking', 'bmo-hatte': JSON.stringify(['viking']) };

const toTop = async page => {
  await page.evaluate(() => {
    const tower = window.bolletaarn;
    tower.walker.goTo(tower.layout.topSlot, { instant: true });
  });
  await page.waitForFunction(
    () => window.bolletaarn.scene.progress === window.bolletaarn.layout.topSlot,
    null,
    { timeout: 8000 },
  );
  await page.waitForTimeout(700);
};

const rideState = page =>
  page.evaluate(() => {
    const ride = window.bolletaarn.page.ride;
    return { active: ride.active, ...(ride.state || {}) };
  });

const closeSuite = async (browser, label, options, shot) => {
  const big = Boolean(options.viewport && options.viewport.width > 700);
  const sizes = {};
  for (const night of [false, true]) {
    const mode = night ? 'nat' : 'dag';
    const { context, page, errors } = await open(browser, options, { seeds: night ? NIGHT : {} });
    await ready(page);
    const size = page.viewportSize();
    await jump(page, 30);
    await page.waitForFunction(() => window.bolletaarn.scene.zoom === 1, null, { timeout: 5000 });
    await page.waitForTimeout(500);
    const at = await page.evaluate(() => window.bolletaarn.scene.screenOf(30));
    const bun = at.scale * 0.5;
    sizes[mode] = bun;
    check(
      `${label} ${mode} close view: the focused bun is at least 90 px wide`,
      bun >= 90,
      String(bun),
    );
    check(
      `${label} ${mode} close view: the bun is in the view`,
      at.visible && at.x > bun / 2 && at.x < size.width - bun / 2 && at.y > 70,
      JSON.stringify(at),
    );
    const far = await page.evaluate(() => {
      window.bolletaarn.page.closeView.hold(true);
      return window.bolletaarn.scene.screenOf(30).scale * 0.5;
    });
    check(
      `${label} ${mode} close view is clearly closer than the walk view`,
      bun > far * 1.25,
      `${bun} ${far}`,
    );
    await page.evaluate(() => window.bolletaarn.page.closeView.hold(false));
    await page.waitForFunction(() => window.bolletaarn.scene.zoom === 1, null, { timeout: 5000 });
    await page.waitForTimeout(400);
    const plate = await rectOf(page, '#plade');
    const reach = at.scale * 0.28;
    const seen = {
      left: at.x - reach,
      right: at.x + reach,
      top: at.y - reach,
      bottom: at.y + reach,
    };
    check(
      `${label} ${mode} close view: the plate stays clear of the bun`,
      plate && !overlaps(seen, plate),
      JSON.stringify({ seen, plate }),
    );
    await shot(page, `hvile-${mode}`);
    await page.evaluate(() =>
      window.bolletaarn.walker.goTo(window.bolletaarn.layout.slotOf(30) + 1),
    );
    await page.waitForTimeout(250);
    check(
      `${label} ${mode} close view lets go when he moves`,
      await page.evaluate(() => window.bolletaarn.scene.zoom < 1),
    );
    await noIssues(`${label} ${mode} close view`, page, errors);
    await context.close();
  }
  check(
    `${label} the computer gets a clearly larger bun than a phone`,
    big ? sizes.dag >= 150 : sizes.dag >= 90,
    JSON.stringify(sizes),
  );
};

const rideRun = async (browser, label, options, shot, { night, record }) => {
  const name = `${label} ${night ? 'night' : 'day'} ride`,
    mode = night ? 'nat' : 'dag';
  const seeds = {
    ...HAT,
    ...(night ? NIGHT : {}),
    ...(record ? { 'bmo-taarn-rekord': record } : {}),
  };
  const { context, page, errors } = await open(browser, options, { seeds, stubs: 'share,audio' });
  await ready(page);
  const size = page.viewportSize();
  const keysBefore = await page.evaluate(() => Object.keys(localStorage).sort());
  await toTop(page);
  await page.waitForSelector('#tril-ned', { state: 'visible', timeout: 4000 });
  check(
    `${name}: Tril ned shows at the top`,
    (await page.locator('#tril-ned').textContent()) === 'Tril ned',
  );
  check(
    `${name}: Gå ned is beside it`,
    (await page.locator('#til-toppen').textContent()) === 'Gå ned',
  );
  const buttons = await page.evaluate(() =>
    [...document.querySelectorAll('#knapper .knap')]
      .filter(node => !node.hidden)
      .map(node => {
        const box = node.getBoundingClientRect();
        return { id: node.id, left: box.left, right: box.right, top: box.top, bottom: box.bottom };
      }),
  );
  check(
    `${name}: the buttons lie inside the view`,
    buttons.length >= 4 && buttons.every(box => insideView(box, size)),
    JSON.stringify(buttons),
  );
  const scope = await rectOf(page, '#kikkert');
  check(
    `${name}: the telescope link is a link to the galaxy`,
    (await page.locator('#kikkert').getAttribute('href')) === '../galaksen/' &&
      (await page.locator('#kikkert').textContent()) === 'Se galaksen' &&
      (await page.locator('#kikkert').isVisible()),
  );
  check(
    `${name}: the telescope link lies inside the view`,
    insideView(scope, size),
    JSON.stringify(scope),
  );
  const clash = [];
  const parts = ['#kikkert', '#lyd', '.sm-knap', '#sog', '#knapper'];
  const boxes = [];
  for (const part of parts) boxes.push([part, await rectOf(page, part)]);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++)
      if (boxes[i][1] && boxes[j][1] && overlaps(boxes[i][1], boxes[j][1]))
        clash.push(boxes[i][0] + ' ' + boxes[j][0]);
  check(`${name}: nothing at the top overlaps`, clash.length === 0, clash.join(' / '));
  await shot(page, `toppen-${mode}`);

  await page.evaluate(() => {
    const info = window.bolletaarn.scene.renderer.info;
    window.__max = { calls: 0, triangles: 0 };
    window.__frames = 0;
    window.__t0 = performance.now();
    const tick = () => {
      window.__frames++;
      window.__max.calls = Math.max(window.__max.calls, info.render.calls);
      window.__max.triangles = Math.max(window.__max.triangles, info.render.triangles);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.click('#tril-ned');
  await page.waitForFunction(() => document.body.dataset.rejse === 'ja', null, { timeout: 4000 });
  check(`${name}: the ride starts`, true);
  check(
    `${name}: the page controls step aside`,
    !(await page.locator('#knapper').isVisible()) && !(await page.locator('#tril-ned').isVisible()),
  );
  const waitTime = seconds =>
    page.waitForFunction(
      s => !window.bolletaarn.page.ride.active || window.bolletaarn.page.ride.state.time >= s,
      seconds,
      { timeout: 120000, polling: 100 },
    );
  await waitTime(0.4);
  await shot(page, `rejse-1-${mode}`, true);
  await waitTime(2.2);
  check(
    `${name}: the camera is inside the tower`,
    await page.evaluate(() => window.bolletaarn.scene.inside),
  );
  check(
    `${name}: the telescope link is gone during the ride`,
    !(await page.locator('#kikkert').isVisible()),
  );
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(700);
  const right = (await rideState(page)).across;
  await shot(page, `rejse-2-${mode}`);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(1400);
  const left = (await rideState(page)).across;
  await page.keyboard.up('ArrowLeft');
  check(
    `${name}: the arrow keys steer`,
    right > 0.2 && left < -0.2 && right > left + 0.4,
    `${right} ${left}`,
  );
  for (const [seconds, index] of [
    [8, 3],
    [14, 4],
  ]) {
    await waitTime(seconds);
    if ((await rideState(page)).active) await shot(page, `rejse-${index}-${mode}`);
  }
  const before = (await rideState(page)).bumps;
  const bumped = await page
    .waitForFunction(
      count => {
        const ride = window.bolletaarn.page.ride;
        return !ride.active || ride.state.bumps > count;
      },
      before,
      { timeout: 60000, polling: 'raf' },
    )
    .then(() => true)
    .catch(() => false);
  const hit = await rideState(page);
  check(
    `${name}: a bench or bucket was hit and slows him`,
    bumped && hit.bumps > before && hit.slow > 0,
    JSON.stringify(hit),
  );
  await shot(page, `bump-${mode}`, true);
  await waitTime(Math.max(22, hit.time + 3));
  if ((await rideState(page)).active) await shot(page, `rejse-5-${mode}`);
  await page.waitForFunction(() => !window.bolletaarn.page.ride.active, null, {
    timeout: 120000,
    polling: 250,
  });
  await page.waitForSelector('#resultat:not([hidden])', { timeout: 10000 });
  check(
    `${name}: the focus is on Tril ned in the result`,
    (await page.evaluate(() => document.activeElement.id)) === 'resultat-igen',
  );
  const run = await page.evaluate(() => ({
    fps: window.__frames / ((performance.now() - window.__t0) / 1000),
    max: window.__max,
    text: document.querySelector('#resultat').textContent,
    time: document.querySelector('.resultat-tid')?.textContent || '',
    note: document.querySelector('.resultat-rekord')?.textContent || '',
    stored: localStorage.getItem('bmo-taarn-rekord'),
    keys: Object.keys(localStorage).sort(),
  }));
  console.log(
    `${name}: ${run.time} | fps ${run.fps.toFixed(1)} | calls ${run.max.calls} | triangles ${run.max.triangles}`,
  );
  const seconds = Number((/(\d+),(\d)/.exec(run.time) || [])[0]?.replace(',', '.'));
  check(
    `${name}: the time shows`,
    /^Du trillede ned på \d+,\d sekunder\.$/.test(run.time),
    run.time,
  );
  check(
    `${name}: about 30 seconds from top to door`,
    seconds >= 26 && seconds <= 42,
    String(seconds),
  );
  check(`${name}: at most 60 draw calls`, run.max.calls <= 60, String(run.max.calls));
  check(`${name}: at most 40000 triangles`, run.max.triangles <= 40000, String(run.max.triangles));
  if (label.includes('webkit'))
    check(`${name}: 58 fps or more while rolling`, run.fps >= 58, run.fps.toFixed(1));
  const added = run.keys.filter(key => !keysBefore.includes(key));
  if (record) {
    check(`${name}: a slower ride keeps the old record`, run.stored === record, String(run.stored));
    check(
      `${name}: it names the best time`,
      run.note === 'Din bedste tid er 5,0 sekunder.',
      run.note,
    );
    check(`${name}: the page stores nothing new`, added.length === 0, added.join(','));
  } else {
    check(
      `${name}: the new record is stored`,
      Math.abs(Number(run.stored) - seconds) < 0.06 && run.note === 'Ny rekord!',
      `${run.stored} ${run.note}`,
    );
    check(
      `${name}: bmo-taarn-rekord is the only key the page adds`,
      added.join(',') === 'bmo-taarn-rekord',
      added.join(','),
    );
  }
  check(
    `${name}: Tril ned, Gå op and Del are offered`,
    (await page.locator('#resultat-igen').textContent()) === 'Tril ned' &&
      (await page.locator('#resultat-op').textContent()) === 'Gå op' &&
      (await page.locator('#resultat-del').textContent()) === 'Del',
  );
  await page.waitForTimeout(1800);
  check(
    `${name}: he is at the door with the stage back outside`,
    (await page.evaluate(
      () => window.bolletaarn.scene.progress === 0 && !window.bolletaarn.scene.inside,
    )) && (await page.locator('#knapper').isVisible()),
  );
  check(
    `${name}: the page knows he is at the door`,
    (await page.evaluate(() => window.bolletaarn.walker.progress)) === 0 &&
      (await page.locator('#til-toppen').textContent()) === 'Til toppen',
  );
  const result = await rectOf(page, '#resultat');
  check(
    `${name}: the result lies inside the view`,
    insideView(result, size),
    JSON.stringify(result),
  );
  await shot(page, `resultat-${mode}`);

  await page.click('#resultat-del');
  await page.waitForFunction(() => window.__shared, null, { timeout: 15000 });
  const shared = await page.evaluate(() => window.__shared);
  const file = shared.file || {};
  check(
    `${name}: Del shares a PNG picture`,
    file.type === 'image/png' &&
      file.name === 'bolletaarnet.png' &&
      file.sig.join() === '137,80,78,71,13,10,26,10',
    JSON.stringify({ ...file, b64: '' }),
  );
  check(
    `${name}: the picture is 1080 by 1350 and a sensible size`,
    file.w === 1080 && file.h === 1350 && file.size > 60000 && file.size < 3000000,
    `${file.w}x${file.h} ${file.size}`,
  );
  check(
    `${name}: the text carries the time and the link to /taarnet/`,
    shared.text.includes(run.time.match(/\d+,\d/)[0]) && shared.text.includes('/taarnet/'),
    shared.text,
  );
  if (file.b64)
    fs.writeFileSync(
      path.join(SHOTS, `del-${mode}-${label.includes('iPhone') ? 'iphone' : 'desk'}.png`),
      Buffer.from(file.b64, 'base64'),
    );
  await page.waitForTimeout(400);
  check(
    `${name}: the result says it was shared`,
    (await page.locator('.resultat-besked').textContent()) === 'Delt.',
  );
  await page.click('#resultat-igen');
  await page.waitForFunction(() => document.body.dataset.rejse === 'ja', null, { timeout: 4000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.bolletaarn.page.ride.active, null, { timeout: 5000 });
  await page.waitForTimeout(1800);
  check(
    `${name}: after Esc the focus is on the canvas, since Tril ned is hidden at the door`,
    (await page.evaluate(() => document.activeElement.id)) === 'laerred',
  );
  check(
    `${name}: Esc ends a ride and gives the page back`,
    (await page.evaluate(() => !document.body.dataset.rejse && !window.bolletaarn.scene.inside)) &&
      (await page.locator('#knapper').isVisible()),
  );
  await jump(page, 30);
  check(
    `${name}: the close view still works after the rides`,
    await page
      .waitForFunction(() => window.bolletaarn.scene.zoom === 1, null, { timeout: 5000 })
      .then(() => true)
      .catch(() => false),
  );
  const after = await page.evaluate(() => localStorage.getItem('bmo-taarn-rekord'));
  check(
    `${name}: an aborted ride leaves the record`,
    after === run.stored,
    `${after} ${run.stored}`,
  );
  await noIssues(name, page, errors);
  await context.close();
};

const rideSuite = (browser, label, options, shot) =>
  rideRun(browser, label, options, shot, { night: false, record: null });

const rideNightSuite = (browser, label, options, shot) =>
  rideRun(browser, label, options, shot, { night: true, record: '5' });

const keyboardRideSuite = async (browser, label, options, shot) => {
  const { context, page, errors } = await open(browser, options, { seeds: HAT });
  await ready(page);
  await toTop(page);
  let found = '';
  if (label.includes('webkit')) {
    await page.focus('#kikkert');
    found = await page.evaluate(() => document.activeElement.id);
  } else {
    await page.focus('#laerred');
    for (let i = 0; i < 30 && found !== 'kikkert'; i++) {
      await page.keyboard.press('Tab');
      found = await page.evaluate(() => document.activeElement.id);
    }
  }
  check(`${label} keyboard: the telescope link takes the focus`, found === 'kikkert', found);
  check(
    `${label} keyboard: it is a link with a visible focus ring`,
    await page.evaluate(() => {
      const node = document.activeElement;
      return node.tagName === 'A' && getComputedStyle(node).outlineStyle !== 'none';
    }),
  );
  await page.focus('#tril-ned');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.body.dataset.rejse === 'ja', null, { timeout: 4000 });
  check(`${label} keyboard: Enter on Tril ned starts the ride`, true);
  await page.waitForFunction(() => window.bolletaarn.page.ride.state.time > 3, null, {
    timeout: 30000,
  });
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(900);
  const left = (await rideState(page)).across;
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('d');
  await page.waitForTimeout(1500);
  const right = (await rideState(page)).across;
  await page.keyboard.up('d');
  check(
    `${label} keyboard: the arrow keys and a or d steer`,
    left < -0.2 && right > left + 0.3,
    `${left} ${right}`,
  );
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.bolletaarn.page.ride.active, null, { timeout: 5000 });
  await page.waitForTimeout(1800);
  check(
    `${label} keyboard: after Esc the focus is on the canvas`,
    (await page.evaluate(() => document.activeElement.id)) === 'laerred',
  );
  check(
    `${label} keyboard: Esc ends the ride and the page is back`,
    await page.evaluate(
      () => !document.body.dataset.rejse && !document.querySelector('#knapper').hidden,
    ),
  );
  await noIssues(`${label} keyboard ride`, page, errors);
  await context.close();
};

const stillRideSuite = async (browser, label, options, shot) => {
  const { context, page, errors } = await open(
    browser,
    { ...options, reducedMotion: 'reduce' },
    { seeds: HAT },
  );
  await ready(page);
  await jump(page, 30);
  await page.waitForTimeout(400);
  check(
    `${label} reduced motion: the close view cuts at once`,
    await page.evaluate(() => window.bolletaarn.scene.zoom === 1),
  );
  await toTop(page);
  check(
    `${label} reduced motion: Tril ned is hidden`,
    !(await page.locator('#tril-ned').isVisible()),
  );
  check(
    `${label} reduced motion: Gå ned is offered`,
    (await page.locator('#til-toppen').textContent()) === 'Gå ned',
  );
  await shot(page, 'toppen-ro');
  await page.click('#til-toppen');
  await page.waitForFunction(() => window.bolletaarn.scene.progress === 0, null, { timeout: 5000 });
  check(
    `${label} reduced motion: Gå ned goes to the door and no ride ran`,
    await page.evaluate(() => !document.body.dataset.rejse && !window.bolletaarn.page.ride.active),
  );
  check(
    `${label} reduced motion: nothing was stored`,
    (await page.evaluate(() => localStorage.getItem('bmo-taarn-rekord'))) === null,
  );
  await noIssues(`${label} reduced motion ride`, page, errors);
  await context.close();
};

const soundSuite = async (browser, label, options) => {
  const { context, page, errors } = await open(browser, options, { stubs: 'audio' });
  await ready(page);
  const before = await page.evaluate(() => localStorage.getItem('bmo-lyd'));
  const button = page.locator('#lyd');
  const step = async () => {
    await page.evaluate(() => {
      const tower = window.bolletaarn;
      tower.walker.goTo(Math.round(tower.walker.progress) + 2);
    });
    await page.waitForTimeout(1600);
  };
  check(
    `${label} sound: it starts off`,
    (await button.getAttribute('aria-pressed')) === 'false' &&
      (await button.getAttribute('aria-label')) === 'Slå lyden til',
  );
  await step();
  check(`${label} sound: silent while off`, (await page.evaluate(() => window.__sounds)) === 0);
  await button.click();
  await page.waitForTimeout(500);
  check(
    `${label} sound: the button turns it on`,
    (await button.getAttribute('aria-pressed')) === 'true' &&
      (await button.getAttribute('aria-label')) === 'Slå lyden fra',
  );
  const first = await page.evaluate(() => window.__sounds);
  await step();
  const second = await page.evaluate(() => window.__sounds);
  check(
    `${label} sound: steps and notes sound while on`,
    first > 0 && second > first,
    `${first} ${second}`,
  );
  await button.click();
  await page.waitForTimeout(400);
  check(
    `${label} sound: the button turns it off`,
    (await button.getAttribute('aria-pressed')) === 'false',
  );
  const off = await page.evaluate(() => window.__sounds);
  await step();
  check(`${label} sound: silent again`, (await page.evaluate(() => window.__sounds)) === off);
  check(
    `${label} sound: nothing is stored for later`,
    (await page.evaluate(() => localStorage.getItem('bmo-lyd'))) === before,
  );
  await button.click();
  await page.waitForTimeout(500);
  await ready(page);
  check(
    `${label} sound: a new visit starts off`,
    (await page.locator('#lyd').getAttribute('aria-pressed')) === 'false',
  );
  await noIssues(`${label} sound`, page, errors);
  await context.close();
};

const nicheShareSuite = async (browser, label, options, shot, data) => {
  const niche = data.niches[30];
  let made = await open(browser, options, { stubs: 'share' });
  await ready(made.page);
  await jump(made.page, 30);
  await made.page.locator('#plade').click();
  await made.page.waitForTimeout(500);
  await made.page.click('#k-del');
  await made.page.waitForFunction(() => window.__shared, null, { timeout: 5000 });
  const shared = await made.page.evaluate(() => window.__shared);
  check(
    `${label} share: a niche shares its own link`,
    shared.url.endsWith(`/taarnet/#${niche.slug}`) &&
      shared.title === 'Bolletårnet' &&
      !shared.file,
    JSON.stringify(shared),
  );
  check(
    `${label} share: the button says it was shared`,
    (await made.page.locator('#k-del').textContent()) === 'Delt',
  );
  await noIssues(`${label} niche share`, made.page, made.errors);
  await made.context.close();
  made = await open(browser, options, { stubs: 'copy' });
  await ready(made.page);
  await jump(made.page, 30);
  await made.page.locator('#plade').click();
  await made.page.waitForTimeout(500);
  await made.page.click('#k-del');
  await made.page.waitForTimeout(500);
  const copied = await made.page.evaluate(() => window.__copied);
  check(
    `${label} share: without sharing it copies the link`,
    copied &&
      copied.endsWith(`/taarnet/#${niche.slug}`) &&
      (await made.page.locator('#k-del').textContent()) === 'Kopieret',
    String(copied),
  );
  await made.context.close();
};

const landscapeSuite = async (browser, label, options, shot) => {
  const land = label.includes('webkit')
    ? { ...devices['iPhone 13 landscape'], viewport: { width: 844, height: 390 } }
    : { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
  const { context, page, errors } = await open(browser, land, { seeds: HAT });
  await ready(page);
  const size = page.viewportSize();
  await jump(page, 30);
  await page.waitForFunction(() => window.bolletaarn.scene.zoom === 1, null, { timeout: 5000 });
  await page.waitForTimeout(500);
  await shot(page, 'liggende-hvile');
  await page.locator('#plade').click();
  await page.waitForTimeout(700);
  const parts = [
    '#sted',
    '#lyd',
    '.sm-knap',
    '#knapper .knap:not([hidden])',
    '#trin-ned',
    '#trin-op',
    '#sog-knap',
    '#luk',
  ];
  const bad = [];
  const card = await rectOf(page, '#sted');
  for (const part of parts) {
    const boxes = await page.evaluate(sel => {
      return [...document.querySelectorAll(sel)]
        .filter(node => {
          const box = node.getBoundingClientRect();
          return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== 'hidden';
        })
        .map(node => {
          const box = node.getBoundingClientRect();
          return {
            id: node.id || node.className,
            left: box.left,
            right: box.right,
            top: box.top,
            bottom: box.bottom,
          };
        });
    }, part);
    for (const box of boxes) {
      if (!insideView(box, size)) bad.push(`${part} outside ${JSON.stringify(box)}`);
      if (part !== '#sted' && part !== '#luk' && overlaps(box, card))
        bad.push(`${part} over the card`);
    }
  }
  check(
    `${label} landscape phone: the card and the buttons lie inside the view and clear of each other`,
    card && insideView(card, size) && bad.length === 0,
    JSON.stringify(card) + ' ' + bad.join(' / '),
  );
  await shot(page, 'liggende-kort');
  await page.evaluate(() => window.bolletaarn.page.closeCard());
  await toTop(page);
  const topBad = [];
  for (const part of [
    '#kikkert',
    '#lyd',
    '#tril-ned',
    '#til-toppen',
    '#rundtur',
    '#forklaring-knap',
  ]) {
    const box = await rectOf(page, part);
    if (!insideView(box, size)) topBad.push(`${part} ${JSON.stringify(box)}`);
  }
  check(
    `${label} landscape phone: the top buttons lie inside the view`,
    topBad.length === 0,
    topBad.join(' / '),
  );
  await shot(page, 'liggende-toppen');
  await noIssues(`${label} landscape`, page, errors);
  await context.close();
};

const atlasWidth = page =>
  page.evaluate(() => window.bolletaarn.walker.figure.mesh.material.map?.image.width ?? 0);

const guardSuite = async (browser, label, options, shot) => {
  const iPhone = label.includes('iPhone');
  let made = await open(browser, options);
  const loud = [];
  made.page.on('pageerror', error => loud.push(error.message));
  await made.context.route(/\/taarnet\/scene\/scene\.js/, route => route.abort());
  const webgl = await ready(made.page);
  check(`${label} blocked scene: the page falls back`, !webgl);
  check(
    `${label} blocked scene: the reload message, the list of places and no stage controls`,
    (await made.page.locator('#uden-webgl').isVisible()) &&
      (await made.page.locator('#fald-liste li').count()) > 100 &&
      !(await made.page.locator('#knapper').isVisible()) &&
      (await made.page.locator('#tabt').isVisible()) &&
      (await made.page.locator('#genindlaes').isVisible()) &&
      !(await made.page.locator('.fald-top h2').isVisible()),
  );
  check(`${label} blocked scene: no page error`, loud.length === 0, loud.join(' / '));
  check(
    `${label} blocked scene: no policy violations`,
    (await made.page.evaluate(() => window.__csp)).length === 0,
  );
  await shot(made.page, 'blokeret');
  await made.context.close();

  made = await open(browser, options, { seeds: HAT });
  await ready(made.page);
  await made.context.route(/walker-figur\.svg/, async route => {
    await sleep(1800);
    await route.continue();
  });
  await made.page.evaluate(() => {
    const tower = window.bolletaarn;
    tower.walker.goTo(tower.layout.topSlot, { instant: true });
  });
  await made.page.waitForSelector('#tril-ned', { state: 'visible', timeout: 4000 });
  await made.page.click('#tril-ned');
  await made.page.keyboard.press('Escape');
  await made.page.waitForTimeout(3200);
  const state = await made.page.evaluate(() => ({
    active: window.bolletaarn.page.ride.active,
    ride: document.body.dataset.rejse,
    locked: document.body.dataset.laast,
    inert: document.querySelector('#bund').inert,
    hud: !document.querySelector('#rejse').hidden,
  }));
  check(
    `${label} escape before the first frame: the page is not locked`,
    !state.active && !state.ride && !state.locked && !state.inert && !state.hud,
    JSON.stringify(state),
  );
  await made.page.evaluate(() => {
    const tower = window.bolletaarn;
    tower.walker.goTo(tower.layout.topSlot, { instant: true });
  });
  await made.page.click('#tril-ned');
  await made.page.waitForFunction(() => document.body.dataset.rejse === 'ja', null, {
    timeout: 8000,
  });
  check(`${label} escape before the first frame: a new ride starts`, true);
  await made.page.keyboard.press('Escape');
  await made.page.waitForTimeout(1800);
  await noIssues(`${label} escape during start`, made.page, made.errors);
  await made.context.close();

  for (const stub of ['abort']) {
    made = await open(browser, options, { stubs: stub });
    await ready(made.page);
    await jump(made.page, 30);
    await made.page.locator('#plade').click();
    await made.page.waitForTimeout(500);
    await made.page.click('#k-del');
    await made.page.waitForTimeout(600);
    check(
      `${label} share: a dismissed sheet leaves the button and the page as they were`,
      (await made.page.locator('#k-del').textContent()) === 'Del' &&
        (await made.page.evaluate(() => window.__shareCalls)) === 1 &&
        (await made.page.evaluate(() => window.__copied)) === null &&
        (await made.page.locator('#status').textContent()) !== 'Delt.',
    );
    await noIssues(`${label} share dismissed`, made.page, made.errors);
    await made.context.close();
  }

  made = await open(browser, options, { stubs: 'audio,gate', seeds: { 'bmo-lyd': '0' } });
  await ready(made.page);
  await made.page.waitForFunction(
    () =>
      performance
        .getEntriesByType('resource')
        .some(r => r.name.includes('/assets/js/core/sound.js')),
    null,
    { timeout: 8000 },
  );
  await made.page.waitForTimeout(300);
  const button = made.page.locator('#lyd');
  await button.click();
  await made.page.waitForTimeout(700);
  const soundState = () =>
    made.page.evaluate(() => ({
      pressed: document.querySelector('#lyd').getAttribute('aria-pressed'),
      on: window.bolletaarn.page.sound.on,
      live: window.bolletaarn.page.sound.live,
      flag: localStorage.getItem('bmo-lyd'),
    }));
  let now = await soundState();
  check(
    `${label} sound gate: the first tap paints the button and the sound is live`,
    now.pressed === 'true' && now.on && now.live && now.flag === '1',
    JSON.stringify(now),
  );
  check(
    `${label} sound gate: the audio context was only resumed inside a tap`,
    (await made.page.evaluate(() => window.__resumeCalls)).every(Boolean),
  );
  await made.page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
  });
  now = await soundState();
  check(
    `${label} pagehide: the site's own sound flag is put back`,
    now.flag === '0',
    JSON.stringify(now),
  );
  await made.page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  now = await soundState();
  check(
    `${label} pageshow from the back and forward cache: the button matches the sound`,
    now.pressed === String(now.on) && now.on && now.flag === '1',
    JSON.stringify(now),
  );
  await made.page.mouse.click(60, 300);
  await made.page.waitForTimeout(500);
  now = await soundState();
  check(`${label} a later tap keeps the sound live`, now.live && now.pressed === 'true');
  await button.click();
  await made.page.waitForTimeout(400);
  now = await soundState();
  check(
    `${label} sound gate: the button turns it off and the flag is as it was`,
    now.pressed === 'false' && !now.on && now.flag === '0',
    JSON.stringify(now),
  );
  await noIssues(`${label} sound gate`, made.page, made.errors);
  await made.context.close();

  made = await open(browser, options, { stubs: 'audio,gate' });
  await made.context.route(/assets\/js\/core\/sound\.js/, async route => {
    await sleep(2600);
    await route.continue();
  });
  await ready(made.page);
  await made.page.locator('#lyd').click();
  await made.page.waitForTimeout(300);
  check(
    `${label} sound before the engine has loaded: the button still paints`,
    (await made.page.locator('#lyd').getAttribute('aria-pressed')) === 'true' &&
      (await made.page.locator('#lyd').getAttribute('aria-label')) === 'Slå lyden fra',
  );
  await made.page.waitForTimeout(3500);
  check(
    `${label} sound before the engine has loaded: nothing resumed outside a tap`,
    (await made.page.evaluate(() => window.__resumeCalls)).every(Boolean),
    JSON.stringify(await made.page.evaluate(() => window.__resumeCalls)),
  );
  await made.page.mouse.click(60, 300);
  await made.page.waitForTimeout(700);
  check(
    `${label} sound before the engine has loaded: the next tap makes it live`,
    await made.page.evaluate(() => window.bolletaarn.page.sound.live),
  );
  await noIssues(`${label} late sound`, made.page, made.errors);
  await made.context.close();

  made = await open(browser, options);
  await ready(made.page);
  await made.page.waitForTimeout(1200);
  const base = made.page.viewportSize(),
    tall = { width: base.width, height: Math.round(base.height * 1.9) },
    first = await atlasWidth(made.page);
  await made.page.setViewportSize(tall);
  await made.page.waitForTimeout(1500);
  const tallAtlas = await atlasWidth(made.page);
  await made.page.setViewportSize(base);
  await made.page.waitForTimeout(1500);
  const backAtlas = await atlasWidth(made.page);
  await made.page.setViewportSize(tall);
  await sleep(100);
  await made.page.setViewportSize(base);
  await made.page.waitForTimeout(2200);
  const settled = await atlasWidth(made.page);
  check(
    `${label} a resize to a tall window and back inside the bake leaves the sprite at the final size`,
    first === backAtlas && settled === first && tallAtlas > first,
    `${first} ${tallAtlas} ${backAtlas} ${settled}`,
  );
  console.log(
    `${label} resize atlas base ${first}, tall ${tallAtlas}, back ${backAtlas}, quick ${settled}`,
  );
  const sizes = await made.page.evaluate(() => {
    const map = window.bolletaarn.walker.figure.mesh.material.map.image;
    return [map.width, map.height, devicePixelRatio];
  });
  check(`${label} the sprite atlas stays within 4096 px`, Math.max(sizes[0], sizes[1]) <= 4096);
  console.log(`${label} sprite atlas ${sizes[0]}x${sizes[1]} at ratio ${sizes[2]}`);
  await noIssues(`${label} resize`, made.page, made.errors);
  await made.context.close();
};

(async () => {
  const steder = (await site('kort/steder.js')).steder;
  const { towerFrom } = await site('taarnet/tower-data.js');
  const { tourStops } = await site('taarnet/guide/tour-stops.js');
  const tower = towerFrom(steder);
  const data = {
    niches: tower.niches,
    expected: steder.filter(place => place.besog?.length).length,
    stops: tourStops(tower.niches),
  };
  const runs = [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }, GL],
    ['webkit iPhone', webkit, devices['iPhone 13'], {}],
  ];
  for (const [label, engine, options, launch] of runs) {
    if (ONLY && !label.includes(ONLY)) continue;
    current = label;
    const suffix = label.includes('iPhone') ? 'iphone' : 'desk';
    const shot = (page, name, fast) =>
      (fast ? Promise.resolve() : page.waitForTimeout(450)).then(async () => {
        const kept = await page.evaluate(() => (window.__csp || []).length),
          known = page.__errors.length;
        await page.screenshot({ path: path.join(SHOTS, `${name}-${suffix}.png`) });
        await sleep(150);
        await page.evaluate(count => window.__csp && (window.__csp.length = count), kept);
        page.__errors.length = known;
      });
    const browser = await engine.launch(launch);
    const suites = [
      mainSuite,
      deepLinkSuite,
      tracesSuite,
      stillSuite,
      keyboardSuite,
      themeSuite,
      detailSuite,
      fallbackSuite,
      closeSuite,
      nicheShareSuite,
      soundSuite,
      guardSuite,
      stillRideSuite,
      keyboardRideSuite,
      landscapeSuite,
      rideSuite,
      rideNightSuite,
    ];
    for (const suite of suites) {
      if (process.env.SUITES && !process.env.SUITES.split(',').includes(suite.name)) continue;
      try {
        await suite(browser, label, options, shot, data);
      } catch (error) {
        check(
          `${label} ${suite.name} ran to the end`,
          false,
          String(error.stack || error).slice(0, 400),
        );
      }
    }
    await browser.close();
  }
  for (const [name, count] of Object.entries(counts)) console.log(`${name}: ${count} checks`);
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

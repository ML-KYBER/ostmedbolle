import crypto from 'node:crypto';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8793').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'gade');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition opt-in disabled|Transition was skipped/;
const policyFor = html => {
  const hashes = tag =>
    [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))]
      .map(match => `'sha256-${crypto.createHash('sha256').update(match[1]).digest('base64')}'`)
      .join(' ');
  return POLICY.replace("script-src 'self'", `script-src 'self' ${hashes('script')}`).replace(
    "style-src 'self'",
    `style-src 'self' ${hashes('style')}`,
  );
};
const HREFS = [
  'kort/',
  'kort/#sol',
  'kort/#gaet-bollen',
  'kort/#smagsprofil',
  '#sange',
  '#spil',
  'boersen/',
  'galaksen/',
  'taarnet/',
  'park',
  'indeks/',
  'regnskab/',
  'bydel/',
  'bag/',
  'horoskop/',
  '#kiosk',
  'https://studio.ostmedbolle.dk/',
];
const LAST = HREFS.length - 1;
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const near = (a, b, tolerance = 8) => Math.abs(a - b) <= tolerance;

const open = async (browser, options, now, dark = false) => {
  const context = await browser.newContext(options);
  await context.addInitScript(
    ({ dark, tid }) => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(
          `${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber} ${e.sample}`,
        ),
      );
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-holger-hej', '1');
      localStorage.setItem('bmo-lulu', '1');
      localStorage.setItem('bmo-vogter', '1');
      localStorage.setItem(
        'bmo-samtykke',
        JSON.stringify({ v: 1, valg: 'nej', tid: tid || Date.now() }),
      );
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      if (dark) localStorage.setItem('bmo-mode', 'dark');
    },
    { dark, tid: now ? now.getTime() : 0 },
  );
  await context.route(/\/(index\.html)?(\?.*)?(#.*)?$/, async route => {
    if (new URL(route.request().url()).pathname.replace(/index\.html$/, '') !== '/')
      return route.fallback();
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        'content-security-policy': policyFor(await response.text()),
      },
    });
  });
  const page = await context.newPage();
  if (now) await page.clock.setFixedTime(now);
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !TEARDOWN.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !TEARDOWN.test(e.message) && errors.push(e.message.slice(0, 200)));
  return { context, page, errors };
};

const load = async page => {
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .hus');
  await settled(page, 1000);
};
const toStreet = async page => {
  await page.evaluate(() => {
    document.documentElement.classList.add('glider');
    scrollTo({
      top: document.querySelector('#univers').getBoundingClientRect().top + scrollY,
      behavior: 'instant',
    });
  });
  await page.waitForTimeout(800);
};
const state = page =>
  page.evaluate(() => {
    const strip = document.querySelector('.gade-strip');
    const stops = [...document.querySelectorAll('.univers-kort .uk')];
    const houses = stops.map(stop => (stop.classList.contains('hus') ? stop.parentElement : stop));
    const walker = document.querySelector('.bollenaut');
    const box = walker.getBoundingClientRect();
    const cur = houses.findIndex(h => h.classList.contains('taendt'));
    const door = i => {
      const r = stops[i].getBoundingClientRect();
      return (
        r.left +
        r.width *
          (stops[i].classList.contains('hus')
            ? 0.8125
            : stops[i].classList.contains('park-ven')
              ? 1.52
              : 0.5)
      );
    };
    return {
      sl: Math.round(strip.scrollLeft),
      max: Math.round(strip.scrollWidth - strip.clientWidth),
      town: Math.round(
        strip.scrollWidth -
          strip.clientWidth -
          (document.querySelector('.afgrund').getBoundingClientRect().right -
            document.querySelector('.skyggeborg').getBoundingClientRect().right),
      ),
      cur,
      lit: houses.filter(h => h.classList.contains('taendt')).length,
      walkerX: Math.round(box.left + box.width / 2),
      doorX: cur >= 0 ? Math.round(door(cur)) : null,
      doors: houses.map((h, i) => Math.round(door(i))),
      prevHidden: document.querySelector('.gade-pil.venstre').classList.contains('skjult'),
      nextHidden: document.querySelector('.gade-pil.hoejre').classList.contains('skjult'),
      vink: document.querySelector('.gade-pil.hoejre').classList.contains('vink'),
      gaar: walker.classList.contains('gaar'),
      back: walker.classList.contains('baglaens'),
      pageY: Math.round(scrollY),
      phase: [
        {
          'rgb(185, 223, 248)': 'dag',
          'rgb(127, 166, 216)': 'morgen',
          'rgb(63, 61, 122)': 'aften',
          'rgb(11, 18, 48)': 'nat',
        }[
          getComputedStyle(document.querySelector('.gade')).getPropertyValue('--himmel-1').trim()
        ] || 'ukendt',
      ],
      season: ['vinter', 'jul'].filter(c => document.querySelector('.gade').classList.contains(c)),
    };
  });
const settled = async (page, least) => {
  await page.waitForTimeout(least);
  let last = null;
  for (let i = 0; i < 24; i++) {
    const now = await page.evaluate(() => {
      const strip = document.querySelector('.gade-strip');
      const walker = document.querySelector('.bollenaut');
      return `${Math.round(strip.scrollLeft)}|${walker.getBoundingClientRect().left | 0}|${walker.classList.contains('gaar')}`;
    });
    if (now === last && now.endsWith('false')) return;
    last = now;
    await page.waitForTimeout(150);
  }
};
const atDoor = s => s.cur >= 0 && s.lit === 1 && near(s.walkerX, s.doorX);
const shot = async (page, errors, label, name) => {
  const violations = await page.evaluate(() => window.__csp);
  check(label + ' ' + name + ': no violations', violations.length === 0, violations.join(' | '));
  check(label + ' ' + name + ': no errors', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: path.join(SHOTS, name) });
  errors.length = 0;
  await page.evaluate(() => {
    window.__csp.length = 0;
  });
};
const orphans = page =>
  page.evaluate(() => {
    const bad = [];
    for (const node of document.querySelectorAll('main h1, .gade > p, .hus b, .hus span')) {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT),
        counts = [];
      let previous = null;
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        const re = /\S+/g;
        for (let m = re.exec(text.data); m; m = re.exec(text.data)) {
          const range = document.createRange();
          range.setStart(text, m.index);
          range.setEnd(text, m.index + m[0].length);
          const rect = range.getClientRects()[0];
          if (!rect) continue;
          if (previous === null || Math.abs(rect.top - previous) > 7) counts.push(1);
          else counts[counts.length - 1]++;
          previous = rect.top;
        }
      }
      if (counts.length > 1 && counts.at(-1) === 1) bad.push(node.textContent.trim().slice(0, 40));
    }
    return bad;
  });

(async () => {
  for (const [label, engine, options] of [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
    ['webkit iPhone', webkit, devices['iPhone 13']],
  ]) {
    const phone = label.includes('iPhone');
    const suffix = phone ? 'iphone' : 'desk';
    const browser = await engine.launch(
      phone ? {} : { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
    );
    const press = async selector => {
      const target = page.locator(selector);
      if (phone) await target.tap({ force: true });
      else await target.click({ force: true });
    };

    const { context, page, errors } = await open(
      browser,
      options,
      new Date('2026-12-12T10:00:00+01:00'),
    );
    await load(page);
    const structure = await page.evaluate(() => {
      const section = document.querySelector('section.gade');
      const strip = section.querySelector('.gade-strip');
      const stops = [...section.querySelectorAll('.univers-kort .uk')];
      const links = [...section.querySelectorAll('.univers-kort .hus')];
      return {
        sections: document.querySelectorAll('section.gade').length,
        height: Math.round(section.getBoundingClientRect().height),
        vh: innerHeight,
        hrefs: stops.map(a => a.getAttribute('href') || a.dataset.gade),
        facades: [...section.querySelectorAll('.univers-kort > li')].filter(li =>
          li.querySelector('svg.facade use[href*="gade.svg"]'),
        ).length,
        buns: links.filter(a => a.querySelector('img[src^="assets/bun-"]')).length,
        doors: links.filter(a => a.querySelector('.doerblad .doer')).length,
        sideways: document.documentElement.scrollWidth > innerWidth,
        strip: strip.scrollWidth > strip.clientWidth,
        stripTab: strip.getAttribute('tabindex'),
        arrows: [...section.querySelectorAll('.gade-pil')].map(b => b.getAttribute('aria-label')),
        hint: getComputedStyle(section.querySelector('.gade > p .rul')).display !== 'none',
        swipe: getComputedStyle(section.querySelector('.gade > p .swipe')).display !== 'none',
        snap: getComputedStyle(strip).scrollSnapType,
        bottoms: [...section.querySelectorAll('.univers-kort > li')].map(li =>
          Math.round(li.getBoundingClientRect().bottom),
        ),
      };
    });
    check(label + ' one street section', structure.sections === 1);
    check(
      label + ' the street is exactly one screen tall',
      Math.abs(structure.height - structure.vh) <= 1,
      `${structure.height} vs ${structure.vh}`,
    );
    check(
      label + ' the stops in order',
      JSON.stringify(structure.hrefs) === JSON.stringify(HREFS),
      structure.hrefs.join(),
    );
    check(
      label + ' every building has a facade, every shop a bun and a door',
      structure.facades === 15 && structure.buns === 10 && structure.doors === 10,
      JSON.stringify([structure.facades, structure.buns, structure.doors]),
    );
    check(
      label + ' the strip scrolls sideways, the page does not',
      structure.strip && !structure.sideways && structure.stripTab === '-1',
    );
    check(
      label + ' houses stand on one pavement',
      Math.max(...structure.bottoms) - Math.min(...structure.bottoms) <= 2,
      structure.bottoms.join(),
    );
    check(
      label + ' arrows are labelled',
      JSON.stringify(structure.arrows) === JSON.stringify(['Forrige hus', 'Næste hus']),
      structure.arrows.join(),
    );
    check(
      label + ' hint names the gesture',
      phone ? structure.swipe && !structure.hint : structure.hint && !structure.swipe,
      JSON.stringify([structure.hint, structure.swipe]),
    );
    check(
      label + ' no snapping: the free walk is driven by the script',
      structure.snap === 'none',
      structure.snap,
    );
    check(label + ' no word alone on a line', (await orphans(page)).length === 0);

    await toStreet(page);
    let s = await state(page);
    check(
      label + ' start: first house lit, walker at its door',
      s.cur === 0 && atDoor(s),
      JSON.stringify(s),
    );
    check(
      label + ' start: back arrow hidden, next arrow waving',
      s.prevHidden && !s.nextHidden && s.vink,
    );
    const pageY = s.pageY;
    const hit = await page.evaluate(() => {
      const r = document.querySelector('.gade-pil.hoejre').getBoundingClientRect();
      const bar = document.querySelector('footer .mini')?.getBoundingClientRect();
      const door = (
        document.querySelector('.taendt .doerblad') || document.querySelector('.taendt.uk')
      ).getBoundingClientRect();
      const board = (
        document.querySelector('.taendt .hus span') || document.querySelector('.borg-banner')
      ).getBoundingClientRect();
      const meets = (a, b) =>
        a &&
        b &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0 &&
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0;
      return {
        arrow: Math.min(r.width, r.height),
        barOverDoor: meets(bar, door),
        barOverBoard: meets(bar, board),
      };
    });
    check(label + ' arrows are at least 44px', hit.arrow >= 44, hit.arrow);
    check(
      label + ' the capsule bar covers neither door nor board',
      !hit.barOverDoor && !hit.barOverBoard,
    );
    await shot(page, errors, label, `test-${suffix}-start.png`);

    await press('.gade-pil.hoejre');
    await page.waitForTimeout(300);
    const mid = await state(page);
    await settled(page, 900);
    s = await state(page);
    check(
      label + ' next arrow: second house lit, walker at its door',
      s.cur === 1 && atDoor(s),
      JSON.stringify(s),
    );
    check(
      label + ' next arrow: the street moves, it does not jump',
      mid.sl > 0 && mid.sl < s.sl,
      `${mid.sl} -> ${s.sl}`,
    );
    check(
      label + ' next arrow: the walker walks while moving, stands still after',
      mid.gaar && !s.gaar,
    );
    check(label + ' next arrow: the waving stops, the page stays', !s.vink && s.pageY === pageY);
    await press('.gade-pil.hoejre');
    await settled(page, 900);
    await press('.gade-pil.venstre');
    await page.waitForTimeout(150);
    const backMid = await state(page);
    await settled(page, 900);
    s = await state(page);
    check(
      label + ' back arrow: one house back, facing left on the way',
      s.cur === 1 && atDoor(s) && backMid.back,
      JSON.stringify([s.cur, backMid.back]),
    );

    if (!phone) {
      await page.keyboard.press('ArrowRight');
      await settled(page, 900);
      s = await state(page);
      check(label + ' ArrowRight steps a house', s.cur === 2 && atDoor(s), JSON.stringify(s));
      await page.keyboard.press('ArrowLeft');
      await settled(page, 900);
      s = await state(page);
      check(label + ' ArrowLeft steps back', s.cur === 1 && atDoor(s), s.cur);
      const timing = page.evaluate(
        () =>
          new Promise(resolve => {
            const gaps = [];
            const start = performance.now();
            let last = start;
            const tick = now => {
              gaps.push(now - last);
              last = now;
              if (now - start < 700) requestAnimationFrame(tick);
              else resolve(gaps);
            };
            requestAnimationFrame(tick);
          }),
      );
      await page.keyboard.press('End');
      const gaps = await timing;
      await settled(page, 1200);
      s = await state(page);
      check(
        label + ' End: last house lit, walker at its door, next arrow stays (Gå videre)',
        s.cur === LAST && atDoor(s) && !s.nextHidden && !s.prevHidden,
        JSON.stringify(s),
      );
      check(
        label + ' End: the street stops at its edge and the walker walks on',
        s.sl === s.town && s.walkerX > innerWidthOf(options) * 0.5,
        `${s.sl}/${s.town} walker ${s.walkerX}`,
      );
      check(
        label + ' End: smooth frames during the walk',
        gaps.length >= 25 && Math.max(...gaps.slice(1)) < 120,
        `${gaps.length} frames, max gap ${Math.round(Math.max(...gaps.slice(1)))}`,
      );
      await shot(page, errors, label, `test-${suffix}-end.png`);
      await page.keyboard.press('Home');
      await settled(page, 1400);
      s = await state(page);
      check(
        label + ' Home: first house again',
        s.cur === 0 && atDoor(s) && s.prevHidden,
        JSON.stringify(s),
      );

      await page.mouse.move(720, 500);
      await page.mouse.wheel(0, 120);
      await settled(page, 900);
      s = await state(page);
      check(
        label + ' a wheel notch walks one house and keeps the page in place',
        s.cur === 1 && atDoor(s) && s.pageY === pageY,
        JSON.stringify(s),
      );
      await page.mouse.wheel(0, 120);
      await settled(page, 900);
      s = await state(page);
      check(label + ' a second notch walks on', s.cur === 2 && atDoor(s), s.cur);
      for (let i = 0; i < 12; i++) {
        await page.mouse.wheel(0, 25);
        await page.waitForTimeout(40);
      }
      await settled(page, 900);
      s = await state(page);
      check(
        label + ' a trackpad scroll carries the street on and keeps the page in place',
        s.cur >= 3 && s.lit === 1 && s.pageY === pageY,
        JSON.stringify(s),
      );
      await page.mouse.wheel(400, 0);
      await settled(page, 1000);
      s = await state(page);
      check(
        label + ' a sideways scroll carries the street on too',
        s.lit === 1 && s.cur >= 3,
        JSON.stringify(s),
      );
      await page.keyboard.press('Home');
      await settled(page, 1400);
      await page.mouse.wheel(0, -120);
      await settled(page, 1600);
      s = await state(page);
      check(
        label + ' wheel up at the first house glides the page back to the top',
        s.pageY < 40,
        s.pageY,
      );
      await toStreet(page);
      s = await state(page);
      check(
        label + ' back on the street: first house, walker at the door',
        s.cur === 0 && atDoor(s),
        JSON.stringify(s),
      );

      let focusedHouse = -1;
      for (let i = 0; i < 40 && focusedHouse < 0; i++) {
        await page.keyboard.press('Tab');
        focusedHouse = await page.evaluate(() =>
          [...document.querySelectorAll('.univers-kort .uk')].indexOf(document.activeElement),
        );
      }
      for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
      await settled(page, 900);
      s = await state(page);
      const focused = await page.evaluate(() => ({
        index: [...document.querySelectorAll('.univers-kort .uk')].indexOf(document.activeElement),
        visible: (() => {
          const r = document.activeElement.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth;
        })(),
        ring: document.activeElement.matches(':focus-visible'),
      }));
      check(
        label + ' Tab walks the street: the focused house is lit, at the door and visible',
        focusedHouse === 0 &&
          focused.index === 3 &&
          s.cur === 3 &&
          atDoor(s) &&
          focused.visible &&
          focused.ring,
        JSON.stringify([focusedHouse, focused, s.cur]),
      );
      await page.keyboard.press('Home');
      await settled(page, 1400);
      await page.mouse.click(720, 500);
    } else {
      await page.evaluate(() => {
        const strip = document.querySelector('.gade-strip');
        strip.scrollLeft = strip.scrollLeft + 640;
      });
      await settled(page, 1200);
      s = await state(page);
      check(
        label + ' a swipe lights the nearest house',
        s.cur >= 2 && s.lit === 1,
        JSON.stringify(s),
      );
      await page.evaluate(() => {
        const strip = document.querySelector('.gade-strip');
        strip.scrollLeft = strip.scrollWidth;
      });
      await settled(page, 1200);
      s = await state(page);
      check(
        label + ' swiped to the end: the last house is lit and the next arrow stays (Gå videre)',
        s.sl === s.max && s.cur === LAST && s.lit === 1 && !s.nextHidden,
        JSON.stringify(s),
      );
      s = await state(page);
      check(
        label + ' at the end the last house stays lit and the next arrow stays',
        s.cur === LAST && s.lit === 1 && !s.nextHidden,
        JSON.stringify(s),
      );
      await shot(page, errors, label, `test-${suffix}-end.png`);
      await page.evaluate(() => {
        document.querySelector('.gade-strip').scrollLeft = 0;
      });
      await settled(page, 1200);
      s = await state(page);
      check(
        label + ' swiped home: first house lit, back arrow gone',
        s.cur === 0 && s.lit === 1 && s.prevHidden,
        JSON.stringify(s),
      );
    }

    await press('.univers-kort a.h-galaksen');
    await page.waitForTimeout(80);
    const opening = await page.evaluate(() =>
      document.documentElement.classList.contains('husintro'),
    );
    await page.waitForURL(/galaksen\/$/, { timeout: 6000 }).catch(() => {});
    check(
      label + ' a click starts the film and then the page',
      opening && /galaksen\/$/.test(page.url()),
      `${opening} ${page.url()}`,
    );
    await page.goBack();
    await page.waitForSelector('.gade .hus');
    await settled(page, 1200);
    s = await state(page);
    const stamp = await page.evaluate(() => {
      const li = document.querySelector('.univers-kort a.h-galaksen').parentElement;
      return {
        besoegt: li.classList.contains('besoegt'),
        text: getComputedStyle(li.querySelector('.hus'), '::after').content,
        others: document.querySelectorAll('.univers-kort > li.besoegt').length,
        ind: document.querySelectorAll('.univers-kort > li.ind').length,
      };
    });
    check(
      label + ' back: the street remembers the house',
      s.cur === 7 && atDoor(s),
      JSON.stringify(s),
    );
    check(
      label + ' back: the visited house wears its stamp, door shut',
      stamp.besoegt && /Besøgt/.test(stamp.text) && stamp.others === 1 && stamp.ind === 0,
      JSON.stringify(stamp),
    );
    await shot(page, errors, label, `test-${suffix}-besoegt.png`);

    await press('.gade-pil.hoejre');
    await settled(page, 900);
    await press('.gade-pil.hoejre');
    await settled(page, 900);
    await press('.univers-kort .sal.s1');
    await page.waitForTimeout(1800);
    const map = await page.evaluate(() => ({
      inert: document.querySelector('main').inert,
      url: location.pathname + location.hash,
      ind: document.querySelectorAll('.univers-kort > li.ind').length,
    }));
    check(
      label + ' a map house opens the map layer instead',
      map.inert && map.url.startsWith('/kort/') && map.ind === 0,
      JSON.stringify(map),
    );
    await page.goBack();
    await page.waitForTimeout(3600);
    s = await state(page);
    const afterMap = await page.evaluate(() => document.querySelector('main').inert);
    check(
      label + ' back from the map: the street is live again at the same house',
      !afterMap && s.cur === 2 && atDoor(s),
      JSON.stringify([afterMap, s.cur]),
    );
    check(
      label + ' no errors or violations in the walk',
      errors.length === 0 && (await page.evaluate(() => window.__csp.length)) === 0,
      errors.join(' | '),
    );
    await context.close();

    const props = await open(browser, options, new Date('2026-12-12T10:00:00+01:00'));
    await load(props.page);
    await toStreet(props.page);
    const rests = [];
    for (let i = 0; i <= LAST; i++) {
      rests.push(
        await props.page.evaluate(() => {
          const cap = document.querySelector('footer .mini').getBoundingClientRect();
          const motto = document.querySelector('footer .motto').getBoundingClientRect();
          const arrows = [...document.querySelectorAll('.gade-pil')]
            .map(e => e.getBoundingClientRect())
            .filter(r => r.width);
          const walker = document.querySelector('.bollenaut').getBoundingClientRect();
          const houses = [...document.querySelectorAll('.univers-kort .uk')].map(stop =>
            stop.classList.contains('hus') ? stop.parentElement : stop,
          );
          const clash = (r, z, m) => r.left < z.right + m && r.right > z.left - m;
          const hits = [...document.querySelectorAll('.gade-forgrund .pynt')]
            .map(e => ({ name: e.classList[2], r: e.getBoundingClientRect() }))
            .filter(({ r }) => r.width && r.right > 0 && r.left < innerWidth)
            .filter(
              ({ r }) =>
                clash(r, cap, 96) ||
                clash(r, motto, 96) ||
                clash(r, walker, 0) ||
                arrows.some(a => clash(r, a, 0)),
            )
            .map(({ name }) => name);
          return { cur: houses.findIndex(h => h.classList.contains('taendt')), hits };
        }),
      );
      await props.page.evaluate(() => document.querySelector('.gade-pil.hoejre').click());
      await props.page.waitForTimeout(1100);
    }
    const shown = await props.page.evaluate(
      () =>
        [...document.querySelectorAll('.gade-forgrund .pynt')].filter(
          e => getComputedStyle(e).display !== 'none',
        ).length,
    );
    check(
      label +
        ' foreground: nothing rests by the capsule, the motto, the arrows or the Bollenaut, at every stop',
      rests.map(r => r.cur).join() === [...Array(LAST + 1).keys()].join() &&
        rests.every(r => !r.hits.length),
      JSON.stringify(rests.filter(r => r.hits.length)),
    );
    check(
      label + ' foreground: props make way for the corner arrows, some stay on computers',
      phone || shown >= 1,
      String(shown),
    );
    check(label + ' foreground: no errors', props.errors.length === 0, props.errors.join(' | '));
    await props.context.close();

    for (const [name, time, dark, want] of [
      ['light morning', '2026-12-12T08:30:00+01:00', false, { phase: 'dag', season: 'vinter,jul' }],
      ['light evening', '2026-12-12T15:40:00+01:00', false, { phase: 'dag', season: 'vinter,jul' }],
      ['light night', '2026-12-12T21:00:00+01:00', false, { phase: 'dag', season: 'vinter,jul' }],
      ['july', '2026-07-12T12:00:00+02:00', false, { phase: 'dag', season: '' }],
      ['february', '2027-02-10T12:00:00+01:00', false, { phase: 'dag', season: 'vinter' }],
      ['dark morning', '2026-12-12T10:00:00+01:00', true, { phase: 'nat', season: 'vinter,jul' }],
      ['night', '2026-12-12T21:00:00+01:00', true, { phase: 'nat', season: 'vinter,jul' }],
    ]) {
      const run = await open(browser, options, new Date(time), dark);
      await load(run.page);
      await toStreet(run.page);
      const got = await state(run.page);
      const sky = await run.page.evaluate(() => ({
        sun: +getComputedStyle(document.querySelector('.gade-himmel .sol')).opacity,
        moon: +getComputedStyle(document.querySelector('.gade-himmel .maane')).opacity,
        snow: getComputedStyle(document.querySelector('.gade-sne')).display,
        lights: getComputedStyle(document.querySelector('.gade'))
          .getPropertyValue('--jul-lys')
          .trim(),
      }));
      check(
        label + ' ' + name + ': phase and season',
        got.phase.join() === want.phase && got.season.join() === want.season && atDoor(got),
        JSON.stringify([got.phase, got.season, got.cur]),
      );
      check(
        label + ' ' + name + ': sun by day, moon by night',
        want.phase === 'nat' ? sky.moon === 1 && sky.sun === 0 : sky.sun === 1 && sky.moon === 0,
        JSON.stringify(sky),
      );
      check(
        label + ' ' + name + ': snow in winter only',
        (sky.snow !== 'none') === want.season.includes('vinter'),
        sky.snow,
      );
      if (name === 'night') await shot(run.page, run.errors, label, `test-${suffix}-nat.png`);
      check(label + ' ' + name + ': no errors', run.errors.length === 0, run.errors.join(' | '));
      await run.context.close();
    }

    const calm = await open(
      browser,
      { ...options, reducedMotion: 'reduce' },
      new Date('2026-12-12T10:00:00+01:00'),
    );
    await load(calm.page);
    await toStreet(calm.page);
    await calm.page.waitForTimeout(600);
    const calmState = await state(calm.page);
    const running = await calm.page.evaluate(() => ({
      anims: document
        .querySelector('.gade')
        .getAnimations({ subtree: true })
        .filter(a => a.playState === 'running').length,
      snow: getComputedStyle(document.querySelector('.gade-sne')).display,
      skyline: document.querySelector('.gade-skyline').style.transform,
    }));
    check(
      label + ' reduced motion: nothing animates, no snow, no parallax',
      running.anims === 0 && running.snow === 'none' && !running.skyline,
      JSON.stringify(running),
    );
    const pressCalm = async selector => {
      const target = calm.page.locator(selector);
      if (phone) await target.tap({ force: true });
      else await target.click({ force: true });
    };
    await pressCalm('.gade-pil.hoejre');
    await calm.page.waitForTimeout(150);
    const calmAfter = await state(calm.page);
    check(
      label + ' reduced motion: the arrow still moves the street, at once',
      calmState.cur === 0 && calmAfter.cur === 1 && atDoor(calmAfter) && !calmAfter.gaar,
      JSON.stringify(calmAfter),
    );
    check(label + ' reduced motion: no errors', calm.errors.length === 0, calm.errors.join(' | '));
    await calm.context.close();

    if (phone) {
      const small = await open(
        browser,
        { ...options, viewport: { width: 320, height: 568 } },
        new Date('2026-12-12T10:00:00+01:00'),
      );
      await load(small.page);
      await toStreet(small.page);
      const tiny = await state(small.page);
      const fit = await small.page.evaluate(() => {
        const hint = document.querySelector('.gade > p').getBoundingClientRect();
        const tops = [...document.querySelectorAll('.hus')].map(h => h.getBoundingClientRect().top);
        const sign = document.querySelector('.skilt').getBoundingClientRect();
        return {
          hintClear: !hint.height || hint.bottom <= Math.min(...tops),
          signClear: sign.left >= 0 && sign.right <= innerWidth,
          sideways: document.documentElement.scrollWidth > innerWidth,
        };
      });
      check(
        label + ' 320 wide: street fits, hint and sign clear, walker at the door',
        atDoor(tiny) && fit.hintClear && fit.signClear && !fit.sideways,
        JSON.stringify([tiny.cur, fit]),
      );
      check(label + ' 320 wide: no word alone on a line', (await orphans(small.page)).length === 0);
      await shot(small.page, small.errors, label, 'test-320.png');
      await small.context.close();
    } else {
      const laptop = await open(
        browser,
        { viewport: { width: 1280, height: 680 } },
        new Date('2026-12-12T10:00:00+01:00'),
      );
      await load(laptop.page);
      await toStreet(laptop.page);
      const low = await state(laptop.page);
      const fit = await laptop.page.evaluate(() => {
        const hint = document.querySelector('.gade > p').getBoundingClientRect();
        const tops = [...document.querySelectorAll('.hus')].map(h => h.getBoundingClientRect().top);
        return {
          hintClear: !hint.height || hint.bottom <= Math.min(...tops),
          sideways: document.documentElement.scrollWidth > innerWidth,
        };
      });
      check(
        label + ' 680 tall: street fits under the hint',
        atDoor(low) && fit.hintClear && !fit.sideways,
        JSON.stringify([low.cur, fit]),
      );
      check(
        label + ' 680 tall: no word alone on a line',
        (await orphans(laptop.page)).length === 0,
      );
      await laptop.context.close();
    }
    {
      const ground = await open(browser, options, new Date('2026-12-12T10:00:00+01:00'));
      await load(ground.page);
      await toStreet(ground.page);
      const read = () =>
        ground.page.evaluate(() => {
          const foot = document.querySelector('footer');
          return {
            cls: [...foot.classList]
              .filter(name => ['paa-klippe', 'delt', 'ved-brud'].includes(name))
              .join(','),
            brud: foot.style.getPropertyValue('--brud'),
            rock: document.querySelector('.gade').classList.contains('klippegrund'),
          };
        });
      const walk = async stop => {
        await ground.page.evaluate(async stop => {
          const { walkTo } = await import('/assets/js/street/street.js');
          walkTo(stop, true);
        }, stop);
        await ground.page.waitForTimeout(700);
        return read();
      };
      const recount = async () => {
        const before = await read();
        await ground.page.evaluate(() =>
          document
            .querySelector('.gade')
            .dispatchEvent(new CustomEvent('gade:skridt', { detail: {} })),
        );
        const after = await read();
        return JSON.stringify(before) === JSON.stringify(after);
      };
      const first = await walk(0);
      check(
        label + ' ground: no footer state at the first stop',
        first.cls === '' && first.brud === '' && !first.rock,
        JSON.stringify(first),
      );
      const seen = [];
      for (let stop = 12; stop <= LAST; stop++) seen.push([stop, await walk(stop)]);
      const names = seen.map(([, state]) => state.cls);
      check(
        label + ' ground: the footer warns, splits at the break and ends on the rock',
        names.includes('ved-brud') &&
          names[names.length - 1] === 'paa-klippe' &&
          names.indexOf('ved-brud') < names.lastIndexOf('paa-klippe') &&
          (phone ||
            (names.includes('delt') &&
              names.indexOf('ved-brud') < names.indexOf('delt') &&
              names.indexOf('delt') < names.lastIndexOf('paa-klippe'))),
        JSON.stringify(seen),
      );
      check(
        label + ' ground: the split carries its width in px',
        seen
          .filter(([, state]) => state.cls === 'delt')
          .every(([, state]) => /^\d+px$/.test(state.brud)),
        JSON.stringify(seen),
      );
      check(label + ' ground: the last stop holds its state', await recount());
      const size = ground.page.viewportSize();
      for (const [width, height] of [
        [Math.round(size.width * 0.8), size.height],
        [size.width, Math.round(size.height * 0.8)],
        [size.width, size.height],
      ]) {
        await ground.page.setViewportSize({ width, height });
        await ground.page.waitForTimeout(900);
        check(
          label + ` ground: after a resize to ${width} by ${height} the state is current`,
          await recount(),
          JSON.stringify(await read()),
        );
      }
      await ground.page.setViewportSize(size);
      await walk(14);
      check(label + ' ground: stop 14 is current after the resizes', await recount());
      const back = await walk(0);
      check(
        label + ' ground: walking back clears every state',
        back.cls === '' && back.brud === '' && !back.rock,
        JSON.stringify(back),
      );
      const ask = name =>
        ground.page.evaluate(name => {
          document
            .querySelector('.gade')
            .dispatchEvent(new CustomEvent('gade:liv', { detail: name }));
        }, name);
      const clear = async () => {
        await ground.page.evaluate(() =>
          document
            .querySelectorAll('.liv-cykel, .liv-maage')
            .forEach(el => el.getAnimations().forEach(run => run.cancel())),
        );
        await ground.page.waitForTimeout(400);
      };
      await clear();
      await ask('cykel');
      await ground.page.waitForTimeout(300);
      check(
        label + ' life: a forced bike runs while the street is quiet',
        await ground.page.evaluate(() => !!document.querySelector('.liv-cykel.koerer')),
      );
      await clear();
      await ground.page.evaluate(() => document.documentElement.classList.add('jagt'));
      await ask('maage');
      await ground.page.waitForTimeout(300);
      check(
        label + ' life: a forced gull does nothing during a chase',
        await ground.page.evaluate(() => !document.querySelector('.liv-maage.flyver')),
      );
      await ground.page.evaluate(() => document.documentElement.classList.remove('jagt'));
      for (const [width, height] of [
        [size.width, size.height],
        [667, 375],
        [844, 390],
      ]) {
        await ground.page.setViewportSize({ width, height });
        await ground.page.waitForTimeout(900);
        await clear();
        await ask('maage');
        await ground.page.waitForTimeout(300);
        const flights = [];
        for (let i = 0; i < 4; i++) {
          flights.push(
            await ground.page.evaluate(() => {
              const bird = document.querySelector('.liv-maage.flyver svg');
              if (!bird) return null;
              const box = bird.getBoundingClientRect();
              return [Math.round(box.top), Math.round(box.bottom), innerHeight];
            }),
          );
          await ground.page.waitForTimeout(400);
        }
        check(
          label + ` life: the gull flies and stays whole in the window at ${width} by ${height}`,
          flights.every(f => f && f[0] >= 0 && f[1] <= f[2]),
          JSON.stringify(flights),
        );
      }
      check(label + ' ground: no errors', ground.errors.length === 0, ground.errors.join(' | '));
      await ground.context.close();
    }
    await browser.close();
  }
  console.log(`gade_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

function innerWidthOf(options) {
  return options.viewport.width;
}

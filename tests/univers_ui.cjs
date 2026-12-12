const { chromium, webkit, devices } = require('playwright');
const path = require('path');
const crypto = require('crypto');
const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/$/, '');
const SHOTS = path.join(__dirname, '..', 'previews', 'natbyg');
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
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const HREFS = [
  'boersen/',
  'galaksen/',
  'jul/',
  'kort/#gaet-bollen',
  'indeks/',
  'regnskab/',
  'bydel/',
  'bag/',
  'horoskop/',
  'kort/#smagsprofil',
  'kort/#spoerg',
];
const ART = [1, 2, 3, 4, 5, 6, 3, 5, 6, 2, 4];
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};

const open = async (browser, options, now) => {
  const context = await browser.newContext(options);
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(
        `${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber} ${e.sample}`,
      ),
    );
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  });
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
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  return { context, page, errors };
};

const load = async page => {
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.univers .uk');
  await page.waitForTimeout(1200);
};

const scrollTo = async (page, fraction) => {
  await page.evaluate(f => {
    const main = document.querySelector('main');
    document.documentElement.classList.add('glider');
    window.scrollTo({ top: Math.round(f * main.offsetHeight), behavior: 'instant' });
  }, fraction);
  await page.waitForTimeout(350);
};

const glideChecks = async (page, label, phone) => {
  const y = () => page.evaluate(() => Math.round(scrollY));
  const info = await page.evaluate(() => {
    const root = document.documentElement;
    root.classList.remove('glider');
    window.scrollTo({ top: 0, behavior: 'instant' });
    return {
      snap: root.classList.contains('snap'),
      type: getComputedStyle(root).scrollSnapType,
      target: Math.round(document.querySelector('#univers').getBoundingClientRect().top + scrollY),
      max: root.scrollHeight - innerHeight,
    };
  });
  await page.waitForTimeout(300);
  const near = (value, goal) => Math.abs(value - goal) <= 2;
  check(label + ' glide: snap class on', info.snap, JSON.stringify(info));
  if (phone) {
    check(label + ' snap: mandatory on touch', info.type === 'y mandatory', info.type);
    const land = async top => {
      await page.evaluate(v => window.scrollTo({ top: v, behavior: 'instant' }), top);
      await page.waitForTimeout(600);
      return y();
    };
    check(
      label + ' snap: a third of the way goes back up',
      near(await land(Math.round(info.target * 0.3)), 0),
    );
    check(
      label + ' snap: two thirds goes to the universe',
      near(await land(Math.round(info.target * 0.7)), info.target),
    );
    check(
      label + ' snap: the street is the end of the page',
      near(info.max, info.target),
      `${info.max} vs ${info.target}`,
    );
    check(
      label + ' snap: the end of the list is reachable',
      near(await land(info.max), info.max),
      info.max,
    );
    await land(0);
  } else {
    check(label + ' glide: no CSS snap on a computer', info.type === 'none', info.type);
    await page.mouse.move(640, 360);
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(450);
    const during = await y();
    check(label + ' glide: moving, not jumping', during > 0 && during < info.target - 20, during);
    const tail = Date.now();
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 12);
      await page.waitForTimeout(40);
    }
    check(
      label + ' glide: tail sent inside the glide window',
      Date.now() - tail < 1400,
      Date.now() - tail,
    );
    await page.waitForTimeout(500);
    check(
      label + ' glide: wheel down lands on the universe, tail swallowed',
      near(await y(), info.target),
      await y(),
    );
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(1400);
    check(label + ' glide: wheel up goes back to the top', near(await y(), 0), await y());
    await page.keyboard.press('PageDown');
    await page.waitForTimeout(1400);
    check(label + ' glide: PageDown', near(await y(), info.target), await y());
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(1400);
    check(label + ' glide: ArrowUp', near(await y(), 0), await y());
    await page.mouse.down();
    await page.mouse.up();
    await page.evaluate(
      t => window.scrollTo({ top: Math.round(t * 0.4), behavior: 'instant' }),
      info.target,
    );
    await page.waitForTimeout(1600);
    check(
      label + ' glide: a stop half way settles on the universe',
      near(await y(), info.target),
      await y(),
    );
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(300);
  }
  await page.evaluate(() => document.querySelector('a.ned').click());
  await page.waitForTimeout(1500);
  check(label + ' glide: the hint lands on the universe', near(await y(), info.target), await y());
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(300);
};

const orphans = page =>
  page.evaluate(() => {
    const bad = [];
    for (const node of document.querySelectorAll('.univers h2, .univers > p, .uk b, .uk span')) {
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

const shot = async (page, errors, label, name) => {
  const violations = await page.evaluate(() => window.__csp);
  check(
    label + ' ' + name + ': no violations before the shot',
    violations.length === 0,
    violations.join(' | '),
  );
  check(
    label + ' ' + name + ': no errors before the shot',
    errors.length === 0,
    errors.join(' | '),
  );
  await page.screenshot({ path: path.join(SHOTS, name) });
  errors.length = 0;
  await page.evaluate(() => {
    window.__csp.length = 0;
  });
};

const state = page =>
  page.evaluate(() => {
    const opacity = selector => +getComputedStyle(document.querySelector(selector)).opacity;
    const cards = [...document.querySelectorAll('.univers-kort > li')];
    return {
      slot: opacity('.slot'),
      lastCard: +getComputedStyle(cards.at(-1)).opacity,
      logoAnims: document.querySelector('.logo').getAnimations().length,
      heroAnims: [...document.querySelector('main').children].flatMap(el => el.getAnimations())
        .length,
      sectionAnims: [...document.querySelector('.univers').querySelectorAll('h2, p, li')].flatMap(
        el => el.getAnimations(),
      ).length,
    };
  });

(async () => {
  for (const [label, engine, options] of [
    ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }],
    ['webkit iPhone', webkit, devices['iPhone 13']],
  ]) {
    const phone = label.includes('iPhone'),
      suffix = phone ? 'iphone' : 'desk';
    const browser = await engine.launch();

    const { context, page, errors } = await open(
      browser,
      options,
      new Date('2026-12-12T10:00:00+01:00'),
    );
    await load(page);
    check(label + ' one section', (await page.locator('section.univers').count()) === 1);
    check(
      label + ' section labelled',
      (await page.locator('section.univers').getAttribute('aria-labelledby')) === 'univers-h',
    );
    const hrefs = await page
      .locator('.univers-kort > li > a')
      .evaluateAll(links => links.map(link => link.getAttribute('href')));
    check(
      label + ' eleven cards in order with hrefs',
      JSON.stringify(hrefs) === JSON.stringify(HREFS),
      hrefs,
    );
    const art = await page
      .locator('.univers-kort img')
      .evaluateAll(images => images.map(image => image.getAttribute('src')));
    check(
      label + ' bun art',
      JSON.stringify(art) === JSON.stringify(ART.map(n => `assets/bun-${n}.svg`)),
      art,
    );
    check(label + ' hint link', (await page.locator('a.ned').getAttribute('href')) === '#univers');
    const bar = await page.evaluate(() => {
      const footer = document.querySelector('footer');
      const stickers = [...document.querySelectorAll('footer .mini .mode')];
      const inView = r => r.top >= 0 && r.bottom <= innerHeight + 1;
      const top = {
        footer: inView(footer.getBoundingClientRect()),
        stickers: stickers.every(s => inView(s.getBoundingClientRect())),
        count: stickers.length,
        motto: !footer.classList.contains('stil'),
        solid: getComputedStyle(document.querySelector('footer .mini')).backgroundColor,
        halo: getComputedStyle(footer, '::before').content,
      };
      scrollTo(0, document.querySelector('#univers').offsetTop + innerHeight * 0.3);
      return new Promise(resolve =>
        requestAnimationFrame(() =>
          setTimeout(() => {
            const mid = {
              footer: inView(footer.getBoundingClientRect()),
              stickers: stickers.every(s => inView(s.getBoundingClientRect())),
              motto: !footer.classList.contains('stil'),
            };
            scrollTo(0, document.body.scrollHeight);
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                const end = {
                  footer: inView(footer.getBoundingClientRect()),
                  below:
                    footer.getBoundingClientRect().top >=
                      document.querySelector('#univers').getBoundingClientRect().bottom - 120 &&
                    footer.getBoundingClientRect().bottom <= innerHeight + 1,
                };
                scrollTo(0, 0);
                requestAnimationFrame(() =>
                  requestAnimationFrame(() =>
                    setTimeout(
                      () => resolve({ top, mid, end, back: !footer.classList.contains('stil') }),
                      200,
                    ),
                  ),
                );
              }),
            );
          }, 200),
        ),
      );
    });
    check(
      label + ' mini menu on the first screen',
      bar.top.footer && bar.top.stickers && bar.top.count === 5,
      JSON.stringify(bar.top),
    );
    check(
      label + ' mini menu stays while scrolling',
      bar.mid.footer && bar.mid.stickers,
      JSON.stringify(bar.mid),
    );
    check(
      label + ' mini menu settles in the pavement',
      bar.end.footer && bar.end.below,
      JSON.stringify(bar.end),
    );
    check(label + ' Prototype line on the first screen', bar.top.motto, JSON.stringify(bar.top));
    check(label + ' Prototype line hides on the universe', !bar.mid.motto, JSON.stringify(bar.mid));
    check(label + ' Prototype line back at the top', bar.back);
    check(
      label + ' stickers on a solid capsule, no halo',
      bar.top.solid !== 'rgba(0, 0, 0, 0)' && bar.top.halo === 'none',
      JSON.stringify(bar.top),
    );
    check(
      label + ' sticker 12 Dec',
      (await page.locator('.uk.syl .laage').allTextContents()).join() === 'Låge 12 er åben',
    );
    check(
      label + ' cards keyboard reachable',
      await page
        .locator('.univers-kort a')
        .evaluateAll(links => links.every(link => link.tabIndex === 0)),
    );

    let s = await state(page);
    check(label + ' scroll 0: slot opaque', s.slot === 1, s.slot);
    check(
      label + ' scroll 0: no animations on the hero',
      s.logoAnims === 0 && s.heroAnims === 0,
      JSON.stringify(s),
    );
    const pinned = await page.evaluate(() => {
      const main = document.querySelector('main');
      return { top: main.getBoundingClientRect().top, h: main.offsetHeight };
    });
    await shot(page, errors, label, `universet-${suffix}-0.png`);
    await scrollTo(page, 0.36);
    s = await state(page);
    check(label + ' half way: slot fading', s.slot > 0 && s.slot < 1, s.slot);
    await shot(page, errors, label, `universet-${suffix}-50.png`);
    await scrollTo(page, 0.72);
    s = await state(page);
    check(label + ' 0.72: slot gone', s.slot === 0, s.slot);
    check(label + ' 0.72: last card in', s.lastCard === 1, s.lastCard);
    const stuck = await page.evaluate(
      () => document.querySelector('main').getBoundingClientRect().top,
    );
    check(label + ' hero stays pinned', stuck > -50 || phone, stuck + ' vs ' + pinned.top);
    await glideChecks(page, label, phone);
    await scrollTo(page, 1.2);
    const lone = await orphans(page);
    check(label + ' no word alone on a line', lone.length === 0, lone.join(' | '));
    const street = await page.evaluate(() => {
      const section = document.querySelector('.univers').getBoundingClientRect();
      const strip = document.querySelector('.gade-strip');
      const bottoms = [...document.querySelectorAll('.univers-kort > li')].map(li =>
        Math.round(li.getBoundingClientRect().bottom),
      );
      return {
        full: Math.abs(section.height - innerHeight) <= 1,
        oneRow: Math.max(...bottoms) - Math.min(...bottoms) <= 2,
        sideways: document.documentElement.scrollWidth > innerWidth,
        strip: strip.scrollWidth > strip.clientWidth,
      };
    });
    check(
      label + ' the street fills the stage in one row',
      street.full && street.oneRow && street.strip && !street.sideways,
      JSON.stringify(street),
    );
    await shot(page, errors, label, `universet-${suffix}-100.png`);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(400);
    s = await state(page);
    check(
      label + ' back at 0: restored',
      s.slot === 1 && s.heroAnims === 0 && s.sectionAnims === 0 && s.logoAnims === 0,
      JSON.stringify(s),
    );
    await page.evaluate(() => {
      document.querySelector('a.ned').click();
    });
    await page.waitForTimeout(1500);
    check(
      label + ' hint scrolls to the section',
      await page.evaluate(() => {
        const rect = document.querySelector('#univers').getBoundingClientRect();
        return rect.top < innerHeight * 0.5;
      }),
    );
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    if (phone) {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.waitForTimeout(500);
      await scrollTo(page, 1.2);
      const lone320 = await orphans(page);
      check(label + ' 320: no word alone on a line', lone320.length === 0, lone320.join(' | '));
      check(
        label + ' 320: no sideways scroll, first door at the walker, hint clear of the roofs',
        await page.evaluate(() => {
          const walker = document.querySelector('.bollenaut').getBoundingClientRect(),
            first = document.querySelector('.hus').getBoundingClientRect(),
            hint = document.querySelector('.gade > p').getBoundingClientRect(),
            tops = [...document.querySelectorAll('.hus')].map(h => h.getBoundingClientRect().top);
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            Math.abs(walker.left + walker.width / 2 - (first.left + first.width * 0.8125)) <= 8 &&
            hint.bottom <= Math.min(...tops)
          );
        }),
      );
      await shot(page, errors, label, 'universet-320.png');
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.setViewportSize({ width: 390, height: 844 });
    } else {
      await scrollTo(page, 1.2);
      await page.locator('footer button.mode[aria-label="Mørk tilstand"]').click();
      await page.waitForTimeout(3600);
      check(
        label + ' dark on',
        await page.evaluate(() => document.documentElement.classList.contains('dark')),
      );
      const night = await page.evaluate(() => ({
        nat:
          getComputedStyle(document.querySelector('.univers'))
            .getPropertyValue('--himmel-1')
            .trim() === 'rgb(11, 18, 48)',
        lit: document.querySelectorAll('.univers-kort > li.taendt').length,
      }));
      check(
        label + ' dark mode turns the street to night',
        night.nat && night.lit === 1,
        JSON.stringify(night),
      );
      await shot(page, errors, label, 'universet-dark-desk.png');
      await page.locator('footer button.mode[aria-label="Mørk tilstand"]').click();
      await page.waitForTimeout(3600);
    }
    await context.close();

    const late = await open(browser, options, new Date('2026-12-30T10:00:00+01:00'));
    await load(late.page);
    check(
      label + ' sticker 30 Dec',
      (await late.page.locator('.uk.syl .laage').allTextContents()).join() === 'Alle låger er åbne',
    );
    await late.context.close();

    const early = await open(browser, options, new Date('2026-11-05T10:00:00+01:00'));
    await load(early.page);
    check(label + ' no sticker 5 Nov', (await early.page.locator('.laage').count()) === 0);
    await early.context.close();

    const policy = await open(browser, options, new Date('2026-12-12T10:00:00+01:00'));
    await load(policy.page);
    await policy.page.evaluate(() => document.querySelector('.mini .pol').click());
    await policy.page.waitForSelector('#privat:not([hidden])');
    await policy.page.waitForTimeout(2200);
    await scrollTo(policy.page, 0.6);
    await scrollTo(policy.page, 1.2);
    const readable = await policy.page.evaluate(() => ({
      privat: +getComputedStyle(document.querySelector('#privat')).opacity,
      slot: +getComputedStyle(document.querySelector('.slot')).opacity,
      anims: [...document.querySelector('main').children].flatMap(el => el.getAnimations()).length,
      scrolled: scrollY,
    }));
    check(
      label + ' policy stays readable while scrolled',
      readable.privat === 1 &&
        readable.slot === 1 &&
        readable.anims === 0 &&
        readable.scrolled > 100,
      JSON.stringify(readable),
    );
    check(label + ' policy: no errors', policy.errors.length === 0, policy.errors.join(' | '));
    await policy.context.close();

    const layer = await open(browser, options, new Date('2026-12-12T10:00:00+01:00'));
    await load(layer.page);
    await layer.page.locator('.kortknap').click();
    await layer.page.waitForFunction(
      () => document.documentElement.classList.contains('kort'),
      null,
      {
        timeout: 10000,
      },
    );
    await layer.page
      .waitForFunction(
        () => getComputedStyle(document.querySelector('.uk')).visibility === 'hidden',
        null,
        { timeout: 12000 },
      )
      .catch(() => {});
    const hidden = await layer.page
      .locator('.uk')
      .evaluateAll(cards => cards.every(card => getComputedStyle(card).visibility === 'hidden'));
    check(label + ' map layer: cards are hidden', hidden);
    const reached = [];
    for (let i = 0; i < 14; i++) {
      await layer.page.keyboard.press('Tab');
      reached.push(await layer.page.evaluate(() => !!document.activeElement?.closest('.univers')));
    }
    check(label + ' map layer: Tab never lands on a card', !reached.some(Boolean), reached.join());
    await layer.context.close();

    const calm = await open(
      browser,
      { ...options, reducedMotion: 'reduce' },
      new Date('2026-12-12T10:00:00+01:00'),
    );
    await load(calm.page);
    let total = 0;
    for (const f of [0, 0.3, 0.72, 1.2]) {
      await scrollTo(calm.page, f);
      total += await calm.page.evaluate(() => document.getAnimations().length);
    }
    check(label + ' reduced motion: no animations', total === 0, total);
    check(
      'reduced motion: no snap and no glide',
      await calm.page.evaluate(
        () =>
          !document.documentElement.classList.contains('snap') &&
          !document.querySelector('.snap-top'),
      ),
    );
    await calm.page.evaluate(() => document.querySelector('a.ned').click());
    await calm.page.waitForTimeout(600);
    check(
      label + ' reduced motion: section reachable',
      await calm.page.evaluate(
        () => document.querySelector('#univers').getBoundingClientRect().top < innerHeight * 0.5,
      ),
    );
    check(label + ' reduced motion: no errors', calm.errors.length === 0, calm.errors.join(' | '));
    check(
      label + ' reduced motion: hero is not sticky',
      (await calm.page.evaluate(
        () => getComputedStyle(document.querySelector('main')).position,
      )) === 'static',
    );
    await calm.page.goto(`${BASE}/?a=1`);
    await calm.page.waitForSelector('.univers .uk');
    await calm.page.evaluate(() => {
      window.__kept = true;
    });
    await calm.page.evaluate(() => document.querySelector('a.ned').click());
    await calm.page.waitForTimeout(500);
    const hintState = await calm.page.evaluate(() => ({
      kept: window.__kept === true,
      search: location.search,
      focus: document.activeElement?.id,
    }));
    check(
      label + ' reduced motion: hint does not reload the page and focuses the heading',
      hintState.kept && hintState.search === '?a=1' && hintState.focus === 'univers-h',
      JSON.stringify(hintState),
    );
    await calm.context.close();

    const fast = await open(
      browser,
      { ...options, reducedMotion: 'reduce' },
      new Date('2026-12-12T10:00:00+01:00'),
    );
    await fast.page.addInitScript(() => {
      window.__draws = 0;
      const clear = CanvasRenderingContext2D.prototype.clearRect;
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        window.__draws++;
        return clear.apply(this, args);
      };
    });
    await load(fast.page);
    await fast.page.waitForTimeout(1500);
    await fast.page.evaluate(() => {
      window.__draws = 0;
    });
    await fast.page.waitForTimeout(2000);
    const draws = await fast.page.evaluate(() => window.__draws);
    check(label + ' reduced motion: canvas loop is idle', draws < 10, draws);
    await fast.context.close();

    const back = await open(browser, options, new Date('2026-12-12T10:00:00+01:00'));
    await load(back.page);
    await back.page.goto(`${BASE}/?b=1`);
    await back.page.waitForSelector('.univers .uk');
    await back.page.waitForTimeout(800);
    await back.page.evaluate(() => {
      window.__kept = true;
    });
    await back.page.evaluate(() => document.querySelector('a.ned').click());
    await back.page.waitForTimeout(1500);
    const backHint = await back.page.evaluate(() => ({
      kept: window.__kept === true,
      search: location.search,
      focus: document.activeElement?.id,
    }));
    check(
      label + ' hint keeps the query and focuses the heading',
      backHint.kept && backHint.search === '?b=1' && backHint.focus === 'univers-h',
      JSON.stringify(backHint),
    );
    if (!phone) {
      await scrollTo(back.page, 1.2);
      await back.page.focus('.univers-kort a');
      await back.page.keyboard.press('Shift+Tab');
      await back.page.waitForTimeout(500);
      const upward = await back.page.evaluate(() => {
        const focus = document.activeElement;
        return {
          top: scrollY,
          tag: focus?.tagName + '.' + focus?.className,
          inHero: !!focus?.closest('main'),
          visible: focus ? getComputedStyle(focus).visibility : '',
          opacity: focus ? +getComputedStyle(focus.closest('main > *') || focus).opacity : 0,
        };
      });
      check(
        label + ' Shift+Tab from the first card returns to the hero',
        upward.top === 0 && upward.inHero && upward.visible === 'visible' && upward.opacity === 1,
        JSON.stringify(upward),
      );
    }
    await scrollTo(back.page, 0.3);
    await back.page.focus('.univers-kort > li:nth-child(6) a');
    const focused = await back.page.evaluate(
      () => +getComputedStyle(document.querySelector('.univers-kort > li:nth-child(6)')).opacity,
    );
    check(label + ' a focused card is fully visible', focused === 1, focused);
    check(label + ' hint: no errors', back.errors.length === 0, back.errors.join(' | '));
    await back.context.close();

    if (!phone)
      for (const width of [320, 360, 390, 414, 720, 1024]) {
        const narrow = await open(
          browser,
          { ...options, viewport: { width, height: 800 } },
          new Date('2026-12-12T10:00:00+01:00'),
        );
        await load(narrow.page);
        await narrow.page.evaluate(() => document.querySelector('.univers').scrollIntoView());
        await narrow.page.waitForTimeout(1500);
        const touching = await narrow.page.evaluate(() => {
          const rect = element => element.getBoundingClientRect(),
            meets = (a, b) =>
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0 &&
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0;
          const sticker = rect(document.querySelector('.uk.syl .laage')),
            card = document.querySelector('.uk.syl').closest('li'),
            previous = card.previousElementSibling.querySelector('.uk');
          return [
            meets(sticker, rect(previous)) && 'previous card',
            meets(sticker, rect(card.querySelector('b'))) && 'title',
            meets(sticker, rect(card.querySelector('span'))) && 'description',
          ].filter(Boolean);
        });
        check(
          label + ' ' + width + ' wide: sticker clear of the card above, title and description',
          touching.length === 0,
          touching.join(),
        );
        await narrow.context.close();
      }
    await browser.close();
  }
  console.log(`univers_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

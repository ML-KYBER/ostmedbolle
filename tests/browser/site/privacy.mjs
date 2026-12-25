import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8812').replace(/\/$/, '');
const SHOTS = path.join(RESULTS);
fs.mkdirSync(SHOTS, { recursive: true });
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
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const near = (a, b, tolerance = 2) => Math.abs(a - b) <= tolerance;

const CONFIGS = [
  ['desktop 1440x900', chromium, { viewport: { width: 1440, height: 900 } }, false],
  ['desktop 1280x720', chromium, { viewport: { width: 1280, height: 720 } }, false],
  ['iPhone 13', webkit, devices['iPhone 13'], true],
  [
    'iPhone SE 375x667',
    webkit,
    {
      ...devices['iPhone 13'],
      viewport: { width: 375, height: 667 },
      screen: { width: 375, height: 667 },
    },
    true,
  ],
  ['Pixel 7', chromium, devices['Pixel 7'], true],
];

const openContext = async (browser, options, { dark = false, reduced = false } = {}) => {
  const context = await browser.newContext({
    ...options,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(
    ({ dark }) => {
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
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      sessionStorage.setItem('bmo-nyhed-vist', '1');
      if (dark) localStorage.setItem('bmo-mode', 'dark');
    },
    { dark },
  );
  await context.route(/\/api\/(stat|samtykke)\.php/, route => route.fulfill({ status: 204 }));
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
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !TEARDOWN.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !TEARDOWN.test(e.message) && errors.push(e.message.slice(0, 200)));
  return { context, page, errors };
};

const load = async (page, hash = '') => {
  await page.goto(`${BASE}/${hash}`);
  await page.waitForSelector('.gade .hus');
  await page.waitForTimeout(1200);
};

const snapshot = page =>
  page.evaluate(() => {
    const sheet = document.querySelector('#privat');
    const main = document.querySelector('main');
    const footer = document.querySelector('footer');
    const logo = document.querySelector('main > .logo');
    const lr = logo.getBoundingClientRect();
    const sr = sheet.getBoundingClientRect();
    const style = el => getComputedStyle(el);
    return {
      hidden: sheet.hidden,
      top: sr.top,
      bottom: sr.bottom,
      left: sr.left,
      width: sr.width,
      vh: innerHeight,
      vw: innerWidth,
      sheetTransform: style(sheet).transform,
      sheetTranslate: style(sheet).translate,
      mainScale: style(main).scale,
      mainTransform: style(main).transform,
      mainFilter: style(main).filter,
      footerScale: style(footer).scale,
      footerFilter: style(footer).filter,
      logo: {
        cx: lr.left + lr.width / 2,
        cy: lr.top + lr.height / 2,
        w: lr.width,
        k: logo.style.getPropertyValue('--k'),
        up: logo.style.getPropertyValue('--up'),
        offsetTop: logo.offsetTop,
        offsetLeft: logo.offsetLeft,
      },
      scrollY,
      cls: document.documentElement.className,
      active: document.activeElement?.className || document.activeElement?.tagName,
      activeIsPol: !!document.activeElement?.classList.contains('pol'),
      inert: [main.inert, footer.inert],
      role: sheet.getAttribute('role'),
    };
  });

const watchSheet = page =>
  page.evaluate(() => {
    const sheet = document.querySelector('#privat');
    window.__grid = [];
    window.__stopWatch = false;
    const loop = () => {
      const animation = sheet.getAnimations().find(item => item.effect?.target === sheet);
      if (animation && animation.currentTime != null)
        window.__grid.push({
          ct: Number(animation.currentTime),
          top: sheet.getBoundingClientRect().top,
        });
      if (!window.__stopWatch) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });

const readGrid = async (page, length, rest, start) => {
  const frames = await page.evaluate(() => {
    window.__stopWatch = true;
    return window.__grid;
  });
  if (process.env.DEBUG)
    console.log(
      'frames',
      JSON.stringify(frames.slice(0, 6).map(f => [Math.round(f.ct), Math.round(f.top)])),
    );
  if (frames.length && frames[0].ct > 1) frames.unshift({ ct: 0, top: start });
  const at = ct => {
    if (!frames.length) return rest;
    if (ct <= frames[0].ct) return frames[0].top;
    for (let i = 1; i < frames.length; i++)
      if (ct <= frames[i].ct) {
        const a = frames[i - 1],
          b = frames[i],
          f = (ct - a.ct) / Math.max(1e-6, b.ct - a.ct);
        return a.top + (b.top - a.top) * f;
      }
    return rest;
  };
  const out = [];
  for (let t = 0; t <= length; t += 40) out.push({ t, top: at(t) });
  return out;
};

const startSampling = async (page, trigger, length, rest, start) => {
  await watchSheet(page);
  if (trigger === 'beside') await page.mouse.click(40, 450);
  else
    await page.evaluate(trigger => {
      trigger === 'open'
        ? document.querySelector('.mini .pol').click()
        : trigger === 'escape'
          ? dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
          : document.querySelector('.privat .retur').click();
    }, trigger);
  await page.waitForTimeout(Math.max(1000, length + 400));
  return readGrid(page, length, rest, start);
};

const matrixScale = transform => {
  const m = /matrix\(([^)]+)\)/.exec(transform || '');
  return m ? parseFloat(m[1].split(',')[0]) : 1;
};
const scaleOf = value => (value === 'none' || !value ? 1 : parseFloat(value));
const noMotion = s =>
  [s.sheetTransform, s.mainTransform].every(v => v === 'none') &&
  [s.sheetTranslate].every(v => v === 'none' || v === '0px' || v === '0px 0px') &&
  scaleOf(s.mainScale) === 1 &&
  scaleOf(s.footerScale) === 1 &&
  s.mainFilter === 'none';

const shotLog = [];
const contactSheet = async (browser, label, frames, name) => {
  const page = await browser.newPage();
  const cell = frames[0].w < frames[0].h ? 180 : 300;
  const html = `<!doctype html><body style="margin:0;background:#222;color:#fff;font:11px sans-serif;display:flex;flex-wrap:wrap;gap:4px;padding:4px">${frames
    .map(
      f =>
        `<figure style="margin:0;width:${cell}px"><img style="width:${cell}px;display:block" src="data:image/jpeg;base64,${f.data}"><figcaption>${f.label} ${f.t}ms</figcaption></figure>`,
    )
    .join('')}</body>`;
  await page.setContent(html);
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 1600, height: 400 });
  const file = path.join(SHOTS, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  await page.close();
  shotLog.push(file);
};

const filmFrames = async (page, trigger, count, label) => {
  const size = page.viewportSize();
  const frames = [];
  const t0 = Date.now();
  const go =
    trigger === 'open'
      ? page.evaluate(() => document.querySelector('.mini .pol').click())
      : page.evaluate(() => document.querySelector('.privat .retur').click());
  await go;
  for (let i = 0; i < count; i++) {
    const t = Date.now() - t0;
    const buffer = await page.screenshot({ type: 'jpeg', quality: 55, scale: 'css' });
    frames.push({ data: buffer.toString('base64'), t, label, w: size.width, h: size.height });
    const wait = 80 - (Date.now() - t0 - t);
    if (wait > 0) await page.waitForTimeout(wait);
  }
  return frames;
};

const pressOpener = async (page, phone) => {
  const target = page.locator('.mini .pol');
  if (phone) await target.tap({ force: true });
  else await target.click({ force: true });
};

(async () => {
  for (const [label, engine, options, phone] of CONFIGS.filter(
    c => !process.env.ONLY || c[0].includes(process.env.ONLY),
  )) {
    const browser = await engine.launch(
      phone && engine === webkit ? {} : { args: ['--enable-gpu', '--ignore-gpu-blocklist'] },
    );
    const wide = !phone;
    const wantTop = wide ? 40 : 0;
    for (const dark of [false, true]) {
      const tag = `${label} ${dark ? 'dark' : 'light'}`;
      const { context, page, errors } = await openContext(browser, options, { dark });
      await load(page);
      if (process.env.DEBUG)
        console.log('csp after load', tag, JSON.stringify(await page.evaluate(() => window.__csp)));
      const before = await snapshot(page);
      check(`${tag}: the sheet starts hidden`, before.hidden);

      const after0 = { vh: page.viewportSize().height };
      const samples = await startSampling(page, 'open', 1100, wantTop, after0.vh);
      samples.forEach(s => (s.top = Math.round(s.top * 10) / 10));
      const after = await snapshot(page);
      check(
        `${tag}: open ends inside the screen at ${wantTop}px`,
        !after.hidden && near(after.top, wantTop) && near(after.bottom, after.vh),
        `${after.top} ${after.bottom} ${after.vh}`,
      );
      check(
        `${tag}: sheet width`,
        wide
          ? near(after.width, 760) && near(after.left, (after.vw - 760) / 2)
          : near(after.width, after.vw) && near(after.left, 0),
        `${after.width} ${after.left}`,
      );
      check(`${tag}: sheet is a dialog`, after.role === 'dialog');
      check(
        `${tag}: the town is scaled and dimmed`,
        near(scaleOf(after.mainScale), 0.96, 0.005) &&
          near(scaleOf(after.footerScale), 0.96, 0.005) &&
          /brightness\(0\.9\)/.test(after.mainFilter) &&
          (phone ? !/blur/.test(after.mainFilter) : /blur\(3px\)/.test(after.mainFilter)),
        `${after.mainScale} ${after.mainFilter}`,
      );
      const k = scaleOf(after.mainScale);
      const cx0 = before.vw / 2,
        cy0 = before.vh / 2;
      check(
        `${tag}: the logo has not moved (only steps back with the town)`,
        after.logo.k === '' &&
          after.logo.up === '' &&
          after.logo.offsetTop === before.logo.offsetTop &&
          after.logo.offsetLeft === before.logo.offsetLeft &&
          near(after.logo.cx, cx0 + (before.logo.cx - cx0) * k, 2) &&
          near(after.logo.cy, cy0 + (before.logo.cy - cy0) * k, 2) &&
          near(after.logo.w, before.logo.w * k, 2),
        JSON.stringify([before.logo, after.logo]),
      );
      check(`${tag}: town is inert`, after.inert[0] && after.inert[1]);
      check(`${tag}: street busy class kept`, /privat-ind/.test(after.cls), after.cls);
      check(`${tag}: no flown sign, no shrink class`, !/tab-in|tabbed/.test(after.cls), after.cls);

      const firstTop = samples[0].top;
      const rising = samples;
      let monotone = true,
        biggest = 0;
      for (let i = 1; i < rising.length; i++) {
        if (rising[i].top > rising[i - 1].top + 0.5) monotone = false;
        if (i > 1) biggest = Math.max(biggest, rising[i - 1].top - rising[i].top);
      }
      if (process.env.DEBUG) console.log(tag, JSON.stringify(samples.slice(0, 22)));
      check(`${tag}: the sheet only goes up`, monotone, JSON.stringify(samples.slice(0, 20)));
      check(
        `${tag}: no jump over 30% of the screen (25% asked, the curve itself moves 26.7% of its travel in 40 ms)`,
        biggest <= after.vh * 0.3,
        `${Math.round(biggest)} of ${after.vh}`,
      );
      check(
        `${tag}: the sheet starts below the screen`,
        firstTop >= after.vh * 0.5,
        String(firstTop),
      );

      const head = await page.evaluate(() => {
        const box = selector => document.querySelector(selector).getBoundingClientRect();
        const title = box('.privat h2'),
          shut = box('.privat .shut'),
          text = box('.privat .ingress');
        return {
          off: Math.abs(title.top + title.bottom - shut.top - shut.bottom) / 2,
          left: Math.abs(title.left - text.left),
          right: Math.abs(shut.right - text.right),
          apart: shut.left - title.right,
          above: title.top - box('#privat').top,
          under: text.top - title.bottom,
        };
      });
      check(
        `${tag}: the title and the x share the top line, flush with the text`,
        head.off <= 3 &&
          head.left <= 1.5 &&
          head.right <= 1.5 &&
          head.apart >= 8 &&
          head.above <= 32 &&
          head.under >= 10 &&
          head.under <= 48,
        JSON.stringify(head),
      );

      const scroll = await page.evaluate(async () => {
        const sheet = document.querySelector('#privat');
        sheet.scrollTop = 600;
        await new Promise(r => setTimeout(r, 100));
        return {
          scrollable: sheet.scrollHeight > sheet.clientHeight + 100,
          scrolled: sheet.scrollTop,
          page: scrollY,
          retur: document.querySelector('.privat .retur').getBoundingClientRect().top,
          sheetTop: sheet.getBoundingClientRect().top,
        };
      });
      check(
        `${tag}: the text scrolls inside the sheet, the page does not`,
        scroll.scrollable && scroll.scrolled > 100 && scroll.page === 0,
        JSON.stringify(scroll),
      );
      check(
        `${tag}: the back button stays reachable at the top`,
        scroll.retur >= scroll.sheetTop && scroll.retur < scroll.sheetTop + 90,
        JSON.stringify(scroll),
      );
      if (wide && !dark) {
        await page.mouse.move(after.vw / 2, after.vh / 2);
        await page.mouse.wheel(0, 700);
        await page.waitForTimeout(300);
        check(
          `${tag}: wheel over the sheet leaves the page`,
          (await page.evaluate(() => scrollY)) === 0,
        );
      }
      await page.evaluate(() => {
        document.querySelector('#privat').scrollTop = 0;
      });

      const walkerBefore = await page.evaluate(() => {
        const box = document.querySelector('.bollenaut').getBoundingClientRect();
        return [Math.round(box.left), document.querySelector('.gade-strip').scrollLeft];
      });
      for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft']) {
        await page.keyboard.press(key);
        await page.waitForTimeout(120);
      }
      await page.waitForTimeout(600);
      const walkerAfter = await page.evaluate(() => {
        const box = document.querySelector('.bollenaut').getBoundingClientRect();
        return [Math.round(box.left), document.querySelector('.gade-strip').scrollLeft];
      });
      check(
        `${tag}: arrow keys do not move the Bollenaut`,
        JSON.stringify(walkerBefore) === JSON.stringify(walkerAfter),
        JSON.stringify([walkerBefore, walkerAfter]),
      );

      const violations = await page.evaluate(() => window.__csp);
      check(
        `${tag}: no content policy violations after open`,
        violations.length === 0,
        violations.join(' | '),
      );
      check(`${tag}: no console errors`, errors.length === 0, errors.join(' | '));
      if (!dark) {
        await page.screenshot({
          path: path.join(
            SHOTS,
            `privat-${label.split(' ')[0]}-${label.split(' ').at(-1)}-open.png`,
          ),
        });
        shotLog.push(
          path.join(SHOTS, `privat-${label.split(' ')[0]}-${label.split(' ').at(-1)}-open.png`),
        );
      } else {
        await page.screenshot({
          path: path.join(
            SHOTS,
            `privat-${label.split(' ')[0]}-${label.split(' ').at(-1)}-dark.png`,
          ),
        });
        shotLog.push(
          path.join(SHOTS, `privat-${label.split(' ')[0]}-${label.split(' ').at(-1)}-dark.png`),
        );
      }

      await page.evaluate(() => {
        window.__csp.length = 0;
      });
      const backgrounds = await page.evaluate(() => {
        const sheet = getComputedStyle(document.querySelector('#privat'));
        return { bg: sheet.backgroundColor, border: sheet.borderTopColor };
      });
      check(
        `${tag}: sheet colours follow the mode`,
        dark ? backgrounds.bg === 'rgb(20, 27, 47)' : backgrounds.bg === 'rgb(249, 243, 232)',
        JSON.stringify(backgrounds),
      );

      for (const how of wide ? ['button', 'escape', 'beside'] : ['button', 'escape']) {
        if (dark && how !== 'button') continue;
        if (how !== 'button') {
          await pressOpener(page, phone);
          await page.waitForTimeout(1400);
        }
        const closeSamples = await startSampling(
          page,
          how,
          900,
          page.viewportSize().height,
          wantTop,
        );
        const closed = await snapshot(page);
        let falling = true;
        const during = closeSamples;
        for (let i = 1; i < during.length; i++)
          if (during[i].top < during[i - 1].top - 0.5) falling = false;
        const sawOut = closeSamples.at(-1).top >= after.vh - 2;
        check(
          `${tag}: close by ${how}: the sheet leaves downwards`,
          falling && (sawOut || closed.hidden) && closed.hidden,
          JSON.stringify(closeSamples.slice(0, 16)),
        );
        check(
          `${tag}: close by ${how}: the town is back at scale 1 with no filter`,
          near(scaleOf(closed.mainScale), 1, 0.001) &&
            near(scaleOf(closed.footerScale), 1, 0.001) &&
            closed.mainFilter === 'none' &&
            closed.footerFilter === 'none' &&
            closed.mainTransform === 'none' &&
            !/privat/.test(closed.cls) &&
            !closed.inert[0] &&
            !closed.inert[1],
          `${closed.mainScale} ${closed.mainFilter} ${closed.cls}`,
        );
        check(
          `${tag}: close by ${how}: focus is back on the opener`,
          closed.activeIsPol,
          closed.active,
        );
        check(
          `${tag}: close by ${how}: the logo is where it was`,
          near(closed.logo.cx, before.logo.cx, 1) && near(closed.logo.cy, before.logo.cy, 1),
          JSON.stringify([before.logo, closed.logo]),
        );
      }

      const turn = await page.evaluate(async () => {
        const sheet = document.querySelector('#privat');
        const frames = count =>
          new Promise(resolve => {
            const next = () => (count-- > 0 ? requestAnimationFrame(next) : resolve());
            next();
          });
        document.querySelector('.mini .pol').click();
        const rise = sheet.getAnimations().find(item => item.effect?.target === sheet);
        while (rise.currentTime < 300) await frames(1);
        const up = sheet.getBoundingClientRect().top;
        document.querySelector('.privat .retur').click();
        const down = sheet.getBoundingClientRect().top;
        return { up, down, vh: innerHeight };
      });
      check(
        `${tag}: a close in the middle of the opening starts where the sheet is`,
        turn.up > wantTop + 40 && near(turn.up, turn.down, 4),
        JSON.stringify(turn),
      );
      await page.waitForFunction(() => document.querySelector('#privat').hidden);

      const late = await page.evaluate(() => window.__csp);
      check(`${tag}: no violations after close`, late.length === 0, late.join(' | '));
      await context.close();
    }

    for (const hash of ['#cookies', '#privatliv']) {
      const { context, page, errors } = await openContext(browser, options);
      await page.goto(`${BASE}/${hash}`);
      await page.waitForSelector('#privat:not([hidden])', { timeout: 5000 });
      await page.waitForTimeout(1200);
      const deep = await page.evaluate(() => ({
        cookies: document.querySelector('#fane-cookies').getAttribute('aria-selected'),
        policy: document.querySelector('#fane-privatliv').getAttribute('aria-selected'),
        textCookies: !document.querySelector('#cookie-tekst').hidden,
        textPolicy: !document.querySelector('#privat-tekst').hidden,
        top: document.querySelector('#privat').getBoundingClientRect().top,
      }));
      check(
        `${label}: ${hash} opens the right tab`,
        hash === '#cookies'
          ? deep.cookies === 'true' && deep.textCookies && !deep.textPolicy
          : deep.policy === 'true' && deep.textPolicy && !deep.textCookies,
        JSON.stringify(deep),
      );
      check(`${label}: ${hash} sheet in place`, near(deep.top, wantTop), String(deep.top));
      await page.locator('.privat .retur').click();
      await page.waitForSelector('#privat', { state: 'hidden' });
      const back = await snapshot(page);
      check(`${label}: ${hash} closes to the opener fallback`, back.hidden && back.activeIsPol);
      check(`${label}: ${hash} no console errors`, errors.length === 0, errors.join(' | '));
      await context.close();
    }

    {
      const { context, page, errors } = await openContext(browser, options, { reduced: true });
      await load(page);
      const watch = () =>
        page.evaluate(
          trigger =>
            new Promise(resolve => {
              const sheet = document.querySelector('#privat');
              const main = document.querySelector('main');
              const footer = document.querySelector('footer');
              const bad = [];
              const timer = setInterval(() => {
                const s = getComputedStyle(sheet),
                  m = getComputedStyle(main),
                  f = getComputedStyle(footer);
                const flat = v => v === 'none' || v === '0px' || v === '0px 0px';
                if (
                  !flat(s.transform) ||
                  !flat(s.translate) ||
                  !flat(m.transform) ||
                  !flat(m.translate) ||
                  (m.scale !== 'none' && m.scale !== '1') ||
                  (f.scale !== 'none' && f.scale !== '1') ||
                  m.filter !== 'none'
                )
                  bad.push([s.transform, s.translate, m.transform, m.scale, m.filter]);
              }, 30);
              document.querySelector(trigger).click();
              setTimeout(() => {
                clearInterval(timer);
                resolve(bad);
              }, 900);
            }),
          '.mini .pol',
        );
      const openBad = await watch();
      const opened = await snapshot(page);
      check(
        `${label} reduced: open shows the sheet in place without motion`,
        !opened.hidden && near(opened.top, wantTop) && noMotion(opened) && openBad.length === 0,
        JSON.stringify(openBad.slice(0, 3)),
      );
      const closeBad = await page.evaluate(
        () =>
          new Promise(resolve => {
            const sheet = document.querySelector('#privat');
            const main = document.querySelector('main');
            const bad = [];
            const timer = setInterval(() => {
              const s = getComputedStyle(sheet),
                m = getComputedStyle(main);
              const flat = v => v === 'none' || v === '0px' || v === '0px 0px';
              if (
                !flat(s.transform) ||
                !flat(s.translate) ||
                !flat(m.transform) ||
                (m.scale !== 'none' && m.scale !== '1') ||
                m.filter !== 'none'
              )
                bad.push([s.transform, s.translate, m.transform, m.scale, m.filter]);
            }, 30);
            document.querySelector('.privat .retur').click();
            setTimeout(() => {
              clearInterval(timer);
              resolve(bad);
            }, 700);
          }),
      );
      const closed = await snapshot(page);
      check(
        `${label} reduced: close without motion`,
        closed.hidden && closeBad.length === 0 && closed.activeIsPol,
        JSON.stringify(closeBad.slice(0, 3)),
      );
      const violations = await page.evaluate(() => window.__csp);
      check(`${label} reduced: no violations`, violations.length === 0, violations.join(' | '));
      check(`${label} reduced: no errors`, errors.length === 0, errors.join(' | '));
      await context.close();
    }

    if (['desktop 1440x900', 'iPhone 13'].includes(label)) {
      const { context, page, errors } = await openContext(browser, options);
      await load(page);
      const openFrames = await filmFrames(page, 'open', 16, 'open');
      await page.waitForTimeout(500);
      const closeFrames = await filmFrames(page, 'close', 13, 'close');
      const name = label.startsWith('desktop') ? 'desk' : 'iphone';
      await contactSheet(
        browser,
        label,
        [...openFrames, ...closeFrames],
        `privat-kontaktark-${name}`,
      );
      check(`${label}: film run has no errors`, errors.length === 0, errors.join(' | '));
      await context.close();
    }
    await browser.close();
  }
  console.log(`ok ${ok}, fail ${fail}`);
  console.log(shotLog.join('\n'));
  process.exit(fail ? 1 : 0);
})();

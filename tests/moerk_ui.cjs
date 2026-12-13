const { chromium, webkit, devices } = require('playwright');
const path = require('path');
const crypto = require('crypto');
const BASE = (process.argv[2] || 'http://127.0.0.1:8797').replace(/\/$/, '');
const TAG = process.argv[3] || '';
const ONLY = (process.argv[4] || '').split(',').filter(Boolean);
const SHOTS = path.join(__dirname, '..', 'previews', 'natbyg3', 'moerk');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const NIGHT = '#141B2F';
const TEARDOWN =
  /Refused to apply a stylesheet|Loading was canceled|ViewTransition opt-in disabled|Transition was skipped|Failed to load resource|net::ERR_ABORTED|AbortError/;
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const click = async (page, selector, nth = 0) => {
  const target = page.locator(selector).nth(nth);
  if (await target.count()) await target.click({ timeout: 4000 }).catch(() => {});
  await wait(500);
};

const PAGES = {
  boersen: { url: 'boersen/', states: { aaben: async () => {} } },
  jul: {
    url: 'jul/',
    states: {
      aaben: async () => {},
      laage: async page => {
        await click(page, '#dagens');
        await click(page, '#kalender > li button', 2);
      },
    },
  },
  bydel: {
    url: 'bydel/',
    states: {
      aaben: async () => {},
      kort: async page => {
        await click(page, '#tavle .bydel-knap');
        await click(page, '#mod .chip, #mod button', 1);
      },
    },
  },
  horoskop: {
    url: 'horoskop/',
    states: {
      aaben: async () => {},
      tegn: async page => {
        await click(page, '#tegn button', 3);
        await click(page, '#alle-knap');
      },
    },
  },
  indeks: {
    url: 'indeks/',
    states: {
      aaben: async () => {},
      tjek: async page => {
        await click(page, '#plus');
        await click(page, '#plus');
        await click(page, 'details summary', 0);
      },
    },
  },
  bag: {
    url: 'bag/',
    states: {
      aaben: async () => {},
      resultat: async page => {
        for (let i = 0; i < 12; i++) await click(page, '#trin-naeste');
        await click(page, '#sammenlign');
      },
    },
  },
  kort: {
    url: 'kort/',
    states: {
      aaben: async () => {},
    },
  },
  404: { url: '404.html', states: { aaben: async () => {} } },
};

const scan = page =>
  page.evaluate(() => {
    const parse = c => {
      const m = c.match(/[\d.]+/g) || [];
      return { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] };
    };
    const over = (top, under) => {
      const a = top.a + under.a * (1 - top.a);
      if (!a) return { r: 0, g: 0, b: 0, a: 0 };
      const mix = k => (top[k] * top.a + under[k] * under.a * (1 - top.a)) / a;
      return { r: mix('r'), g: mix('g'), b: mix('b'), a };
    };
    const lum = c => {
      const f = v => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    };
    const ratio = (a, b) => {
      const x = lum(a),
        y = lum(b);
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    };
    const visible = el => {
      for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false;
        if (e.hidden) return false;
        if (e.disabled || e.getAttribute('aria-disabled') === 'true') return false;
      }
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };
    const background = el => {
      let acc = { r: 0, g: 0, b: 0, a: 0 };
      let image = false;
      for (let e = el; e; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.backgroundImage !== 'none' && !/^url/.test(s.backgroundImage) === false) image = true;
        if (s.backgroundImage !== 'none') image = true;
        acc = over(acc, parse(s.backgroundColor));
        if (acc.a >= 0.999) break;
      }
      if (acc.a < 0.999) acc = over(acc, { r: 255, g: 255, b: 255, a: 1 });
      return { color: acc, image };
    };
    let opacityOf = el => {
      let o = 1;
      for (let e = el; e; e = e.parentElement) o *= +getComputedStyle(e).opacity;
      return o;
    };
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.nodeValue.trim()) continue;
      const el = node.parentElement;
      if (!el || seen.has(el) || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) continue;
      seen.add(el);
      if (!visible(el)) continue;
      const s = getComputedStyle(el);
      const bg = background(el);
      const fg0 = parse(s.color);
      const fg = over({ ...fg0, a: fg0.a * opacityOf(el) }, bg.color);
      const size = parseFloat(s.fontSize);
      const bold = +s.fontWeight >= 700;
      const large = size >= 24 || (size >= 18.66 && bold);
      const value = ratio(fg, bg.color);
      const limit = large ? 3 : 4.5;
      if (value < limit)
        out.push({
          text: node.nodeValue.trim().slice(0, 40),
          sel:
            el.tagName.toLowerCase() +
            (el.className && el.className.baseVal === undefined
              ? '.' + String(el.className).trim().replace(/\s+/g, '.')
              : ''),
          ratio: Math.round(value * 100) / 100,
          limit,
          image: bg.image,
          fg: s.color,
          bg: `rgb(${bg.color.r | 0},${bg.color.g | 0},${bg.color.b | 0})`,
        });
    }
    return out;
  });

const lightParts = page =>
  page.evaluate(() => {
    const out = [];
    for (const e of document.querySelectorAll('body *')) {
      const s = getComputedStyle(e);
      const m = s.backgroundColor.match(/[\d.]+/g) || [];
      if (m.length < 3 || (m[3] !== undefined && +m[3] < 0.9)) continue;
      const r = e.getBoundingClientRect();
      if (r.width * r.height < 40000 || s.display === 'none' || s.visibility === 'hidden') continue;
      const l = (0.2126 * +m[0] + 0.7152 * +m[1] + 0.0722 * +m[2]) / 255;
      if (l > 0.6)
        out.push(
          e.tagName.toLowerCase() +
            '.' +
            String(e.className).slice(0, 30) +
            ' ' +
            s.backgroundColor,
        );
    }
    return out.slice(0, 8);
  });

const run = async (engine, device, options, mode, name, def) => {
  const browser = await engine.launch(engine === chromium ? { channel: 'chromium' } : {});
  const context = await browser.newContext(options);
  await context.addInitScript(mode => {
    localStorage.setItem('bmo-mode', mode);
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    sessionStorage.setItem('bmo-nyhed-vist', '1');
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
  }, mode);
  await context.route(
    /^http:\/\/127\.0\.0\.1:\d+\/(?!kort\/|assets\/|api\/)[^.]*$|\.html$/,
    async route => {
      const response = await route.fetch();
      const html = await response.text();
      const hashes = tag =>
        [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))]
          .map(m => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`)
          .join(' ');
      const policy = POLICY.replace(
        "script-src 'self'",
        `script-src 'self' ${hashes('script')}`,
      ).replace("style-src 'self'", `style-src 'self' ${hashes('style')}`);
      await route.fulfill({
        response,
        body: html,
        headers: { ...response.headers(), 'content-security-policy': policy },
      });
    },
  );
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error' && !TEARDOWN.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => !TEARDOWN.test(e.message) && errors.push(e.message.slice(0, 200)));
  const states = { ...def.states };
  if (!['404', 'kort'].includes(name)) states.menu = page => click(page, '.sm-knap');
  for (const [state, setup] of Object.entries(states)) {
    const label = `${name} ${mode} ${device} ${state}`;
    await page.goto(`${BASE}/${def.url}`);
    await page.waitForFunction(() => document.readyState === 'complete');
    await wait(1800);
    await setup(page);
    await wait(900);
    const info = await page.evaluate(() => ({
      dark: document.documentElement.classList.contains('dark'),
      meta: document.querySelector('meta[name="theme-color"]')?.content.toUpperCase(),
      csp: window.__csp,
    }));
    if (name === 'kort') {
      const button = await page.evaluate(() => {
        const b = document.querySelector('#tema');
        const shown = [...b.querySelectorAll('.smal')].find(
          e => getComputedStyle(e).display !== 'none',
        );
        return {
          label: b.getAttribute('aria-label'),
          pressed: b.getAttribute('aria-pressed'),
          dark: document.documentElement.classList.contains('dark'),
          shown: shown?.textContent,
        };
      });
      const word = button.dark ? 'dag' : 'nat';
      check(
        `${label} #tema name says the action`,
        button.label === `Skift til ${word}` && button.pressed === null,
        JSON.stringify(button),
      );
      if (button.shown)
        check(
          `${label} #tema name holds the shown word`,
          button.label.toLowerCase().includes(button.shown.toLowerCase()),
          JSON.stringify(button),
        );
    }
    check(`${label} mode class`, info.dark === (mode === 'dark'), JSON.stringify(info));
    check(
      `${label} theme-color`,
      mode === 'dark' ? info.meta === NIGHT : info.meta !== NIGHT,
      info.meta,
    );
    check(`${label} csp`, info.csp.length === 0, info.csp.join(' | '));
    if (mode === 'dark') {
      const bad = await scan(page);
      check(
        `${label} contrast`,
        bad.length === 0,
        '\n  ' + bad.map(b => JSON.stringify(b)).join('\n  '),
      );
      const light = await lightParts(page);
      if (light.length) console.log('INFO light parts', label, light.join(' ; '));
    }
    const base = `${name}-${mode}-${device}${state === 'aaben' ? '' : '-' + state}${TAG}`;
    await page.screenshot({ path: path.join(SHOTS, `${base}-top.png`) });
    const heads = await page.locator('main h2, h2').count();
    const picks =
      state === 'menu'
        ? []
        : [
            ...new Set(
              [...Array(heads).keys()].filter(
                (_, i) => i % Math.max(1, Math.ceil(heads / 4)) === 0,
              ),
            ),
          ];
    for (const [n, i] of picks.entries()) {
      await page
        .locator('h2')
        .nth(i)
        .evaluate(e => e.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await wait(300);
      await page.screenshot({ path: path.join(SHOTS, `${base}-s${n + 1}.png`) });
    }
  }
  check(`${name} ${mode} ${device} page errors`, errors.length === 0, errors.join(' | '));
  await browser.close();
};

(async () => {
  const modes = (process.env.MODES || 'dark,light').split(',');
  for (const [name, def] of Object.entries(PAGES)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    for (const mode of modes) {
      await run(chromium, 'desk', { viewport: { width: 1440, height: 900 } }, mode, name, def);
      await run(webkit, 'iphone', { ...devices['iPhone 13'] }, mode, name, def);
    }
  }
  console.log(`ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

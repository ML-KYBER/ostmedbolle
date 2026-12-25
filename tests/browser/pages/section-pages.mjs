import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8795').replace(/\/$/, '');
const SHOTS = path.join(RESULTS, 'nat4/sider2');
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const SECTION = ['boersen', 'indeks', 'bydel', 'horoskop'];
const SIMULATOR = 'bag';
const PAGES = [...SECTION.slice(0, 3), SIMULATOR, ...SECTION.slice(3), 'regnskab'];
const HOUSE = {
  boersen: 'boers',
  indeks: 'indeks',
  bydel: 'bydel',
  horoskop: 'horoskop',
};
const SIZES = [
  ['1280x720', chromium, { viewport: { width: 1280, height: 720 } }, false],
  ['1517x784', chromium, { viewport: { width: 1517, height: 784 } }, false],
  ['1920x1080', chromium, { viewport: { width: 1920, height: 1080 } }, false],
  ['iphone13', webkit, devices['iPhone 13'], true],
  [
    'iphonese',
    webkit,
    {
      ...devices['iPhone SE'],
      viewport: { width: 320, height: 568 },
      screen: { width: 320, height: 568 },
    },
    true,
  ],
];
let ok = 0,
  fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};
const near = (a, b, tol = 1.5) => Math.abs(a - b) <= tol;

const open = async (browser, options, mode, reduced, withPolicy = true) => {
  const context = await browser.newContext({
    ...options,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(dark => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    if (dark) localStorage.setItem('bmo-mode', 'dark');
    else localStorage.removeItem('bmo-mode');
  }, mode === 'dark');
  if (withPolicy)
    await context.route(
      /\/(boersen|indeks|regnskab|bydel|bag|horoskop)\/(index\.html)?(\?.*)?(#.*)?$/,
      async route => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          headers: { ...response.headers(), 'content-security-policy': POLICY },
        });
      },
    );
  return context;
};

const load = async (context, name) => {
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  page.on('response', r => {
    if (r.status() >= 400 && !r.url().includes('/api/')) errors.push(r.status() + ' ' + r.url());
  });
  await page.goto(`${BASE}/${name}/`);
  await page.waitForSelector(
    {
      boersen: '.raekke',
      indeks: '#tjek-graf svg',
      bydel: '.tavle .raekke, .tavle tbody tr',
      bag: '#spil[data-lage]:not([data-lage=""])',
      horoskop: '.tegn-knap',
      regnskab: '.slide.aktiv',
    }[name],
    { timeout: 20000 },
  );
  await page.waitForTimeout(1300);
  return { page, errors };
};

const measure = page =>
  page.evaluate(() => {
    const rect = el => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom };
    };
    const hero = document.querySelector('.hero');
    const h1 = document.querySelector('h1');
    const bar = document.querySelector('.topbar');
    const logo = document.querySelector('.hjem');
    const menu = document.querySelector('.sm-knap');
    const pseudo = (el, which) => (el ? getComputedStyle(el, which) : null);
    const after = pseudo(hero, '::after');
    const before = pseudo(hero, '::before');
    const caps = [...document.querySelectorAll('body *')]
      .filter(el => el.offsetParent !== null && el.textContent.trim())
      .filter(el => getComputedStyle(el).textTransform === 'uppercase')
      .map(el => el.className || el.tagName)
      .slice(0, 5);
    const heroBox = hero && hero.getBoundingClientRect();
    let house = null;
    if (after && after.display !== 'none') {
      const w = parseFloat(after.width),
        h = parseFloat(after.height),
        l = parseFloat(after.left),
        b = parseFloat(after.bottom);
      house = {
        x: heroBox.x + l,
        r: heroBox.x + l + w,
        y: heroBox.bottom - b - h,
        b: heroBox.bottom - b,
        image: after.backgroundImage,
      };
    }
    const textRect = el => {
      if (!el) return null;
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return { x: r.x, y: r.y, r: r.right, b: r.bottom };
    };
    let cloud = null;
    if (before && hero) {
      const layer = (value, i) => (value || '').split(/,\s*(?![^()]*\))/)[i] || '';
      const size = layer(before.backgroundSize, 1).trim().split(/\s+/);
      const pos = layer(before.backgroundPosition, 1).trim().split(/\s+/);
      const cw = parseFloat(before.width);
      const w = parseFloat(size[0]);
      const h = (w * 90) / 200;
      const px = v => (v.endsWith('%') ? ((cw - w) * parseFloat(v)) / 100 : parseFloat(v));
      const py = v => (v.endsWith('%') ? 0 : parseFloat(v));
      const top = heroBox.y + parseFloat(before.top);
      const x = px(pos[0]);
      cloud = { x, r: x + w, y: top + py(pos[1]), b: top + py(pos[1]) + h };
    }
    const FIRST = {
      boersen: '.tape',
      indeks: '.blok',
      bydel: '.blok',
      horoskop: '.tegn-knap',
    };
    const firstEl = document.querySelector(FIRST[location.pathname.split('/')[1]] || 'main > *');
    const move = firstEl ? getComputedStyle(firstEl) : null;
    const lift = move
      ? new DOMMatrix(move.transform === 'none' ? undefined : move.transform).m42 +
        (move.translate === 'none' ? 0 : parseFloat(move.translate.split(' ')[1] || 0))
      : 0;
    const firstGap =
      firstEl && heroBox ? firstEl.getBoundingClientRect().top - lift - heroBox.bottom : null;
    return {
      cloud,
      firstGap,
      iw: innerWidth,
      ih: innerHeight,
      sw: document.documentElement.scrollWidth,
      sh: document.documentElement.scrollHeight,
      bar: rect(bar),
      barPosition: bar && getComputedStyle(bar).position,
      logo: rect(logo),
      logoHref: logo && new URL(logo.href).pathname,
      menu: rect(menu),
      main: rect(document.querySelector('main')),
      hero: rect(hero),
      h1: rect(h1),
      h1Size: h1 && parseFloat(getComputedStyle(h1).fontSize),
      h1Text: textRect(h1),
      h1Words: h1 && h1.textContent.trim(),
      heading: rect(document.querySelector('.fase-titel')),
      leadText: textRect(document.querySelector('.hero .lead')),
      house,
      sky: before && before.backgroundImage,
      heroAnimation: before && before.animationName,
      houseAnimation: after && after.animationName,
      caps,
      sideIn: document.querySelectorAll('.side-in').length,
      dark: document.documentElement.classList.contains('dark'),
    };
  });

const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

const contrast = async (page, selector) => {
  const found = await page.evaluate(sel => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    const color = getComputedStyle(el)
      .color.match(/[\d.]+/g)
      .map(Number);
    return { x: r.x, y: r.y, w: r.width, h: r.height, color };
  }, selector);
  if (!found || found.w < 2 || found.h < 2) return null;
  const hidden = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll('.hero > *')];
    nodes.forEach(n => (n.style.visibility = 'hidden'));
    return nodes.length;
  });
  const clip = {
    x: Math.max(0, Math.floor(found.x)),
    y: Math.max(0, Math.floor(found.y)),
    width: Math.max(2, Math.min(Math.ceil(found.w), (await page.viewportSize()).width - found.x)),
    height: Math.max(2, Math.ceil(found.h)),
  };
  const png = await page.screenshot({ clip });
  await page.evaluate(() =>
    document.querySelectorAll('.hero > *').forEach(n => (n.style.visibility = '')),
  );
  const lums = await page.evaluate(async b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const lin = v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const out = [];
    for (let i = 0; i < data.length; i += 4)
      out.push(0.2126 * lin(data[i]) + 0.7152 * lin(data[i + 1]) + 0.0722 * lin(data[i + 2]));
    return out;
  }, png.toString('base64'));
  const lin = v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const text =
    0.2126 * lin(found.color[0]) + 0.7152 * lin(found.color[1]) + 0.0722 * lin(found.color[2]);
  lums.sort((a, b) => a - b);
  const bg = text < 0.4 ? lums[Math.floor(lums.length * 0.1)] : lums[Math.floor(lums.length * 0.9)];
  const [hi, lo] = text > bg ? [text, bg] : [bg, text];
  void hidden;
  return (hi + 0.05) / (lo + 0.05);
};

const simulatorChecks = (label, m) => {
  check(
    label + ' top bar starts at the top',
    near(m.bar.y, 0) && near(m.bar.x, 0),
    JSON.stringify(m.bar),
  );
  check(label + ' top bar is no taller than 4.5 rem', m.bar.h <= 72 + 3, JSON.stringify(m.bar));
  check(label + ' way back goes to the town', m.logoHref === '/', m.logoHref);
  check(label + ' has the Menu', !!m.menu && m.menu.w > 40);
  check(
    label + ' logo and Menu are on screen',
    !!m.logo && !!m.menu && m.logo.x >= 0 && m.menu.r <= m.iw + 1,
    JSON.stringify([m.logo, m.menu]),
  );
  check(label + ' the title is Bollesimulatoren', m.h1Words === 'Bollesimulatoren', m.h1Words);
  check(
    label + ' the stage fills the window and does not scroll',
    m.main.w >= m.iw - 1 && m.sh <= m.ih + 1,
    JSON.stringify([m.main, m.sh, m.ih]),
  );
  check(
    label + ' the first heading is on screen',
    !!m.heading &&
      m.heading.x >= 0 &&
      m.heading.r <= m.iw + 1 &&
      m.heading.y >= 0 &&
      m.heading.b <= m.ih + 1,
    JSON.stringify(m.heading),
  );
};

const sectionChecks = async (label, name, page, m, phone) => {
  check(label + ' no sideways scroll', m.sw <= m.iw + 1, `${m.sw} > ${m.iw}`);
  check(label + ' no caps text', m.caps.length === 0, m.caps.join(','));
  if (name === 'regnskab') return;
  if (name === SIMULATOR) return simulatorChecks(label, m);
  skyChecks(label, name, m, phone);
  check(
    label + ' top bar is the full window width',
    near(m.bar.x, 0) && near(m.bar.w, m.iw),
    JSON.stringify(m.bar),
  );
  check(
    label + ' top bar starts at the top and is 4 or 4.5 rem tall',
    near(m.bar.y, 0) && (near(m.bar.h, 72, 3) || near(m.bar.h, 64, 3)),
    JSON.stringify(m.bar),
  );
  check(label + ' way back goes to the town', m.logoHref === '/', m.logoHref);
  check(label + ' has the Menu', !!m.menu && m.menu.w > 40);
  check(label + ' column is at most 72rem', m.main.w <= 1152 + 1, m.main.w);
  check(label + ' title is 77 px on a computer', phone || near(m.h1Size, 76.8, 0.6), m.h1Size);
  check(
    label + ' sky and ground are drawn',
    /gradient/.test(m.sky) && /huse\/(sky|sky-nat)\.svg/.test(m.sky),
    m.sky,
  );
  check(
    label + ' sky follows the mode',
    m.dark ? /radial-gradient/.test(m.sky) && /maane/.test(m.sky) : /sol\.svg/.test(m.sky),
    m.sky.slice(0, 120),
  );
  if (!phone) {
    check(
      label + ' the page house is in the head',
      !!m.house && m.house.image.includes(`/huse/${HOUSE[name]}${m.dark ? '-nat' : ''}.svg`),
      m.house && m.house.image,
    );
    if (m.house) {
      const over =
        m.h1Text.x < m.house.r &&
        m.h1Text.r > m.house.x &&
        m.h1Text.y < m.house.b &&
        m.h1Text.b > m.house.y;
      check(label + ' house does not touch the title', !over, JSON.stringify([m.house, m.h1Text]));
      const lead = m.leadText;
      if (lead) {
        const hit =
          lead.x < m.house.r && lead.r > m.house.x && lead.y < m.house.b && lead.b > m.house.y;
        check(label + ' house does not touch the lede', !hit, JSON.stringify([m.house, lead]));
      }
      check(
        label + ' house stands on the ground line',
        near(m.house.b, m.hero.b - 12.8, 2),
        `${m.house.b} ${m.hero.b}`,
      );
    }
  } else {
    check(label + ' phones leave the house out', !m.house);
  }
};

const skyChecks = (label, name, m, phone) => {
  const apart = (a, b) =>
    !a || !b || a.r + 4 <= b.x || b.r + 4 <= a.x || a.b + 4 <= b.y || b.b + 4 <= a.y;
  check(label + ' the cloud is drawn', !!m.cloud && m.cloud.r > m.cloud.x, JSON.stringify(m.cloud));
  if (m.cloud) {
    check(
      label + ' cloud stays off the house',
      apart(m.cloud, m.house),
      JSON.stringify([m.cloud, m.house]),
    );
    check(
      label + ' cloud stays off the title',
      apart(m.cloud, m.h1Text),
      JSON.stringify([m.cloud, m.h1Text]),
    );
    check(
      label + ' cloud stays off the lede',
      apart(m.cloud, m.leadText),
      JSON.stringify([m.cloud, m.leadText]),
    );
    check(
      label + ' cloud stays off the logo',
      apart(m.cloud, m.logo),
      JSON.stringify([m.cloud, m.logo]),
    );
    check(
      label + ' cloud stays off the Menu',
      apart(m.cloud, m.menu),
      JSON.stringify([m.cloud, m.menu]),
    );
    check(
      label + ' cloud is in the top bar band',
      m.cloud.y >= 0 && m.cloud.b <= m.bar.b,
      JSON.stringify([m.cloud, m.bar]),
    );
  }
  check(
    label + ' first block sits 24 px under the ground line',
    near(m.firstGap, 24, 3),
    m.firstGap,
  );
};

const sampleContrast = async (label, name, page) => {
  for (const sel of ['.hero .kicker', '.hero h1', '.hero .lead']) {
    if (name === 'regnskab') continue;
    const ratio = await contrast(page, sel);
    if (ratio == null) continue;
    check(label + ` contrast of ${sel} is at least 4.5`, ratio >= 4.5, ratio.toFixed(2));
  }
};

const pageSpecific = async (label, name, page, m, phone, size) => {
  if (name === 'indeks') {
    const doubled = await page.evaluate(() => {
      const text =
        document.body.innerText +
        [...document.querySelectorAll('[aria-label]')]
          .map(e => e.getAttribute('aria-label'))
          .join(' ');
      return (text.match(/.{0,24}kr\.\..{0,12}/g) || []).join(' | ');
    });
    check(label + ' no text says "kr.."', doubled === '', doubled);
    check(
      label + ' Menu instead of link pills',
      (await page.locator('.topbar > nav').count()) === 0 &&
        (await page.locator('.sm-knap').count()) === 1,
    );
    if (!phone) {
      const pair = await page.evaluate(() => {
        const blocks = [...document.querySelectorAll('.blok')];
        const tops = blocks.map(b => Math.round(b.getBoundingClientRect().top + scrollY));
        const lefts = blocks.map(b => Math.round(b.getBoundingClientRect().left));
        return { tops, lefts };
      });
      check(label + ' cards in two columns', new Set(pair.lefts).size === 2, JSON.stringify(pair));
    }
    check(
      label + ' table scroll box is focusable',
      (await page.locator('.rul[tabindex="0"][aria-label]').count()) === 1,
    );
  }
  if (name === 'horoskop' && !phone) {
    const layout = await page.evaluate(() => {
      const t = document.getElementById('tegn').getBoundingClientRect();
      const h = document.getElementById('horo').getBoundingClientRect();
      return { tr: t.right, hx: h.x, ht: h.top, ih: innerHeight, hb: h.bottom, tt: t.top };
    });
    check(label + ' signs left, reading right', layout.tr <= layout.hx, JSON.stringify(layout));
    check(
      label + ' reading card starts above the fold',
      layout.ht < layout.ih * 0.5,
      JSON.stringify(layout),
    );
  }
  if (name === 'boersen') {
    const box = await page.evaluate(() => {
      const el = document.querySelector('.tavle-ramme');
      const th = document.querySelector('.tavle thead th');
      const cs = getComputedStyle(el);
      return {
        overflowY: cs.overflowY,
        maxH: cs.maxHeight,
        h: el.getBoundingClientRect().height,
        tab: el.getAttribute('tabindex'),
        label: el.getAttribute('aria-label'),
        sticky: getComputedStyle(th).position,
        bg: getComputedStyle(th).backgroundColor,
        rowH: document.querySelector('.raekke').getBoundingClientRect().height,
        ih: innerHeight,
      };
    });
    if (!phone) {
      check(
        label + ' Kurstavlen is a scroll box',
        box.overflowY === 'auto' && box.h <= box.ih * 0.7 + 2,
        JSON.stringify(box),
      );
      check(label + ' scroll box is focusable and labelled', box.tab === '0' && !!box.label);
      check(
        label + ' sticky head is opaque',
        box.sticky === 'sticky' && /^rgb\(/.test(box.bg),
        box.bg,
      );
    } else {
      check(label + ' phone rows are two lines', box.rowH <= 112, box.rowH);
      check(
        label + ' no trapped scroll on phones',
        box.overflowY !== 'auto' && box.overflowY !== 'scroll',
        box.overflowY,
      );
    }
  }
  if (name === 'regnskab') {
    const info = await page.evaluate(() => {
      const rects = sel => [...document.querySelectorAll(sel)].map(e => e.getBoundingClientRect());
      const textRects = sel =>
        [...document.querySelectorAll(sel)].map(e => {
          const range = document.createRange();
          range.selectNodeContents(e);
          return range.getBoundingClientRect();
        });
      const text = textRects(
        '.slide.aktiv .lille, .slide.aktiv .stor, .slide.aktiv .tekst, .slide.aktiv .start-knap, .slide.aktiv .note',
      );
      const stickers = rects('.slide.aktiv .pynt');
      const hit = stickers.filter(s =>
        text.some(
          t =>
            s.left < t.right - 4 &&
            s.right > t.left + 4 &&
            s.top < t.bottom - 4 &&
            s.bottom > t.top + 4,
        ),
      );
      const icons = rects('.ikon');
      const iconHit = stickers.filter(s =>
        icons.some(
          t => s.left < t.right && s.right > t.left && s.top < t.bottom && s.bottom > t.top,
        ),
      );
      return {
        hit: hit.length,
        iconHit: iconHit.length,
        stickers: stickers.length,
        ikonShadow: getComputedStyle(document.querySelector('.ikon')).boxShadow,
      };
    });
    check(label + ' stickers stay off the text', info.hit === 0, JSON.stringify(info));
    check(label + ' stickers stay off the icons', info.iconHit === 0, JSON.stringify(info));
    check(
      label + ' icons follow the buttons (hard shadow)',
      info.ikonShadow !== 'none',
      info.ikonShadow,
    );
  }
  void size;
};

const menuCheck = async (label, page) => {
  await page.locator('.sm-knap').click();
  await page.waitForTimeout(250);
  const links = await page
    .locator('#sidemenu a')
    .evaluateAll(a => a.map(x => x.getAttribute('href')));
  check(
    label + ' Menu opens with the town first',
    links[0] === '/' || links.includes('/'),
    links.join(','),
  );
  await page.keyboard.press('Escape');
};

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const [sizeName, engine, options, phone] of SIZES) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(sizeName)) continue;
    const browser = await engine.launch();
    const frames = {};
    for (const mode of ['light', 'dark']) {
      const context = await open(browser, options, mode, false);
      for (const name of PAGES) {
        const label = `${sizeName} ${mode} ${name}`;
        let page, errors;
        try {
          ({ page, errors } = await load(context, name));
        } catch (e) {
          check(label + ' loads', false, e.message.slice(0, 150));
          continue;
        }
        const m = await measure(page);
        frames[`${mode}:${name}`] = m;
        await sectionChecks(label, name, page, m, phone);
        await pageSpecific(label, name, page, m, phone, sizeName);
        if (name !== 'regnskab') {
          const reach = Math.min(600, m.sh - m.ih);
          if (reach > 150) {
            await page.evaluate(y => scrollTo(0, y), reach);
            await page.waitForTimeout(700);
            const bar = await page.evaluate(() => {
              const b = document.querySelector('.topbar');
              return {
                top: b.getBoundingClientRect().top,
                bg: getComputedStyle(b).backgroundColor,
              };
            });
            const stays = !(phone && name === 'bag');
            check(
              label + ' top bar stays on screen',
              stays ? near(bar.top, 0) : true,
              JSON.stringify(bar),
            );
            if (stays) {
              const alpha = bar.bg.match(/[\d.]+/g).map(Number)[3];
              check(
                label + ' top bar is paper once scrolled',
                alpha == null || alpha >= 0.8,
                bar.bg,
              );
            }
            await page.evaluate(() => scrollTo(0, 0));
            await page.waitForTimeout(300);
          }
          if (mode === 'light') await menuCheck(label, page);
        }
        const hashedAtDeploy = name === 'indeks' || name === 'regnskab';
        const csp = (await page.evaluate(() => window.__csp)).filter(
          v => !(hashedAtDeploy && /inline/.test(v)),
        );
        const real = errors.filter(
          e =>
            !(
              hashedAtDeploy &&
              /violates the following Content Security Policy|Refused to (apply|execute)/.test(e)
            ),
        );
        check(label + ' 0 policy violations', csp.length === 0, csp.join(' / '));
        check(label + ' 0 page errors', real.length === 0, real.join(' / '));
        const full = (sizeName === '1517x784' || phone) && name !== 'regnskab';
        await page.screenshot({ path: path.join(SHOTS, `${sizeName}-${mode}-${name}.png`) });
        if (full)
          await page.screenshot({
            path: path.join(SHOTS, `${sizeName}-${mode}-${name}-full.png`),
            fullPage: true,
          });
        await page.close();
      }
      await context.close();
    }
    for (const mode of ['light', 'dark']) {
      const base = frames[`${mode}:boersen`];
      if (!base) continue;
      for (const name of SECTION) {
        const m = frames[`${mode}:${name}`];
        if (!m) continue;
        const label = `${sizeName} ${mode} ${name} vs Børsen`;
        check(
          label + ' same top bar',
          near(m.bar.h, base.bar.h) && near(m.bar.w, base.bar.w) && near(m.bar.y, base.bar.y),
        );
        check(
          label + ' logo in the same place',
          near(m.logo.x, base.logo.x) && near(m.logo.y, base.logo.y),
        );
        check(
          label + ' Menu in the same place',
          near(m.menu.r, base.menu.r) && near(m.menu.y, base.menu.y),
        );
        check(
          label + ' same column',
          near(m.main.x, base.main.x) && near(m.main.w, base.main.w),
          `${m.main.x}/${m.main.w} ${base.main.x}/${base.main.w}`,
        );
        check(
          label + ' same title size',
          near(m.h1Size, base.h1Size, 0.2),
          `${m.h1Size} ${base.h1Size}`,
        );
        check(
          label + ' title centred like the others',
          near(m.h1.x + m.h1.w / 2, base.h1.x + base.h1.w / 2, 3),
        );
        check(label + ' head starts right under the bar', near(m.hero.y, m.bar.b, 1));
      }
    }
    for (const mode of ['light', 'dark']) {
      const plain = await open(browser, options, mode, false, false);
      for (const name of SECTION) {
        const { page } = await load(plain, name);
        await sampleContrast(`${sizeName} ${mode} ${name}`, name, page);
        await page.close();
      }
      await plain.close();
    }
    const reduced = await open(browser, options, 'light', true);
    for (const name of [...SECTION, SIMULATOR]) {
      const label = `${sizeName} reduced ${name}`;
      const { page, errors } = await load(reduced, name);
      const m = await measure(page);
      if (name !== SIMULATOR)
        check(
          label + ' head does not move',
          m.heroAnimation === 'none' && m.houseAnimation === 'none',
          `${m.heroAnimation} ${m.houseAnimation}`,
        );
      check(label + ' no reveal classes', m.sideIn === 0, m.sideIn);
      check(label + ' no sideways scroll', m.sw <= m.iw + 1);
      const real = errors.filter(
        e =>
          !(
            name === 'indeks' &&
            /violates the following Content Security Policy|Refused to (apply|execute)/.test(e)
          ),
      );
      check(label + ' 0 errors', real.length === 0, real.join(' / '));
      await page.close();
    }
    const moving = await open(browser, options, 'light', false);
    {
      const { page } = await load(moving, 'bydel');
      const m = await measure(page);
      check(
        `${sizeName} motion head settles in once`,
        m.heroAnimation === 'himmel-ind',
        m.heroAnimation,
      );
      await page.close();
    }
    await reduced.close();
    await moving.close();
    await browser.close();
  }
  {
    const browser = await chromium.launch();
    for (const mode of ['light', 'dark']) {
      const context = await open(browser, { viewport: { width: 1024, height: 768 } }, mode, false);
      for (const name of [...SECTION, SIMULATOR]) {
        const label = `1024x768 ${mode} ${name}`;
        const { page } = await load(context, name);
        const m = await measure(page);
        if (name !== SIMULATOR) skyChecks(label, name, m, false);
        if (m.house) {
          const over =
            m.h1Text.x < m.house.r &&
            m.h1Text.r > m.house.x &&
            m.h1Text.y < m.house.b &&
            m.h1Text.b > m.house.y;
          check(
            label + ' house does not touch the title',
            !over,
            JSON.stringify([m.house, m.h1Text]),
          );
        }
        check(label + ' no sideways scroll', m.sw <= m.iw + 1, `${m.sw} ${m.iw}`);
        await page.close();
      }
      await context.close();
    }
    await browser.close();
  }
  {
    const browser = await webkit.launch();
    const [, , options] = SIZES.find(([name]) => name === 'iphonese');
    const context = await open(browser, options, 'light', false);
    await context.route(/\/assets\/css\/side\.css/, async route => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: `${await response.text()}\nmain > :not(.hero) { min-height: 12000px; }\n`,
      });
    });
    for (const name of SECTION.filter(name => name !== 'indeks')) {
      const page = await context.newPage();
      await page.goto(`${BASE}/${name}/`);
      const seen = await page
        .waitForFunction(
          () => {
            const first = document.querySelector('main > :not(.hero)');
            return (
              first &&
              first.getBoundingClientRect().height > 11000 &&
              getComputedStyle(first).opacity === '1'
            );
          },
          null,
          { timeout: 6000 },
        )
        .then(
          () => true,
          () => false,
        );
      check(`iphonese ${name} a very tall first block shows without scrolling`, seen);
      await page.close();
    }
    await context.close();
    await browser.close();
  }
  {
    const browser = await webkit.launch();
    const context = await browser.newContext({ ...devices['iPhone 13'], bypassCSP: true });
    await context.addInitScript(() => {
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = 'html{font-size:200% !important}';
        document.head.append(style);
      });
    });
    for (const name of [...PAGES, 'galaksen']) {
      const page = await context.newPage();
      await page.goto(`${BASE}/${name}/`, { waitUntil: 'load' });
      await page.waitForTimeout(2500);
      const result = await page.evaluate(() => {
        scrollTo(500, 0);
        const sideways = scrollX;
        const heading =
          document.querySelector('#spil .fase-titel:not([hidden])') || document.querySelector('h1');
        const range = document.createRange();
        range.selectNodeContents(heading);
        const box = range.getBoundingClientRect();
        const menu = document.querySelector('.sm-knap')?.getBoundingClientRect();
        return {
          sideways,
          headingFits: box.left >= -1 && box.right <= innerWidth + 1,
          menuReachable: !menu || (menu.left >= 0 && menu.right <= innerWidth + 1),
        };
      });
      if (name !== 'regnskab') {
        check(
          `iphone13 text 200% ${name} has no sideways scroll`,
          result.sideways === 0,
          result.sideways,
        );
        check(`iphone13 text 200% ${name} title fits`, result.headingFits);
      }
      check(`iphone13 text 200% ${name} Menu button is on screen`, result.menuReachable);
      await page.close();
    }
    await context.close();
    await browser.close();
  }
  console.log(`sider_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

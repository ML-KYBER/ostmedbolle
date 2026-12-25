import { createHash } from 'node:crypto';
import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8872').replace(/\/$/, '');
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'";
const SIZES = [
  ['1440x900', chromium, { viewport: { width: 1440, height: 900 } }],
  ['1280x640', chromium, { viewport: { width: 1280, height: 640 } }],
  ['iphone390', webkit, devices['iPhone 13']],
  ['iphone320', webkit, { ...devices['iPhone 13'], viewport: { width: 320, height: 568 } }],
];
const TYPE = {
  type: 'balance',
  typeNavn: 'Balancekunstneren',
  typeTekst: 'Bolle, smør og ost skal spille sammen. Ingen må stjæle showet.',
  navn: 'Kommuna Coffee x Arturel',
  slug: 'kommuna-coffee-x-arturel',
  pct: 87,
};
const MINE = {
  'petite-ile-boulangerie': { k: [6, 6, 5, 5], pris: 38, bmo: 5.8, kit: 5 },
  rondo: { k: [5, 5, 5, 4], pris: 35, bmo: 4.9, kit: 4.5 },
};
const TEXTS = [
  [
    'Bolle med Ost præsenterer',
    'Bolle-',
    'regnskabet',
    '5 år med boller med ost, 2022 til 2026',
    'Tryk for at starte',
    'Med lyd: Ti ud af ti',
  ],
  [
    'Det hele startede',
    '20. februar 2022',
    'hos',
    'Rondo',
    ', Nørrebro.',
    'Bollen fik 2,7. Da de kom igen, fik den 5,3.',
  ],
  ['Siden da er det blevet til', '121', 'boller med ost', 'På 119 steder i 7 lande.'],
  [
    'Det har kostet',
    '3.959 kr.',
    'og 50 øre, for de 109 boller, hvor prisen er kendt.',
    'Med kaffe og noget sødt blev det til 10.899 kr.',
  ],
  [
    'Bollebydelen',
    'Nørrebro',
    '23 boller.',
    'Ingen andre steder er der spist flere.',
    'Østerbro, 18',
    '2',
    'Nørrebro, 23',
    '1',
    'Indre by, 14',
    '3',
  ],
  [
    'Bolledagen er',
    'søndag',
    '28 af 121',
    'boller blev spist en søndag.',
    '22',
    'man',
    '13',
    'tir',
    '12',
    'ons',
    '16',
    'tor',
    '12',
    'fre',
    '18',
    'lør',
    '28',
    'søn',
  ],
  [
    'Yndlingsosten',
    'Vesterhavsost',
    'På',
    '31 boller',
    '.',
    'Derefter kom Gammel knas fra Arla Unika (19) og Danbo (13).',
  ],
  [
    'Den bedste bolle',
    '5,8',
    'Delt førsteplads!',
    'Juno',
    'Østerbro, 9. maj 2022',
    'Berta',
    'Aarhus, 23. oktober 2022',
  ],
  ['Og den værste', '0,8', 'Lagkagehuset', ', Kastrup.', 'Vi taler ikke mere om det.'],
  [
    'Billigst og dyrest',
    'Fra 15 til 95 kr.',
    '15 kr.',
    'Sisorarfiit, Nuuk',
    '95 kr.',
    'Atelier September, Indre by',
    'Den dyreste kostede 6,3 gange så meget som den billigste.',
  ],
  [
    'Den længste tur efter en bolle',
    '11.587 km',
    'KBH',
    'Bali',
    'Til',
    'Copenhagen Bakery',
    'på Bali.',
    'Ja, den hedder det. Boller med ost i 7 lande.',
  ],
  [
    'År for år',
    '2022 var rekordåret',
    '52',
    '2022',
    '34',
    '2023',
    '24',
    '2024',
    '7',
    '2025',
    '4',
    '2026',
    '52 boller',
    'på ét år.',
    'Næste kapitel skriver vi sammen. Bedøm din næste bolle på kortet.',
  ],
  [
    'Og så dig',
    'Du mangler din bolle',
    'Tag quizzen og find den bolle med ost, der passer til dig. Eller bedøm en, du selv har spist.',
    'Find din bolle',
    'Bedøm en bolle',
  ],
  [
    'Bolleregnskabet',
    '2022 til 2026',
    'Boller med ost',
    '121',
    'Kroner',
    '3.959 kr.',
    'Bollebydelen',
    'Nørrebro',
    'Bolledagen',
    'Søndag',
    'Yndlingsosten',
    'Vesterhavsost',
    'Den bedste bolle',
    'Juno og Berta, 5,8',
    'Del billedet',
    'Se igen',
    'Til kortet',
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

const open = async (browser, options, { reduced = false, state = '' } = {}) => {
  const context = await browser.newContext({
    ...options,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(
    ([st, type, mine]) => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', e =>
        window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
      );
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      if (st.includes('type')) localStorage.setItem('bmo-bolletype', JSON.stringify(type));
      if (st.includes('mine')) localStorage.setItem('bmo-bedom', JSON.stringify(mine));
    },
    [state, TYPE, MINE],
  );
  await context.route(/\/regnskab\/(index\.html)?(\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const hashes = [...html.matchAll(/<style>([^<]*)<\/style>/g)]
      .map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
      .join(' ');
    await route.fulfill({
      response,
      body: html,
      headers: {
        ...response.headers(),
        'content-security-policy': POLICY.replace("style-src 'self'", `style-src 'self' ${hashes}`),
      },
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  await page.goto(`${BASE}/regnskab/`);
  await page.waitForSelector('.slide.aktiv');
  await page.waitForTimeout(600);
  return { context, page, errors };
};

const settle = page =>
  page.evaluate(async () => {
    const t0 = performance.now();
    await new Promise(r => setTimeout(r, 300));
    while (performance.now() - t0 < 6000) {
      const busy = document
        .getAnimations()
        .filter(
          a => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity,
        );
      if (!busy.length) break;
      await new Promise(r => setTimeout(r, 120));
    }
    await new Promise(r => setTimeout(r, 1700 - Math.min(1700, performance.now() - t0)));
  });

const active = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#slides .slide')].findIndex(s => s.classList.contains('aktiv')),
  );

const startStory = async page => {
  await page.evaluate(() => document.querySelector('.start-knap').click());
  await page.waitForTimeout(200);
  await page.click('#pause');
};

const inspect = page =>
  page.evaluate(() => {
    const slide = document.querySelector('.slide.aktiv');
    const story = document.getElementById('story').getBoundingClientRect();
    const frame = story.width;
    const off = [...slide.querySelectorAll('*')].filter(
      e => !(e instanceof SVGElement) && getComputedStyle(e).transform !== 'none',
    );
    const chains = new Map();
    for (const e of off) {
      const cs = getComputedStyle(e);
      chains.set(e, {
        m: new DOMMatrix(cs.transform),
        o: cs.transformOrigin.split(' ').map(parseFloat),
      });
      e.style.setProperty('transition', 'none', 'important');
      e.style.setProperty('animation', 'none', 'important');
      e.style.setProperty('transform', 'none', 'important');
    }
    for (const [e, c] of chains) {
      const r = e.getBoundingClientRect();
      c.x = r.left + c.o[0];
      c.y = r.top + c.o[1];
    }
    const place = (e, pts) => {
      for (let a = e; a && a !== slide; a = a.parentElement) {
        const c = chains.get(a);
        if (!c) continue;
        pts = pts.map(([x, y]) => {
          const p = c.m.transformPoint(new DOMPoint(x - c.x, y - c.y));
          return [p.x + c.x, p.y + c.y];
        });
      }
      return pts;
    };
    const quad = (e, l, t, r, b) =>
      place(e, [
        [l, t],
        [r, t],
        [r, b],
        [l, b],
      ]);
    const canvas = document.createElement('canvas').getContext('2d');
    const lum = c => {
      const f = c.map(v => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
    };
    const rgb = s =>
      s
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number);
    const storyBg = rgb(getComputedStyle(document.getElementById('story')).backgroundColor);
    const texts = [];
    const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode());) {
      const text = n.textContent.replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const e = n.parentElement;
      const cs = getComputedStyle(e);
      const range = document.createRange();
      range.selectNodeContents(n);
      const lineBoxes = [...range.getClientRects()].filter(r => r.width > 0.5 && r.height > 0.5);
      let op = 1,
        hidden = false,
        bg = null;
      for (let a = e; a && a !== slide.parentElement; a = a.parentElement) {
        const s = getComputedStyle(a);
        op *= +s.opacity;
        if (s.visibility === 'hidden' || s.display === 'none') hidden = true;
        const box = a.getBoundingClientRect();
        const inside = lineBoxes.every(
          r =>
            r.left >= box.left - 1 &&
            r.right <= box.right + 1 &&
            r.top >= box.top - 1 &&
            r.bottom <= box.bottom + 1,
        );
        if (!bg && inside && !(a instanceof SVGElement)) {
          const v = rgb(s.backgroundColor.replace(/^rgb\(/, 'rgba(').replace(/\)$/, ', 1)'));
          const alpha = /rgba\([^)]*,\s*([\d.]+)\)/.exec(s.backgroundColor);
          if (!alpha || +alpha[1] > 0.5) bg = v;
        }
      }
      bg = bg || storyBg;
      const svg = e instanceof SVGElement;
      const fg = rgb(svg ? cs.fill : cs.color).map((v, i) => v * op + bg[i] * (1 - op));
      const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
      const scale = svg ? Math.hypot(e.getScreenCTM().a, e.getScreenCTM().b) : 1;
      const px = parseFloat(cs.fontSize) * scale;
      canvas.font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize)}px ${cs.fontFamily}`;
      const m = canvas.measureText(text);
      const fa = m.fontBoundingBoxAscent,
        fd = m.fontBoundingBoxDescent;
      const lines = lineBoxes.map(r => {
        const k = r.height / (fa + fd);
        const base = r.top + fa * k;
        return quad(
          e,
          r.left,
          base - m.actualBoundingBoxAscent * k,
          r.right,
          base + m.actualBoundingBoxDescent * k,
        );
      });
      if (!lines.length || hidden || op < 0.05) {
        texts.push({ text, hidden: true, el: e });
        continue;
      }
      const running =
        (e.closest('.note') && !/^Med lyd/.test(text)) ||
        e.closest('.tekst') ||
        (e.matches('.vindere span') && n.parentElement === e);
      texts.push({
        text,
        el: e,
        px: +px.toFixed(1),
        op: +op.toFixed(2),
        ratio: +((hi + 0.05) / (lo + 0.05)).toFixed(2),
        kind: running ? 'tekst' : 'etiket',
        lines,
      });
    }
    const marks = [];
    const addMark = (e, kind, grow = 0) => {
      const r = e.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || getComputedStyle(e).visibility === 'hidden') return;
      if (e.closest('svg') && e.tagName !== 'svg') {
        marks.push({
          el: e,
          kind,
          q: [
            [r.left - grow, r.top - grow],
            [r.right + grow, r.top - grow],
            [r.right + grow, r.bottom + grow],
            [r.left - grow, r.bottom + grow],
          ],
        });
        return;
      }
      marks.push({ el: e, kind, q: quad(e, r.left, r.top, r.right, r.bottom) });
    };
    slide
      .querySelectorAll('.uge i, .aar i, .podie span, .planke, .fod')
      .forEach(e => addMark(e, 'graf'));
    slide.querySelectorAll('.bue circle').forEach(e => addMark(e, 'graf', 1));
    slide.querySelectorAll('.bue .linje').forEach(e => addMark(e, 'linje', 1.5));
    slide
      .querySelectorAll(
        '.planke img, .vindere img, .krone, .skive, .trist, .kort-op header img, .knap, .start-knap',
      )
      .forEach(e => addMark(e, 'ting'));
    const lift = (story.height * 4) / 100;
    slide.querySelectorAll('.pynt').forEach(e => {
      const r = e.getBoundingClientRect();
      const g = r.width * 0.05;
      marks.push({
        el: e,
        kind: 'pynt',
        q: [
          [r.left - g, r.top - lift - g],
          [r.right + g, r.top - lift - g],
          [r.right + g, r.bottom + g],
          [r.left - g, r.bottom + g],
        ],
      });
    });
    for (const e of off) {
      e.style.removeProperty('transform');
      void e.offsetWidth;
      e.style.removeProperty('transition');
      e.style.removeProperty('animation');
    }
    const chrome = [...document.querySelectorAll('.knapper .ikon, .bars, .pil')]
      .map(e => e.getBoundingClientRect())
      .filter(r => r.width > 4)
      .map(r => [
        [r.left, r.top],
        [r.right, r.top],
        [r.right, r.bottom],
        [r.left, r.bottom],
      ]);
    const gap = (a, b) => {
      let best = -Infinity;
      for (const poly of [a, b])
        for (let i = 0; i < 4; i++) {
          const [x1, y1] = poly[i],
            [x2, y2] = poly[(i + 1) % 4];
          const len = Math.hypot(x2 - x1, y2 - y1) || 1;
          const nx = -(y2 - y1) / len,
            ny = (x2 - x1) / len;
          const pa = a.map(([x, y]) => x * nx + y * ny),
            pb = b.map(([x, y]) => x * nx + y * ny);
          const g = Math.max(Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb));
          best = Math.max(best, g);
        }
      return best;
    };
    const shown = texts.filter(t => !t.hidden);
    const problems = [];
    for (const t of shown) {
      const big = frame >= 360;
      const floor = t.kind === 'tekst' ? (big ? 15 : 14) : big ? 12.5 : 12;
      if (t.px < floor - 0.05) problems.push(`size ${t.px} < ${floor}: ${t.text}`);
      if (t.ratio < (t.px >= 24 ? 3 : 4.5)) problems.push(`contrast ${t.ratio}: ${t.text}`);
      const edge = Math.min(
        ...t.lines
          .flat()
          .map(([x, y]) =>
            Math.min(x - story.left, story.right - x, y - story.top, story.bottom - y),
          ),
      );
      if (edge < frame * 0.03) problems.push(`edge ${edge.toFixed(1)}: ${t.text}`);
      for (const c of chrome)
        for (const l of t.lines) if (gap(l, c) < 0) problems.push(`chrome: ${t.text}`);
      for (const mk of marks) {
        if (mk.el.contains(t.el)) continue;
        const need = mk.kind === 'graf' && t.kind === 'etiket' ? -t.px * 0.25 : 2;
        const g = Math.min(...t.lines.map(l => -gap(l, mk.q)));
        if (g > need)
          problems.push(
            `mark ${mk.kind} ${String(mk.el.className.baseVal ?? mk.el.className) || mk.el.tagName} by ${g.toFixed(1)}: ${t.text}`,
          );
      }
    }
    for (let i = 0; i < shown.length; i++)
      for (let j = i + 1; j < shown.length; j++) {
        const a = shown[i],
          b = shown[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const g = Math.min(...a.lines.flatMap(la => b.lines.map(lb => -gap(la, lb))));
        if (g > 2) problems.push(`overlap ${g.toFixed(1)}: ${a.text} x ${b.text}`);
      }
    return {
      name: slide.getAttribute('aria-label'),
      frame,
      texts: texts.map(t => t.text),
      hidden: texts.filter(t => t.hidden).map(t => t.text),
      min: shown.reduce((m, t) => Math.min(m, t.px), 99),
      low: shown.reduce((m, t) => Math.min(m, t.ratio), 99),
      problems,
    };
  });

const walk = async (page, label, each) => {
  const n = await page.evaluate(() => document.querySelectorAll('#slides .slide').length);
  for (let i = 0; i < n; i++) {
    if (i === 1) await startStory(page);
    else if (i > 1) await page.keyboard.press('ArrowRight');
    await settle(page);
    const idx = await active(page);
    check(`${label} slide ${i} shows`, idx === i, `active ${idx}`);
    await each(i, await inspect(page));
  }
};

(async () => {
  const table = [];
  for (const [size, browserType, options] of SIZES) {
    if (ONLY && !ONLY.includes(size)) continue;
    const browser = await browserType.launch();
    const { context, page, errors } = await open(browser, options);
    let min = 99,
      low = 99;
    await walk(page, size, (i, r) => {
      min = Math.min(min, r.min);
      low = Math.min(low, r.low);
      check(
        `${size} ${i} ${r.name}: readable and clear`,
        !r.problems.length,
        r.problems.join(' | '),
      );
      check(
        `${size} ${i} texts`,
        JSON.stringify(r.texts) === JSON.stringify(TEXTS[i]),
        JSON.stringify(r.texts),
      );
    });
    table.push(`${size}: smallest ${min} px, lowest contrast ${low}`);
    await page.click('.slide.aktiv >> text=Se igen');
    await page.waitForTimeout(300);
    check(`${size} se igen`, (await active(page)) === 1);
    check(`${size} errors`, !errors.length, errors.join(' | '));
    check(
      `${size} policy`,
      !(await page.evaluate(() => window.__csp.length)),
      await page.evaluate(() => window.__csp.join(' | ')),
    );
    await context.close();
    for (const state of ['type', 'mine', 'type mine']) {
      const s = await open(browser, options, { state });
      await startStory(s.page);
      for (let k = 1; k < 12; k++) await s.page.keyboard.press('ArrowRight');
      for (const i of [12, 13]) {
        if (i === 13) await s.page.keyboard.press('ArrowRight');
        await settle(s.page);
        const r = await inspect(s.page);
        check(
          `${size} ${state} ${i} ${r.name}: readable and clear`,
          !r.problems.length,
          r.problems.join(' | '),
        );
      }
      for (const label of ['Laver billede…', 'Det gik ikke']) {
        await s.page.evaluate(
          t => (document.querySelector('.slide.aktiv .knap').textContent = t),
          label,
        );
        const r = await inspect(s.page);
        check(`${size} ${state} share "${label}"`, !r.problems.length, r.problems.join(' | '));
      }
      check(`${size} ${state} errors`, !s.errors.length, s.errors.join(' | '));
      await s.context.close();
    }
    await browser.close();
  }

  const browser = await chromium.launch();
  const run = await open(browser, SIZES[0][2]);
  const p = run.page;
  check('start slide', (await active(p)) === 0);
  await p.keyboard.press('Space');
  await p.waitForTimeout(400);
  check('space starts', (await active(p)) === 1);
  for (let k = 2; k < 14; k++) {
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(120);
  }
  check('forward to 14', (await active(p)) === 13);
  await p.keyboard.press('ArrowLeft');
  await p.waitForTimeout(150);
  check('back one', (await active(p)) === 12);
  await p.click('#hoejre');
  await p.click('#venstre');
  await p.waitForTimeout(150);
  check('arrows', (await active(p)) === 12);
  await p.keyboard.press('ArrowRight');
  await p.click('.slide.aktiv >> text=Se igen');
  await p.waitForTimeout(200);
  check('se igen', (await active(p)) === 1);
  await p.click('#pause');
  const paused = await p.evaluate(() =>
    document
      .querySelector('.bars .koer i')
      .getAnimations()
      .every(a => a.playState === 'paused'),
  );
  check(
    'pause holds the bar',
    paused && (await p.getAttribute('#pause', 'aria-pressed')) === 'true',
  );
  await p.keyboard.press('Space');
  const running = await p.evaluate(() =>
    document
      .querySelector('.bars .koer i')
      .getAnimations()
      .some(a => a.playState === 'running'),
  );
  check('resume', running && (await p.getAttribute('#pause', 'aria-pressed')) === 'false');
  for (let k = 0; k < 3; k++) {
    await p.click('#lyd');
    await p.waitForTimeout(250);
  }
  await p.waitForTimeout(1800);
  check('sound toggles, fades', (await p.getAttribute('#lyd', 'aria-pressed')) === 'false');
  const vol = await p.evaluate(() => document.getElementById('musik').volume);
  check('volume in range', vol >= 0 && vol <= 1, String(vol));
  check('run errors', !run.errors.length, run.errors.join(' | '));
  check('run policy', !(await p.evaluate(() => window.__csp.length)));
  await run.context.close();
  await browser.close();

  for (const [size, browserType, options] of [SIZES[0], SIZES[3]]) {
    const b = await browserType.launch();
    const { context, page, errors } = await open(b, options, { reduced: true });
    await walk(page, `${size} reduced`, (i, r) => {
      check(
        `${size} reduced ${i} all texts shown`,
        !r.hidden.length && JSON.stringify(r.texts) === JSON.stringify(TEXTS[i]),
        r.hidden.join(' | '),
      );
    });
    check(`${size} reduced errors`, !errors.length, errors.join(' | '));
    await context.close();
    await b.close();
  }
  console.log(table.join('\n'));
  console.log(`regnskab_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

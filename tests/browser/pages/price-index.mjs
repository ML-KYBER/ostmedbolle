import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8897').replace(/\/$/, '');
const SHOTS = path.join(ROOT, 'previews', 'indeks');
const fixture = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'indeks_reference.json'), 'utf8'),
);
const html = fs.readFileSync(path.join(ROOT, 'site', 'indeks', 'index.html'), 'utf8');
const sha = text => `'sha256-${crypto.createHash('sha256').update(text).digest('base64')}'`;
const hashes = tag =>
  [...html.matchAll(new RegExp(`<${tag}(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))]
    .map(m => sha(m[1]))
    .join(' ');
const POLICY = `default-src 'none'; script-src 'self' ${hashes('script')}; style-src 'self' ${hashes('style')}; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'self'; worker-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types bmo decodeHTMLEntitiesPolicy 'allow-duplicates'`;
const FORMULAS = 13;
const WIDTHS = [
  [320, 640],
  [390, 844],
  [768, 1024],
  [1440, 900],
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
const plain = value => JSON.parse(JSON.stringify(value).replaceAll('\u00a0', ' '));

const minus = text => text.replace('-', '−');
const comma = (value, digits = 1) => {
  const text = value.toFixed(digits);
  return minus(Number(text) === 0 ? Math.abs(value).toFixed(digits) : text).replace('.', ',');
};
const round = value => Math.sign(value) * Math.round(Math.abs(value) + 1e-12);
const whole = value => {
  const rounded = Math.round(value);
  return rounded < 0 ? `−${-rounded}` : `${Math.abs(rounded)}`;
};
const kroner = value =>
  Number.isInteger(value)
    ? `${value}`
    : Number.isInteger(value * 2)
      ? value.toFixed(1).replace('.', ',')
      : `${Math.round(value)}`;
const kr = value => `${kroner(value)} kr.`;
const pct = ratio => (ratio - 1) * 100;
const listOf = items =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} og ${items.at(-1)}` : items[0];
const side = ({ lower, upper }) => (lower > 1 ? 1 : upper < 1 ? -1 : 0);
const WORDS = { 1: 'mere end', 0: 'omtrent som', '-1': 'mindre end' };

const nominal = fixture.index.nominal.effects,
  trend = fixture.trend.nominal.effects.trend,
  by = key => fixture.trendBy[key].effects.trend,
  latest = nominal['period:2024'],
  visits = fixture.visits,
  prices = visits.map(v => v.pris),
  names = {
    alt: 'Alle priser',
    brod: 'Brød og bagværk',
    ost: 'Ost',
    smor: 'Smør',
    kaffe: 'Kaffe',
    cafe: 'Caféer og restauranter',
  };
const yearly = effect =>
  `${comma(pct(effect.ratio))} % om året (${comma(pct(effect.bootstrap.lower))} til ${comma(pct(effect.bootstrap.upper))} %)`;

const expectedText = () => {
  const out = [];
  out.push(['#typisk', kr(fixture.quantiles['0.5'])]);
  out.push([
    '#spaend',
    `Halvdelen af de ${prices.length} boller kostede mellem ${kroner(fixture.quantiles['0.25'])} og ${kr(fixture.quantiles['0.75'])} Den billigste kostede ${kr(Math.min(...prices))} hos`,
  ]);
  out.push(['#spaend', `Den dyreste kostede ${kr(Math.max(...prices))} hos`]);
  const today = fixture.todayLevel.prices,
    price = 40,
    below = today.filter(p => p < price - 1e-9).length,
    equal = today.filter(p => Math.abs(p - price) <= 1e-9).length,
    cheaper = Math.round(((below + equal / 2) / today.length) * 100);
  out.push([
    '#tjek-dom',
    `Af ${today.length} boller var ${cheaper} % billigere og ${100 - cheaper} % dyrere end din, regnet i dagens priser`,
  ]);
  out.push(['#tid-h', 'Bolleindekset, 2022 = 100']);
  out.push([
    '#tid-tal',
    `En bolle fra samme område og med samme score er ${side(latest.bootstrap) > 0 ? 'steget' : 'faldet'} ${whole(Math.abs(pct(latest.ratio)))} % fra 2022 til 2024. Med 95 % sikkerhed mellem ${whole(pct(latest.bootstrap.lower))} og ${whole(pct(latest.bootstrap.upper))} %.`,
  ]);
  const capital = text => text[0].toUpperCase() + text.slice(1);
  out.push([
    '#tid-sammen',
    `${capital(WORDS[side(by('alt').bootstrap)])} priserne generelt. ${capital(WORDS[side(by('brod').bootstrap)])} brød og bagværk. Regnet over alle ${prices.length} besøg steg bollen ${yearly(trend)}. Fratrukket priserne generelt: ${yearly(by('alt'))}. Fratrukket brød og bagværk: ${yearly(by('brod'))}.`,
  ]);
  out.push([
    '#foelsom',
    `Uden de dyreste boller (over 55 kr.) bliver indekset ${whole(100 * fixture.index.upTo55.effects['period:2024'].ratio)}.`,
  ]);
  const made = [
      ['brod', 'brød'],
      ['ost', 'ost'],
      ['smor', 'smør'],
    ],
    groups = { 1: [], 0: [], '-1': [] };
  for (const [key, word] of made) groups[side(by(key).bootstrap)].push(word);
  const full = ['1', '0', '-1'].find(s => groups[s].length === made.length);
  out.push([
    '#ing-h',
    full
      ? `Bollen steg ${WORDS[full]} det, den er lavet af`
      : `Bollen steg ${['1', '0', '-1']
          .filter(s => groups[s].length)
          .map(s => `${WORDS[s]} ${listOf(groups[s])}`)
          .join(', ')}`,
  ]);
  const y22 = fixture.yearly['2022'],
    y24 = fixture.yearly['2024'];
  out.push([
    '#kit',
    `kostede typisk ${kr(y22.kit)} i 2022 (${y22.kitN} besøg) og ${kr(y24.kit)} i 2024 (${y24.kitN} besøg).`,
  ]);
  const named = Object.entries(fixture.holm)
    .filter(([key, p]) => p <= 0.05 && side(nominal[key].bootstrap))
    .map(([key]) => key.slice(5));
  const dearer = named.filter(a => nominal[`area:${a}`].ratio > 1),
    cheaperAreas = named.filter(a => nominal[`area:${a}`].ratio < 1);
  out.push([
    '#omr-h',
    !named.length
      ? 'Ingen områder skiller sig tydeligt ud'
      : dearer.length && cheaperAreas.length
        ? `${listOf(dearer)} er dyrere og ${listOf(cheaperAreas)} billigere end Nørrebro`
        : `${listOf(named)} er ${dearer.length ? 'dyrere' : 'billigere'} end Nørrebro`,
  ]);
  for (const a of named) {
    const e = nominal[`area:${a}`],
      up = e.ratio > 1,
      low = up ? pct(e.bootstrap.lower) : 100 * (1 - e.bootstrap.upper),
      high = up ? pct(e.bootstrap.upper) : 100 * (1 - e.bootstrap.lower);
    out.push([
      '#omr-model',
      `${a} ${whole(Math.abs(pct(e.ratio)))} % ${up ? 'dyrere' : 'billigere'} (95 %: ${whole(low)} til ${whole(high)} %)`,
    ]);
  }
  const bands = fixture.wilson,
    best = bands.reduce((p, q) => (q.k / q.n > p.k / p.n ? q : p)),
    contrast = other => {
      const pair = fixture.newcombe.find(
        n => (n.a === best.band && n.b === other.band) || (n.b === best.band && n.a === other.band),
      );
      return pair.a === best.band ? pair.lower > 0 : pair.upper < 0;
    };
  out.push([
    '#vaerdi-h',
    `${bands.every(b => b === best || contrast(b)) ? 'Størst chance for en god bolle til' : 'Flest gode boller til'} ${best.band} kr.`,
  ]);
  const { rho, lower, upper } = fixture.spearman,
    strength =
      lower > 0 || upper < 0
        ? Math.abs(rho) < 0.3
          ? 'kun svagt'
          : Math.abs(rho) < 0.5
            ? 'moderat'
            : 'stærkt'
        : 'ikke tydeligt';
  out.push([
    '#korr',
    `hænger ${strength} sammen (Spearmans ρ er ${comma(rho, 2)}, og med omtrent 95 % sikkerhed ligger den mellem ${comma(lower, 2)} og ${comma(upper, 2)}).`,
  ]);
  out.push([
    '#metode-data',
    `${prices.length} besøg. ${fixture.missing} besøg mangler en pris. To steder har priser fra mere end ét besøg.`,
  ]);
  check('fixture says two places were priced twice', fixture.repeated === 2, fixture.repeated);
  out.push([
    '#metode-hc3',
    `For 2024 giver den ${whole(pct(latest.hc3.lower))} til ${whole(pct(latest.hc3.upper))} %, bootstrap giver ${whole(pct(latest.bootstrap.lower))} til ${whole(pct(latest.bootstrap.upper))} %.`,
  ]);
  const score = nominal.score;
  out.push([
    '#metode-score',
    `${comma(pct(score.ratio))} %, med 95 % sikkerhed mellem ${comma(pct(score.bootstrap.lower))} og ${comma(pct(score.bootstrap.upper))} %.`,
  ]);
  const ties = prices.filter(p => p === fixture.quantiles['0.5']).length;
  out.push(['#metode-ens', `${ties} boller kostede præcis ${kr(fixture.quantiles['0.5'])}`]);
  return out;
};

const expectedBars = () =>
  [
    ['Bollen med ost', trend.ratio],
    ...Object.keys(names).map(k => [names[k], trend.ratio / by(k).ratio]),
  ].map(([name, ratio]) => {
    const value = round(pct(ratio) * 10) / 10;
    return [name, `${value > 0 ? '▲ ' : value < 0 ? '▼ ' : ''}${comma(Math.abs(value))} %`];
  });

const expectedTable = () => {
  const interval = i => (i ? `${kroner(i.lower)} til ${kr(i.upper)}` : 'for få'),
    range = e => `${whole(100 * e.bootstrap.lower)} til ${whole(100 * e.bootstrap.upper)}`,
    real = fixture.index.real.effects,
    rows = [];
  for (const [year, y] of Object.entries(fixture.yearly)) {
    const cells = [
      year,
      String(y.n),
      kr(y.median),
      interval(fixture.medianIntervals[year]),
      kr(y.min),
      kr(y.max),
      y.kit != null ? `${kr(y.kit)} (${y.kitN})` : '',
    ];
    if (year === '2022') cells.push('100', 'basis', '100', 'basis');
    else if (year === '2025') {
      const e = 'period:2025-2026';
      cells.push(
        `${whole(100 * nominal[e].ratio)} (2025 til 2026)`,
        range(nominal[e]),
        `${whole(100 * real[e].ratio)} (2025 til 2026)`,
        range(real[e]),
      );
    } else if (year !== '2026') {
      const e = `period:${year}`;
      cells.push(
        whole(100 * nominal[e].ratio),
        range(nominal[e]),
        whole(100 * real[e].ratio),
        range(real[e]),
      );
    }
    cells.push(`${comma(y.cpi.alt)}${year === '2026' ? ' (11 mdr.)' : ''}`);
    rows.push(cells);
  }
  rows.push([
    'Alle år',
    String(prices.length),
    kr(fixture.quantiles['0.5']),
    interval(fixture.medianIntervals.all),
    kr(Math.min(...prices)),
    kr(Math.max(...prices)),
    ...Array(6).fill(''),
  ]);
  return rows;
};

const open = async (engine, width, height, dark, reduced) => {
  const context = await engine.newContext({
    viewport: { width, height },
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(dark => {
    window.__csp = [];
    window.__long = [];
    window.__shift = 0;
    document.addEventListener('securitypolicyviolation', e =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
    try {
      new PerformanceObserver(list =>
        list.getEntries().forEach(e => window.__long.push([e.startTime, e.duration])),
      ).observe({ type: 'longtask', buffered: true });
      new PerformanceObserver(list =>
        list.getEntries().forEach(e => {
          if (!e.hadRecentInput) window.__shift += e.value;
        }),
      ).observe({ type: 'layout-shift', buffered: true });
    } catch {}
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    if (dark) localStorage.setItem('bmo-mode', 'dark');
    else localStorage.removeItem('bmo-mode');
  }, dark);
  await context.route(/\/indeks\/(\?.*)?$/, async route => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': POLICY },
    });
  });
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  return { context, page, errors };
};

const settled = page =>
  page.waitForFunction(
    () =>
      document.querySelector('#tid-tal')?.textContent && !document.querySelector('main .venter'),
    null,
    { timeout: 30000 },
  );

const orphansIn = page =>
  page.evaluate(() => {
    const found = [];
    const blocks = document.querySelectorAll(
      'main h1, main h2, main h3, main p, main .kilder li, main .forklaring li, main button, main summary, main .omr-rad div b, main .bj > span, main .femmere b, main .femmere small, main .omr-rad small',
    );
    for (const block of blocks) {
      if (!block.getClientRects().length || block.closest('svg, .kun-laest')) continue;
      const lines = new Map(),
        walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement.closest('math, .kun-laest, svg')) continue;
        for (const match of node.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const rect = range.getClientRects()[0];
          if (!rect) continue;
          const line = Math.round((rect.top + rect.height / 2) / 8);
          const key = [...lines.keys()].find(k => Math.abs(k - line) <= 1) ?? line;
          lines.set(key, [...(lines.get(key) ?? []), match[0]]);
        }
      }
      const words = [...lines.values()];
      if (words.length > 1 && words.some(w => w.length === 1 && !/^[\W\d]+$/.test(w[0])))
        found.push(`${block.tagName}#${block.id}: ${words.map(w => w.join(' ')).join(' | ')}`);
    }
    return found;
  });

const sidewaysIn = page =>
  page.evaluate(() => {
    const out = [];
    if (document.documentElement.scrollWidth > innerWidth + 1)
      out.push(`page ${document.documentElement.scrollWidth}`);
    for (const e of document.querySelectorAll('main *')) {
      const x = getComputedStyle(e).overflowX;
      if (
        (x === 'auto' || x === 'scroll') &&
        e.scrollWidth > e.clientWidth + 1 &&
        !e.matches('.formel-boks, .rul, .omr-rul')
      )
        out.push(`${e.tagName}.${e.className}`);
    }
    return out;
  });

const run = async (browser, engineName, width, height, dark, reduced) => {
  const tag = `${engineName} ${width} ${dark ? 'dark' : 'light'}${reduced ? ' reduced' : ''}`,
    { context, page, errors } = await open(browser, width, height, dark, reduced);
  await page.goto(`${BASE}/indeks/`);
  await page.waitForFunction(() => document.querySelector('#metode-ens')?.textContent);
  await page.evaluate(() => document.fonts.ready);
  const tops = () =>
    page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'main h1, main h2, main #spaend, main #tjek-dom, main #ing-forklar, main #ing',
        ),
      ].map(e => {
        let top = 0;
        for (let node = e; node; node = node.offsetParent) top += node.offsetTop;
        return top;
      }),
    );
  const before = await tops();
  await settled(page);
  const after = await tops(),
    moved = before.filter((top, i) => top < height && Math.abs(top - after[i]) > 1);
  check(
    `${tag}: nothing above the fold moves when the bootstrap lands`,
    !moved.length,
    `${before} ${after}`,
  );
  if (engineName === 'chromium') {
    const shift = await page.evaluate(() => window.__shift);
    check(`${tag}: layout shift stays near zero`, shift < 0.01, shift);
  }
  await page.waitForTimeout(reduced ? 100 : 1300);
  const texts = await page.evaluate(
    selectors =>
      Object.fromEntries(
        selectors.map(s => [s, document.querySelector(s).textContent.replace(/\s+/g, ' ')]),
      ),
    [...new Set(expectedText().map(([s]) => s))],
  );
  for (const [selector, expected] of expectedText())
    check(
      `${tag}: ${selector} matches the reference`,
      texts[selector].includes(expected),
      `${texts[selector]} <> ${expected}`,
    );

  const seen = plain(
    await page.evaluate(() => ({
      bars: [...document.querySelectorAll('#ing .bj')].map(r => [
        r.querySelector('span').textContent,
        r.querySelector('.spor b').textContent,
      ]),
      whisker: Boolean(document.querySelector('#ing .bolle .knurhaar')),
      bands: [...document.querySelectorAll('#vaerdi .bj')].map(
        r => r.querySelector('.spor b').textContent,
      ),
      areas: [...document.querySelectorAll('#omr .omr-rad')].map(r => [
        r.querySelector('div b').textContent,
        r.querySelector('small').textContent,
        r.lastElementChild.textContent,
        r.querySelector('svg').getAttribute('aria-label'),
      ]),
      areaTable: [...document.querySelectorAll('#omr-tabel tbody tr')].map(r =>
        [...r.cells].map(c => c.textContent),
      ),
      table: [...document.querySelectorAll('#tabel tbody tr')].map(r =>
        [...r.cells].map(c => c.textContent),
      ),
      heads: [...document.querySelectorAll('#tabel th')].length,
      femmere: [...document.querySelectorAll('#femmere li')].map(l => [
        l.querySelector('em').textContent,
        l.querySelector('strong').textContent,
      ]),
      maths: document.querySelectorAll('math').length,
      svgs: document.querySelectorAll('#tid-graf svg, #tjek-graf svg').length,
    })),
  );
  const bars = new Map(seen.bars);
  for (const [name, text] of expectedBars())
    check(`${tag}: bar ${name}`, bars.get(name) === text, `${bars.get(name)} <> ${text}`);
  check(
    `${tag}: bars are sorted and the bun has its interval`,
    seen.whisker && seen.bars.length === 7,
    JSON.stringify(seen.bars),
  );
  fixture.wilson.forEach((band, i) => {
    const label = `${band.k} af ${band.n}, ${Math.round((100 * band.k) / band.n)} %, 95 %: ${Math.round(100 * band.lower)} % til ${Math.round(100 * band.upper)} %`;
    check(`${tag}: band ${band.band}`, seen.bands[i] === label, `${seen.bands[i]} <> ${label}`);
  });
  for (const [name, count, price, label] of seen.areas) {
    const members = visits.filter(v => v.omr === name),
      sorted = members.map(v => v.pris).sort((a, b) => a - b),
      mid = sorted.length / 2,
      median = sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2,
      i = fixture.medianIntervals[name],
      effect = nominal[`area:${name}`];
    check(
      `${tag}: area ${name}`,
      count.startsWith(`${members.length} besøg`) && price === kr(median),
      `${count} ${price}`,
    );
    check(
      `${tag}: area ${name} interval`,
      label ===
        `${name}: typisk ${kr(median)}${i ? `, 95 %: ${kroner(i.lower)} til ${kr(i.upper)}` : ''}`,
      label,
    );
    const row = seen.areaTable.find(r => r[0] === name),
      change = effect && pct(effect.ratio);
    check(
      `${tag}: area table ${name}`,
      row[3] === (i ? `${kroner(i.lower)} til ${kr(i.upper)}` : 'for få') &&
        (!effect ||
          (row[4] === `${change > 0 ? '+' : '−'}${Math.round(Math.abs(change))} %` &&
            row[5] ===
              `${whole(pct(effect.bootstrap.lower))} til ${whole(pct(effect.bootstrap.upper))} %`)),
      JSON.stringify(row),
    );
  }
  check(`${tag}: the table has a head for every column`, seen.heads === 12, seen.heads);
  expectedTable().forEach((row, i) =>
    check(
      `${tag}: table row ${row[0]}`,
      JSON.stringify(seen.table[i]) === JSON.stringify(row),
      `${JSON.stringify(seen.table[i])} <> ${JSON.stringify(row)}`,
    ),
  );
  const good = visits.filter(v => v.bmo >= 5).sort((a, b) => a.pris - b.pris || b.bmo - a.bmo);
  check(
    `${tag}: the cheapest 5's keep every tie at the cut`,
    seen.femmere.length >= 6 &&
      seen.femmere.every(
        ([score, price], i) => score === comma(good[i].bmo) && price === kr(good[i].pris),
      ) &&
      !(
        good[seen.femmere.length]?.pris === good[5].pris &&
        good[seen.femmere.length]?.bmo === good[5].bmo
      ),
    JSON.stringify(seen.femmere),
  );
  check(`${tag}: the charts are drawn`, seen.svgs === 2, seen.svgs);
  check(`${tag}: ${FORMULAS} formulas`, seen.maths === FORMULAS, seen.maths);

  const closedOrphans = await orphansIn(page);
  check(`${tag}: no word alone on a line`, !closedOrphans.length, closedOrphans.join(' // '));

  await page.evaluate(() =>
    document.querySelectorAll('main details').forEach(d => (d.open = true)),
  );
  await page.waitForTimeout(150);
  const math = await page.evaluate(() =>
    [...document.querySelectorAll('.formel-boks')].map(box => {
      const m = box.querySelector('math'),
        r = m.getBoundingClientRect(),
        fraction = m.querySelector('mfrac:not([linethickness])'),
        [top, bottom] = fraction ? [...fraction.children].map(c => c.getBoundingClientRect()) : [];
      return {
        name: box.getAttribute('aria-label'),
        w: r.width,
        h: r.height,
        stacked: !fraction || top.bottom <= bottom.top + 2,
      };
    }),
  );
  check(
    `${tag}: every formula renders as MathML with a real size`,
    math.every(m => m.w > 60 && m.h > 12 && m.stacked),
    JSON.stringify(math.filter(m => !(m.w > 60 && m.h > 12 && m.stacked))),
  );
  const openOrphans = await orphansIn(page);
  check(
    `${tag}: no word alone on a line with everything open`,
    !openOrphans.length,
    openOrphans.join(' // '),
  );
  const sideways = await sidewaysIn(page);
  check(
    `${tag}: no sideways scroll outside the formula and table boxes`,
    !sideways.length,
    sideways.join(', '),
  );
  await page.evaluate(() => {
    document.querySelectorAll('.blok').forEach(b => b.classList.add('vist'));
    document.querySelectorAll('main details').forEach(d => (d.open = false));
  });

  if (!reduced || width === 390) {
    const real = page.locator('[data-visning="realt"]');
    await real.focus();
    await page.keyboard.press('Enter');
    const pressed = await page.evaluate(() => [
      document.querySelector('[data-visning="realt"]').getAttribute('aria-pressed'),
      document.querySelector('[data-visning="nominelt"]').getAttribute('aria-pressed'),
      document.querySelector('#tid-graf svg').getAttribute('aria-label'),
    ]);
    check(
      `${tag}: the toggle works from the keyboard`,
      pressed[0] === 'true' && pressed[1] === 'false' && /realt/.test(pressed[2]),
      pressed.join(),
    );
    const hit = page.locator('#tid-graf .hit').nth(2);
    await hit.focus();
    const tip = await page.evaluate(() => {
      const t = document.querySelector('#tip');
      return { hidden: t.hidden, text: t.innerText.replaceAll('\u00a0', ' ') };
    });
    const real24 = fixture.index.real.effects['period:2024'];
    check(
      `${tag}: a focused point shows its interval`,
      !tip.hidden &&
        tip.text.includes(`Indeks ${whole(100 * real24.ratio)}`) &&
        tip.text.includes(
          `95 %: ${whole(100 * real24.bootstrap.lower)} til ${whole(100 * real24.bootstrap.upper)}`,
        ),
      tip.text,
    );
    await page.locator('[data-visning="nominelt"]').focus();
    await page.keyboard.press('Space');
    const summary = page.locator('.formel summary').first();
    await summary.focus();
    await page.keyboard.press('Enter');
    const opened = await page.evaluate(() => document.querySelector('.formel').open);
    await page.keyboard.press('Enter');
    const closed = await page.evaluate(() => document.querySelector('.formel').open);
    check(`${tag}: a method block opens and closes from the keyboard`, opened && !closed);
  }
  const csp = await page.evaluate(() => window.__csp);
  check(`${tag}: 0 policy violations`, !csp.length, csp.join(' / '));
  check(`${tag}: 0 page errors`, !errors.length, errors.join(' / '));
  if (!dark || width === 390) {
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(1300);
    await page.screenshot({
      path: path.join(SHOTS, `${engineName}-${width}-${dark ? 'dark' : 'light'}.png`),
      fullPage: true,
    });
  }
  await context.close();
};

const loadOnce = async (browser, width, height, rate) => {
  const { context, page } = await open(browser, width, height, false, false);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  await page.goto(`${BASE}/indeks/`);
  const started = Date.now();
  await settled(page);
  const took = Date.now() - started,
    late = await page.evaluate(() => {
      const { loadEventEnd } = performance.getEntriesByType('navigation')[0];
      return window.__long.filter(([start]) => start >= loadEventEnd);
    });
  await context.close();
  return { late, took };
};

const longTasks = async (browser, width, height, rate) => {
  const tag = `chromium ${width}${rate > 1 ? ' at a quarter of the speed' : ''}`,
    tries = [];
  do tries.push(await loadOnce(browser, width, height, rate));
  while (tries.at(-1).late.length && tries.length < 5);
  const last = tries.at(-1);
  check(
    `${tag}: a load without a long task over 50 ms in 5 tries`,
    !last.late.length,
    JSON.stringify(tries.map(t => t.late)),
  );
  console.log(`${tag}: clean load ${tries.length}, intervals ready after ${last.took} ms`);
};

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const [name, engine] of [
    ['chromium', chromium],
    ['webkit', webkit],
  ]) {
    const browser = await engine.launch();
    for (const [width, height] of WIDTHS) {
      await run(browser, name, width, height, false, false);
      await run(browser, name, width, height, true, true);
    }
    if (name === 'chromium') {
      for (const [width, height] of WIDTHS) await longTasks(browser, width, height, 1);
      await longTasks(browser, 390, 844, 4);
    }
    await browser.close();
  }
  console.log(`indeks_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();

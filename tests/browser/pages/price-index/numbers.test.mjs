import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, webkit } from '../../../support/browsers.mjs';
import { RESULTS } from '../../../support/paths.mjs';
import {
  comma,
  expectedBars,
  expectedTable,
  expectedText,
  fixture,
  kr,
  kroner,
  nominal,
  pct,
  plain,
  visits,
  whole,
} from '../../../support/price-index/expected.mjs';
import { openIndex, loneWordsIn, settled, sidewaysIn } from '../../../support/price-index/page.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'price-index');
const FORMULAS = 13;
const WIDTHS = [
  [320, 640],
  [390, 844],
  [768, 1024],
  [1440, 900],
];

const { check, finish } = createSuite();

const nothingJumps = async (page, tag, { engineName, height }) => {
  const tops = () =>
    page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'main h1, main h2, main #spaend, main #tjek-dom, main #ing-forklar, main #ing',
        ),
      ].map(e => {
        let top = e.offsetTop;
        // Only a card that slides in is an offset parent, and offsetTop starts inside its border.
        for (let node = e.offsetParent; node; node = node.offsetParent)
          top += node.offsetTop + node.clientTop;
        return top;
      }),
    );
  const before = await tops();
  await settled(page);
  const after = await tops();
  const moved = before.filter((top, i) => top < height && Math.abs(top - after[i]) > 1);
  check(
    `${tag}: nothing above the fold moves when the bootstrap lands`,
    !moved.length,
    `${before} ${after}`,
  );
  if (engineName === 'chromium') {
    const shift = await page.evaluate(() => window.__shift);
    check(`${tag}: layout shift stays near zero`, shift < 0.01, shift);
  }
};

const sentences = async (page, tag, reduced) => {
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
};

const readFigures = async page =>
  plain(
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

const barsAndBands = (tag, seen) => {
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
};

const areaRows = (tag, seen) => {
  for (const [name, count, price, label] of seen.areas) {
    const members = visits.filter(v => v.omr === name);
    const sorted = members.map(v => v.pris).sort((a, b) => a - b);
    const mid = sorted.length / 2;
    const median =
      sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
    const i = fixture.medianIntervals[name];
    const effect = nominal[`area:${name}`];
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
    const row = seen.areaTable.find(r => r[0] === name);
    const change = effect && pct(effect.ratio);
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
};

const tableAndCharts = (tag, seen) => {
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
};

const wordsAndWidths = async (page, tag) => {
  const closedWords = await loneWordsIn(page);
  check(`${tag}: no word alone on a line`, !closedWords.length, closedWords.join(' // '));

  await page.evaluate(() =>
    document.querySelectorAll('main details').forEach(d => (d.open = true)),
  );
  await page.waitForTimeout(150);
  const math = await page.evaluate(() =>
    [...document.querySelectorAll('.formel-boks')].map(box => {
      const m = box.querySelector('math');
      const r = m.getBoundingClientRect();
      const fraction = m.querySelector('mfrac:not([linethickness])');
      const [top, bottom] = fraction
        ? [...fraction.children].map(c => c.getBoundingClientRect())
        : [];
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
  const openWords = await loneWordsIn(page);
  check(
    `${tag}: no word alone on a line with everything open`,
    !openWords.length,
    openWords.join(' // '),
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
};

const toggleByKeys = async (page, tag) => {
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
};

const pointByKeys = async (page, tag) => {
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
};

const methodByKeys = async (page, tag) => {
  await page.locator('[data-visning="nominelt"]').focus();
  await page.keyboard.press('Space');
  const summary = page.locator('.formel summary').first();
  await summary.focus();
  await page.keyboard.press('Enter');
  const opened = await page.evaluate(() => document.querySelector('.formel').open);
  await page.keyboard.press('Enter');
  const closed = await page.evaluate(() => document.querySelector('.formel').open);
  check(`${tag}: a method block opens and closes from the keyboard`, opened && !closed);
};

const run = async (browser, engineName, width, height, dark, reduced) => {
  const tag = `${engineName} ${width} ${dark ? 'dark' : 'light'}${reduced ? ' reduced' : ''}`;
  const visitor = await openIndex(browser, BASE, { width, height, dark, reduced });
  const { context, page, troubles: errors } = visitor;
  await page.goto(`${BASE}/indeks/`);
  await page.waitForFunction(() => document.querySelector('#metode-ens')?.textContent);
  await page.evaluate(() => document.fonts.ready);
  await nothingJumps(page, tag, { engineName, height });
  await sentences(page, tag, reduced);
  const seen = await readFigures(page);
  barsAndBands(tag, seen);
  areaRows(tag, seen);
  tableAndCharts(tag, seen);
  await wordsAndWidths(page, tag);
  if (!reduced || width === 390) {
    await toggleByKeys(page, tag);
    await pointByKeys(page, tag);
    await methodByKeys(page, tag);
  }
  const csp = await visitor.violations();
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

mkdirSync(SHOTS, { recursive: true });
check('fixture says two places were priced twice', fixture.repeated === 2, fixture.repeated);
for (const [name, engine] of [
  ['chromium', chromium],
  ['webkit', webkit],
]) {
  const browser = await engine.launch();
  for (const [width, height] of WIDTHS) {
    await run(browser, name, width, height, false, false);
    await run(browser, name, width, height, true, true);
  }
  await browser.close();
}
finish();

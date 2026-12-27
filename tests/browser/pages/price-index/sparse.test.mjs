import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '../../../support/browsers.mjs';
import { ROOT } from '../../../support/paths.mjs';
import { openIndex, settled } from '../../../support/price-index/page.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';

const BASE = await siteAddress();
const PLACES = readFileSync(path.join(ROOT, 'site/kort/steder.js'), 'utf8');

const { check, finish } = createSuite();

// The list as the site would have it after one more visit is published.
const withVisit = async (browser, visit) => {
  const visitor = await openIndex(browser, BASE, { width: 390, height: 844, reduced: true });
  await visitor.page.route('**/kort/steder.js', route =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `${PLACES}\nsteder[0].besog.push(${JSON.stringify(visit)});\n`,
    }),
  );
  await visitor.page.goto(`${BASE}/indeks/`);
  return visitor;
};

const rows = page =>
  page.$$eval('#tabel tbody tr', list =>
    list.map(row => [...row.cells].map(cell => cell.textContent)),
  );

const shown = async (page, tag) => {
  const sections = await page.evaluate(() => ({
    headline: document.querySelector('#tid-tal').textContent,
    chart: document.querySelector('#tid-graf').innerHTML,
    areas: document.querySelectorAll('#omr-tabel tbody tr').length,
    method: document.querySelector('#kilde-tal').textContent,
  }));
  check(
    `${tag}: the headline is written`,
    /indeks|bolle/i.test(sections.headline),
    sections.headline,
  );
  check(
    `${tag}: the chart is drawn without gaps`,
    /<svg/.test(sections.chart) && !/NaN/.test(sections.chart),
  );
  check(`${tag}: the sections after it are filled`, sections.areas > 5 && sections.method !== '');
};

const oneOldVisit = async browser => {
  const visitor = await withVisit(browser, { dato: '2021-12-01', pris: 60, bmo: 4 });
  const { page, troubles } = visitor;
  try {
    await settled(page);
    await shown(page, 'one visit in 2021');
    const said = await page.evaluate(() =>
      ['tid-tal', 'foelsom', 'metode-foelsom', 'metode-hc3'].map(
        id => document.getElementById(id).textContent,
      ),
    );
    check(
      'one visit in 2021: the headline says there are too few to tell',
      said[0].startsWith('Der er for få besøg i 2021 til at sige'),
      said[0],
    );
    check(
      'one visit in 2021: nothing else measures from it',
      said.slice(1).every(text => text === ''),
      said.slice(1),
    );
    const ranges = (await rows(page)).slice(1, -1).flatMap(row => row.slice(7, -1));
    check(
      'one visit in 2021: the table gives no margin around a figure measured from it',
      !ranges.some(text => /^\d+ til \d+$/.test(text)),
      ranges.join(' | '),
    );
    const base = (await rows(page))[0];
    check('one visit in 2021: its year is the basis', base.includes('basis'), base.join(' | '));
    const others = (await rows(page)).slice(1, -1).flat();
    check('one visit in 2021: no other year calls itself the basis', !others.includes('basis'));
  } catch (error) {
    check('one visit in 2021: the page finishes', false, error.message.split('\n')[0]);
  }
  check('one visit in 2021: no errors', !troubles.length, troubles);
  await visitor.close();
};

// Statistics Denmark's figures always come a little after the visits.
const oneNewerVisit = async browser => {
  const visitor = await withVisit(browser, { dato: '2031-01-05', pris: 45, bmo: 4 });
  const { page, troubles } = visitor;
  try {
    await settled(page);
    await shown(page, 'a visit past the series');
    const newest = (await rows(page)).at(-2);
    check(
      'a visit past the series: its year says intet tal, not 0,0',
      newest[0] === '2031' && newest.at(-1) === 'intet\u00a0tal',
      newest.join(' | '),
    );
  } catch (error) {
    check('a visit past the series: the page finishes', false, error.message.split('\n')[0]);
  }
  check('a visit past the series: no errors', !troubles.length, troubles);
  await visitor.close();
};

const browser = await chromium.launch();
await oneOldVisit(browser);
await oneNewerVisit(browser);
await browser.close();
finish();

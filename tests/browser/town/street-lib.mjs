import path from 'node:path';
import { RESULTS } from '../../support/paths.mjs';
import { siteAddress } from '../../support/server.mjs';
import { scrollToTown } from '../../support/street-walk.mjs';
import { createSuite } from '../../support/suite.mjs';
import { openVisitor } from '../../support/visitor.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'gade');

export const HREFS = [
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
export const LAST = HREFS.length - 1;

export const { check, finish } = createSuite();
const near = (a, b, tolerance = 8) => Math.abs(a - b) <= tolerance;

export const open = async (browser, options, now, dark = false) =>
  openVisitor(browser, BASE, { device: options, now, dark });

export const pressOn = (page, phone) => async selector => {
  const target = page.locator(selector);
  if (phone) await target.tap({ force: true });
  else await target.click({ force: true });
};

export const load = async page => {
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .hus');
  await settled(page, 1000);
};

export const toStreet = async page => {
  await scrollToTown(page);
  await page.waitForTimeout(800);
};

const PHASES = {
  'rgb(185, 223, 248)': 'dag',
  'rgb(127, 166, 216)': 'morgen',
  'rgb(63, 61, 122)': 'aften',
  'rgb(11, 18, 48)': 'nat',
};

export const state = async page => {
  const { sky, ...seen } = await read(page);
  return { ...seen, phase: [PHASES[sky] ?? 'ukendt'] };
};

const read = page =>
  page.evaluate(() => {
    const strip = document.querySelector('.gade-strip');
    const stops = [...document.querySelectorAll('.univers-kort .uk')];
    const houses = stops.map(stop => (stop.classList.contains('hus') ? stop.parentElement : stop));
    const walker = document.querySelector('.bollenaut');
    const box = walker.getBoundingClientRect();
    const cur = houses.findIndex(h => h.classList.contains('taendt'));
    const door = i => {
      const r = stops[i].getBoundingClientRect();
      const shares = { hus: 0.8125, 'park-ven': 1.52 };
      const kind = Object.keys(shares).find(name => stops[i].classList.contains(name));
      return r.left + r.width * (shares[kind] ?? 0.5);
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
      sky: getComputedStyle(document.querySelector('.gade')).getPropertyValue('--himmel-1').trim(),
      season: ['vinter', 'jul'].filter(c => document.querySelector('.gade').classList.contains(c)),
    };
  });
export const settled = async (page, least) => {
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
export const atDoor = s => s.cur >= 0 && s.lit === 1 && near(s.walkerX, s.doorX);
export const shot = async (page, troubles, label, name) => {
  const violations = await page.evaluate(() => window.__violations);
  check(label + ' ' + name + ': no violations', violations.length === 0, violations.join(' | '));
  check(label + ' ' + name + ': no errors', troubles.length === 0, troubles.join(' | '));
  await page.screenshot({ path: path.join(SHOTS, name) });
  troubles.length = 0;
  await page.evaluate(() => {
    window.__violations.length = 0;
  });
};
export const orphans = page =>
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

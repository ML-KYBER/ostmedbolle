import fs from 'node:fs';
import path from 'node:path';
import { loadTown, openMenu } from './cheese-page.mjs';
import { RESULTS } from './paths.mjs';
import { openVisitor } from './visitor.mjs';

const SHOTS = path.join(RESULTS, 'highscores');
const NAMES = [
  'Kaj',
  'Oluf',
  'Bolle-Bo',
  'Mille Ost',
  'Æbleskive1',
  'Maja',
  'Ida',
  'Sofus',
  'Karl',
  'Ella',
];
const rows = (n, offset = 0) =>
  Array.from({ length: n }, (_, i) => ({
    n: NAMES[i] || `X${i}`,
    s: Math.round(2000 / (i + 1)) + offset,
  }));

export const PLACE = {
  plads: [
    { n: 'Kaj', day: { rank: 14, s: 1230 }, all: { rank: 41, s: 1230 } },
    { n: 'Kajsa', day: { rank: 30, s: 900 }, all: null },
  ],
};
export const KEY = 'ABCDEFGHJKLMNPQR';
export const OTHER = 'RQPNMLKJHGFEDCBA';
export const placeOf = body =>
  body.action === 'plads'
    ? { json: { plads: PLACE.plads.filter(entry => body.navne.includes(entry.n)) } }
    : null;
export const OWN = { 'bmo-navne': JSON.stringify(['Kaj', 'Kajsa']) };
export const OWN_KEY = { ...OWN, 'bmo-navnekode': KEY };

export const CASES = [
  ['w320', { viewport: { width: 320, height: 640 }, hasTouch: true }],
  ['w390', { viewport: { width: 390, height: 780 }, hasTouch: true }],
  ['w1440', { viewport: { width: 1440, height: 900 } }],
];

// The boards answer with refusals on purpose; the browser reports each of them.
const REFUSALS = /status of [45]\d\d|^[45]\d\d |Failed to load resource/;

const answerPost = (route, extra, log) => {
  const body = JSON.parse(route.request().postData() || '{}');
  log.posts.push(body);
  const answer = extra.handle?.(body);
  if (answer) return route.fulfill(answer);
  if (body.action === 'slip') return route.fulfill({ json: { ok: true, navne: [] } });
  if (extra.place === 'fail') return route.fulfill({ status: 400, json: { error: 'input' } });
  return route.fulfill({ json: extra.place || PLACE });
};

const answerGet = (route, extra, log) => {
  log.gets.push(new URL(route.request().url()).searchParams.get('g'));
  const { fixture, data } = extra;
  if (fixture === 'fail') return route.fulfill({ status: 500, body: 'no' });
  if (fixture === 'abort') return route.abort();
  if (fixture === 'empty') return route.fulfill({ json: { day: [], all: [] } });
  const board = fixture === 'custom' ? data : { day: rows(10), all: rows(10, 5) };
  return route.fulfill({ json: board });
};

/**
 * A visitor at the town. With `fixture` the score endpoint is a stand-in: `log` holds what was
 * asked, `handle` and `place` choose the answers. Without it the real server answers.
 */
export const openPlayer = async (browser, base, device, extra = {}) => {
  const visit = await openVisitor(browser, base, {
    device: { serviceWorkers: 'block', ...device },
    dark: extra.dark,
    store: extra.store,
  });
  const log = { gets: [], posts: [] };
  if (extra.fixture)
    await visit.context.route('**/api/score.php**', route =>
      route.request().method() === 'POST'
        ? answerPost(route, extra, log)
        : answerGet(route, extra, log),
    );
  const errors = () => visit.troubles.filter(text => !REFUSALS.test(text));
  const violations = () => visit.violations();
  return { ...visit, log, errors, violations };
};

export const shot = (page, name) => {
  fs.mkdirSync(SHOTS, { recursive: true });
  return page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
};

/** Opens the casino card and the Topliste on it, on `game` when one is named. */
export const openTop = async (page, base, game) => {
  await loadTown(page, base);
  await openMenu(page);
  await page.locator('.topliste').click();
  if (game) await page.locator(`.top-gm[data-top="${game}"]`).click();
  await page.waitForTimeout(1100);
};

export const state = page =>
  page.evaluate(() => {
    const dialog = document.querySelector('#spil');
    const shown = element => Boolean(element?.checkVisibility());
    const active = document.activeElement;
    return {
      open: dialog.open,
      top: dialog.classList.contains('paa-top'),
      sats: dialog.classList.contains('paa-sats'),
      labelled: dialog.getAttribute('aria-labelledby'),
      listShown: shown(dialog.querySelector('.card > ol')),
      headingShown: shown(dialog.querySelector('#spil-h')),
      bankShown: shown(dialog.querySelector('.sats-bank')),
      buttonShown: shown(dialog.querySelector('.btn.topliste')),
      viewShown: shown(dialog.querySelector('.top-view')),
      focusClass: active ? active.className : '',
      focusVisible: active ? active.matches(':focus-visible') : false,
      ringInside: Boolean(dialog.querySelector(':focus-visible')),
    };
  });

export const texts = (page, selector) =>
  page.locator(selector).evaluateAll(list => list.map(element => element.textContent));

export const topOf = (page, selector) =>
  page
    .locator(selector)
    .first()
    .evaluate(element => element.getBoundingClientRect().top);

/** How much of the Topliste sticks out of the card. */
export const overflow = page =>
  page.evaluate(() => {
    const card = document.querySelector('#spil .card');
    const box = card.getBoundingClientRect();
    const bad = [];
    for (const element of card.querySelectorAll('.top-view *')) {
      const r = element.getBoundingClientRect();
      if (r.width && (r.left < box.left - 1 || r.right > box.right + 1))
        bad.push(element.className);
    }
    return { scroll: card.scrollWidth - card.clientWidth, bad: [...new Set(bad)] };
  });

/** The texts among `selector` whose last line holds one word only. */
export const orphans = (page, selector) =>
  page.evaluate(wanted => {
    const wordsOf = element => {
      const words = [];
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        for (const match of node.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const { top, height } = range.getBoundingClientRect();
          words.push({ top, height });
        }
      return words.sort((x, y) => x.top - y.top);
    };
    const linesOf = words => {
      const counts = [];
      words.forEach((word, i) => {
        if (i && word.top - words[i - 1].top <= word.height * 0.6) counts[counts.length - 1]++;
        else counts.push(1);
      });
      return counts;
    };
    return [...document.querySelectorAll(wanted)]
      .filter(element => element.getClientRects().length)
      .filter(element => {
        const lines = linesOf(wordsOf(element));
        return lines.length > 1 && lines.at(-1) === 1;
      })
      .map(element => element.textContent);
  }, selector);

export const namesBox = page =>
  page.evaluate(() => {
    const card = document.querySelector('#spil .card');
    const box = card.getBoundingClientRect();
    const high = selector =>
      [...document.querySelectorAll(selector)].map(el =>
        Math.round(el.getBoundingClientRect().height),
      );
    return {
      cardBottom: Math.round(box.bottom),
      inner: innerHeight,
      docWide: document.documentElement.scrollWidth - innerWidth,
      slips: high('.top-mine .nm-slip'),
      summary: high('.top-har summary'),
      hent: high('.top-hent'),
      field: high('.top-felt'),
    };
  });

export const toBottom = page =>
  page.evaluate(() => {
    const card = document.querySelector('#spil .card');
    card.scrollTo(0, card.scrollHeight);
    return card.scrollLeft;
  });

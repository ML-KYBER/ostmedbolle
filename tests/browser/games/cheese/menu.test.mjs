import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  DESK,
  NARROW,
  bank,
  events,
  loadTown,
  openMenu,
  openSaver,
  read,
  shot,
} from '../../../support/games/cheese-page.mjs';

const BASE = await siteAddress();
const violations = page => page.evaluate(() => window.__violations);
const { check, begin, finish } = createSuite();

const HISTORY = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

const scores = (id, list) => ({ [`bmo-${id}-seneste`]: JSON.stringify(list) });

const emptyMenu = async (browser, label, options) => {
  const empty = await openSaver(browser, BASE, options, { store: bank(0) });
  await loadTown(empty.page, BASE);
  await openMenu(empty.page);
  const text = await empty.page.locator('#spil .sats-bank').textContent();
  check(
    `${label}: empty-bank line`,
    text.includes(
      'Ingen ost endnu. Den hænger over gaden, og der er mere i Afgrunden bag Skyggeborgen.',
    ) && text.includes('Vis vej'),
    text,
  );
  const link = empty.page.locator('#spil .sats-vej');
  check(
    `${label}: Vis vej points to #bolleflugten`,
    (await link.getAttribute('href')) === '#bolleflugten',
  );
  check(
    `${label}: no Sats buttons without cheese`,
    (await empty.page.locator('#spil .sats:visible').count()) === 0,
  );
  const box = await link.boundingBox();
  check(`${label}: Vis vej is at least 2.75rem high`, box.height >= 43.9, box.height);
  await shot(empty.page, `menu-${label}-tom-day`);
  await link.click();
  await empty.page.waitForTimeout(900);
  check(
    `${label}: Vis vej closes the menu`,
    !(await empty.page.evaluate(() => document.querySelector('#spil').open)),
  );
  check(
    `${label}: Vis vej leaves the address at #bolleflugten`,
    (await empty.page.evaluate(() => location.hash)) === '#bolleflugten',
  );
  check(`${label}: empty menu no violations`, (await violations(empty.page)).length === 0);
  check(
    `${label}: empty menu no page errors`,
    empty.troubles.length === 0,
    empty.troubles.join('\n'),
  );
  await empty.context.close();

  const night = await openSaver(browser, BASE, options, { dark: true, store: bank(0) });
  await loadTown(night.page, BASE);
  await openMenu(night.page);
  await shot(night.page, `menu-${label}-tom-night`);
  await night.context.close();
};

const phoneRows = async (full, label) => {
  const size = full.page.viewportSize();
  if (size.width < 768) {
    for (const width of size.width === 320 ? [320, 340, 360, 375, 389] : [size.width]) {
      await full.page.setViewportSize({ width, height: size.height });
      await full.page.waitForTimeout(350);
      const rows = await full.page.evaluate(() =>
        [...document.querySelectorAll('#spil ol > li')].map(li => {
          const game = li.querySelector('.gm');
          const row = game.getBoundingClientRect();
          const sats = li.querySelector('.sats').getBoundingClientRect();
          const tops = [];
          const counts = [];
          let right = 0;
          const walker = document.createTreeWalker(
            game.querySelector('small'),
            NodeFilter.SHOW_TEXT,
          );
          for (let node = walker.nextNode(); node; node = walker.nextNode())
            for (const match of node.data.matchAll(/\S+/g)) {
              const range = document.createRange();
              range.setStart(node, match.index);
              range.setEnd(node, match.index + match[0].length);
              const word = range.getBoundingClientRect();
              right = Math.max(right, word.right);
              const at = tops.findIndex(top => Math.abs(top - word.top) < 5);
              if (at < 0) {
                tops.push(word.top);
                counts.push(1);
              } else counts[at] += 1;
            }
          return {
            off: Math.round(Math.abs(sats.top + sats.height / 2 - row.top - row.height / 2)),
            gap: Math.round(sats.left - right),
            words: counts,
          };
        }),
      );
      check(
        `${label} ${width}: Sats stands on the same line as its game`,
        rows.every(row => row.off < 5 && row.gap > 3),
        JSON.stringify(rows),
      );
      check(
        `${label} ${width}: at most two lines of text, no word alone`,
        rows.every(row => row.words.length < 3 && row.words.every(count => count > 1)),
        JSON.stringify(rows),
      );
    }
    await full.page.setViewportSize(size);
    await full.page.waitForTimeout(350);
  }
};

const freeGame = async (full, label) => {
  await shot(full.page, `menu-${label}-ost-day`);
  await full.page.evaluate(() => document.querySelector('#spil .gm[data-spil="slange"]').click());
  await full.page.waitForFunction(() => window.__events.some(e => e.name === 'game:start'), null, {
    timeout: 8000,
  });
  await full.page.waitForTimeout(500);
  check(
    `${label}: a row press starts a free game`,
    (await events(full.page, 'game:start'))[0].detail.id === 'slange',
  );
  check(`${label}: a free game costs nothing`, (await read(full.page, 'bmo-ostebank')) === '12');
  check(
    `${label}: no bet line on a free game`,
    await full.page.locator('.pause .sats-pause').isHidden(),
  );
  check(`${label}: full menu no violations`, (await violations(full.page)).length === 0);
  check(`${label}: full menu no page errors`, full.troubles.length === 0, full.troubles.join('\n'));
};

const nightMenu = async (browser, label, options) => {
  const dark = await openSaver(browser, BASE, options, {
    dark: true,
    store: { ...bank(12), ...scores('fang', HISTORY) },
  });
  await loadTown(dark.page, BASE);
  await openMenu(dark.page);
  await shot(dark.page, `menu-${label}-ost-night`);
  await dark.context.close();
};

const menuChecks = async (browser, label, options) => {
  begin(`menu ${label}`);
  await emptyMenu(browser, label, options);

  const full = await openSaver(browser, BASE, options, {
    store: { ...bank(12), ...scores('fang', HISTORY) },
  });
  await loadTown(full.page, BASE);
  await openMenu(full.page);
  const bankText = await full.page.locator('#spil .sats-bank').textContent();
  check(`${label}: bank line`, bankText.trim() === 'Din ost: 12', bankText);
  check(
    `${label}: bank line has the cheese symbol`,
    (await full.page.locator('#spil .sats-bank svg use').getAttribute('href')).endsWith(
      '#ostskive',
    ),
  );
  const buttons = full.page.locator('#spil .sats');
  check(
    `${label}: five Sats buttons`,
    (await buttons.count()) === 5 && (await full.page.locator('#spil .sats:visible').count()) === 5,
  );
  const names = await buttons.evaluateAll(list => list.map(b => b.getAttribute('aria-label')));
  check(
    `${label}: Sats label for screen readers`,
    names[0] === 'Sats ost på Fang bollen' && names[1] === 'Sats ost på Bolleslangen',
    names.join('|'),
  );
  const heights = await buttons.evaluateAll(list =>
    list.map(b => b.getBoundingClientRect().height),
  );
  check(
    `${label}: every Sats button is at least 2.75rem high`,
    heights.every(h => h >= 43.9),
    heights.join(),
  );
  const geometry = await full.page.evaluate(() => {
    const card = document.querySelector('#spil .card').getBoundingClientRect();
    return [...document.querySelectorAll('#spil li')].map(li => {
      const gm = li.querySelector('.gm');
      const sats = li.querySelector('.sats').getBoundingClientRect();
      const text = [...gm.querySelectorAll('b, small')].map(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect();
      });
      const overlap = text.some(
        r =>
          r.right > sats.left + 1 &&
          r.left < sats.right &&
          r.bottom > sats.top + 1 &&
          r.top < sats.bottom,
      );
      return { overlap, inside: sats.right <= card.right && sats.left >= card.left };
    });
  });
  check(
    `${label}: no text under a Sats button`,
    geometry.every(g => !g.overlap),
    JSON.stringify(geometry),
  );
  check(
    `${label}: every Sats button inside the card`,
    geometry.every(g => g.inside),
  );
  const lines = await full.page.evaluate(() =>
    [...document.querySelectorAll('#spil .gm small')].map(small => {
      const tops = [];
      const walker = document.createTreeWalker(small, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        for (const match of node.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          tops.push(Math.round(range.getBoundingClientRect().top));
        }
      const last = Math.max(...tops);
      return [tops.length, tops.filter(top => Math.abs(top - last) < 9).length];
    }),
  );
  check(
    `${label}: no word alone on the last line of a row`,
    lines.every(([all, onLast]) => all < 3 || onLast > 1),
    JSON.stringify(lines),
  );
  await phoneRows(full, label);
  await freeGame(full, label);
  await full.context.close();

  await nightMenu(browser, label, options);
};

const focusChecks = async (browser, label, options) => {
  begin(`focus ${label}`);
  const {
    context,
    page,
    troubles: errors,
  } = await openSaver(browser, BASE, options, { store: bank(12) });
  await loadTown(page, BASE);
  await openMenu(page);
  await page.keyboard.press('Tab');
  for (let i = 0; i < 6; i++) {
    if (await page.evaluate(() => document.activeElement?.classList.contains('sats'))) break;
    await page.keyboard.press('Tab');
  }
  const ring = await page.evaluate(() => {
    const el = document.activeElement;
    return {
      sats: el.classList.contains('sats'),
      visible: el.matches(':focus-visible'),
      outline: getComputedStyle(el).outlineStyle,
    };
  });
  check(
    `${label}: ring on Sats after Tab`,
    ring.sats && ring.visible && ring.outline !== 'none',
    JSON.stringify(ring),
  );
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  const inside = await page.evaluate(() => {
    const el = document.activeElement.closest('.sats-mulighed');
    return el ? getComputedStyle(el).outlineStyle : null;
  });
  check(
    `${label}: ring on the first choice after keyboard opening`,
    inside && inside !== 'none',
    inside,
  );
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  check(
    `${label}: arrow keys move the choice`,
    await page.evaluate(() => document.querySelectorAll('.sats-mulighed input')[1].checked),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  const back = await page.evaluate(() => ({
    open: document.querySelector('#spil').open,
    bet: document.querySelector('#spil').classList.contains('paa-sats'),
    list: getComputedStyle(document.querySelector('#spil ol')).display,
    onSats: document.activeElement?.classList.contains('sats'),
    ring: document.activeElement?.matches(':focus-visible'),
  }));
  check(
    `${label}: Esc closes the bet view back to the list`,
    back.open && !back.bet && back.list !== 'none',
    JSON.stringify(back),
  );
  check(
    `${label}: focus is back on Sats with a ring after keyboard use`,
    back.onSats && back.ring,
    JSON.stringify(back),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1200);
  check(
    `${label}: a second Esc closes the menu`,
    !(await page.evaluate(() => document.querySelector('#spil').open)),
  );
  await backByClick(page, label);
  check(`${label}: focus run has no violations`, (await violations(page)).length === 0);
  check(`${label}: focus run has no page errors`, errors.length === 0, errors.join('\n'));
  await context.close();
};

const backByClick = async (page, label) => {
  await openMenu(page);
  await page.locator('#spil .sats').nth(3).click();
  await page.waitForTimeout(900);
  await page.locator('.sats-tilbage').click();
  await page.waitForTimeout(900);
  check(
    `${label}: no ring after Tilbage by click`,
    await page.evaluate(() => !document.querySelector('#spil :focus-visible')),
  );
  check(
    `${label}: Tilbage leaves the bet view`,
    await page.evaluate(() => !document.querySelector('#spil').classList.contains('paa-sats')),
  );
};

const desktop = await chromium.launch();
await menuChecks(desktop, 'desk', DESK);
await menuChecks(desktop, 'w320', NARROW);
await focusChecks(desktop, 'desk', DESK);
await desktop.close();
const safari = await webkit.launch();
await menuChecks(safari, 'iphone', devices['iPhone 14']);
await safari.close();
finish();

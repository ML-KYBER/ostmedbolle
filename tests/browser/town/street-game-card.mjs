import {
  wait,
  reload,
  json,
  stop,
  sampleJump,
  swipe,
  rects,
  clearOf,
  PROTECT,
  singleLine,
  oneRow,
  snap,
  OBSTACLES,
  read,
  check,
} from './street-game-lib.mjs';

export const jumpHint = async ({ label, phone }, page) => {
  await wait(page, 1800);
  const hopHint = await page.evaluate(() => {
    const bubble = document.querySelector('.by-vink');
    return bubble && bubble.classList.contains('vist') ? bubble.textContent : null;
  });
  check(
    `${label}: jump hint shows first`,
    phone ? hopHint === '↑Swipe op' : hopHint === 'mellemrum',
    hopHint,
  );
  const bubbleBox = await rects(page, ['.by-vink', ...PROTECT, '.by-chip']);
  const bubble = bubbleBox['.by-vink'];
  delete bubbleBox['.by-vink'];
  const bubbleClear = bubble
    ? clearOf(bubble, bubbleBox, 'hint')
    : { pass: false, info: 'no hint' };
  check(
    `${label}: hint clear of crest, chip, arrows and capsule`,
    bubbleClear.pass,
    bubbleClear.info,
  );
  check(
    `${label}: hint inside the screen`,
    bubble && bubble.left >= 0 && bubble.right <= (await page.evaluate(() => innerWidth)),
    JSON.stringify(bubble),
  );
  check(`${label}: hint is one row`, await oneRow(page, '.by-vink'));
  const onPlates = await page.evaluate(selector => {
    const tag = document.querySelector('.by-vink').getBoundingClientRect();
    return [...document.querySelectorAll(selector)]
      .filter(el => {
        const b = el.getBoundingClientRect();
        return (
          b.width > 1 &&
          tag.left < b.right &&
          tag.right > b.left &&
          tag.top < b.bottom &&
          tag.bottom > b.top
        );
      })
      .map(el => el.className.baseVal ?? el.className);
  }, OBSTACLES);
  check(
    `${label}: hint covers no plate, door, banner or figure`,
    onPlates.length === 0,
    onPlates.join(),
  );
  const besideSlice = await page.evaluate(() => {
    const tag = document.querySelector('.by-vink').getBoundingClientRect();
    const slice = document.querySelector('.skive[data-ost="gate"]').getBoundingClientRect();
    return Math.hypot(
      tag.left + tag.width / 2 - slice.left - slice.width / 2,
      tag.top + tag.height / 2 - slice.top - slice.height / 2,
    );
  });
  check(`${label}: jump hint sits beside the first slice`, besideSlice < 150, besideSlice);
};

export const hintFades = async ({ label, suffix }, page) => {
  await wait(page, 8600);
  const faded = await page.evaluate(
    () => document.querySelector('.by-vink.vist')?.dataset.vink || null,
  );
  check(
    `${label}: a hint fades after 8 seconds unused and is not stored as used`,
    faded !== 'hop' && !(await json(page, 'bmo-by-vink'))?.hop,
    `${faded} ${await read(page, 'bmo-by-vink')}`,
  );
  await reload(page);
  await wait(page, 2200);
  check(
    `${label}: the unused hint comes back on the next visit`,
    (await page.locator('.by-vink.vist').count()) === 1 &&
      (await page.evaluate(() => document.querySelector('.by-vink').dataset.vink)) === 'hop',
  );
  await snap(page, `spil-vink-hop-${suffix}.png`);
};

export const walkHint = async ({ label, phone, suffix }, page) => {
  if (phone) await swipe(page, 0, -120);
  else
    await page.evaluate(() =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })),
    );
  await wait(page, 300);
  await page.evaluate(() =>
    window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true })),
  );
  await wait(page, 700);
  check(
    `${label}: jump hint gone after the first jump`,
    !(await page.evaluate(() => {
      const tag = document.querySelector('.by-vink.vist');
      return tag?.dataset.vink === 'hop';
    })),
  );
  const afterHop = await page
    .waitForFunction(() => document.querySelector('.by-vink.vist')?.textContent, null, {
      timeout: 6000,
    })
    .then(h => h.jsonValue())
    .catch(() => null);
  check(`${label}: walk hint follows`, phone ? afterHop === '↔Swipe' : afterHop === '←→', afterHop);
  const nearArrow = await page.evaluate(() => {
    const tag = document.querySelector('.by-vink.vist')?.getBoundingClientRect();
    const arrow = document.querySelector('.gade-pil.hoejre').getBoundingClientRect();
    if (!tag) return 999;
    return Math.hypot(
      tag.left + tag.width / 2 - arrow.left - arrow.width / 2,
      tag.top + tag.height / 2 - arrow.top - arrow.height / 2,
    );
  });
  if (phone) {
    const walkBoxes = await rects(page, ['.by-vink.vist', ...PROTECT, '.by-chip']);
    const walkTag = walkBoxes['.by-vink.vist'];
    delete walkBoxes['.by-vink.vist'];
    const walkClear = walkTag
      ? clearOf(walkTag, walkBoxes, 'walk hint')
      : { pass: false, info: 'no walk hint' };
    check(
      `${label}: walk hint clear of crest, chip, arrows and capsule`,
      walkClear.pass,
      walkClear.info,
    );
  } else check(`${label}: walk hint sits beside the right arrow`, nearArrow < 160, nearArrow);
  await snap(page, `spil-vink-gaa-${suffix}.png`);
  await page.evaluate(() => document.querySelector('.gade-pil.hoejre').click());
  await wait(page, 1800);
  check(
    `${label}: walk hint gone after walking`,
    !(await page.evaluate(() => document.querySelector('.by-vink.vist')?.dataset.vink === 'gaa')),
  );
  if (!phone) {
    const enter = await page
      .waitForFunction(() => document.querySelector('.by-vink.vist')?.textContent, null, {
        timeout: 6000,
      })
      .then(h => h.jsonValue())
      .catch(() => null);
    check(`${label}: Enter hint by the lit door`, enter === 'Enter', enter);
    await snap(page, `spil-vink-enter-${suffix}.png`);
  } else {
    await wait(page, 3000);
    check(
      `${label}: no Enter hint on a phone`,
      (await page.locator('.by-vink.vist').count()) === 0,
    );
  }
  const keep = await json(page, 'bmo-by-vink');
  check(
    `${label}: hints remembered`,
    keep && keep.hop === 1 && keep.gaa === 1,
    JSON.stringify(keep),
  );
};

export const hintsStayGone = async ({ label, phone }, page) => {
  if (!phone) {
    await page.keyboard.press('Enter').catch(() => {});
  }

  await page.goto(new URL('/', page.url()).href);
  await page.waitForSelector('.gade.spil .by-chip');
  await wait(page, 3500);
  const again = await page.evaluate(
    () => document.querySelector('.by-vink.vist')?.textContent || null,
  );
  check(
    `${label}: no hint comes back after a reload`,
    phone ? again === null : again === null || again === 'Enter',
    again,
  );
};

export const cardLayout = async ({ label, phone, suffix }, page, start, tap) => {
  await page.evaluate(() => {
    document.querySelector('.univers-kort .uk.port').classList.add('besoegt');
    document.querySelector('.univers-kort > li:nth-child(2)').classList.add('besoegt');
    document.querySelector('.univers-kort > li:nth-child(4)').classList.add('besoegt');
  });
  await tap('.by-chip');
  await wait(page, 300);
  const card = await page.evaluate(() => {
    const names = [...document.querySelectorAll('.by-sted .by-navn')].map(n => n.textContent);
    const stops = [...document.querySelectorAll('.univers-kort .uk:not(.park-ven)')].map(s =>
      s.querySelector('b')?.textContent.trim(),
    );
    const box = document.querySelector('.by-kort').getBoundingClientRect();
    return {
      names,
      stops,
      open: !document.querySelector('.by-kort').hidden,
      expanded: document.querySelector('.by-chip').getAttribute('aria-expanded'),
      inside: box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
      rows: [...document.querySelectorAll('.by-sted')].map(b => b.getBoundingClientRect().height),
      chipBottom: document.querySelector('.by-chip').getBoundingClientRect().bottom,
      cardTop: box.top,
      cardBottom: box.bottom,
      pavement: document.querySelector('.gade-jord').getBoundingClientRect().top,
      done: getComputedStyle(document.querySelector('.by-liste .besoegt .by-stempel'))
        .backgroundColor,
      empty: getComputedStyle(document.querySelector('.by-liste li:not(.besoegt) .by-stempel'))
        .backgroundColor,
    };
  });
  check(
    `${label}: card lists every stop in order`,
    JSON.stringify(card.names) === JSON.stringify([...card.stops, 'Bollehavet']) &&
      card.stops.length === start.places,
    card.names.join(),
  );
  check(
    `${label}: card open and inside the screen`,
    card.open && card.expanded === 'true' && card.inside,
    JSON.stringify(card),
  );
  check(
    `${label}: card sits between the chip and the pavement`,
    card.cardTop >= card.chipBottom && card.cardBottom <= card.pavement + 1,
    JSON.stringify(card),
  );
  check(
    `${label}: a visited stamp is filled, an unvisited one is not`,
    card.done !== card.empty && card.empty === 'rgba(0, 0, 0, 0)',
    `${card.done} ${card.empty}`,
  );
  if (phone)
    check(
      `${label}: phone card rows about 44 px`,
      Math.max(...card.rows) <= 46 && Math.min(...card.rows) >= 43.5,
      card.rows.join(),
    );
  check(
    `${label}: rows are tap sized`,
    Math.min(...card.rows) >= (phone ? 43.5 : 36),
    Math.min(...card.rows),
  );
  check(
    `${label}: no word alone on a line in the card and chip`,
    (await singleLine(page, '.by-navn, .by-steder, .by-kort-h, .by-ialt')).length === 0,
    (await singleLine(page, '.by-navn, .by-steder, .by-kort-h, .by-ialt')).join(),
  );
  await snap(page, `spil-kort-${suffix}.png`);
};

export const cardOpensAndCloses = async (label, page, tap) => {
  await tap('.by-sted[data-stop="4"]');
  await wait(page, 2200);
  check(`${label}: a tap on a stop walks there`, (await stop(page)) === 4, await stop(page));
  check(`${label}: the card closes after a tap`, await page.locator('.by-kort').isHidden());
  await tap('.by-chip');
  await wait(page, 200);
  await page.keyboard.press('Escape');
  await wait(page, 150);
  check(`${label}: Escape closes the card`, await page.locator('.by-kort').isHidden());
  check(
    `${label}: focus returns to the chip`,
    await page.evaluate(() => document.activeElement?.classList.contains('by-chip')),
  );
  await tap('.by-chip');
  await wait(page, 200);
  await page.evaluate(() =>
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })),
  );
  await wait(page, 150);
  check(`${label}: a tap outside closes the card`, await page.locator('.by-kort').isHidden());
};

export const cardByKeyboard = async (label, page) => {
  await page.focus('.by-chip');
  await page.keyboard.press('Enter');
  await wait(page, 200);
  check(
    `${label}: keyboard opens the card and focus moves into it`,
    (await page.locator('.by-kort').isVisible()) &&
      (await page.evaluate(() => document.activeElement?.classList.contains('by-sted'))),
  );
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await wait(page, 1800);
  check(
    `${label}: keyboard picks a stop`,
    (await page.locator('.by-kort').isHidden()) && (await stop(page)) >= 0,
  );
};

export const jumpWaitsForDialogue = async (label, page) => {
  await page.evaluate(async () => {
    const dialogue = await import('./assets/js/town/dialogue.js');
    window.__box = dialogue.openDialogue({
      speaker: 'Test',
      text: 'Hej',
      choices: [{ id: 'a', label: 'Ja' }],
      portrait: 'taeller',
    });
  });
  await wait(page, 500);
  const blocked = await sampleJump(page, 'space', true);
  check(`${label}: no jump while a dialogue is open`, blocked.peak < 1, JSON.stringify(blocked));
  const hintNow = await page.locator('.by-vink.vist').count();
  check(`${label}: no hint over a dialogue`, hintNow === 0);
  await page.keyboard.press('Escape');
  await wait(page, 700);
};

export const spaceOnButton = async (label, page) => {
  await page.focus('.gade-pil.hoejre');
  const before = await stop(page);
  const pressed = await sampleJump(page, 'space', true);
  await wait(page, 1200);
  const after = await stop(page);
  check(
    `${label}: Space on a focused button does not jump`,
    pressed.peak < 1,
    JSON.stringify(pressed),
  );
  check(`${label}: Space on a focused button presses it`, after !== before, `${before} ${after}`);
  await page.evaluate(() => document.activeElement.blur());
};

export const jumpWaitsForMap = async (label, page) => {
  await page.evaluate(() => document.documentElement.classList.add('kort'));
  const dive = await sampleJump(page, 'space');
  await page.evaluate(() => document.documentElement.classList.remove('kort'));
  check(`${label}: no jump during the map dive`, dive.peak < 1, JSON.stringify(dive));
};

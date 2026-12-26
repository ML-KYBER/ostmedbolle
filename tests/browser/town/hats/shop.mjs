import { setTimeout as sleep } from 'node:timers/promises';
import { filmOver } from '../../../support/town/house-film.mjs';
import {
  check,
  begin,
  IDS,
  fresh,
  stand,
  spotless,
  resetBank,
  openCard,
  ui,
  pick,
} from './common.mjs';

const BANKS = [
  [0, 'fest', 'Du mangler 10 oste', true, 'Næste hat: Festhat. Du mangler 10 oste.', true],
  [9, 'fest', 'Du mangler 1 ost', true, 'Næste hat: Festhat. Du mangler 1 ost.', true],
  [10, 'fest', 'Køb for 10 oste', false, 'Næste hat: Festhat. Du har ost nok.', false],
  [39, 'bager', 'Du mangler 1 ost', true, 'Næste hat: Festhat. Du har ost nok.', false],
  [40, 'bager', 'Køb for 40 oste', false, 'Næste hat: Festhat. Du har ost nok.', false],
  [2000, 'krone', 'Køb for 500 oste', false, 'Næste hat: Festhat. Du har ost nok.', false],
];
const WARDROBES = [
  [
    { 'bmo-ostebank': '12', 'bmo-hatte': '["fest"]', 'bmo-hat': 'fest' },
    'Næste hat: Bagerhue. Du mangler 28 oste.',
    'fest',
  ],
  [
    { 'bmo-ostebank': '3', 'bmo-hatte': JSON.stringify(IDS), 'bmo-hat': 'ost' },
    'Du har alle seks hatte. Nede i havnen er der mere at bruge ost på.',
    'ost',
  ],
];

const shelfByCheese = async (browser, options, tag) => {
  for (const [bank, hat, knap, off, vej, quiet] of BANKS) {
    const { context, page } = await fresh(browser, options, {
      seed: { 'bmo-ostebank': String(bank) },
    });
    await stand(page);
    await sleep(2200);
    await openCard(page);
    let s = await ui(page);
    check(`${tag} ${bank}: heading line`, s.bank === `Din ost: ${bank}`, s.bank);
    check(`${tag} ${bank}: opens with the cheapest unowned picked`, s.hats.fest.picked === 'true');
    if (hat !== 'fest') {
      await pick(page, hat);
      s = await ui(page);
    }
    check(`${tag} ${bank}: button ${knap}`, s.knap === knap && s.off === off, `${s.knap} ${s.off}`);
    check(`${tag} ${bank}: line`, s.vej[0] === vej, s.vej.join('|'));
    check(
      `${tag} ${bank}: quiet second line`,
      quiet ? s.vej[1] === 'Ost finder du på gaden og i Bolleflugten.' : s.vej.length === 1,
      s.vej.join('|'),
    );
    check(
      `${tag} ${bank}: fest label`,
      s.hats.fest.label === 'Festhat, 10 oste',
      s.hats.fest.label,
    );
    check(`${tag} ${bank}: nothing stored by looking`, s.owned === null && s.worn === null);
    await spotless(`${tag} ${bank}: no errors or csp`, page);
    await context.close();
  }
};

const shelfByWardrobe = async (browser, options, tag) => {
  for (const [seed, vej, pickedId] of WARDROBES) {
    const { context, page } = await fresh(browser, options, { seed });
    await stand(page);
    await sleep(2200);
    await openCard(page);
    const s = await ui(page);
    check(
      `${tag}: ${vej}`,
      s.vej[0] === vej && (s.vej.length === 1) === vej.startsWith('Du har'),
      s.vej.join('|'),
    );
    check(
      `${tag}: worn is picked on open`,
      s.hats[pickedId].picked === 'true' && s.knap === 'Tag af',
      s.knap,
    );
    check(
      `${tag}: worn label and owned label`,
      s.hats[pickedId].label.endsWith(', på') && s.hats[pickedId].stand === 'På',
    );
    if (vej.startsWith('Du har')) {
      check(
        `${tag}: all owned say Din`,
        s.hats.fest.stand === 'Din' && s.hats.fest.label === 'Festhat, din',
      );
      await pick(page, 'krone');
      check(`${tag}: owned unworn says Tag på`, (await ui(page)).knap === 'Tag på');
    }
    await context.close();
  }
};

export const states = async (browser, options, tag) => {
  begin(`states ${tag}`);
  await shelfByCheese(browser, options, tag);
  await shelfByWardrobe(browser, options, tag);
};

const buyTheFirst = async (page, tag, phone) => {
  await stand(page);
  await sleep(2200);
  await resetBank(page);
  const before = page.requests.length;
  await page.locator('.h-kiosk')[phone ? 'tap' : 'click']();
  await page.waitForSelector('#kiosk:not([hidden])');
  await filmOver(page);
  await sleep(900);
  const fetched = page.requests.slice(before);
  check(
    `${tag} no new file on open (gade.svg from cache only)`,
    fetched.every(u => /\/assets\/gade\.svg\?v=\d+$/.test(u)),
    fetched.join(','),
  );
  check(
    `${tag} opened by pointer: no ring`,
    (await page.evaluate(() => document.querySelector(':focus-visible'))) === null,
  );
  await page.locator('.kiosk-knap')[phone ? 'tap' : 'click']();
  await sleep(900);
  const s = await ui(page);
  check(
    `${tag} bought fest`,
    s.owned === '["fest"]' && s.worn === 'fest' && s.cheese === '90',
    `${s.owned} ${s.worn} ${s.cheese}`,
  );
  check(`${tag} count shown`, s.bank === 'Din ost: 90', s.bank);
  check(`${tag} shelf On and button Tag af`, s.hats.fest.stand === 'På' && s.knap === 'Tag af');
  check(`${tag} live region`, s.sagt === 'Festhat er din.', s.sagt);
  if (!/webkit/.test(tag))
    check(`${tag} focus stays on the button`, s.focus.includes('kiosk-knap'), s.focus);
  check(
    `${tag} the walker wears it`,
    s.streetHat !== null && s.streetHat.endsWith('#hat-fest'),
    s.streetHat,
  );
  const chip = await page.evaluate(() => document.querySelector('.by-tal')?.textContent);
  check(`${tag} chip follows`, chip === '90', chip);
};

const changeHats = async (page, tag) => {
  await pick(page, 'bager');
  await page.click('.kiosk-knap');
  await sleep(900);
  let s = await ui(page);
  check(
    `${tag} bought bager, worn`,
    s.owned === '["fest","bager"]' &&
      s.worn === 'bager' &&
      s.cheese === '50' &&
      s.hats.fest.stand === 'Din',
    `${s.owned} ${s.worn} ${s.cheese}`,
  );
  await pick(page, 'fest');
  check(`${tag} owned unworn: Tag på`, (await ui(page)).knap === 'Tag på');
  await page.click('.kiosk-knap');
  s = await ui(page);
  check(
    `${tag} wear another`,
    s.worn === 'fest' && s.streetHat.endsWith('#hat-fest') && s.cheese === '50',
  );
  await page.click('.kiosk-knap');
  s = await ui(page);
  check(
    `${tag} take off`,
    s.worn === null && s.streetHat === null && s.cheese === '50',
    `${s.worn} ${s.streetHat}`,
  );
};

const keptAfterReload = async (page, tag) => {
  await pick(page, 'viking');
  let s = await ui(page);
  check(`${tag} cannot afford viking`, s.off && s.knap === 'Du mangler 100 oste', s.knap);
  await pick(page, 'bager');
  await page.click('.kiosk-knap');
  await page.evaluate(() => document.querySelector('#kiosk .shut').click());
  await sleep(600);
  await page.reload();
  await page.waitForSelector('.gade .uk');
  await sleep(1500);
  check(
    `${tag} reload keeps the hat on the walker`,
    (await ui(page)).streetHat?.endsWith('#hat-bager'),
  );
  await stand(page);
  await sleep(2000);
  await openCard(page);
  s = await ui(page);
  check(
    `${tag} reload keeps owned and picks the worn`,
    s.hats.bager.picked === 'true' && s.hats.bager.stand === 'På' && s.hats.fest.stand === 'Din',
  );
  await spotless(`${tag} no errors or csp`, page);
};

export const buying = async (browser, options, tag, phone) => {
  begin(`buying ${tag}`);
  const { context, page } = await fresh(browser, options, { seed: { 'bmo-ostebank': '100' } });
  await buyTheFirst(page, tag, phone);
  await changeHats(page, tag);
  await keptAfterReload(page, tag);
  await context.close();
};

const rects = page =>
  page.evaluate(() => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = 0;
    }
    const out = [];
    for (const el of document.querySelectorAll(
      '.gade .uk, .gade .lag, .bollenaut, .bollenaut .ben, .by-chip, .gade-pynt > *, .gade-forgrund > *, .gade-skyline > *',
    )) {
      const r = el.getBoundingClientRect();
      out.push(
        [
          el.className.baseVal ?? el.className,
          Math.round(r.x * 10),
          Math.round(r.y * 10),
          Math.round(r.width * 10),
          Math.round(r.height * 10),
        ].join(','),
      );
    }
    const krop = document.querySelector('.bollenaut .krop').getBoundingClientRect();
    out.push(['krop', krop.x, krop.y, krop.width, krop.height].join(','));
    out.push(`sw ${document.documentElement.scrollWidth} ${document.documentElement.scrollHeight}`);
    return out;
  });

export const walkerMoves = async (browser, options, tag) => {
  begin(`walker ${tag}`);
  const { context, page } = await fresh(browser, options, { seed: { 'bmo-ostebank': '0' } });
  await stand(page);
  await sleep(2600);
  const plain = await rects(page);
  for (const id of IDS) {
    await page.evaluate(id => {
      localStorage.setItem(
        'bmo-hatte',
        JSON.stringify(['fest', 'bager', 'nisse', 'viking', 'ost', 'krone']),
      );
      localStorage.setItem('bmo-hat', id);
      window.dispatchEvent(new StorageEvent('storage', { key: 'bmo-hat' }));
    }, id);
    await sleep(250);
    const worn = await rects(page);
    const href = await page.evaluate(() =>
      document.querySelector('.bollenaut .krop .hat')?.getAttribute('href'),
    );
    check(`${tag} ${id}: hat on the walker`, href?.endsWith(`#hat-${id}`), href);
    check(
      `${tag} ${id}: nothing else moves`,
      JSON.stringify(plain) === JSON.stringify(worn),
      plain
        .filter((r, i) => r !== worn[i])
        .slice(0, 3)
        .join(' / '),
    );
  }
  await page.evaluate(() => {
    localStorage.removeItem('bmo-hat');
    window.dispatchEvent(new StorageEvent('storage', { key: 'bmo-hat' }));
  });
  await sleep(250);
  const gone = await rects(page);
  check(`${tag} hat gone: street as before`, JSON.stringify(plain) === JSON.stringify(gone));
  check(
    `${tag} hat element gone`,
    (await page.evaluate(() => document.querySelectorAll('.bollenaut .hat').length)) === 0,
  );
  const clip = await page.evaluate(
    () => getComputedStyle(document.querySelector('.bollenaut .krop')).overflow,
  );
  check(`${tag} krop overflow visible`, clip === 'visible', clip);
  await context.close();
};

export const steady = async (browser, options, tag) => {
  begin(`steady ${tag}`);
  const { context, page } = await fresh(browser, options, {
    seed: { 'bmo-ostebank': '33', 'bmo-hatte': '["fest"]', 'bmo-hat': 'fest' },
  });
  await stand(page);
  await openCard(page);
  await page.evaluate(() => {
    window.__icons = [...document.querySelectorAll('#kiosk svg')];
  });
  const before = page.requests.length;
  for (const id of ['krone', 'nisse', 'fest', 'viking']) await pick(page, id);
  await page.evaluate(() => {
    localStorage.setItem('bmo-ostebank', '34');
    document.dispatchEvent(new CustomEvent('cheese:change', { detail: { antal: 34 } }));
  });
  await page
    .waitForFunction(
      () => document.querySelector('.kiosk-ost').textContent.trim() === 'Din ost: 34',
      null,
      { timeout: 3000 },
    )
    .catch(() => {});
  const after = await page.evaluate(() => {
    const now = [...document.querySelectorAll('#kiosk svg')];
    return {
      count: document.querySelector('.kiosk-ost').textContent.trim(),
      same: now.length === window.__icons.length && now.every((el, n) => el === window.__icons[n]),
      shown: [...document.querySelectorAll('.kiosk-bolle .hat')]
        .filter(el => getComputedStyle(el).visibility === 'visible')
        .map(el => el.getAttribute('href').split('#')[1])
        .join(),
    };
  });
  const asked = page.requests.slice(before).filter(url => /\.svg/.test(url)).length;
  check(`${tag} the count follows`, after.count === 'Din ost: 34', after.count);
  check(
    `${tag} picking hats and a new count redraw no icon`,
    after.same && !asked,
    `same ${after.same}, asked ${asked}`,
  );
  check(
    `${tag} the Bollenaut tries on the picked hat alone`,
    after.shown === 'hat-viking',
    after.shown,
  );
  check(`${tag} no errors`, !page.errors.length, page.errors.join(' | '));
  await context.close();
};

import { CARDS, PROFILES, check, clean, doorOf, open, run, toHouse } from './common.mjs';

const GAP = 100;
const WINDOW = 380;
const CONTROLS = {
  tek: '#sange li:nth-child(2) .track',
  kasino: '#spil li:nth-child(1) .gm',
  kiosk: '#kiosk .kiosk-hylde li:nth-child(2) .kiosk-hat',
};
const SIZES = {
  ...Object.fromEntries(Object.keys(PROFILES).map(name => [name, [name, {}]])),
  'small webkit phone': ['webkit phone', { viewport: { width: 320, height: 568 } }],
};

const noteTimes = () => {
  window.__presses = [];
  for (const kind of ['click', 'keydown'])
    addEventListener(
      kind,
      event => {
        const key = kind === 'click' ? event.detail : !event.repeat;
        if (event.isTrusted && key) window.__presses.push(performance.now());
      },
      true,
    );
};

const state = (page, house) =>
  page.evaluate(name => {
    const card = document.querySelector(name);
    const hats = [...document.querySelectorAll('.kiosk-hat')];
    return JSON.stringify({
      open: card.getBoundingClientRect().width > 200,
      view: ['paa-sang', 'paa-top', 'paa-sats'].filter(one => card.classList.contains(one)),
      song: Boolean(document.querySelector('#sange [aria-pressed="true"]')),
      game: document.documentElement.classList.contains('playing'),
      hat: hats.findIndex(hat => hat.classList.contains('valgt')),
    });
  }, CARDS[house]);

const press = ({ page, touch }, [x, y]) =>
  touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);

const focus = (page, selector) =>
  page.evaluate(name => document.querySelector(name).focus({ preventScroll: true }), selector);

const middle = (page, selector) =>
  page.evaluate(name => {
    const box = document.querySelector(name).getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2];
  }, selector);

/** One press opens the card, to learn how it looks untouched and where its control lies. */
const learn = async (visit, house) => {
  const { page } = visit;
  await toHouse(page, house);
  const door = await doorOf(page, house);
  await press(visit, door);
  await page.waitForTimeout(700);
  return { door, control: await middle(page, CONTROLS[house]), base: await state(page, house) };
};

const WAYS = {
  'a double press on the door': async (visit, house, spot) => {
    await press(visit, spot.door);
    await visit.page.waitForTimeout(GAP);
    await press(visit, spot.door);
  },
  'a second press on a control': async (visit, house, spot) => {
    await press(visit, spot.door);
    await visit.page.waitForTimeout(GAP);
    await press(visit, spot.control);
  },
  'a second press beside the card': async (visit, house, spot) => {
    await press(visit, spot.door);
    await visit.page.waitForTimeout(GAP);
    await press(visit, [5, 5]);
  },
  // Kiosken gives its heading the focus, so the second key is sent to a hat.
  'Enter twice': async ({ page }, house) => {
    await focus(page, `.uk.h-${house}`);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(GAP);
    if (house === 'kiosk') await focus(page, CONTROLS.kiosk);
    await page.keyboard.press('Enter');
  },
  'a held Enter': async ({ page }, house) => {
    await focus(page, `.uk.h-${house}`);
    await page.keyboard.down('Enter');
    await page.waitForTimeout(GAP);
    if (house === 'kiosk') await focus(page, CONTROLS.kiosk);
    for (let i = 0; i < 6; i++) {
      await page.keyboard.down('Enter');
      await page.waitForTimeout(100);
    }
    await page.keyboard.up('Enter');
  },
};

const inTime = page =>
  page.evaluate(() => {
    const [first, second] = window.__presses;
    return second === undefined ? 0 : second - first;
  });

const nothingHappens = async (label, visit, house, way, spot) => {
  const { page } = visit;
  let gap = WINDOW;
  for (let attempt = 0; attempt < 3 && gap >= WINDOW; attempt++) {
    await toHouse(page, house);
    await page.evaluate(noteTimes);
    await WAYS[way](visit, house, spot);
    gap = await inTime(page);
  }
  await page.waitForTimeout(900);
  const after = await state(page, house);
  check(`${label}, ${way}: only the card opens`, after === spot.base, { after, gap });
};

const answers = {
  press: async (label, visit, house, spot) => {
    const { page } = visit;
    await toHouse(page, house);
    await press(visit, spot.door);
    await page.waitForTimeout(500);
    await press(visit, spot.control);
    await page.waitForTimeout(1500);
    check(`${label}: a press after that answers`, (await state(page, house)) !== spot.base);
  },
  keys: async (label, visit, house, spot) => {
    const { page } = visit;
    await toHouse(page, house);
    await focus(page, `.uk.h-${house}`);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    await focus(page, CONTROLS[house]);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1500);
    check(`${label}: a key after that answers`, (await state(page, house)) !== spot.base);
  },
};

const WAYS_OF = {
  press: [
    'a double press on the door',
    'a second press on a control',
    'a second press beside the card',
  ],
  keys: ['Enter twice', 'a held Enter'],
};

const presses = (size, house, kind) => async label => {
  const [profile, options] = SIZES[size];
  const visit = await open(profile, options);
  // Every fourth load of the front page is the space screen, and these jobs load it often.
  await visit.context.addInitScript(() => localStorage.setItem('bmo-rum', '1'));
  const spot = await learn(visit, house);
  for (const way of WAYS_OF[kind]) {
    // Kiosken lies beside the street on a computer, with nothing behind it to press.
    const beside = way === 'a second press beside the card';
    if (beside && house === 'kiosk' && !visit.touch) continue;
    await nothingHappens(label, visit, house, way, spot);
  }
  await answers[kind](label, visit, house, spot);
  await clean(label, visit);
  await visit.context.close();
};

run(
  Object.keys(SIZES).flatMap(size =>
    Object.keys(CARDS).flatMap(house =>
      Object.keys(WAYS_OF).map(kind => [`${size}, ${house}, ${kind}`, presses(size, house, kind)]),
    ),
  ),
);

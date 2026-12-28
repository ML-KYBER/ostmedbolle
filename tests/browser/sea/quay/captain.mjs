import { comesTrue } from '../../../support/comes-true.mjs';
import { check, lines } from '../common.mjs';
import { STOPS, landed, place, restsAt, talking } from './place.mjs';

const { QUAY } = lines;

const nextPage = page =>
  page.waitForFunction(() => {
    const box = document.querySelector('.dialogue:not(.ud)');
    return box && !box.querySelector('.dialogue-rest').textContent;
  });

const readPage = page =>
  page.evaluate(() => {
    const box = document.querySelector('.dialogue:not(.ud)');
    const text = box.querySelector('.dialogue-skrevet').firstChild;
    const range = document.createRange();
    const rows = new Map();
    for (const { 0: word, index } of text.data.matchAll(/\S+/g)) {
      range.setStart(text, index);
      range.setEnd(text, index + word.length);
      const top = Math.round(range.getBoundingClientRect().top);
      rows.set(top, (rows.get(top) ?? 0) + 1);
    }
    const body = box.querySelector('.dialogue-krop');
    return {
      text: text.data,
      rows: [...rows.values()],
      scrolls: body.scrollHeight > body.clientHeight + 4,
      buttons: [...box.querySelectorAll('.dialogue-knap')].map(node => node.textContent),
    };
  });

/** For somebody who has never been here. */
export const story = async (page, name) => {
  await landed(page);
  await page.keyboard.press('ArrowRight');
  const pages = [];
  for (let i = 0; i < 3; i++) {
    await nextPage(page);
    pages.push(await readPage(page));
    if (i < 2) await page.locator('.dialogue:not(.ud) .dialogue-knap').click();
  }
  const [who, legend, offer] = pages;
  check(`${name}: tells who he is and what is wrong`, who.text === QUAY.hello, who.text);
  check(`${name}: tells of Sekseren`, /\d+ steder.*Sekseren/.test(legend.text), legend.text);
  check(`${name}: tells what to do`, offer.text === QUAY.offer, offer.text);
  check(
    `${name}: every button says what comes`,
    JSON.stringify(pages.map(one => one.buttons)) ===
      JSON.stringify([[QUAY.whatHappened], [QUAY.whatNow], [QUAY.castOff, QUAY.lookAround]]),
    JSON.stringify(pages.map(one => one.buttons)),
  );
  check(
    `${name}: no word alone on a line, and nothing to scroll`,
    pages.every(one => !one.scrolls && one.rows.every(words => words > 1)),
    JSON.stringify(pages.map(one => one.rows)),
  );
  await page.locator('.dialogue:not(.ud) [data-valg="omkring"]').click();
  await page.waitForTimeout(1500);
  check(`${name}: is told once`, (await talking(page)) === 0);
};

/** Whatever he has to say, no word is left alone on the last line. */
export const allHisLines = async (page, name) => {
  await landed(page);
  await page.locator('.stop-kaptajn').dispatchEvent('click');
  await nextPage(page);
  const { again, afterStory, shut, home: welcome, nightTip, dailyCheese } = QUAY;
  const names = [QUAY.freight('Møllen'), QUAY.shopWithin('En bænk på kajen', 240)];
  const texts = [again, afterStory, shut, welcome, nightTip, dailyCheese, ...names];
  const lonely = [];
  for (const text of texts) {
    await page.evaluate(line => {
      document.querySelector('.dialogue:not(.ud) .dialogue-skrevet').firstChild.data = line;
    }, text);
    const { rows } = await readPage(page);
    if (rows.length > 1 && rows.at(-1) === 1) lonely.push(text);
  }
  check(`${name}: no word alone on the last line`, lonely.length === 0, lonely.join(' / '));
};

export const later = async (page, name) => {
  await landed(page);
  await page.keyboard.press('ArrowRight');
  check(`${name}: walks up to him`, await restsAt(page, STOPS.captain));
  await page.waitForTimeout(6000);
  check(`${name}: beside him for 6 s, and he does not start`, (await talking(page)) === 0);
  await page.keyboard.press('Enter');
  await nextPage(page);
  check(`${name}: Enter makes him talk`, (await readPage(page)).text === QUAY.again);
};

const bubble = page => page.locator('.kaj-raab span');

/** Where the name on the boathouse ends on the screen. */
const nameEnds = async page => {
  const { NAME_ENDS } = await page.evaluate(() => import('/havet/quay/set.js'));
  const { world, scale } = await place(page);
  return world + NAME_ENDS * scale;
};

/** What he calls stays off the name of the house, and is only seen when he is. */
export const clearOfName = async (page, name) => {
  await bubble(page).waitFor();
  for (const [key, stop] of [
    ['End', STOPS.boat],
    ['ArrowLeft', STOPS.captain],
    ['ArrowLeft', STOPS.boathouse],
  ]) {
    await page.keyboard.press(key);
    await restsAt(page, stop);
    const [{ x }, end] = [await bubble(page).boundingBox(), await nameEnds(page)];
    check(`${name}: clear of the name, from ${stop}`, x > end, `${x} and ${end}`);
  }
  await page.keyboard.press('Home');
  await restsAt(page, STOPS.sign);
  const captain = await page.locator('.t-kaptajn').boundingBox();
  const seen = captain.x + captain.width / 2 < page.viewportSize().width;
  check(`${name}: and gone when he is`, (await bubble(page).isVisible()) === seen, captain.x);
};

export const news = async (page, name) => {
  await bubble(page).waitFor();
  await page.waitForTimeout(500);
  const width = page.viewportSize().width;
  const box = await bubble(page).boundingBox();
  check(`${name}: freight waits`, (await bubble(page).textContent()) === QUAY.news.freight);
  check(
    `${name}: the bubble is inside the screen`,
    box.x >= 0 && box.x + box.width <= width,
    `${box.x} to ${box.x + box.width}`,
  );
  check(`${name}: and opens nothing`, (await talking(page)) === 0);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await nextPage(page);
  const { buttons } = await readPage(page);
  check(`${name}: a tap on it is a tap on him`, buttons[0] === QUAY.freightLoad, buttons.join());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1800);
  check(`${name}: once a visit`, !(await bubble(page).isVisible()));
};

export const home = async (page, name) => {
  await page.evaluate(() => {
    window.havet.quay.leave();
    window.havet.quay.enter({ from: 'hav' });
  });
  await bubble(page).waitFor();
  check(`${name}: he says so`, (await bubble(page).textContent()) === QUAY.news.home);
  await page.waitForTimeout(2500);
  check(`${name}: without a dialogue`, (await talking(page)) === 0);
};

const toldNow = async page => {
  await nextPage(page);
  const { text } = await readPage(page);
  const where = await page.evaluate(() => document.body.dataset.sted);
  return text === QUAY.hello && where === 'kaj';
};

const forget = page =>
  page.evaluate(() => localStorage.removeItem('bmo-hav')).then(() => page.reload());

const ways = {
  'a tap on the boat': page => page.locator('.stop-jolle').dispatchEvent('click'),
  async 'End and Enter'(page) {
    await page.keyboard.press('End');
    await page.waitForTimeout(400);
    await page.keyboard.press('Enter');
  },
  async 'Tab to the boat'(page) {
    const isSafari = page.context().browser().browserType().name() === 'webkit';
    for (let i = 0; i < 12; i++) {
      if (await page.evaluate(() => document.activeElement.matches('.stop-jolle'))) break;
      if (await talking(page)) return;
      await page.keyboard.press(isSafari ? 'Alt+Tab' : 'Tab');
    }
    await page.keyboard.press('Enter');
  },
};

/** No way to the boat goes round the story. */
export const storyFirst = async (page, name) => {
  for (const [way, go] of Object.entries(ways)) {
    await page.waitForSelector('.kaj-stop button');
    await landed(page);
    await go(page);
    const told = await toldNow(page).catch(() => false);
    check(`${name}: ${way} tells the story first`, told);
    await page.locator('.stop-jolle').dispatchEvent('click');
    await page.waitForTimeout(700);
    check(`${name}: ${way}: and it is told to the end`, await toldNow(page).catch(() => false));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.dialogue'));
    await forget(page);
  }
};

const NUMBERS = '**/places/place-data.js*';

const startOver = async page => {
  await page.evaluate(() => localStorage.removeItem('bmo-hav'));
  await page.reload({ waitUntil: 'commit' });
  await page.waitForSelector('.kaj-stop button');
  await landed(page);
  await page.locator('.stop-kaptajn').dispatchEvent('click');
  await page.locator('.dialogue:not(.ud) .dialogue-knap').click();
};

const walksAway = async page => {
  await page.keyboard.press('ArrowLeft');
  return restsAt(page, STOPS.boathouse);
};

/** He tells it without the numbers, and the quay answers afterwards. */
const toldWithoutNumbers = async (page, name) => {
  await startOver(page);
  const told = page.waitForFunction(
    text => document.querySelector('.dialogue:not(.ud) .dialogue-tekst')?.textContent === text,
    QUAY.legendWithoutNumbers,
    { timeout: 4500 },
  );
  const inTime = await comesTrue(told);
  check(`${name}: he goes on without the numbers`, inTime);
  if (inTime) {
    await nextPage(page);
    const { rows, scrolls } = await readPage(page);
    const fits = !scrolls && rows.every(words => words > 1);
    check(`${name}: no word alone on a line, and nothing to scroll`, fits, rows.join());
    await page.locator('.dialogue:not(.ud) .dialogue-knap').click();
    await page.locator('.dialogue:not(.ud) [data-valg="omkring"]').click();
  }
  check(`${name}: and then he can walk`, await walksAway(page), (await place(page)).x);
};

export const numbersHang = async (page, name) => {
  await page.route(NUMBERS, () => new Promise(() => {}));
  await toldWithoutNumbers(page, name);
  await startOver(page);
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  check(`${name}: Escape ends the wait`, await walksAway(page), (await place(page)).x);
  await page.waitForTimeout(3000);
  check(`${name}: and the story with it`, (await talking(page)) === 0);
};

export const numbersFail = async (page, name, { errors }) => {
  await page.route(NUMBERS, route => route.abort());
  await toldWithoutNumbers(page, name);
  const others = errors.filter(text => !text.includes('net::ERR_FAILED'));
  errors.splice(0, errors.length, ...others);
};

/** The numbers come late: the first page does not wait, and a second tap on him skips nothing. */
export const slowStory = async (page, name) => {
  let arrive;
  let asked = false;
  const line = new Promise(resolve => (arrive = resolve));
  await page.route(NUMBERS, async route => {
    asked = true;
    await line;
    await route.continue().catch(() => {});
  });
  const begun = await comesTrue(startOver(page));
  check(`${name}: the first page is there before the numbers`, begun && asked, `asked ${asked}`);
  await page.locator('.stop-kaptajn').dispatchEvent('click');
  await page.waitForTimeout(300);
  check(`${name}: he waits for them`, (await talking(page)) === 0);
  arrive();
  await nextPage(page);
  const { text } = await readPage(page);
  check(`${name}: and goes on when they are here`, /^\d+ steder.*Sekseren/.test(text), text);
};

import { check, lines } from '../common.mjs';
import { STOPS, landed, restsAt, talking } from './place.mjs';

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

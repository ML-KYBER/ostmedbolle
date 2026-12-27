/** What a push leaves behind: no focus on the stop he left, and a tap that is still a tap. */
import { comesTrue } from '../../../support/comes-true.mjs';
import { check } from '../common.mjs';
import { STOPS, landed, place, restsAt, talking } from './place.mjs';
import { playFinger } from './walk.mjs';

const atCaptain = async page => {
  await landed(page);
  await page.keyboard.press('Tab');
  await page.locator('.stop-kaptajn').focus();
  await restsAt(page, STOPS.captain);
};

const noFocus = async (page, name) => {
  const focused = await page.evaluate(() => document.activeElement.className);
  check(`${name}: the focus stays with nobody`, !focused, focused);
};

export const enterAfterWheel = async (page, name) => {
  await atCaptain(page);
  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height * 0.32);
  for (const stop of [STOPS.boathouse, STOPS.board]) {
    await page.mouse.wheel(0, -120);
    await restsAt(page, stop);
  }
  await noFocus(page, name);
  await page.keyboard.press('Enter');
  const opened = await comesTrue(page.waitForSelector('dialog[open] h2', { timeout: 5000 }));
  check(`${name}: Enter opens the board he stands at`, opened);
  check(`${name}: and he stays there`, await restsAt(page, STOPS.board), (await place(page)).x);
};

export const enterAfterFinger = async (page, name) => {
  await atCaptain(page);
  await playFinger(page, 100, 300);
  await page.waitForTimeout(1200);
  const { x } = await place(page);
  check(`${name}: he is away from the captain`, x < STOPS.captain - 150, x);
  await noFocus(page, name);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  const after = (await place(page)).x;
  check(`${name}: Enter does not take him back`, after < x + 3, `${x} -> ${after}`);
  check(`${name}: and nobody talks`, (await talking(page)) === 0);
};

/** The page is busy in the middle of a tap. Only WebKit lets a test press on meanwhile. */
export const busyTap = async (page, name) => {
  if (page.context().browser().browserType().name() !== 'webkit') return;
  await landed(page);
  await page.evaluate(() => {
    const work = () => {
      const from = performance.now();
      while (performance.now() - from < 400);
    };
    for (const kind of ['keydown', 'pointerdown']) addEventListener(kind, () => setTimeout(work));
  });
  await page.keyboard.press('ArrowLeft', { delay: 60 });
  const byKey = await restsAt(page, STOPS.board);
  check(`${name}: a tap on the key is a tap`, byKey, (await place(page)).x);
  await page.keyboard.press('Home');
  await restsAt(page, STOPS.sign);
  await page.locator('.gade-pil.hoejre').click({ delay: 60, force: true });
  const byArrow = await restsAt(page, STOPS.board);
  check(`${name}: and so is one on the round arrow`, byArrow, (await place(page)).x);
};

import { chromium, webkit } from '../../../support/browsers.mjs';
import { comesTrue } from '../../../support/comes-true.mjs';
import {
  DESK,
  PHONE,
  asked,
  choose,
  done,
  finish,
  inTown,
  open,
  part,
  press,
  sideBySide,
  stored,
  visit,
} from './common.mjs';

const comes = (page, work) => comesTrue(page.waitForFunction(work, null, { timeout: 8000 }));

const thanked = async (page, check, answer) => {
  const thanks = await comes(page, () =>
    /Tak\. Så tæller|Helt i orden/.test(
      document.querySelector('.dialogue-tekst')?.textContent ?? '',
    ),
  );
  check('an answer in the policy closes the box with thanks', thanks);
  const saved = await stored(page, 'bmo-samtykke');
  check('that answer is kept', saved?.includes(`"valg":"${answer}"`), saved);
};

const askedAgain = async (page, check) => {
  const back = await comes(page, () => {
    const box = document.querySelector('.dialogue');
    return box && !box.classList.contains('vent') && !box.inert;
  });
  check('the box is back and can be answered', back);
  check('the barrier is still down', !(await page.locator('.velk-kaj.aaben').count()));
  check('nothing is kept', (await stored(page, 'bmo-samtykke')) === null);
  await choose(page, 'nej');
};

const LEAVE = {
  esc: page => page.keyboard.press('Escape'),
  back: page => press(page, '.retur'),
  outside: page => page.mouse.click(8, 8),
};

const readsThePolicy = async (browser, name, device, how) => {
  const check = part(`${name} ${how}`);
  const page = await open(browser, device);
  await visit(page);
  await asked(page);
  await press(page, '.dialogue-mere');
  const opened = await comes(page, () =>
    document.querySelector('#privat-statistik')?.checkVisibility(),
  );
  check('"Læs mere" opens the policy', opened);
  await page.waitForTimeout(1200);
  const aside = await page.locator('.dialogue.vent').evaluate(box => box.inert);
  check('the box steps aside meanwhile', aside);
  const [, answer] = how.split('-');
  if (answer) {
    await press(page, `#cookies-valg [data-valg=${answer}]`);
    await page.waitForTimeout(300);
  }
  await (LEAVE[how] ?? LEAVE.esc)(page);
  if (answer) await thanked(page, check, answer);
  else await askedAgain(page, check);
  check('and then he walks into the town', await inTown(page));
  await done(page, check);
};

const chrome = await chromium.launch();
const safari = await webkit.launch();
const WAYS = ['esc', 'back', 'outside', 'answer-ja', 'answer-nej'];
await sideBySide(
  WAYS.flatMap(how => [
    [chrome, 'desk', DESK, how],
    // The policy fills a phone, so there is no outside to tap.
    ...(how === 'outside' ? [] : [[safari, 'iphone', PHONE, how]]),
  ]),
  readsThePolicy,
);
finish();

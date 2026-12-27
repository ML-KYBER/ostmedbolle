import { comesTrue } from '../../../support/comes-true.mjs';
import { check } from '../common.mjs';
import { landed } from './place.mjs';

const LINE = 'Cookies og statistik';

const answer = page => page.evaluate(() => JSON.parse(localStorage.getItem('bmo-samtykke')).valg);

const shows = (page, state) =>
  comesTrue(page.locator('section.samtykke').waitFor({ state, timeout: 5000 }));

/** The game has no row of links over the water. What only the row had is in the Menu. */
export const menu = async (page, name) => {
  await landed(page);
  check(`${name}: no links over the picture`, (await page.locator('footer, .fod').count()) === 0);
  const button = page.locator('.sm-knap');
  const line = page.locator('#sidemenu button', { hasText: LINE });
  for (const [say, valg] of [
    ['Ja tak', 'ja'],
    ['Nej tak', 'nej'],
  ]) {
    await button.click();
    await line.click();
    check(`${name}: ${LINE} opens the card`, await shows(page, 'visible'));
    check(`${name}: and shuts the Menu`, await page.locator('#sidemenu').isHidden());
    await page.locator('section.samtykke').getByRole('button', { name: say }).click();
    check(`${name}: "${say}" is kept`, (await answer(page)) === valg, await answer(page));
    await shows(page, 'hidden');
  }
};

export const menuByKeys = async (page, name) => {
  await landed(page);
  await page.locator('.sm-knap').focus();
  await page.keyboard.press('Enter');
  await page.locator('#sidemenu button', { hasText: LINE }).focus();
  await page.keyboard.press('Enter');
  check(`${name}: Enter opens the card`, await shows(page, 'visible'));
  await page.keyboard.press('Escape');
  check(`${name}: Escape shuts it`, await shows(page, 'hidden'));
  const at = await page.evaluate(() => document.activeElement.className);
  check(`${name}: and the Menu has the focus again`, at.includes('sm-knap'), at);
};

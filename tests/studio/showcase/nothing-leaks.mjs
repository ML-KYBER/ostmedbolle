import { check, openPage, ringAnywhere } from './common.mjs';

export async function checkProtection(browser, base, label, options) {
  const { context, page } = await openPage(browser, base, options);
  const list = page.locator('#vaern');
  const openedBy = async way => {
    if (way === 'key') {
      await page.locator('#vaern-knap').focus();
      await page.keyboard.press('Enter');
    } else await page.locator('#vaern-knap').click();
    await page.waitForSelector('#vaern:modal', { timeout: 3000 });
    await page.waitForTimeout(300);
  };
  const closed = () =>
    page.waitForFunction(() => !document.getElementById('vaern').open, null, { timeout: 3000 });
  try {
    await openedBy('click');
    check(`${label}: no ring in the protection list after a click`, !(await ringAnywhere(page)));
    await list.locator('.shut').click();
    await closed();
    check(`${label}: none after its close button`, !(await ringAnywhere(page)));
    await openedBy('click');
    await page.keyboard.press('Escape');
    await closed();
    check(`${label}: none after Escape`, !(await ringAnywhere(page)));
    await openedBy('key');
    check(
      `${label}: Enter puts focus inside the list, with a ring`,
      (await ringAnywhere(page)) &&
        (await list.evaluate(
          node => node !== document.activeElement && node.contains(document.activeElement),
        )),
    );
    await page.keyboard.press('Escape');
    await closed();
    check(
      `${label}: and Escape gives it back to the button`,
      await page.evaluate(() => document.activeElement?.id === 'vaern-knap'),
    );
  } finally {
    await context.close();
  }
}

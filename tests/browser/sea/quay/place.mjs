/** Where the hero stands on the quay, and where he and the quay are on the screen. */
export const place = page =>
  page.evaluate(() => {
    const quay = document.querySelector('.kaj');
    const scale = parseFloat(getComputedStyle(quay).getPropertyValue('--s'));
    const across = selector => new DOMMatrix(quay.querySelector(selector).style.transform).e;
    const world = across('.kaj-verden');
    const hero = across('.kaj-helt');
    return { x: hero / scale + 70, screen: hero + world + 70 * scale, world, scale };
  });

export const talking = page => page.locator('.dialogue:not(.ud)').count();

export const restsAt = async (page, spot) => {
  for (let i = 0; i < 40; i++) {
    const before = await place(page);
    await page.waitForTimeout(100);
    const now = await place(page);
    if (Math.abs(now.x - spot) < 3 && Math.abs(now.x - before.x) < 0.5) return true;
  }
  return false;
};

export const landed = page => restsAt(page, 1240);

export const STOPS = { sign: -210, board: 940, boathouse: 1240, captain: 1392, boat: 1540 };

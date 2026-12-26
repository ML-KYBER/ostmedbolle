import { setTimeout as sleep } from 'node:timers/promises';

export const drag = async (page, from, to, { steps = 14, wait = 16, hold = false } = {}) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(
      from.x + ((to.x - from.x) * i) / steps,
      from.y + ((to.y - from.y) * i) / steps,
    );
    await sleep(wait);
  }
  if (!hold) await page.mouse.up();
};

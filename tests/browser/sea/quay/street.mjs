import { openVisitor } from '../../../support/visitor.mjs';
import { BASE } from '../common.mjs';

/** The street in a window of the same size, for what must be alike in both. */
export const openStreet = async page => {
  const street = await openVisitor(page.context().browser(), BASE, {
    device: { viewport: page.viewportSize() },
  });
  await street.page.goto(BASE);
  await street.page.waitForSelector('.gade .bollenaut');
  await street.page.waitForTimeout(600);
  return street;
};

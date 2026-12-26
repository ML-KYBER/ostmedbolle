import { gotoMap } from './map-page.mjs';
import { openVisitor } from './visitor.mjs';

/** A visitor on the map, handed over when the map stands. */
export const openMap = async (browser, address, { hash = '', ...options } = {}) => {
  const visitor = await openVisitor(browser, address, options);
  await gotoMap(visitor.page, address, hash);
  return visitor;
};

/** What went wrong while the page was open: errors, failed requests and broken content rules. */
export const faultsOf = async visitor => [...visitor.troubles, ...(await visitor.violations())];

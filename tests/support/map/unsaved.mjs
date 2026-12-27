import { gotoMap } from './page.mjs';
import { openVisitor } from '../visitor.mjs';

// Only the first page in the tab: after a reload the browser saves again.
const refuseToSave = () => {
  if (sessionStorage.getItem('test-reloaded')) return;
  const save = Storage.prototype.setItem;
  Storage.prototype.setItem = () => {
    throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  };
  window.saveAgain = () => {
    Storage.prototype.setItem = save;
    sessionStorage.setItem('test-reloaded', '1');
  };
};

/** A visitor on the map whose browser saves nothing from here on. */
export const openUnsavedMap = async (browser, address, hash, device) => {
  const visitor = await openVisitor(browser, address, { device });
  await visitor.context.addInitScript(refuseToSave);
  await gotoMap(visitor.page, address, hash);
  return visitor;
};

/** From here on the browser saves again. */
export const saveAgain = page => page.evaluate(() => window.saveAgain());

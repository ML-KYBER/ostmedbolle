import { gotoMap } from './page.mjs';
import { openVisitor } from '../visitor.mjs';

const refuseToSave = () => {
  Storage.prototype.setItem = () => {
    throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  };
};

/** A visitor on the map whose browser saves nothing from here on. */
export const openUnsavedMap = async (browser, address, hash, device) => {
  const visitor = await openVisitor(browser, address, { device });
  await visitor.context.addInitScript(refuseToSave);
  await gotoMap(visitor.page, address, hash);
  return visitor;
};

import { openVisitor } from './visitor.mjs';

const reportBlocked = () =>
  document.addEventListener('securitypolicyviolation', event =>
    console.error(`CSP ${event.violatedDirective} ${event.blockedURI}`),
  );

/** A visitor's page with all that goes wrong on it, blocked content included, in `page.problems`. */
export const visitorPage = async (browser, address, options) => {
  const { context, page, troubles } = await openVisitor(browser, address, options);
  await context.addInitScript(reportBlocked);
  page.problems = troubles;
  return page;
};

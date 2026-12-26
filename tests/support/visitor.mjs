const CONSENT_KEY = 'bmo-samtykke';

// What the browser remembers after the first visits: the welcome is over and everyone has said hello.
const KNOWN = {
  'bmo-rum': '1',
  'bmo-by': '1',
  'bmo-holger-hej': '1',
  'bmo-lulu': '1',
  'bmo-vogter': '1',
};

// Safari reports what was cut short when a page is left.
const LEAVING =
  /Refused to apply a stylesheet|Loading was canceled|Importing a module script failed|ViewTransition|Transition was skipped/;

// Not in the repository, so a fresh copy of it answers with a 404 (docs/deployment.md).
const LEFT_OUT = /\/(bollenaut\.glb|pirat\.mp4)$/;

const asEntries = store =>
  Object.entries(store).map(([name, value]) => ({
    name,
    value: typeof value === 'string' ? value : JSON.stringify(value),
  }));

const rememberInTab = entries => {
  window.__violations = [];
  document.addEventListener('securitypolicyviolation', event =>
    window.__violations.push(`${event.violatedDirective} ${event.blockedURI} ${event.sample}`),
  );
  for (const { name, value } of entries)
    if (sessionStorage.getItem(name) === null) sessionStorage.setItem(name, value);
};

const listen = (page, troubles) => {
  const note = text => LEAVING.test(text) || troubles.push(text.slice(0, 300));
  page.on('console', message => {
    const { url, lineNumber } = message.location();
    if (message.type() !== 'error' || LEFT_OUT.test(url)) return;
    const text = message.text();
    note(text.startsWith('JSHandle@') ? `${text} from ${url}:${lineNumber}` : text);
  });
  page.on('pageerror', error => note(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && !LEFT_OUT.test(response.url()))
      note(`${response.status()} ${response.url()}`);
  });
};

/**
 * Opens an empty page for someone who has been here before and said no to statistics.
 * `store` and `session` add to what the browser remembers, `first` makes it a first visit.
 */
export const openVisitor = async (browser, address, options = {}) => {
  const { device = {}, store = {}, session = {}, now, dark = false, first = false } = options;
  const consent = { v: 1, valg: 'nej', tid: (now ?? new Date()).getTime() };
  const known = first ? {} : { ...KNOWN, [CONSENT_KEY]: consent };
  const mode = dark ? { 'bmo-mode': 'dark' } : {};
  const context = await browser.newContext({
    locale: 'da-DK',
    timezoneId: 'Europe/Copenhagen',
    ...device,
    storageState: {
      cookies: [],
      origins: [{ origin: address, localStorage: asEntries({ ...known, ...mode, ...store }) }],
    },
  });
  await context.addInitScript(
    rememberInTab,
    asEntries({ ...(first ? {} : { 'bmo-nyhed-vist': '1' }), ...session }),
  );
  const page = await context.newPage();
  if (now) await page.clock.setFixedTime(now);
  const troubles = [];
  listen(page, troubles);
  const violations = () => page.evaluate(() => window.__violations);
  return { context, page, troubles, violations, close: () => context.close() };
};

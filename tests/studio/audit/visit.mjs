import { installColors } from '../../support/colors.mjs';
import { clearLimits } from '../../support/studio/server.mjs';
import { coverProbe, layoutProbe, motionProbe } from './layout-and-cover.mjs';
import { keyboardProbe, keyboardUpProbe, sheetProbe } from './keyboard-and-sheets.mjs';
import { fluencyProbe } from './speed.mjs';
import {
  DESKTOP_SHEET,
  MAP_VIEWS,
  NO_ID,
  PHONE_SHEET,
  ROUTES,
  openMap,
} from './screens-and-sizes.mjs';

const LAYOUT = ['side', 'out', 'clip', 'touch', 'field', 'unequal', 'contrast'];

/** The screens to visit, one entry for each way the map of a screen can be shown. */
const targetsOf = (screens, ids) =>
  screens.flatMap(name => {
    if (!MAP_VIEWS[name]) return [{ screen: name, view: null }];
    return MAP_VIEWS[name]
      .filter(view => !(view.needsPlace && ids.place === NO_ID))
      .map(view => ({ screen: name, view }));
  });

const DRAFTS = /[?&]h=kladder$/;

/**
 * Writes down everything that goes wrong on the page. Two refusals belong to the visit: an id
 * that is not there, and the drafts, which this device has no team key for.
 */
const watch = page => {
  const seen = { problems: [], unknownId: false };
  const note = text => seen.problems.push(text);
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const refused = message.text().startsWith('Failed to load resource');
    if (refused && (seen.unknownId || DRAFTS.test(message.location().url))) return;
    note(`console ${message.text().slice(0, 120)}`);
  });
  page.on('pageerror', error => note(`pageerror ${error.message.slice(0, 120)}`));
  page.on('requestfailed', request => {
    const reason = request.failure()?.errorText ?? '';
    if (!/abort|cancel/i.test(reason)) note(`failed ${request.url().slice(0, 100)} ${reason}`);
  });
  page.on('response', response => {
    const status = response.status();
    if (status < 400 || (seen.unknownId && status === 404)) return;
    if (status === 403 && DRAFTS.test(response.url())) return;
    note(`http ${status} ${response.url().slice(0, 100)}`);
  });
  return seen;
};

const startWithTheme = theme => {
  window.violations = [];
  document.addEventListener('securitypolicyviolation', event => {
    window.violations.push(`${event.violatedDirective} ${event.blockedURI}`);
  });
  try {
    localStorage.setItem('studio-tema', theme);
  } catch {
    window.violations.push('no storage');
  }
};

const openScreen = async (visit, target, hash) => {
  const { context, page, server, seen } = visit;
  const { screen, view } = target;
  seen.problems = [];
  seen.unknownId = Boolean(hash && hash.includes(NO_ID));
  const loggedOut = screen === 'login';
  if (loggedOut) await context.clearCookies();
  else await context.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
  await page.goto('about:blank');
  await page.goto(`${server.base}/${hash ?? ''}`, { waitUntil: 'load' });
  const expected = view?.section ?? (screen.startsWith('ny-') ? 'ny-' : screen);
  const selector = loggedOut
    ? 'body[data-klar] #login'
    : `#indhold > section[data-skaerm^="${expected}"]`;
  await page
    .waitForSelector(selector, { timeout: 6000 })
    .catch(() => seen.problems.push(`screen ${screen} did not appear`));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(450);
};

const ringAtLoad = () => {
  const el = document.querySelector(':focus-visible');
  if (!el || getComputedStyle(el).outlineStyle === 'none') return [];
  return [`ring at load on ${el.tagName.toLowerCase()}.${el.className || ''}`];
};

const probeLayout = async (visit, at) => {
  const { page, size, touch, engine } = visit;
  at('focus', await page.evaluate(ringAtLoad));
  await page.evaluate(() => document.activeElement?.blur());
  const found = await page.evaluate(layoutProbe, { touch });
  for (const key of LAYOUT) at(key, found[key]);
  if (!touch) return;
  const insets = size[0] > size[1] ? { top: 0, bottom: 21 } : { top: 47, bottom: 34 };
  at('cover', await page.evaluate(coverProbe, insets));
  if (engine === 'webkit') at('kbd', await keyboardUpProbe(page, size));
};

const probeKeyboard = async (visit, at) => {
  const { page, seen } = visit;
  const violations = await page.evaluate(() => window.violations);
  at('errors', [...seen.problems, ...violations]);
  if (visit.engine !== 'chromium') return;
  const keys = await keyboardProbe(page);
  at('focus', keys.focus);
  at('order', keys.order);
  at('sheet', await sheetProbe(page));
};

const takeShot = async (visit, target, shots) => {
  const { page, engine, label, theme, state } = visit;
  const { screen, view } = target;
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  if (view)
    await page.evaluate(
      host =>
        document
          .querySelector(`${host} .pin-knap`)
          ?.scrollIntoView({ block: 'center', behavior: 'instant' }),
      view.host,
    );
  if (state !== 'filled' && screen !== 'login') return;
  const key = view ? `${screen}/${view.name}` : screen;
  if (label === PHONE_SHEET && engine === 'webkit')
    shots.set(`${key}|phone|${theme}`, await page.screenshot());
  if (label === DESKTOP_SHEET && engine === 'chromium')
    shots.set(`${key}|desktop|${theme}`, await page.screenshot());
};

/** Motion is judged once per screen and engine, in the light theme, on the size of the sheet. */
const isTheCalmVisit = (visit, loggedOut) =>
  visit.theme === 'light' &&
  visit.state === (loggedOut ? 'empty' : 'filled') &&
  visit.label === (visit.engine === 'webkit' ? PHONE_SHEET : DESKTOP_SHEET);

const probeMotion = async (visit, target, hash, at) => {
  const { browser, server, size, engine, touch } = visit;
  const loggedOut = target.screen === 'login';
  const quiet = await browser.newContext({
    viewport: { width: size[0], height: size[1] },
    reducedMotion: 'reduce',
    isMobile: engine === 'webkit',
    hasTouch: engine === 'webkit',
  });
  const calm = await quiet.newPage();
  if (!loggedOut)
    await quiet.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
  await calm.goto(`${server.base}/${hash ?? ''}`, { waitUntil: 'load' });
  await calm.waitForTimeout(60);
  if (target.view) at('errors', await openMap(calm, target.view, touch && engine === 'webkit'));
  at('motion', await calm.evaluate(motionProbe));
  await quiet.close();
};

const probeSpeed = async (visit, target, hash, report, at) => {
  const { context, page, screen, engine, label, state, theme } = {
    ...visit,
    screen: target.screen,
  };
  const fluent = await fluencyProbe(context, page, hash);
  const where = { screen, engine, size: label, state, theme };
  at('shift', fluent.shift > 0 ? [`layout shift ${fluent.shift}`] : []);
  at(
    'task',
    Array.from({ length: fluent.task }, (_, n) => `long task ${n + 1}`),
  );
  report.recordPaint(where, fluent.paint);
};

const visitScreen = async (visit, target, { report, shots, ids }) => {
  const { view, screen } = target;
  const hash = view ? view.hash(ids) : ROUTES[screen](ids);
  await openScreen(visit, target, hash);
  const { page, engine, label, state, theme, touch } = visit;
  if (view) visit.seen.problems.push(...(await openMap(page, view, touch && engine === 'webkit')));
  const where = {
    screen,
    engine,
    size: label,
    state: view ? `${state} ${view.name}` : state,
    theme,
  };
  const at = (key, texts) => report.record(where, key, texts.length, texts);
  await probeLayout(visit, at);
  await probeKeyboard(visit, at);
  await takeShot(visit, target, shots);
  if (!isTheCalmVisit(visit, screen === 'login')) return;
  await probeMotion(visit, target, hash, at);
  if (engine === 'chromium' && screen !== 'login')
    await probeSpeed(visit, target, hash, report, at);
};

const visitAll = async (visit, run) => {
  for (const target of targetsOf(run.screens, run.ids)) await visitScreen(visit, target, run);
};

/** Opens every screen in every size and both themes in one engine. */
export const pass = async (run, state, engine, launcher, sizes) => {
  const browser = await launcher.launch();
  try {
    for (const size of sizes) {
      for (const theme of ['light', 'dark']) {
        clearLimits(run.server.env);
        const context = await browser.newContext({
          viewport: { width: size[0], height: size[1] },
          colorScheme: theme,
          isMobile: engine === 'webkit',
          hasTouch: engine === 'webkit',
          reducedMotion: 'no-preference',
        });
        await installColors(context);
        const page = await context.newPage();
        const seen = watch(page);
        await page.addInitScript(startWithTheme, theme);
        const label = `${size[0]}x${size[1]}`;
        const touch = size[0] < 900;
        const visit = { browser, context, page, seen, server: run.server, size, label, touch };
        await visitAll({ ...visit, theme, state, engine }, run);
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
};

import { studioBuild } from '../../support/studio/server.mjs';
import { createStudioSuite } from '../../support/studio/suite.mjs';

export const { check, step, finish } = createStudioSuite();

export const build = studioBuild();

export async function newPage(browser, server, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  await context.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
  const page = await context.newPage();
  const problems = [];
  page.on('console', message => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', error => problems.push(`pageerror ${error.message}`));
  page.on('requestfailed', request => problems.push(`failed ${request.url()}`));
  page.on('response', response => {
    if (response.status() >= 400) problems.push(`http ${response.status()} ${response.url()}`);
  });
  await page.addInitScript(() => {
    window.violations = [];
    document.addEventListener('securitypolicyviolation', event => {
      window.violations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  return { context, page, problems };
}

export async function open(page, server, hash) {
  await page.goto('about:blank');
  await page.goto(`${server.base}/${hash}`, { waitUntil: 'load' });
  await page.waitForSelector('body[data-klar]', { timeout: 8000 });
}

export const skaerm = (page, name) =>
  page.waitForSelector(`#indhold > section[data-skaerm="${name}"] h2`, { timeout: 6000 });

export const slider = (page, label) => page.locator(`[role="slider"][aria-label="${label}"]`);

export const value = (page, label) => slider(page, label).getAttribute('aria-valuenow');

export const forward = page => page.locator('#handling .btn').first();

export const hashOf = page => page.evaluate(() => location.hash);

export const text = (page, selector) => page.locator(selector).first().innerText();

async function tapTo(page, label, target) {
  const whole = Math.ceil(target);
  const bun = slider(page, label)
    .locator('.b')
    .nth(whole - 1);
  await bun.click();
  if (target !== whole) await bun.click();
}

export async function setGrades(page, grades) {
  for (const [label, target] of Object.entries(grades)) await tapTo(page, label, target);
}

export async function walkSteps(view, server, placeId, measure) {
  await open(view, server, `#ny?sted=${placeId}`);
  await skaerm(view, 'ny-karakterer');
  await view.locator('header.top a.rund').click();
  await skaerm(view, 'ny-sted');
  const seen = [await measure()];
  await forward(view).click({ force: true });
  await skaerm(view, 'ny-karakterer');
  seen.push(await measure());
  await setGrades(view, { Bollen: 4, Osten: 4, Smørret: 4, Kaffen: 4, 'Det søde': 4 });
  await forward(view).click({ force: true });
  await skaerm(view, 'ny-detaljer');
  seen.push(await measure());
  await forward(view).click({ force: true });
  await skaerm(view, 'ny-udgiv');
  seen.push(await measure());
  return seen;
}

/** Answers Face ID for a session given by cookie, which has no passkey that could open the key. */
export async function fakeFaceId(page) {
  await page.route('**/api.php?h=trin-slut', route => route.fulfill({ json: { ok: true } }));
  await page.evaluate(() => {
    const bytes = new Uint8Array(32).buffer;
    window.CredentialsContainer.prototype.get = async () => ({
      id: 'AA',
      rawId: bytes,
      type: 'public-key',
      response: { clientDataJSON: bytes, authenticatorData: bytes, signature: bytes },
      getClientExtensionResults: () => ({}),
    });
  });
}

export async function pressFaceId(page) {
  await page.locator('.trin-ark').getByRole('button', { name: 'Brug Face ID' }).click();
}

export const shared = {};

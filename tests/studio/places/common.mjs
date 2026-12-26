import { renewSessions, studioBuild } from '../../support/studio/server.mjs';
import { callAsMember } from '../../support/studio/client.mjs';
import { createStudioSuite } from '../../support/studio/suite.mjs';

export const { check, step, finish } = createStudioSuite();

export const build = studioBuild();

export const place = (server, id) =>
  callAsMember(server, 'sted', `&id=${id}`).then(reply => reply.sted);

export async function newPage(browser, server, counters, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport });
  await context.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const problems = [];
  const dialogs = [];
  page.on(
    'console',
    message =>
      message.type() === 'error' &&
      !/status of 40[39]/.test(message.text()) &&
      problems.push(message.text()),
  );
  page.on('pageerror', error => problems.push(`pageerror ${error.message}`));
  // Leaving a page cuts off what it was still asking for, and WebKit reports that as a failure.
  page.on('requestfailed', request => {
    const { errorText } = request.failure();
    if (!/cancel/i.test(errorText)) problems.push(`failed ${request.url()} ${errorText}`);
  });
  page.on('response', response => {
    if (response.status() >= 500) problems.push(`http ${response.status()} ${response.url()}`);
  });
  page.on('dialog', dialog => {
    dialogs.push(dialog.message());
    dialog.dismiss();
  });
  await page.addInitScript(() => {
    window.violations = [];
    document.addEventListener('securitypolicyviolation', event => {
      window.violations.push(
        `${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber} ${event.sample}`,
      );
    });
  });
  await page.exposeFunction('studioRenew', async () => {
    renewSessions(server.env);
    counters.renewals += 1;
    return true;
  });
  return { context, page, problems, dialogs };
}

export async function open(page, server, hash) {
  await page.goto('about:blank');
  await page.goto(`${server.base}/${hash}`, { waitUntil: 'load' });
  await page.waitForSelector('body[data-klar]', { timeout: 8000 });
  await page.evaluate(async () => {
    const client = await import('/assets/js/core/api-client.js');
    client.onStepUp(() => window.studioRenew());
  });
}

export const editor = page => page.locator('#indhold > section[data-skaerm="sted"]');

export const list = page => page.locator('#indhold > section[data-skaerm="steder"]');

export const toast = page => page.locator('#toast');

export const byLabel = (page, label) => editor(page).getByLabel(label, { exact: true });

export async function edit(page, label, value) {
  const field = byLabel(page, label);
  await field.fill(value);
  await field.blur();
}

export async function ready(page, id) {
  await page.waitForSelector(`#indhold > section[data-skaerm="sted"] h1`, { timeout: 8000 });
  if (id) {
    await page.waitForSelector(`#indhold > section[data-skaerm="steder"] a[data-id="${id}"]`, {
      timeout: 8000,
    });
  }
}

export async function undo(page) {
  await page.locator('#toast button', { hasText: 'Fortryd' }).click();
}

export const hoursOf = async (server, id) => (await place(server, id)).t;

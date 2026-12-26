import { createStudioSuite } from '../../support/studio/suite.mjs';

export const { check, finish } = createStudioSuite();

export const SCENES = 13;

export async function openPage(browser, base, options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const issues = [];
  const requests = [];
  page.on('console', message => message.type() === 'error' && issues.push(message.text()));
  page.on('pageerror', error => issues.push(error.message));
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  await page.addInitScript(() => {
    window.violations = [];
    document.addEventListener('securitypolicyviolation', event =>
      window.violations.push(`${event.violatedDirective} ${event.blockedURI}`),
    );
  });
  await page.goto(base);
  await page.waitForSelector('body[data-klar]');
  await page.evaluate(() => document.fonts.ready);
  return { context, page, issues, requests };
}

export const ringAnywhere = page =>
  page.evaluate(() => {
    const element = document.querySelector(':focus-visible');
    return element && getComputedStyle(element).outlineStyle !== 'none'
      ? element.outerHTML.slice(0, 80)
      : null;
  });

export const activeIndex = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.fremvis-scene')].findIndex(scene =>
      scene.classList.contains('aktiv'),
    ),
  );

export const isOpen = page => page.evaluate(() => document.getElementById('fremvis').open);

export const waitClosed = page =>
  page.waitForFunction(() => !document.getElementById('fremvis').open, null, { timeout: 3000 });

export async function openByClick(page) {
  await page.click('#fremvis-knap');
  await page.waitForSelector('#fremvis[open] .fremvis-scene.aktiv', { timeout: 6000 });
  await page.waitForTimeout(450);
}

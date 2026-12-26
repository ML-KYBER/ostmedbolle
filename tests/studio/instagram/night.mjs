import { chromium } from '../../support/browsers.mjs';
import { check, openContext, step } from './common.mjs';

export async function nightSuite(server) {
  const browser = await chromium.launch();
  try {
    const { context, page } = await openContext(
      browser,
      server,
      {
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        colorScheme: 'dark',
      },
      { share: false },
    );
    await context.addInitScript(() => localStorage.setItem('studio-tema', 'dark'));
    const label = 'chromium phone at night';
    await step(`${label}: Eksport text`, async () => {
      await page.goto(`${server.base}/#eksport`);
      await page.waitForSelector('section[data-skaerm="eksport"] h1');
      const found = await page.evaluate(() => {
        const section = document.querySelector('section[data-skaerm="eksport"]');
        const style = element => getComputedStyle(element);
        const body = style(document.body);
        const lead = section.querySelector(':scope > .eksport-tekst');
        const cardText = section.querySelector('.kort .eksport-tekst');
        const h1 = section.querySelector('h1');
        return {
          dark: document.documentElement.classList.contains('dark'),
          bodySize: body.fontSize,
          bodyColor: body.color,
          leadSize: style(lead).fontSize,
          leadColor: style(lead).color,
          cardSize: style(cardText).fontSize,
          cardColor: style(cardText).color,
          gap: lead.getBoundingClientRect().top - h1.getBoundingClientRect().bottom,
          standard: parseFloat(style(h1).marginBottom),
          single: section.querySelectorAll('.eksport-liste .kort').length === 2,
        };
      });
      check(`${label}: the night theme is on`, found.dark, JSON.stringify(found));
      check(
        `${label}: the lead is in the app's text size and colour`,
        found.leadSize === found.bodySize && found.leadColor === found.bodyColor,
        JSON.stringify(found),
      );
      check(
        `${label}: the card text is in the app's text size and colour`,
        found.cardSize === found.bodySize && found.cardColor === found.bodyColor,
        JSON.stringify(found),
      );
      check(
        `${label}: the lead has the app's gap under the title`,
        Math.abs(found.gap - found.standard) <= 1,
        `${found.gap} vs ${found.standard}`,
      );
    });
    await context.close();
  } finally {
    await browser.close();
  }
}

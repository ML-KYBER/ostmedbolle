import { TEXTS } from '../../../support/year-report/texts.mjs';
import { SIZES, active, openReport, walk } from '../../../support/year-report/visit.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();

const table = [];
for (const [size, browserType, options] of SIZES) {
  const browser = await browserType.launch();
  const { context, page, troubles, violations } = await openReport(browser, BASE, options);
  let min = 99;
  let low = 99;
  await walk(check, page, size, (i, r) => {
    min = Math.min(min, r.min);
    low = Math.min(low, r.low);
    check(`${size} ${i} ${r.name}: readable and clear`, !r.problems.length, r.problems.join(' | '));
    check(
      `${size} ${i} texts`,
      JSON.stringify(r.texts) === JSON.stringify(TEXTS[i]),
      JSON.stringify(r.texts),
    );
  });
  table.push(`${size}: smallest ${min} px, lowest contrast ${low}`);
  await page.click('.slide.aktiv >> text=Se igen');
  await page.waitForTimeout(300);
  check(`${size} se igen`, (await active(page)) === 1);
  check(`${size} errors`, !troubles.length, troubles.join(' | '));
  const broken = await violations();
  check(`${size} policy`, !broken.length, broken.join(' | '));
  await context.close();
  await browser.close();
}
console.log(table.join('\n'));
finish();

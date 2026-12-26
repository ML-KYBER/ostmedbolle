import {
  SIZES,
  inspect,
  openReport,
  settle,
  startStory,
} from '../../../support/year-report/visit.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();

for (const [size, browserType, options] of SIZES) {
  const browser = await browserType.launch();
  for (const state of ['type', 'mine', 'type mine']) {
    const s = await openReport(browser, BASE, options, { state });
    await startStory(s.page);
    for (let k = 1; k < 12; k++) await s.page.keyboard.press('ArrowRight');
    for (const i of [12, 13]) {
      if (i === 13) await s.page.keyboard.press('ArrowRight');
      await settle(s.page);
      const r = await inspect(s.page);
      check(
        `${size} ${state} ${i} ${r.name}: readable and clear`,
        !r.problems.length,
        r.problems.join(' | '),
      );
    }
    for (const label of ['Laver billede…', 'Det gik ikke']) {
      await s.page.evaluate(
        t => (document.querySelector('.slide.aktiv .knap').textContent = t),
        label,
      );
      const r = await inspect(s.page);
      check(`${size} ${state} share "${label}"`, !r.problems.length, r.problems.join(' | '));
    }
    check(`${size} ${state} errors`, !s.troubles.length, s.troubles.join(' | '));
    await s.context.close();
  }
  await browser.close();
}
finish();

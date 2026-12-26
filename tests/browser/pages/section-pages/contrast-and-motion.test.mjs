import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { contrast } from '../../../support/section-pages/contrast.mjs';
import { measure } from '../../../support/section-pages/measure.mjs';
import { SECTION, SIMULATOR, SIZES, loadPage } from '../../../support/section-pages/pages.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const sizes = SIZES.filter(
  ([name]) => !process.env.ONLY || process.env.ONLY.split(',').includes(name),
);

const sampleContrast = async (label, name, page) => {
  for (const sel of ['.hero .kicker', '.hero h1', '.hero .lead']) {
    const ratio = await contrast(page, sel);
    if (ratio == null) continue;
    check(label + ` contrast of ${sel} is at least 4.5`, ratio >= 4.5, ratio.toFixed(2));
  }
};

const contrastOfHeads = async (browser, sizeName, options) => {
  for (const mode of ['light', 'dark']) {
    for (const name of SECTION) {
      const visitor = await loadPage(browser, BASE, options, name, { dark: mode === 'dark' });
      await sampleContrast(`${sizeName} ${mode} ${name}`, name, visitor.page);
      await visitor.close();
    }
  }
};

const reducedMotion = async (browser, sizeName, options) => {
  for (const name of [...SECTION, SIMULATOR]) {
    const label = `${sizeName} reduced ${name}`;
    const visitor = await loadPage(browser, BASE, options, name, { reduced: true });
    const { page } = visitor;
    const m = await measure(page);
    if (name !== SIMULATOR)
      check(
        label + ' head does not move',
        m.heroAnimation === 'none' && m.houseAnimation === 'none',
        `${m.heroAnimation} ${m.houseAnimation}`,
      );
    check(label + ' no reveal classes', m.sideIn === 0, m.sideIn);
    check(label + ' no sideways scroll', m.sw <= m.iw + 1);
    const real = visitor
      .errors()
      .filter(
        e =>
          !(
            name === 'indeks' &&
            /violates the following Content Security Policy|Refused to (apply|execute)/.test(e)
          ),
      );
    check(label + ' 0 errors', real.length === 0, real.join(' / '));
    await visitor.close();
  }
};

const settlesIn = async (browser, sizeName, options) => {
  const visitor = await loadPage(browser, BASE, options, 'bydel');
  const m = await measure(visitor.page);
  check(
    `${sizeName} motion head settles in once`,
    m.heroAnimation === 'himmel-ind',
    m.heroAnimation,
  );
  await visitor.close();
};

for (const [sizeName, engine, options] of sizes) {
  const browser = await engine.launch();
  await contrastOfHeads(browser, sizeName, options);
  await reducedMotion(browser, sizeName, options);
  await settlesIn(browser, sizeName, options);
  await browser.close();
}
finish();

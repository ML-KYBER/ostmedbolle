import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { RESULTS } from '../../../support/paths.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { headChecks, near } from '../../../support/section-pages/head-checks.mjs';
import { measure } from '../../../support/section-pages/measure.mjs';
import { pageChecks } from '../../../support/section-pages/page-checks.mjs';
import { PAGES, SECTION, SIZES, loadPage } from '../../../support/section-pages/pages.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'section-pages');
const { check, finish } = createSuite();
const { sectionChecks } = headChecks(check);
const ownChecks = pageChecks(check);
const sizes = SIZES.filter(
  ([name]) => !process.env.ONLY || process.env.ONLY.split(',').includes(name),
);

const menuCheck = async (label, page) => {
  await page.locator('.sm-knap').click();
  await page.waitForTimeout(250);
  const links = await page
    .locator('#sidemenu a')
    .evaluateAll(a => a.map(x => x.getAttribute('href')));
  check(
    label + ' Menu opens with the town first',
    links[0] === '/' || links.includes('/'),
    links.join(','),
  );
  await page.keyboard.press('Escape');
};

const scrolledBar = async (page, label, m, stays) => {
  await page.evaluate(y => scrollTo(0, y), Math.min(600, m.sh - m.ih));
  await page.waitForTimeout(700);
  const bar = await page.evaluate(() => {
    const b = document.querySelector('.topbar');
    return {
      top: b.getBoundingClientRect().top,
      bg: getComputedStyle(b).backgroundColor,
    };
  });
  check(label + ' top bar stays on screen', stays ? near(bar.top, 0) : true, JSON.stringify(bar));
  if (stays) {
    const alpha = bar.bg.match(/[\d.]+/g).map(Number)[3];
    check(label + ' top bar is paper once scrolled', alpha == null || alpha >= 0.8, bar.bg);
  }
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(300);
};

const pictures = async (page, { sizeName, mode, name, phone }) => {
  const file = `${sizeName}-${mode}-${name}`;
  await page.screenshot({ path: path.join(SHOTS, `${file}.png`) });
  if ((sizeName === '1517x784' || phone) && name !== 'regnskab')
    await page.screenshot({ path: path.join(SHOTS, `${file}-full.png`), fullPage: true });
};

const clean = async (visitor, label, name) => {
  const hashedAtDeploy = name === 'indeks' || name === 'regnskab';
  const csp = (await visitor.violations()).filter(v => !(hashedAtDeploy && /inline/.test(v)));
  const real = visitor
    .errors()
    .filter(
      e =>
        !(
          hashedAtDeploy &&
          /violates the following Content Security Policy|Refused to (apply|execute)/.test(e)
        ),
    );
  check(label + ' 0 policy violations', csp.length === 0, csp.join(' / '));
  check(label + ' 0 page errors', real.length === 0, real.join(' / '));
};

const lookAtPage = async (browser, options, { sizeName, mode, name, phone }) => {
  const label = `${sizeName} ${mode} ${name}`;
  let visitor;
  try {
    visitor = await loadPage(browser, BASE, options, name, { dark: mode === 'dark' });
  } catch (error) {
    check(label + ' loads', false, error.message.slice(0, 150));
    return null;
  }
  const { page } = visitor;
  const m = await measure(page);
  sectionChecks(label, name, m, phone);
  await ownChecks[name]?.(label, page, phone);
  if (name !== 'regnskab') {
    if (m.sh - m.ih > 150) await scrolledBar(page, label, m, !(phone && name === 'bag'));
    if (mode === 'light') await menuCheck(label, page);
  }
  await clean(visitor, label, name);
  await pictures(page, { sizeName, mode, name, phone });
  await visitor.close();
  return m;
};

const sameAsExchange = (frames, sizeName, mode) => {
  const base = frames.boersen;
  if (!base) return;
  for (const name of SECTION) {
    const m = frames[name];
    if (!m) continue;
    const label = `${sizeName} ${mode} ${name} vs Børsen`;
    check(
      label + ' same top bar',
      near(m.bar.h, base.bar.h) && near(m.bar.w, base.bar.w) && near(m.bar.y, base.bar.y),
    );
    check(
      label + ' logo in the same place',
      near(m.logo.x, base.logo.x) && near(m.logo.y, base.logo.y),
    );
    check(
      label + ' Menu in the same place',
      near(m.menu.r, base.menu.r) && near(m.menu.y, base.menu.y),
    );
    check(
      label + ' same column',
      near(m.main.x, base.main.x) && near(m.main.w, base.main.w),
      `${m.main.x}/${m.main.w} ${base.main.x}/${base.main.w}`,
    );
    check(
      label + ' same title size',
      near(m.h1Size, base.h1Size, 0.2),
      `${m.h1Size} ${base.h1Size}`,
    );
    check(
      label + ' title centred like the others',
      near(m.h1.x + m.h1.w / 2, base.h1.x + base.h1.w / 2, 3),
    );
    check(label + ' head starts right under the bar', near(m.hero.y, m.bar.b, 1));
  }
};

mkdirSync(SHOTS, { recursive: true });
for (const [sizeName, engine, options, phone] of sizes) {
  const browser = await engine.launch();
  for (const mode of ['light', 'dark']) {
    const frames = {};
    for (const name of PAGES) {
      const settings = { sizeName, mode, name, phone };
      const m = await lookAtPage(browser, options, settings);
      if (m) frames[name] = m;
    }
    sameAsExchange(frames, sizeName, mode);
  }
  await browser.close();
}
finish();

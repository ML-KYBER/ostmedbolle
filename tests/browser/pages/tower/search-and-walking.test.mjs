import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { data } from '../../../support/tower/data.mjs';
import {
  openTower,
  ready,
  attr,
  jump,
  quietCheck,
  onBothScreens,
} from '../../../support/tower/visit.mjs';
import { comesTrue } from '../../../support/comes-true.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const searchSuite = async (browser, label, options, shot) => {
  const phone = options.isMobile || false;
  const { context, page } = await openTower(browser, BASE, { device: options });
  await ready(page, BASE);
  const phoneOrDesk = async () => {
    if (phone && (await page.locator('#sog-knap').getAttribute('aria-expanded')) !== 'true')
      await page.click('#sog-knap');
  };
  await phoneOrDesk();
  await page.fill('#sog-felt', 'Hart');
  await page.waitForSelector('#forslag button[data-slug="hart"]');
  const hits = await page.locator('#forslag button').allTextContents();
  check(
    label + ' search finds the place',
    hits.some(text => text.startsWith('Hart')),
    hits.join('|'),
  );
  await shot(page, 'soeg');
  await page.click('#forslag button[data-slug="hart"]');
  await page.waitForFunction(() => document.querySelector('#taarn').dataset.kort === 'hart', null, {
    timeout: 30000,
  });
  check(
    label + ' a hit walks him there and opens the card',
    (await attr(page, 'fokus')) === 'hart',
  );
  check(
    label + ' the hit shows in the hash',
    await comesTrue(page.waitForFunction(() => location.hash === '#hart', null, { timeout: 3000 })),
  );
  await phoneOrDesk();
  await page.fill('#sog-felt', 'vesterbro');
  await page.waitForSelector('#forslag button');
  const district = await page.locator('#forslag button span').allTextContents();
  check(
    label + ' search by district',
    district.length >= 2 && district.every(text => text === 'Vesterbro'),
    district.join('|'),
  );
  await page.fill('#sog-felt', 'zzzzqq');
  await page.waitForTimeout(200);
  check(label + ' no hits shows no list', !(await page.locator('#forslag').isVisible()));

  await quiet(page, label + ' search');
  await context.close();
};

const walkSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const [lowest] = niches;
  const { context, page } = await openTower(browser, BASE, { device: options });
  await ready(page, BASE);
  await page.evaluate(() => window.bolletaarn.page.closeCard());
  await jump(page, lowest.index);
  await page
    .waitForFunction(
      () => location.hash === '#' + document.querySelector('#taarn').dataset.fokus,
      null,
      { timeout: 4000 },
    )
    .catch(() => {});
  const hashNow = await page.evaluate(() => location.hash);
  check(label + ' the hash follows the niche in focus', hashNow === `#${lowest.slug}`, hashNow);
  await page.click('#trin-op');
  await page.waitForFunction(
    slug => document.querySelector('#taarn').dataset.fokus !== slug,
    lowest.slug,
    { timeout: 15000 },
  );
  await page.waitForTimeout(1500);
  const nextSlug = await attr(page, 'fokus');
  check(
    label + ' one step up lands on the next niche',
    nextSlug === niches[1].slug,
    `${nextSlug} vs ${niches[1].slug}`,
  );
  check(
    label + ' and the hash follows',
    await comesTrue(
      page.waitForFunction(slug => location.hash === '#' + slug, nextSlug, { timeout: 3000 }),
    ),
  );
  await page.click('#trin-ned');
  await page
    .waitForFunction(slug => document.querySelector('#taarn').dataset.fokus === slug, lowest.slug, {
      timeout: 15000,
    })
    .catch(() => {});
  check(label + ' one step down is back', (await attr(page, 'fokus')) === lowest.slug);

  await page.click('#til-toppen');
  await page.waitForFunction(
    () =>
      Number(document.querySelector('#taarn').dataset.slot) >
      Number(document.querySelector('#taarn').dataset.top) - 0.2,
    null,
    { timeout: 60000 },
  );
  check(
    label + ' the second button now says Gå ned',
    (await page.locator('#til-toppen').textContent()) === 'Gå ned',
  );
  check(
    label + ' step up is off at the top',
    (await page.locator('#trin-op').getAttribute('aria-disabled')) === 'true',
  );
  await shot(page, 'toppen');
  await page.click('#til-toppen');
  await page.waitForFunction(
    () => Number(document.querySelector('#taarn').dataset.slot) < 0.3,
    null,
    { timeout: 60000 },
  );
  check(
    label + ' Gå ned walks back to the door',
    (await page.locator('#til-toppen').textContent()) === 'Til toppen',
  );

  await page.click('#forklaring-knap');
  await page.waitForTimeout(300);
  const items = await page.locator('#forklaring-liste li').count();
  check(
    label + ' the legend opens with eight rows',
    (await page.locator('#forklaring').isVisible()) && items === 8,
    String(items),
  );
  check(
    label + ' every row has a drawing and a line',
    (await page.locator('#forklaring-liste li svg').count()) === 8 &&
      (await page.locator('#forklaring-liste li p').allTextContents()).every(
        text => text.length > 20,
      ),
  );
  check(
    label + ' the button says it is open',
    (await page.locator('#forklaring-knap').getAttribute('aria-expanded')) === 'true',
  );
  await shot(page, 'forklaring');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  check(label + ' Esc closes the legend', !(await page.locator('#forklaring').isVisible()));

  await quiet(page, label + ' walk and legend');
  await context.close();
};

const deepLinkSuite = async (browser, label, options, shot, data) => {
  const { niches } = data;
  const { context, page } = await openTower(browser, BASE, { device: options });
  const target = niches.find(niche => niche.slug === 'berta') || niches[niches.length - 1];
  await ready(page, BASE, `#${target.slug}`);
  await page.waitForTimeout(800);
  check(label + ' deep link opens at the niche', (await attr(page, 'fokus')) === target.slug);
  check(
    label + ' deep link opens its card',
    (await page.locator('#sted').isVisible()) &&
      (await page.locator('#k-navn').textContent()) === target.name,
  );
  check(
    label + ' the hash stays',
    (await page.evaluate(() => location.hash)) === `#${target.slug}`,
  );
  await page.evaluate(() => window.bolletaarn.page.closeCard());
  await page.click('#trin-ned');
  await page.waitForTimeout(2500);
  const slug = await attr(page, 'fokus');
  check(
    label + ' walking out changes the hash',
    slug !== target.slug && (await page.evaluate(() => location.hash)) === `#${slug}`,
    slug,
  );
  await page.goto(`${BASE}/robots.txt`);
  await page.goto(`${BASE}/taarnet/#ikke-et-sted`);
  await page.waitForTimeout(1500);
  check(
    label + ' an unknown link opens the door with no card',
    !(await page.locator('#sted').isVisible()) && (await attr(page, 'fokus')) === '',
  );
  await page.goto(`${BASE}/robots.txt`);
  await page.goto(`${BASE}/taarnet/#%E0%A4%A`);
  await page.waitForTimeout(1500);
  check(label + ' a broken link opens the door too', (await attr(page, 'nicher')) !== '0');
  await quiet(page, label + ' deep link');
  await context.close();
};

await onBothScreens(async (browser, label, options, shot) => {
  await searchSuite(browser, label, options, shot);
  await walkSuite(browser, label, options, shot, data);
  await deepLinkSuite(browser, label, options, shot, data);
});
finish();

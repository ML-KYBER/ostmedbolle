import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { onGalaxyScreens, openGalaxy, ready } from '../../../support/galaxy/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();

const fallbackContent = async (page, label) => {
  const list = page.locator('#uden-webgl');
  check(label + ' fallback list shown', await list.isVisible());
  check(label + ' fallback text', (await list.textContent()).includes('Galaksen kræver WebGL'));
  check(
    label + ' fallback links to map',
    (await list.locator('.fald-top a').getAttribute('href')).endsWith('/kort/'),
  );
  const { cards, rings, places } = await page.evaluate(async () => {
    const { steder } = await import('/assets/js/places/place-data.js');
    const link = (card, start) => card.querySelector(`a[href^="${start}"]`)?.getAttribute('href');
    return {
      cards: [...document.querySelectorAll('.fald-kort')].map(card => ({
        slug: card.id.slice(2),
        map: link(card, '/kort/#'),
        tower: link(card, '/taarnet/#'),
      })),
      rings: [...document.querySelectorAll('#fald-ringe > section')].map(ring => ({
        name: ring.querySelector('h3').textContent,
        places: ring.querySelectorAll('.fald-kort').length,
      })),
      places: steder.filter(({ besog }) => besog[0].bmo != null).map(({ slug }) => slug),
    };
  });
  check(
    label + ' fallback holds a card for every place',
    cards
      .map(({ slug }) => slug)
      .sort()
      .join() === places.sort().join(),
    `${cards.length} of ${places.length}`,
  );
  check(
    label + ' fallback cards link to the map and the tower',
    cards.every(
      ({ slug, map, tower }) => map === `/kort/#${slug}` && tower === `/taarnet/#${slug}`,
    ),
  );
  check(
    label + ' fallback is told ring by ring',
    rings.length > 8 && rings.every(ring => ring.name && ring.places > 0),
    JSON.stringify(rings.slice(0, 4)),
  );
  check(
    label + ' fallback drawing has a dot for every place',
    (await list.locator('#fald-galakse svg circle').count()) === places.length + rings.length + 1,
  );
  check(
    label + ' fallback keeps the cookie link',
    await list.locator('.fod [data-samtykke]').isVisible(),
  );
};

const fallbackBehaviour = async (page, label, errors) => {
  await page.goto(`${BASE}/`);
  await page.goto(`${BASE}/galaksen/#hart`);
  await page.waitForSelector('#n-hart');
  check(
    label + ' fallback: a linked place is shown at once',
    await page.evaluate(() => {
      const { top, bottom } = document.querySelector('#n-hart').getBoundingClientRect();
      return document.activeElement.id === 'n-hart' && top >= 0 && bottom <= innerHeight;
    }),
  );
  check(
    label + ' fallback hides the scene and the sheets',
    !(await page.locator('#galakse').isVisible()) && !(await page.locator('.bund').isVisible()),
  );
  check(label + ' lost-context card stays hidden', !(await page.locator('#tabt').isVisible()));
  const toggle = page.locator('.sm-knap');
  check(label + ' menu button is there', await toggle.isVisible());
  await toggle.click();
  await page.waitForTimeout(300);
  check(
    label + ' menu opens with its entries',
    (await page.locator('.sm-kort a').count()) >= 5 &&
      (await toggle.getAttribute('aria-expanded')) === 'true',
  );
  await page.keyboard.press('Escape');
  check(
    label + ' menu closes with Escape',
    (await toggle.getAttribute('aria-expanded')) === 'false',
  );
  check(
    label + ' fallback: no content policy violations',
    (await page.evaluate(() => window.__violations)).length === 0,
  );
  check(label + ' fallback: no page errors', errors.length === 0, errors.join(' / '));
};

await onGalaxyScreens(async (browser, label, options) => {
  if (label.includes('Pixel')) return;
  const bare = await openGalaxy(browser, BASE, options, { noWebgl: true });
  await ready(bare.page, BASE);
  await fallbackContent(bare.page, `${label} without WebGL`);
  await fallbackBehaviour(bare.page, `${label} without WebGL`, bare.errors);
  await bare.context.close();
});
finish();

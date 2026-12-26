import { rectOf, overlaps } from '../../../support/geometry.mjs';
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

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const grade = value => value.toFixed(1).replace('.', ',');

const cardChecks = async (page, label, niche) => {
  const card = page.locator('#sted');
  check(label + ' card is open', await card.isVisible());
  check(label + ' card name', (await page.locator('#k-navn').textContent()) === niche.name);
  check(label + ' card district', (await page.locator('#k-by').textContent()) === niche.area);
  check(
    label + ' card total',
    (await page.locator('#k-score').textContent()) === `BMO-score ${grade(niche.total)}`,
  );
  const grades = await page.locator('.karakterer strong').allTextContents();
  check(
    label + ' card three grades',
    grades.length === 3 &&
      grades[0] === (Number.isFinite(niche.bun) ? grade(niche.bun) : 'ikke oplyst') &&
      grades[1] === (Number.isFinite(niche.butter) ? grade(niche.butter) : 'ikke oplyst') &&
      grades[2] === (Number.isFinite(niche.cheese) ? grade(niche.cheese) : 'ikke oplyst'),
    grades.join('|'),
  );
  check(
    label + ' card cheese',
    (await page.locator('#k-ost').textContent()) === (niche.cheeseType ?? 'ikke oplyst'),
  );
  const price = await page.locator('#k-pris').textContent();
  check(
    label + ' card price',
    niche.price == null ? price === 'ikke oplyst' : price === `${niche.price} kr.`,
    price,
  );
  check(
    label + ' card date',
    /^\d{1,2}\. [a-zæøå]+ \d{4}$/.test(await page.locator('#k-dato').textContent()),
  );
  check(label + ' card closed tag', (await page.locator('#k-lukket').isVisible()) === niche.closed);
  const earlier = await page.locator('#k-tidligere li').count();
  check(label + ' card earlier visits', earlier === niche.earlier.length, String(earlier));
  check(
    label + ' link to the map',
    (await page.locator('#k-kort').getAttribute('href')) === `/kort/#${niche.slug}`,
  );
  check(
    label + ' link to the galaxy',
    (await page.locator('#k-galakse').getAttribute('href')) === `/galaksen/#${niche.slug}`,
  );
  const review = page.locator('#k-anmeldelse');
  check(
    label + ' link to the post',
    (await review.getAttribute('href')) === niche.link &&
      (await review.getAttribute('target')) === '_blank' &&
      /noopener/.test(await review.getAttribute('rel')),
  );
  check(
    label + ' card is in the hash and on the stage',
    (await attr(page, 'kort')) === niche.slug && (await attr(page, 'fokus')) === niche.slug,
  );
};

const plateOfNiche = async (page, name1, niche, phone) => {
  await jump(page, niche.index);
  const plate = page.locator('#plade');

  check(name1 + ' plate is shown', await plate.isVisible());
  check(
    name1 + ' plate holds the place and the total',
    (await page.locator('#plade-navn').textContent()) === niche.name &&
      (await page.locator('#plade-score').textContent()) === grade(niche.total),
  );
  const box = await rectOf(page, '#plade');
  const size = page.viewportSize();
  if (phone)
    check(
      name1 + ' plate stands in the calm lowest fifth',
      box.top >= size.height * 0.74 && box.bottom <= size.height,
      JSON.stringify(box),
    );
  else {
    const walkerX = size.width / 2;
    check(
      name1 + ' plate stands near him',
      Math.abs((box.left + box.right) / 2 - walkerX) < 140 &&
        box.top > size.height * 0.55 &&
        box.top < size.height * 0.85,
      JSON.stringify(box),
    );
  }
  return plate;
};

const cardBesideBun = async (page, shot, { name1, niche, file, plate }) => {
  const size = page.viewportSize();
  await shot(page, 'plade-' + file);
  await plate.click();
  await page.waitForTimeout(700);
  await cardChecks(page, name1, niche);
  const card = await rectOf(page, '#sted');
  const focus = await page.evaluate(i => window.bolletaarn.scene.screenOf(i), niche.index);
  const lifted = await page.evaluate(() => document.querySelector('#taarn').style.transform);
  const reach = focus.scale * 0.28;
  const bunBox = { top: focus.y - reach, bottom: focus.y + reach };
  const shift = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(lifted);
  const dy = shift ? Number(shift[2]) : 0;
  const dx = shift ? Number(shift[1]) : 0;
  const seen = {
    left: focus.x + dx - reach,
    right: focus.x + dx + reach,
    top: bunBox.top + dy,
    bottom: bunBox.bottom + dy,
  };
  check(
    name1 + ' the bun stays in sight beside the card',
    !overlaps(seen, card) && seen.top > 60 && seen.left > 0 && seen.right < size.width,
    JSON.stringify({ seen, card }),
  );
  await shot(page, 'kort-' + file);
  return card;
};

const closeTheCard = async (page, name1, card, phone) => {
  if (phone) {
    const close = await rectOf(page, '#luk');
    check(
      name1 + ' the cross sits on the card corner',
      close && Math.abs(close.right - card.right) < 24 && Math.abs(close.top - card.top) < 26,
      JSON.stringify({ close, card }),
    );
    await page.click('#luk');
  } else {
    check(name1 + ' no cross on a computer', !(await page.locator('#luk').isVisible()));
    await page.keyboard.press('Escape');
  }
  await page.waitForTimeout(250);
  check(name1 + ' the card closes', !(await page.locator('#sted').isVisible()));
  check(name1 + ' the plate is back', await page.locator('#plade').isVisible());
};

const fourNiches = async (page, shot, { label, niches, phone }) => {
  const lowest = niches[0];
  const highest = niches[niches.length - 1];
  const twoVisits = niches.find(niche => niche.earlier.length);
  const closed = niches.find(niche => niche.closed);
  const look = [
    ['lowest', lowest, 'laveste'],
    ['highest', highest, 'hoejeste'],
    ['two visits', twoVisits, 'to-besog'],
    ['closed', closed, 'lukket'],
  ];
  for (const [name, niche, file] of look) {
    const name1 = `${label} ${name}`;
    const plate = await plateOfNiche(page, name1, niche, phone);
    const card = await cardBesideBun(page, shot, { name1, niche, file, plate });
    await closeTheCard(page, name1, card, phone);
  }
};

const tapOutside = async (page, label, { niches, phone }) => {
  const [lowest] = niches;
  await jump(page, lowest.index);
  await page.locator('#plade').click();
  await page.waitForTimeout(400);
  const outside = phone ? { x: 60, y: 160 } : { x: 60, y: 520 };
  await page.mouse.click(outside.x, outside.y);
  await page.waitForTimeout(400);
  check(label + ' a tap outside closes the card', !(await page.locator('#sted').isVisible()));
};

const nicheSuite = async (browser, label, options, shot, data) => {
  const { niches, expected } = data;
  const phone = options.isMobile || false;
  const { context, page } = await openTower(browser, BASE, { device: options });
  const webgl = await ready(page, BASE);
  check(label + ' WebGL is on', webgl);
  if (!webgl) return context.close();

  check(
    label + ' as many niches as places',
    (await attr(page, 'nicher')) === String(expected) && niches.length === expected,
    `${await attr(page, 'nicher')} / ${expected}`,
  );
  check(
    label + ' the screen reader list holds every niche',
    (await page.locator('#alle li').count()) === expected,
  );
  const hidden = await rectOf(page, '#alle');
  check(label + ' the list is not seen', hidden.width <= 2 && hidden.height <= 2);
  check(
    label + ' robots meta keeps the page out',
    (await page.locator('meta[name=robots]').getAttribute('content')) === 'noindex',
  );
  check(
    label + ' the title says Bolletårnet',
    (await page.locator('h1').textContent()) === 'Bolletårnet',
  );
  check(
    label + ' the start shows no plate at the door',
    !(await page.locator('#plade').isVisible()),
  );
  check(
    label + ' step down is off at the door',
    (await page.locator('#trin-ned').getAttribute('aria-disabled')) === 'true',
  );
  await shot(page, 'start');

  await fourNiches(page, shot, { label, niches, phone });
  await tapOutside(page, label, { niches, phone });
  await quiet(page, label + ' niches and card');
  await context.close();
};

await onBothScreens(async (browser, label, options, shot) => {
  await nicheSuite(browser, label, options, shot, data);
});
finish();

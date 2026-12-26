import { chromium, webkit } from '../../../support/browsers.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  DESK,
  PHONE,
  atGate,
  finger,
  inGame,
  loadStreet,
  openStreet,
  ranIn,
  settle,
  where,
} from '../../../support/flugt-street.mjs';

const BASE = await siteAddress();
const { check, begin, finish } = createSuite();
const chrome = await chromium.launch();
const safari = await webkit.launch();

const inTheMouth = () => document.documentElement.classList.contains('afgrund-ind');
const atTheSign = at => !at.inside && Math.abs(at.walker - at.sign) < 3;

/** From the gate, does `how` and checks that it ends in the cave mouth. */
const enteredBy = async (page, way, how) => {
  const which = way && `${way}: `;
  await atGate(page);
  const before = await where(page);
  check(`${which}starts at the gate`, Math.abs(before.walker - before.gate) < 2, before);
  check(
    `${which}the arrow at the gate reads Gå videre`,
    before.label === 'Gå videre',
    before.label,
  );
  await how();
  const done = await ranIn(page, 9000);
  const after = await where(page);
  check(`${which}ends in the cave mouth`, done && Math.abs(after.walker - after.mouth) < 3, after);
  check(`${which}the right arrow is gone at the mouth`, after.next.includes('skjult'), after.next);
  check(
    `${which}the dusk is deepest at the mouth`,
    Math.abs(after.dusk - 0.93) < 0.005,
    after.dusk,
  );
};

const heldKey = page =>
  enteredBy(page, 'held ArrowRight', async () => {
    await page.keyboard.down('ArrowRight');
    const ran = await page
      .waitForFunction(
        () => document.querySelector('.bollenaut').classList.contains('loeber'),
        null,
        { timeout: 6000 },
      )
      .then(() => true)
      .catch(() => false);
    check('he breaks into a run before the mouth', ran);
    await page.waitForTimeout(4000);
    await page.keyboard.up('ArrowRight');
  });

const heldButton = page =>
  enteredBy(page, 'held arrow button', async () => {
    const box = await page.locator('.gade-pil.hoejre').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(5000);
    await page.mouse.up();
  });

const tappedKey = async page => {
  await atGate(page);
  await page.keyboard.press('ArrowRight');
  await settle(page);
  const one = await where(page);
  check('a tap of ArrowRight at the gate walks to the signpost', atTheSign(one), one);
  await page.keyboard.press('ArrowRight');
  check('a tap from the signpost runs him in', await ranIn(page));
};

const clickedArrow = async page => {
  await atGate(page);
  await page.locator('.gade-pil.hoejre').click();
  await settle(page);
  const one = await where(page);
  check('a click on the arrow at the gate walks to the signpost', atTheSign(one), one);
  await enteredBy(page, 'signpost click', () => page.locator('.flugt-skilt').click());
};

const byTab = async page => {
  await atGate(page);
  await page.focus('.skygge-port');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await settle(page);
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => document.activeElement?.className || '');
  check('Tab reaches the signpost after the gate', focused === 'flugt-skilt', focused);
  await settle(page);
  const one = await where(page);
  check('focus on the signpost walks there', Math.abs(one.walker - one.sign) < 3, one);
  await page.keyboard.press('Enter');
  check('Enter on the signpost runs him in', await ranIn(page));
};

const atTheEnd = async ({ troubles, violations, close }) => {
  check('no page errors', troubles.length === 0, troubles);
  const refused = await violations();
  check('no violations', refused.length === 0, refused);
  await close();
};

begin('walk in desk');
for (const way of [heldKey, heldButton, tappedKey, clickedArrow, byTab]) {
  const visit = await openStreet(chrome, BASE, DESK);
  await loadStreet(visit.page, BASE);
  await way(visit.page);
  check('ends in the game', await inGame(visit.page));
  await atTheEnd(visit);
}

{
  begin('walk in iphone');
  const visit = await openStreet(safari, BASE, PHONE);
  const { page } = visit;
  await loadStreet(page, BASE);
  await atGate(page);
  const gate = await where(page);
  check(
    'the arrow reads Gå videre at the gate',
    gate.label === 'Gå videre' && !gate.next.includes('skjult'),
    gate,
  );
  await page.locator('.gade-pil.hoejre').tap();
  await settle(page);
  const one = await where(page);
  check('a tap on the arrow walks to the signpost', atTheSign(one), one);
  await page.locator('.flugt-skilt').tap();
  check('a tap on the signpost runs him in', await ranIn(page));
  check('ends in the game', await inGame(page));
  await atTheEnd(visit);
}

const pull = async (page, hand) => {
  await hand.down(340);
  for (let i = 1; i <= 30; i++) {
    await hand.move(340 - i * 10);
    await page.waitForTimeout(24);
  }
  await page.waitForTimeout(200);
  await hand.up();
  await page.waitForTimeout(300);
};

{
  begin('walk in drag');
  const { context, page, troubles, close } = await openStreet(chrome, BASE, PHONE);
  await loadStreet(page, BASE);
  const hand = await finger(context, page);
  await enteredBy(page, '', async () => {
    for (let round = 0; round < 8 && !(await page.evaluate(inTheMouth)); round++)
      await pull(page, hand);
  });
  check('ends in the game', await inGame(page));
  check('no page errors', troubles.length === 0, troubles);
  await close();
}

await chrome.close();
await safari.close();
finish();

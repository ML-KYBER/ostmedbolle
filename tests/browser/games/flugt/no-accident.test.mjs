import { chromium } from '../../../support/browsers.mjs';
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
  settle,
  where,
} from '../../../support/flugt/street.mjs';

const BASE = await siteAddress();
const TRIES = 10;
const { check, begin, finish } = createSuite();
const chrome = await chromium.launch();

// A trackpad fling: one big step and seventy that die away.
const fling = async page => {
  await page.mouse.move(700, 500);
  for (let i = 0; i < 70; i++) {
    await page.mouse.wheel(Math.max(1, 120 * Math.pow(0.95, i)), 0);
    await page.waitForTimeout(12);
  }
};

const flings = async page => {
  for (let n = 0; n < TRIES; n++) {
    await atGate(page);
    await fling(page);
    await settle(page);
    const after = await where(page);
    check(
      `try ${n}: the fling ends at the signpost at most, no game`,
      !after.inside && after.walker <= after.sign + 2 && after.walker > after.gate,
      after,
    );
  }
};

const fastWheel = async page => {
  await atGate(page);
  await page.mouse.move(700, 500);
  for (let i = 0; i < 20; i++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(100);
  }
  await settle(page);
  const notch = await where(page);
  check(
    'a fast spin of the wheel stops at the signpost',
    !notch.inside && Math.abs(notch.walker - notch.sign) < 3,
    notch,
  );
};

const releasedKey = async page => {
  await atGate(page);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(700);
  await page.keyboard.up('ArrowRight');
  await settle(page);
  const coast = await where(page);
  check(
    'letting go of the key never carries him past the signpost',
    !coast.inside && coast.walker <= coast.sign + 2,
    coast,
  );
};

const newNotch = async page => {
  await atGate(page);
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 100);
  await settle(page);
  await page.waitForTimeout(400);
  await page.mouse.wheel(0, 100);
  check('a new notch at the signpost goes in', await inGame(page));
};

const swipe = async (page, hand) => {
  await hand.down(330);
  for (let i = 1; i <= 6; i++) {
    await hand.move(330 - i * 45);
    await page.waitForTimeout(16);
  }
  await hand.up();
};

{
  begin('fling desk');
  const { page, troubles, close } = await openStreet(chrome, BASE, DESK);
  await loadStreet(page, BASE);
  await flings(page);
  await fastWheel(page);
  await releasedKey(page);
  await newNotch(page);
  check('no page errors', troubles.length === 0, troubles);
  await close();
}

{
  begin('swipe phone');
  const { context, page, troubles, close } = await openStreet(chrome, BASE, PHONE);
  await loadStreet(page, BASE);
  const hand = await finger(context, page);
  for (let n = 0; n < TRIES; n++) {
    await atGate(page);
    await swipe(page, hand);
    await settle(page);
    const after = await where(page);
    check(
      `try ${n}: a let-go swipe from the gate stops before the mouth`,
      !after.inside && after.walker <= after.sign + 2,
      after,
    );
  }
  await page.evaluate(() => (location.hash = '#bolleflugten'));
  await page.waitForTimeout(300);
  await settle(page);
  await swipe(page, hand);
  check('a swipe from the signpost goes in', await inGame(page));
  check('no page errors', troubles.length === 0, troubles);
  await close();
}

await chrome.close();
finish();

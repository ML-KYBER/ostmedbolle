import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { noWebGL } from '../no-webgl.mjs';
import { RESULTS } from '../paths.mjs';
import { PHONE, onBothScreens as onScreens } from '../screens.mjs';
import { openVisitor } from '../visitor.mjs';

export const SHOTS = path.join(RESULTS, 'tower');
export const NIGHT = { 'bmo-mode': 'dark' };
export const HAT = { 'bmo-hat': 'viking', 'bmo-hatte': JSON.stringify(['viking']) };

const visitors = new WeakMap();

/** A visitor's empty page. `stubs` are scripts from stubs.mjs, `seeds` what is stored already. */
export const openTower = async (browser, address, options = {}) => {
  const { device, seeds, stubs = [], noWebgl = false } = options;
  const visitor = await openVisitor(browser, address, { device, store: seeds });
  for (const stub of stubs) await visitor.context.addInitScript(stub);
  if (noWebgl) await visitor.context.addInitScript(noWebGL);
  visitors.set(visitor.page, visitor);
  return visitor;
};

export const quietCheck = check => async (page, name) => {
  const { violations, troubles } = visitors.get(page);
  const broken = await violations();
  check(`${name}: no policy violations`, broken.length === 0, broken.join(' / '));
  check(`${name}: no page errors`, troubles.length === 0, troubles.join(' / '));
};

export const ready = async (page, address, hash = '') => {
  await page.goto(`${address}/taarnet/${hash}`);
  await page.waitForFunction(
    () =>
      Number(document.querySelector('#taarn')?.dataset.nicher) > 0 ||
      !document.querySelector('#uden-webgl').hidden,
    null,
    { timeout: 40000 },
  );
  await page.waitForTimeout(600);
  return Number(await page.locator('#taarn').getAttribute('data-nicher')) > 0;
};

export const attr = (page, name) => page.locator('#taarn').getAttribute(`data-${name}`);

export const jump = async (page, index) => {
  await page.evaluate(i => {
    const tower = window.bolletaarn;
    tower.walker.goTo(tower.layout.slotOf(i), { instant: true });
  }, index);
  await page.waitForFunction(i => window.bolletaarn.page.focusIndex === i, index, {
    timeout: 8000,
  });
  await page.waitForTimeout(250);
};

export const toTop = async page => {
  await page.evaluate(() => {
    const tower = window.bolletaarn;
    tower.walker.goTo(tower.layout.topSlot, { instant: true });
  });
  await page.waitForFunction(
    () => window.bolletaarn.scene.progress === window.bolletaarn.layout.topSlot,
    null,
    { timeout: 8000 },
  );
  await page.waitForTimeout(700);
};

const pictures = suffix => async (page, name, fast) => {
  if (!fast) await page.waitForTimeout(450);
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}-${suffix}.png`) });
  await sleep(150);
};

/** Runs the same promises on both screens; `shot` names its pictures after the screen. */
export const onBothScreens = run =>
  onScreens((browser, label, device) =>
    run(browser, label, device, pictures(device === PHONE ? 'iphone' : 'desk')),
  );

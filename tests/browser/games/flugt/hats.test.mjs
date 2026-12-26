import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { RESULTS } from '../../../support/paths.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { crashed, openGame, startRun } from '../../../support/flugt-game.mjs';
import { DESK } from '../../../support/flugt-street.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'flugt');
const HATS = ['fest', 'bager', 'nisse', 'viking', 'ost', 'krone'];
const POSES = [
  ...[1, 2, 3, 4, 5, 6].map(n => `loeb-${n}`),
  'hop-op',
  'hop-ned',
  'flyv-1',
  'flyv-2',
  'stoed',
  'fald',
];
const SIDEWAYS = [
  [844, 390],
  [667, 375],
];

const { check, begin, finish } = createSuite();

const wearing = hat => (hat ? { 'bmo-ostebank': '1000', 'bmo-hatte': [hat], 'bmo-hat': hat } : {});

/** All poses side by side, as a picture and as a sum of its pixels. */
const drawStrip = (page, hat) =>
  page.evaluate(
    async ({ hat, poses }) => {
      const [{ drawRunner }, { camera, fitCamera }, { bakeSheets }] = await Promise.all([
        import('/assets/js/flugt/actors.js'),
        import('/assets/js/flugt/camera.js'),
        import('/assets/js/flugt/sprites.js'),
      ]);
      const saved = { ...camera };
      await bakeSheets(100);
      fitCamera(1200, 300);
      const canvas = document.createElement('canvas');
      canvas.width = poses.length * 220;
      canvas.height = 300;
      const context = canvas.getContext('2d');
      context.fillStyle = '#3a3550';
      context.fillRect(0, 0, canvas.width, canvas.height);
      camera.u = 100;
      poses.forEach((name, i) => {
        Object.assign(camera, { ox: 110 + i * 220, x: 0, gy: 230 });
        drawRunner(context, { name, tilt: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 }, false, hat);
      });
      Object.assign(camera, saved);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4)
        sum = (sum * 31 + data[i] + data[i + 1] * 3 + data[i + 2] * 7) >>> 0;
      return { url: canvas.toDataURL('image/png'), sum };
    },
    { hat, poses: POSES },
  );

/** For each pose, how many pixels the hat changes. */
const changedByHat = (page, hat) =>
  page.evaluate(
    async ({ hat, poses }) => {
      const [{ drawRunner }, { camera }] = await Promise.all([
        import('/assets/js/flugt/actors.js'),
        import('/assets/js/flugt/camera.js'),
      ]);
      const pixels = (name, worn) => {
        const canvas = document.createElement('canvas');
        canvas.width = 200;
        canvas.height = 300;
        const context = canvas.getContext('2d');
        Object.assign(camera, { u: 100, ox: 100, x: 0, gy: 230 });
        drawRunner(context, { name, tilt: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 }, false, worn);
        return context.getImageData(0, 0, 200, 300).data;
      };
      return poses.map(name => {
        const bare = pixels(name, null);
        const dressed = pixels(name, hat);
        let changed = 0;
        for (let i = 0; i < bare.length; i += 4)
          if (bare[i + 3] !== dressed[i + 3] || bare[i] !== dressed[i]) changed++;
        return changed;
      });
    },
    { hat, poses: POSES },
  );

const bareStrip = async chrome => {
  const { page, close } = await openGame(chrome, BASE, DESK);
  const bare = await drawStrip(page, null);
  const again = await drawStrip(page, undefined);
  check('no hat: drawing is the same with null and undefined', bare.sum === again.sum);
  await close();
  return bare;
};

const oneHat = async (chrome, hat, bare) => {
  begin(hat);
  const { page, troubles, close } = await openGame(chrome, BASE, DESK, { store: wearing(hat) });
  const worn = await page.evaluate(async () =>
    (await import('/assets/js/kiosk/hats.js')).wornHat(),
  );
  check('worn in storage', worn === hat, worn);
  const strip = await drawStrip(page, hat);
  fs.writeFileSync(
    path.join(SHOTS, `strip-${hat}.png`),
    Buffer.from(strip.url.split(',')[1], 'base64'),
  );
  check('strip differs from no hat', strip.sum !== bare.sum);
  const changed = await changedByHat(page, hat);
  check(
    'drawn on every frame',
    changed.every(count => count > 400),
    changed,
  );
  check('page errors', !troubles.length, troubles);
  await close();
};

const scoreOfSeed = () =>
  Promise.all([import('/assets/js/games/sim/flugt.js'), import('/__flugt_bot.mjs')]).then(
    ([sim, bot]) => {
      const game = sim.create({ seed: 4242 });
      const brain = bot.createBot(sim);
      for (let i = 0; i < 6000 && !game.over; i++) {
        for (const code of brain.decide(game)) game.input(code);
        game.step();
      }
      return game.score;
    },
  );

// On a phone the same game is computed with and without a hat, then played for a while.
const onThePhone = async (safari, hat) => {
  const name = hat ?? 'none';
  const { page, troubles, close } = await openGame(safari, BASE, devices['iPhone 13'], {
    store: wearing(hat),
  });
  const score = await page.evaluate(scoreOfSeed);
  await startRun(page);
  await page.evaluate(() => (window.__pilot.on = true));
  await page.waitForTimeout(12000);
  check(`hat ${name}: no page errors`, !troubles.length, troubles);
  await page.screenshot({ path: path.join(SHOTS, `run-${name}-iphone.png`) });
  await close();
  return score;
};

/** True when a thumb can scroll the card: something around the button scrolls up and down. */
const scrollable = button => {
  for (let box = button.parentElement; box; box = box.parentElement)
    if (
      box.scrollHeight > box.clientHeight &&
      ['auto', 'scroll'].includes(getComputedStyle(box).overflowY)
    )
      return true;
  return false;
};

const inView = locator =>
  locator.evaluate(element => {
    const box = element.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth;
  });

const sideways = async (safari, [width, height]) => {
  const device = { ...devices['iPhone 13'], viewport: { width, height }, hasTouch: true };
  const { page, close } = await openGame(safari, BASE, device);
  await startRun(page);
  await crashed(page, 60000);
  await page.waitForSelector('.over:not([hidden]) .again');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(SHOTS, `over-${width}x${height}.png`) });
  const again = await inView(page.locator('.over .again'));
  const back = page.locator('.over .back');
  const reachable = (await inView(back)) || (await back.evaluate(scrollable));
  await back.scrollIntoViewIfNeeded();
  const after = await inView(back);
  check(
    `${width}x${height}: Spil igen in view, the card scrolls to Hjem til byen`,
    again && reachable && after,
    { again, reachable, after },
  );
  await close();
};

fs.mkdirSync(SHOTS, { recursive: true });
const chrome = await chromium.launch();
const bare = await bareStrip(chrome);
for (const hat of HATS) await oneHat(chrome, hat, bare);
await chrome.close();

begin('on the phone');
const safari = await webkit.launch();
const bareScore = await onThePhone(safari, null);
const crownScore = await onThePhone(safari, 'krone');
check('same score with and without a hat', bareScore === crownScore && bareScore > 0, [
  bareScore,
  crownScore,
]);
for (const size of SIDEWAYS) await sideways(safari, size);
await safari.close();
finish();

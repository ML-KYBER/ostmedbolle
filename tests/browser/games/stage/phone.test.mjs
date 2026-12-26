import fs from 'node:fs';
import path from 'node:path';
import { webkit, devices } from '../../../support/browsers.mjs';
import { RESULTS } from '../../../support/paths.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { checkBoard, checkFrameTimes } from '../../../support/games/stage-drawing.mjs';
import { openArcade, quitToMenu, scene, startGame } from '../../../support/games/stage-page.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'stage');
const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud'];
const PHONES = [
  ['iphone13', devices['iPhone 13']],
  ['iphonese', devices['iPhone SE']],
];

const { check, finish } = createSuite();

const fullScreen = (s, id, label) => {
  check(`${label}: full screen, no frame`, !s.framed && !s.scene && !s.screen);
  check(
    `${label}: pause and sound fully on screen`,
    s.pause.top >= 0 && s.sound.top >= 0 && s.pause.left >= 0,
    `${s.pause.top} ${s.sound.top}`,
  );
  check(
    `${label}: stage is the window`,
    s.stage.x === 0 &&
      s.stage.y === 0 &&
      s.stage.scale === 1 &&
      s.stage.width === s.win.w &&
      s.stage.height === s.win.h,
  );
  if (id === 'fang')
    check(`${label}: Fang plays on the window size`, s.sim.w === Math.max(300, s.win.w));
};

const evening = async (browser, name, device, dark) => {
  const { page, troubles, violations, close } = await openArcade(browser, BASE, device, dark);
  const tag = `${name}${dark ? ' dark' : ''}`;
  for (const id of GAMES) {
    const label = `${tag} ${id}`;
    await startGame(page, id);
    const early = await scene(page);
    if (id === 'ost' && early.hint)
      check(`${label}: no height marker under the hint`, early.sim.layers + 5 < 10);
    await page.waitForTimeout(600);
    const s = await scene(page);
    await page.screenshot({
      path: path.join(SHOTS, `${name}-${dark ? 'nat' : 'dag'}-${id}.png`),
    });
    if (id === 'slange' || id === 'brud') await checkBoard(check, page, id, label, dark);
    if (id === 'fang' || id === 'ost') await checkFrameTimes(check, page, label);
    fullScreen(s, id, label);
    await page.evaluate(() => document.querySelector('.x').click());
    await quitToMenu(page);
  }
  const refused = await violations();
  check(`${tag}: no policy violations`, refused.length === 0, refused);
  check(`${tag}: no page errors`, troubles.length === 0, troubles);
  await close();
};

fs.mkdirSync(SHOTS, { recursive: true });
const browser = await webkit.launch();
for (const [name, device] of PHONES)
  for (const dark of [false, true]) await evening(browser, name, device, dark);
await browser.close();
finish();

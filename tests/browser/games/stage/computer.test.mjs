import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit } from '../../../support/browsers.mjs';
import { RESULTS } from '../../../support/paths.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  checkBoard,
  checkFrameTimes,
  checkLives,
  checkLostLife,
  outsideInk,
} from '../../../support/games/stage-drawing.mjs';
import { openArcade, quitToMenu, scene, startGame } from '../../../support/games/stage-page.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'stage');
const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud'];
const SIZES = [
  [1280, 720],
  [1517, 784],
  [1920, 1080],
];
// The night is looked at on one size.
const NIGHT_WIDTH = 1517;
// On this size the window is made larger in the middle of every game.
const RESIZED_WIDTH = 1280;

const { check, finish } = createSuite();
const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;

const inside = (inner, outer, slack = 1) =>
  inner.left >= outer.left - slack &&
  inner.top >= outer.top - slack &&
  inner.right <= outer.right + slack &&
  inner.bottom <= outer.bottom + slack;

const toScreen = ({ stage }, x, y) => [stage.x + x * stage.scale, stage.y + y * stage.scale];

const PROBES = {
  async fang(page, s, label) {
    await page.mouse.move(...toScreen(s, 300, s.sim.plate.y));
    await page.waitForTimeout(400);
    const after = await scene(page);
    check(
      `${label}: the mouse puts the plate under the pointer`,
      near(after.sim.plate.x, 300, 4),
      after.sim.plate.x,
    );
  },
  async brud(page, s, label) {
    const target = s.sim.fw * 0.3;
    const fit = Math.min(944 / s.sim.fw, 698 / s.sim.fh);
    const fieldX = (960 - s.sim.fw * fit) / 2;
    await page.mouse.move(...toScreen(s, fieldX + target * fit, 600));
    await page.waitForTimeout(500);
    const after = await scene(page);
    check(
      `${label}: the mouse puts the paddle under the pointer`,
      near(after.sim.pad.x, target, 6),
      `${after.sim.pad.x} vs ${target}`,
    );
  },
  async slange(page, s, label) {
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(300);
    const after = await scene(page);
    check(`${label}: the arrow key turns the snake`, after.sim.dir[1] === -1, after.sim.dir);
  },
  async ost(page, s, label) {
    await page.waitForTimeout(400);
    await page.keyboard.press(' ');
    await page.waitForTimeout(600);
    const after = await scene(page);
    check(
      `${label}: space drops the slice`,
      after.sim.layers > s.sim.layers,
      `${s.sim.layers} to ${after.sim.layers}`,
    );
  },
  async vende(page, s, label) {
    const card = s.cards[5];
    await page.mouse.click((card.left + card.right) / 2, (card.top + card.bottom) / 2);
    await page.waitForTimeout(300);
    const after = await scene(page);
    check(
      `${label}: a click turns the card under the pointer`,
      after.sim.cards[5] === true,
      after.sim.cards,
    );
  },
};

const checkScreen = (s, label) => {
  const { screen } = s;
  check(`${label}: framed`, s.framed && s.scene);
  check(`${label}: logical stage 960 by 720`, s.stage.width === 960 && s.stage.height === 720);
  check(
    `${label}: screen is 4:3`,
    near(screen.width * 3, screen.height * 4, 4),
    `${screen.width}x${screen.height}`,
  );
  check(
    `${label}: screen matches the drawing stage`,
    near(screen.left, s.stage.x) &&
      near(screen.top, s.stage.y) &&
      near(screen.width, 960 * s.stage.scale),
  );
};

const checkFrame = (s, label, [width, height]) => {
  const { frame } = s;
  check(
    `${label}: frame centred`,
    near(frame.left, width - frame.right, 2),
    `${frame.left} ${width - frame.right}`,
  );
  check(
    `${label}: frame within the window`,
    frame.left >= 24 && frame.right <= width - 24 && frame.top >= 8 && frame.bottom <= height - 8,
  );
  check(`${label}: frame at most 1120 wide`, frame.width <= 1121, frame.width);
};

const checkParts = (s, id, label) => {
  const readout = id === 'vende' ? 'stat' : 'hint';
  for (const part of ['pause', 'sound', 'score', readout])
    check(`${label}: ${part} inside the frame`, s[part] && inside(s[part], s.frame), s[part]);
  if (id !== 'vende') check(`${label}: hint inside the screen`, s.hint && inside(s.hint, s.screen));
  if (id === 'ost') check(`${label}: no height marker under the hint`, s.sim.layers + 5 < 10);
  if (id === 'fang' || id === 'brud')
    check(`${label}: lives inside the frame`, inside(s.lives, s.frame));
};

// The buttons and counters stand in the same place in every game.
const checkSameSpots = (s, id, label, spots) => {
  for (const part of ['pause', 'sound', 'score', 'hint', 'lives']) {
    if (!s[part]) continue;
    const x = part === 'lives' ? s[part].right : (s[part].left + s[part].right) / 2;
    const { top } = s[part];
    const first = spots[part];
    if (!first) spots[part] = { x, top, id };
    else
      check(
        `${label}: ${part} in the same spot as in ${first.id}`,
        near(first.x, x, 1.5) && near(first.top, top, 1.5),
        `${x},${top} vs ${first.x},${first.top}`,
      );
  }
};

const checkSameScreen = (screen, label, seen) => {
  if (!seen.screen) seen.screen = screen;
  else
    check(
      `${label}: same screen as the other games`,
      ['left', 'top', 'width', 'height'].every(side => near(seen.screen[side], screen[side], 0.5)),
    );
};

const checkCards = ({ cards }, screen, label) => {
  check(
    `${label}: every card inside the screen`,
    cards.length >= 12 && cards.every(card => inside(card, screen, 1)),
  );
  if (cards.length !== 12) return;
  const span = Math.max(...cards.map(c => c.right)) - Math.min(...cards.map(c => c.left));
  const rise = Math.max(...cards.map(c => c.bottom)) - Math.min(...cards.map(c => c.top));
  check(
    `${label}: the 4 by 3 cards fill the screen`,
    span > screen.width * 0.85 || rise > screen.height * 0.85,
    `${Math.round(span)}x${Math.round(rise)}`,
  );
};

const checkPauseCard = async (page, screen, label) => {
  await page.keyboard.press('p');
  await page.waitForSelector('.pause:not([hidden])');
  await page.waitForTimeout(800);
  const { pauseCard } = await scene(page);
  const off = (from, to) =>
    Math.abs((pauseCard[from] + pauseCard[to]) / 2 - (screen[from] + screen[to]) / 2);
  check(
    `${label}: pause card centred on the screen`,
    off('left', 'right') <= 2 && off('top', 'bottom') <= 2,
  );
};

const checkResize = async (page, id, label, before, [width, height]) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(500);
  const after = await scene(page);
  check(`${label}: resize keeps the game running`, after.mode === 'play' && after.ready);
  check(
    `${label}: resize refits the screen at 4:3`,
    near(after.screen.width * 3, after.screen.height * 4, 4) &&
      near(after.screen.left, after.stage.x) &&
      after.screen.width > before.screen.width,
  );
  check(
    `${label}: resize keeps the logical stage`,
    after.stage.width === 960 &&
      after.stage.height === 720 &&
      (id !== 'fang' || (after.sim.w === 960 && after.sim.h === 720)),
  );
  check(`${label}: nothing drawn outside after resize`, (await outsideInk(page)) === 0);
  if (id === 'vende')
    check(
      `${label}: cards inside after resize`,
      after.cards.every(card => inside(card, after.screen, 1)),
    );
  await PROBES[id](page, after, `${label} after resize`);
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(400);
};

const lookAtDrawing = async (page, id, label, dark) => {
  if (id === 'slange' || id === 'brud') await checkBoard(check, page, id, label, dark);
  if (id === 'fang') {
    await checkLives(check, page, label);
    await checkLostLife(check, page, label);
  }
  if (id === 'fang' || id === 'ost') await checkFrameTimes(check, page, label);
};

const oneGame = async (page, id, { label, shot, size, dark, seen }) => {
  await startGame(page, id);
  const s = await scene(page);
  if (s.hint) await shot(`${id}-hint`);
  await page.waitForTimeout(600);
  const playing = await scene(page);
  await shot(id);
  await lookAtDrawing(page, id, label, dark);
  checkScreen(s, label);
  checkFrame(s, label, size);
  checkParts(s, id, label);
  checkSameSpots(s, id, label, seen.spots);
  checkSameScreen(s.screen, label, seen);
  check(`${label}: nothing drawn outside the screen`, (await outsideInk(page)) === 0);
  if (id === 'vende') checkCards(playing, s.screen, label);
  await PROBES[id](page, playing, label);
  await checkPauseCard(page, s.screen, label);
  if (size[0] === NIGHT_WIDTH) await shot(`${id}-pause`);
  await page.click('.go-on');
  await page.waitForTimeout(300);
  if (size[0] === RESIZED_WIDTH) await checkResize(page, id, label, s, size);
  await page.keyboard.press('Escape');
  await quitToMenu(page);
  const after = await scene(page);
  check(
    `${label}: leaving takes the stage away`,
    !after.scene && !after.framed && after.mode === 'idle',
  );
};

const evening = async (browser, size, dark, screens) => {
  const [width, height] = size;
  const viewport = { width, height };
  const { page, troubles, violations, close } = await openArcade(browser, BASE, { viewport }, dark);
  const tag = `${browser.browserType().name()} ${width}x${height}${dark ? ' dark' : ''}`;
  // Day and night share the screen that every game must fill.
  const seen = { spots: {}, screen: screens[width] };
  for (const id of GAMES) {
    const shot = name =>
      page.screenshot({
        path: path.join(SHOTS, `${width}x${height}-${dark ? 'nat' : 'dag'}-${name}.png`),
      });
    await oneGame(page, id, { label: `${tag} ${id}`, shot, size, dark, seen });
  }
  screens[width] = seen.screen;
  const refused = await violations();
  check(`${tag}: no policy violations`, refused.length === 0, refused);
  check(`${tag}: no page errors`, troubles.length === 0, troubles);
  await close();
};

fs.mkdirSync(SHOTS, { recursive: true });
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  const screens = {};
  for (const size of SIZES)
    for (const dark of size[0] === NIGHT_WIDTH ? [false, true] : [false])
      await evening(browser, size, dark, screens);
  await browser.close();
}
finish();

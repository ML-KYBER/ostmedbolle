import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  ballOf,
  boxesOf,
  cells,
  contrastIn,
  freezeClock,
  turnsPerSecond,
} from '../../../support/games/disco-frames.mjs';
import {
  DEVICES,
  distance,
  meanColor,
  openTown,
  pictureReader,
  traces,
  typeBmo,
  standAt,
} from '../../../support/games/disco-page.mjs';

// The clock is stopped and the whole ten seconds are stepped through, a picture every 50 ms.
const BASE = await siteAddress();
const FRAMES = 208;
/** Confetti flies from frame 40, on the ball's own canvas, and makes the ball look wider. */
const BEFORE_CONFETTI = 36;
const BALL = { pc: 80, iphone: 50, se: 38 };
const { check, begin, finish } = createSuite();

const shoot = page => page.screenshot({ animations: 'allow' });

const colorsOf = async (read, picture, areas) => {
  const colors = {};
  for (const [name, box] of Object.entries(areas))
    colors[name] = await read(picture, meanColor, box);
  return colors;
};

const readContrast = async (read, picture, boxes, contrast) => {
  for (const group of ['signs', 'tags'])
    for (const box of boxes[group]) contrast[group].push(await read(picture, contrastIn, box));
};

// Steps through the evening and notes the light of every frame, and the ball and words underway.
const playThrough = async (page, read, boxes, areas) => {
  const before = await shoot(page);
  const calm = await colorsOf(read, before, areas);
  const seen = { calm, light: [await read(before, cells)], contrast: { signs: [], tags: [] } };
  await typeBmo(page);
  await page.evaluate(() => Promise.resolve());
  for (let frame = 1; frame <= FRAMES; frame++) {
    await page.evaluate(() => window.__frem(50));
    const picture = await shoot(page);
    seen.light.push(await read(picture, cells));
    if (frame === BEFORE_CONFETTI) seen.ball = await ballOf(page);
    if (frame === 64) {
      const party = await colorsOf(read, picture, areas);
      seen.moved = {};
      for (const name of Object.keys(areas)) seen.moved[name] = distance(calm[name], party[name]);
    }
    if (frame > 30 && frame < 180 && frame % 10 === 0)
      await readContrast(read, picture, boxes, seen.contrast);
  }
  return seen;
};

const apart = (ball, box) =>
  Math.hypot(
    Math.max(box[0] - ball.x, 0, ball.x - box[2]),
    Math.max(box[1] - ball.y, 0, ball.y - box[3]),
  ) - ball.radius;

const checkScene = ({ moved }, dark) => {
  check('the sky changes', moved.sky > (dark ? 25 : 60), moved.sky);
  check('the houses change', moved.town > (dark ? 20 : 30), moved.town);
  check('the floor lights up', moved.floor > 35, moved.floor);
};

const checkBall = ({ ball }, boxes, kind) => {
  check('the ball is the hero', ball.radius >= BALL[kind], ball.radius);
  for (const name of ['logo', 'chip', 'walker'])
    check(`the ball is clear of the ${name}`, apart(ball, boxes[name]) >= 1, name);
  check(
    'the ball is on the screen',
    ball.x - ball.radius >= -1 && ball.x + ball.radius <= boxes.width + 1,
    ball,
  );
};

const checkWords = ({ contrast }) => {
  for (const [group, least] of [
    ['signs', 3],
    ['tags', 4.5],
  ])
    check(
      `${group} keep their contrast`,
      contrast[group].length > 0 && Math.min(...contrast[group]) >= least,
      Math.min(...contrast[group]).toFixed(2),
    );
};

// Fast flashing light can harm; these two are the limits.
const checkCalm = ({ light }) => {
  const most = light[0].map((_, i) =>
    turnsPerSecond(
      light.map(frame => frame[i]),
      0.05,
      0.1,
    ),
  );
  check('at most two large changes a second', Math.max(...most) <= 2, most.join(' '));
  const jumps = light.slice(1).map((frame, i) => Math.abs(frame[0] - light[i][0]));
  check('the light never jumps', Math.max(...jumps) < 0.07, Math.max(...jumps));
};

const looks = async (browser, kind, dark) => {
  begin(`${kind} ${dark ? 'night' : 'day'}`);
  const { page, troubles, close } = await openTown(browser, BASE, kind, { dark });
  const reader = await pictureReader(browser);
  await standAt(page, 4);
  await page.waitForTimeout(6000);
  await page.evaluate(() => import('/assets/js/disco/disco.js').then(m => m.warmDisco()));
  await freezeClock(page);
  for (let i = 0; i < 20; i++) await page.evaluate(() => window.__frem(50));
  const boxes = await boxesOf(page);
  const areas = {
    sky: [0, boxes.height * 0.28, boxes.house[0] - 8, boxes.height * 0.38],
    town: [0, boxes.height * 0.5, boxes.width, boxes.ground[1] - 4],
    floor: [0, boxes.ground[1] + 6, boxes.width, boxes.height],
  };
  const seen = await playThrough(page, reader.read, boxes, areas);
  check('208 frames', seen.light.length === FRAMES + 1);
  checkScene(seen, dark);
  checkBall(seen, boxes, kind);
  checkWords(seen);
  checkCalm(seen);
  const left = await traces(page);
  check('nothing left behind', !left.length, left);
  const after = await reader.read(await shoot(page), meanColor, areas.sky);
  check('the sky is back', distance(after, seen.calm.sky) < 6, distance(after, seen.calm.sky));
  check('no errors', !troubles.length, troubles);
  await reader.close();
  await close();
  return seen.moved;
};

for (const engine of new Set(Object.values(DEVICES).map(device => device.engine))) {
  const browser = await engine.launch();
  for (const kind of Object.keys(DEVICES).filter(name => DEVICES[name].engine === engine)) {
    const day = await looks(browser, kind, false);
    const night = await looks(browser, kind, true);
    begin(kind);
    check(
      'daylight changes at least as clearly as night',
      day.sky + day.town >= night.sky + night.town,
      { day, night },
    );
  }
  await browser.close();
}
finish();

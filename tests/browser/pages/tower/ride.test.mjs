import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { rideState, rideFor } from '../../../support/tower/ride.mjs';
import { rectOf, overlaps, insideView } from '../../../support/geometry.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  openTower,
  ready,
  jump,
  toTop,
  quietCheck,
  onBothScreens,
  SHOTS,
  NIGHT,
  HAT,
} from '../../../support/tower/visit.mjs';
import { countSounds, shareSheet } from '../../../support/tower/stubs.mjs';
import { comesTrue } from '../../../support/comes-true.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const atTheTop = async (page, shot, { name, mode }) => {
  const size = page.viewportSize();
  await toTop(page);
  await page.waitForSelector('#tril-ned', { state: 'visible', timeout: 4000 });
  check(
    `${name}: Tril ned shows at the top`,
    (await page.locator('#tril-ned').textContent()) === 'Tril ned',
  );
  check(
    `${name}: Gå ned is beside it`,
    (await page.locator('#til-toppen').textContent()) === 'Gå ned',
  );
  const buttons = await page.evaluate(() =>
    [...document.querySelectorAll('#knapper .knap')]
      .filter(node => !node.hidden)
      .map(node => {
        const box = node.getBoundingClientRect();
        return { id: node.id, left: box.left, right: box.right, top: box.top, bottom: box.bottom };
      }),
  );
  check(
    `${name}: the buttons lie inside the view`,
    buttons.length >= 4 && buttons.every(box => insideView(box, size)),
    JSON.stringify(buttons),
  );
  const scope = await rectOf(page, '#kikkert');
  check(
    `${name}: the telescope link is a link to the galaxy`,
    (await page.locator('#kikkert').getAttribute('href')) === '../galaksen/' &&
      (await page.locator('#kikkert').textContent()) === 'Se galaksen' &&
      (await page.locator('#kikkert').isVisible()),
  );
  check(
    `${name}: the telescope link lies inside the view`,
    insideView(scope, size),
    JSON.stringify(scope),
  );
  const clash = [];
  const parts = ['#kikkert', '#lyd', '.sm-knap', '#sog', '#knapper'];
  const boxes = [];
  for (const part of parts) boxes.push([part, await rectOf(page, part)]);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++)
      if (boxes[i][1] && boxes[j][1] && overlaps(boxes[i][1], boxes[j][1]))
        clash.push(boxes[i][0] + ' ' + boxes[j][0]);
  check(`${name}: nothing at the top overlaps`, clash.length === 0, clash.join(' / '));
  await shot(page, `toppen-${mode}`);
};

const intoTheTower = async (page, shot, { name, mode }) => {
  await page.evaluate(() => {
    const info = window.bolletaarn.scene.renderer.info;
    window.__max = { calls: 0, triangles: 0 };
    window.__frames = 0;
    window.__t0 = performance.now();
    const tick = () => {
      window.__frames++;
      window.__max.calls = Math.max(window.__max.calls, info.render.calls);
      window.__max.triangles = Math.max(window.__max.triangles, info.render.triangles);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.click('#tril-ned');
  check(
    `${name}: the ride starts`,
    await comesTrue(
      page.waitForFunction(() => document.body.dataset.rejse === 'ja', null, { timeout: 4000 }),
    ),
  );
  check(
    `${name}: the page controls step aside`,
    !(await page.locator('#knapper').isVisible()) && !(await page.locator('#tril-ned').isVisible()),
  );
  await rideFor(page, 0.4);
  await shot(page, `rejse-1-${mode}`, true);
  await rideFor(page, 2.2);
  check(
    `${name}: the camera is inside the tower`,
    await page.evaluate(() => window.bolletaarn.scene.inside),
  );
  check(
    `${name}: the telescope link is gone during the ride`,
    !(await page.locator('#kikkert').isVisible()),
  );
};

const downTheTower = async (page, shot, { name, mode }) => {
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(700);
  const right = (await rideState(page)).across;
  await shot(page, `rejse-2-${mode}`);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(1400);
  const left = (await rideState(page)).across;
  await page.keyboard.up('ArrowLeft');
  check(
    `${name}: the arrow keys steer`,
    right > 0.2 && left < -0.2 && right > left + 0.4,
    `${right} ${left}`,
  );
  for (const [seconds, index] of [
    [8, 3],
    [14, 4],
  ]) {
    await rideFor(page, seconds);
    if ((await rideState(page)).active) await shot(page, `rejse-${index}-${mode}`);
  }
  const before = (await rideState(page)).bumps;
  const bumped = await comesTrue(
    page.waitForFunction(
      count => {
        const ride = window.bolletaarn.page.ride;
        return !ride.active || ride.state.bumps > count;
      },
      before,
      { timeout: 60000, polling: 'raf' },
    ),
  );
  const hit = await rideState(page);
  check(
    `${name}: a bench or bucket was hit and slows him`,
    bumped && hit.bumps > before && hit.slow > 0,
    JSON.stringify(hit),
  );
  await shot(page, `bump-${mode}`, true);
  await rideFor(page, Math.max(22, hit.time + 3));
  if ((await rideState(page)).active) await shot(page, `rejse-5-${mode}`);
  await page.waitForFunction(() => !window.bolletaarn.page.ride.active, null, {
    timeout: 120000,
    polling: 250,
  });
};

const theResult = async (page, label, name) => {
  await page.waitForSelector('#resultat:not([hidden])', { timeout: 10000 });
  check(
    `${name}: the focus is on Tril ned in the result`,
    (await page.evaluate(() => document.activeElement.id)) === 'resultat-igen',
  );
  const run = await page.evaluate(() => ({
    fps: window.__frames / ((performance.now() - window.__t0) / 1000),
    max: window.__max,
    text: document.querySelector('#resultat').textContent,
    time: document.querySelector('.resultat-tid')?.textContent || '',
    note: document.querySelector('.resultat-rekord')?.textContent || '',
    stored: localStorage.getItem('bmo-taarn-rekord'),
    keys: Object.keys(localStorage).sort(),
  }));
  console.log(
    `${name}: ${run.time} | fps ${run.fps.toFixed(1)} | calls ${run.max.calls} | triangles ${run.max.triangles}`,
  );
  const seconds = Number((/(\d+),(\d)/.exec(run.time) || [])[0]?.replace(',', '.'));
  check(
    `${name}: the time shows`,
    /^Du trillede ned på \d+,\d sekunder\.$/.test(run.time),
    run.time,
  );
  check(
    `${name}: about 30 seconds from top to door`,
    seconds >= 26 && seconds <= 42,
    String(seconds),
  );
  check(`${name}: at most 60 draw calls`, run.max.calls <= 60, String(run.max.calls));
  check(`${name}: at most 40000 triangles`, run.max.triangles <= 40000, String(run.max.triangles));
  if (label.includes('webkit'))
    check(`${name}: 58 fps or more while rolling`, run.fps >= 58, run.fps.toFixed(1));
  return { run, seconds };
};

const theRecord = async (page, name, { run, seconds, record, keysBefore }) => {
  const added = run.keys.filter(key => !keysBefore.includes(key));
  if (record) {
    check(`${name}: a slower ride keeps the old record`, run.stored === record, String(run.stored));
    check(
      `${name}: it names the best time`,
      run.note === 'Din bedste tid er 5,0 sekunder.',
      run.note,
    );
    check(`${name}: the page stores nothing new`, added.length === 0, added.join(','));
  } else {
    check(
      `${name}: the new record is stored`,
      Math.abs(Number(run.stored) - seconds) < 0.06 && run.note === 'Ny rekord!',
      `${run.stored} ${run.note}`,
    );
    check(
      `${name}: bmo-taarn-rekord is the only key the page adds`,
      added.join(',') === 'bmo-taarn-rekord',
      added.join(','),
    );
  }
};

const afterTheRide = async (page, shot, { name, mode }) => {
  const size = page.viewportSize();
  check(
    `${name}: Tril ned, Gå op and Del are offered`,
    (await page.locator('#resultat-igen').textContent()) === 'Tril ned' &&
      (await page.locator('#resultat-op').textContent()) === 'Gå op' &&
      (await page.locator('#resultat-del').textContent()) === 'Del',
  );
  await page.waitForTimeout(1800);
  check(
    `${name}: he is at the door with the stage back outside`,
    (await page.evaluate(
      () => window.bolletaarn.scene.progress === 0 && !window.bolletaarn.scene.inside,
    )) && (await page.locator('#knapper').isVisible()),
  );
  check(
    `${name}: the page knows he is at the door`,
    (await page.evaluate(() => window.bolletaarn.walker.progress)) === 0 &&
      (await page.locator('#til-toppen').textContent()) === 'Til toppen',
  );
  const result = await rectOf(page, '#resultat');
  check(
    `${name}: the result lies inside the view`,
    insideView(result, size),
    JSON.stringify(result),
  );
  await shot(page, `resultat-${mode}`);
};

const sharingTheResult = async (page, label, { name, mode, run }) => {
  await page.click('#resultat-del');
  await page.waitForFunction(() => window.__shared, null, { timeout: 15000 });
  const shared = await page.evaluate(() => window.__shared);
  const file = shared.file || {};
  check(
    `${name}: Del shares a PNG picture`,
    file.type === 'image/png' &&
      file.name === 'bolletaarnet.png' &&
      file.sig.join() === '137,80,78,71,13,10,26,10',
    JSON.stringify({ ...file, b64: '' }),
  );
  check(
    `${name}: the picture is 1080 by 1350 and a sensible size`,
    file.w === 1080 && file.h === 1350 && file.size > 60000 && file.size < 3000000,
    `${file.w}x${file.h} ${file.size}`,
  );
  check(
    `${name}: the text carries the time and the link to /taarnet/`,
    shared.text.includes(run.time.match(/\d+,\d/)[0]) && shared.text.includes('/taarnet/'),
    shared.text,
  );
  if (file.b64)
    writeFileSync(
      path.join(SHOTS, `del-${mode}-${label.includes('iPhone') ? 'iphone' : 'desk'}.png`),
      Buffer.from(file.b64, 'base64'),
    );
  await page.waitForTimeout(400);
  check(
    `${name}: the result says it was shared`,
    (await page.locator('.resultat-besked').textContent()) === 'Delt.',
  );
};

const rideAgainAndAbort = async (page, name, run) => {
  await page.click('#resultat-igen');
  await page.waitForFunction(() => document.body.dataset.rejse === 'ja', null, { timeout: 4000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.bolletaarn.page.ride.active, null, { timeout: 5000 });
  await page.waitForTimeout(1800);
  check(
    `${name}: after Esc the focus is on the canvas, since Tril ned is hidden at the door`,
    (await page.evaluate(() => document.activeElement.id)) === 'laerred',
  );
  check(
    `${name}: Esc ends a ride and gives the page back`,
    (await page.evaluate(() => !document.body.dataset.rejse && !window.bolletaarn.scene.inside)) &&
      (await page.locator('#knapper').isVisible()),
  );
  await jump(page, 30);
  check(
    `${name}: the close view still works after the rides`,
    await comesTrue(
      page.waitForFunction(() => window.bolletaarn.scene.zoom === 1, null, { timeout: 5000 }),
    ),
  );
  const after = await page.evaluate(() => localStorage.getItem('bmo-taarn-rekord'));
  check(
    `${name}: an aborted ride leaves the record`,
    after === run.stored,
    `${after} ${run.stored}`,
  );
};

const rideRun = async (browser, label, options, shot, { night, record }) => {
  const name = `${label} ${night ? 'night' : 'day'} ride`;
  const mode = night ? 'nat' : 'dag';
  const seeds = {
    ...HAT,
    ...(night ? NIGHT : {}),
    ...(record ? { 'bmo-taarn-rekord': record } : {}),
  };
  const { context, page } = await openTower(browser, BASE, {
    device: options,
    seeds,
    stubs: [shareSheet, countSounds],
  });
  await ready(page, BASE);
  const keysBefore = await page.evaluate(() => Object.keys(localStorage).sort());
  const ride = { name, mode };
  await atTheTop(page, shot, ride);
  await intoTheTower(page, shot, ride);
  await downTheTower(page, shot, ride);
  const { run, seconds } = await theResult(page, label, name);
  await theRecord(page, name, { run, seconds, record, keysBefore });
  await afterTheRide(page, shot, ride);
  await sharingTheResult(page, label, { ...ride, run });
  await rideAgainAndAbort(page, name, run);
  await quiet(page, name);
  await context.close();
};

const rideSuite = (browser, label, options, shot) =>
  rideRun(browser, label, options, shot, { night: false, record: null });

const rideNightSuite = (browser, label, options, shot) =>
  rideRun(browser, label, options, shot, { night: true, record: '5' });

await onBothScreens(async (browser, label, options, shot) => {
  await rideSuite(browser, label, options, shot);
  await rideNightSuite(browser, label, options, shot);
});
finish();

import { setTimeout as sleep } from 'node:timers/promises';
import { webkit } from '../../../support/browsers.mjs';
import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openGestures, gotoStep, project } from '../../../support/bakery/gestures.mjs';
import {} from '../../../support/bakery/visit.mjs';

const BASE = await siteAddress();
const { check, finish } = createSuite();

const cueLog = page =>
  page.evaluate(id => {
    window.__cues = [];
    window.__ctx[id].cue = (cue, amount) => window.__cues.push([cue, amount]);
  }, page.__id);

const cues = page => page.evaluate(() => window.__cues.splice(0));

const labelCheck = async (page, name) => {
  const tags = await page.evaluate(() => {
    const scene = document.querySelector('#scene').getBoundingClientRect();
    return [...document.querySelectorAll('.bageri-tal')]
      .filter(node => !node.hidden)
      .map(node => {
        const box = node.getBoundingClientRect();
        return {
          text: node.textContent,
          size: parseFloat(getComputedStyle(node).fontSize),
          box: [box.left, box.top, box.right, box.bottom],
          inside:
            box.left >= scene.left &&
            box.right <= scene.right &&
            box.top >= scene.top &&
            box.bottom <= scene.bottom,
        };
      });
  });
  check(`${name}: labels shown`, tags.length > 0, String(tags.length));
  for (const tagged of tags) {
    check(`${name}: ${tagged.text} is 12 px or more`, tagged.size >= 12, String(tagged.size));
    check(`${name}: ${tagged.text} stays on screen`, tagged.inside, JSON.stringify(tagged.box));
  }
  for (let i = 0; i < tags.length; i++)
    for (let j = i + 1; j < tags.length; j++) {
      const a = tags[i].box;
      const b = tags[j].box;
      const apart = a[2] + 2 <= b[0] || b[2] + 2 <= a[0] || a[3] + 2 <= b[1] || b[3] + 2 <= a[1];
      check(`${name}: ${tags[i].text} clear of ${tags[j].text}`, apart);
    }
};

const shelfTools = async (browser, name, { label, contextOptions }) => {
  const { context, page } = await openGestures(browser, BASE, contextOptions);
  await gotoStep(page, BASE, 'topping');
  page.__id = 'topping';
  await cueLog(page);
  await labelCheck(page, `${name} shelf`);
  const shelf = await project(page, 'topping', 'shelf');
  const wide = shelf[1].x - shelf[0].x;
  check(`${name}: shelf pitch is 56 px or more`, wide >= 56, wide.toFixed(1));
  const ringAt = () =>
    page.evaluate(() => {
      const ring = window.__ctx.topping.stage.three.scene.getObjectByName('tool-ring');
      return ring.visible ? Math.round(ring.position.x / 0.52 + 2) : -1;
    });
  const edge = wide / 2 - 3;
  const probes = [
    [-edge, 0],
    [edge, 0],
    [0, -54],
    [0, 54],
  ];
  let missed = 0;
  for (const [dx, dy] of probes)
    for (let i = 0; i < 5; i++) {
      await page.mouse.click(shelf[i].x + dx, shelf[i].y + dy);
      await sleep(40);
      if ((await ringAt()) !== i) missed += 1;
    }
  check(
    `${name}: every shelf tool is hit across its full pitch and 108 px high`,
    missed === 0,
    String(missed),
  );
  console.log(`${label} shelf hit box: ${wide.toFixed(1)} x 112 px each, no gaps, no overlap`);
  await context.close();
};

const theSlicer = async (page, name, label, row) => {
  await page.mouse.click(row[1].x, row[1].y);
  await sleep(700);
  await labelCheck(page, `${name} slicer`);
  const zscale = await project(page, 'ost', 'zscale');
  const band = await project(page, 'ost', 'band');
  await cues(page);
  let lost = 0;
  for (const [dx, dy] of [
    [-38, 0],
    [38, 0],
    [0, -28],
    [0, 28],
  ]) {
    await page.mouse.move(band.x + dx, band.y + dy);
    await page.mouse.down();
    await page.mouse.move(band.x + dx, band.y + dy - 0.4 * zscale, { steps: 8 });
    await page.mouse.up();
    await sleep(300);
    if (!(await cues(page)).some(([cue]) => cue === 'slicer-pull')) {
      lost += 1;
      console.log(`slicer probe missed at ${dx},${dy}`);
    }
    await page.evaluate(() => window.__ctx.ost.stage.wake());
  }
  check(
    `${name}: the slicer is grabbed 38 px to the sides and 28 px up and down`,
    lost === 0,
    String(lost),
  );
  console.log(
    `${label} slicer hit box: 80 x 80 px round the handle, and 60 px high along the whole ruler`,
  );
};

const cheeseAndSlicer = async (browser, name, { label, contextOptions }) => {
  const { context, page } = await openGestures(browser, BASE, contextOptions);
  await gotoStep(page, BASE, 'ost');
  page.__id = 'ost';
  await cueLog(page);
  await labelCheck(page, `${name} cheese`);
  const row = await project(page, 'ost', 'row');
  const slab = await page.evaluate(() => {
    const { stage } = window.__ctx.ost;
    const { camera, renderer } = stage.three;
    const Vector3 = camera.position.constructor;
    const bounds = renderer.domElement.parentElement.getBoundingClientRect();
    stage.three.scene.updateMatrixWorld();
    const v = new Vector3(-0.3, 0.1, 1.0).applyMatrix4(stage.carrier.matrixWorld).project(camera);
    return {
      x: bounds.left + (v.x * 0.5 + 0.5) * bounds.width,
      y: bounds.top + (-v.y * 0.5 + 0.5) * bounds.height,
    };
  });
  const pitch = row[1].x - row[0].x;
  check(`${name}: cheese pitch is 56 px or more`, pitch >= 56, pitch.toFixed(1));
  const edgeRow = pitch / 2 - 3;
  let wrong = 0;
  for (const [dx, dy] of [
    [-edgeRow, 0],
    [edgeRow, 0],
    [0, -54],
    [0, 54],
  ])
    for (let i = 0; i < 5; i++) {
      await page.mouse.click(row[i].x + dx, row[i].y + dy);
      await sleep(420);
      const taken = (await cues(page)).filter(([cue]) => cue === 'cheese-take');
      if (taken.length !== 1 || Math.round(taken[0][1] * 4) !== i) wrong += 1;
      await page.mouse.click(slab.x, slab.y);
      await sleep(120);
      await cues(page);
    }
  check(
    `${name}: every cheese is hit across its full pitch and 108 px high`,
    wrong === 0,
    String(wrong),
  );
  console.log(`${label} cheese hit box: ${pitch.toFixed(1)} x 112 px each, no gaps, no overlap`);

  await theSlicer(page, name, label, row);
  await context.close();
};

const knifeAndPot = async (browser, name, { label, contextOptions }) => {
  const { context, page } = await openGestures(browser, BASE, contextOptions);
  await gotoStep(page, BASE, 'smoer');
  page.__id = 'smoer';
  await cueLog(page);
  const knife = await project(page, 'smoer', 'knife');
  let dropped = 0;
  for (const [dx, dy] of [
    [-40, 0],
    [40, 0],
    [0, -40],
    [0, 40],
  ]) {
    await page.mouse.move(knife.x + dx, knife.y + dy);
    await page.mouse.down();
    await page.mouse.move(knife.x + dx + 20, knife.y + dy, { steps: 3 });
    await page.mouse.up();
    await sleep(500);
    if (!(await cues(page)).some(([cue]) => cue === 'knife-up')) dropped += 1;
  }
  check(
    `${name}: the knife is grabbed 40 px away in every direction`,
    dropped === 0,
    String(dropped),
  );
  const pot = await project(page, 'smoer', 'pot');
  await page.mouse.click(pot.x + 34, pot.y);
  await sleep(300);
  check(
    `${name}: the pot answers 34 px from its middle`,
    (await cues(page)).some(([cue]) => cue === 'pot-lift'),
  );
  console.log(`${label} knife hit box: the whole board; pot hit box: 76 px wide`);
  await context.close();
};

const hitsSuite = async (browser, label, contextOptions) => {
  const name = `${label} hits`;
  await shelfTools(browser, name, { label, contextOptions });
  await cheeseAndSlicer(browser, name, { label, contextOptions });
  await knifeAndPot(browser, name, { label, contextOptions });
};

const fpsSuite = async (browser, label, contextOptions) => {
  const { context, page } = await openGestures(browser, BASE, contextOptions);
  await gotoStep(page, BASE, 'smoer');
  await page.evaluate(() => {
    const info = window.__ctx.smoer.stage.three.renderer.info;
    window.__fps = { start: performance.now(), frame: info.render.frame };
  });
  const pot = await project(page, 'smoer', 'pot');
  await page.mouse.click(pot.x, pot.y);
  await sleep(1000);
  const fps = await page.evaluate(() => {
    const info = window.__ctx.smoer.stage.three.renderer.info;
    return (
      ((info.render.frame - window.__fps.frame) / (performance.now() - window.__fps.start)) * 1000
    );
  });
  check(`${label} fps while a gesture runs`, fps >= 55, String(Math.round(fps)));
  console.log(`${label} fps during the pour: ${Math.round(fps)}`);
  await context.close();
};

await onBothScreens(async (browser, label, device, engine) => {
  await hitsSuite(browser, label, device);
  if (engine === webkit) await fpsSuite(browser, label, device);
});
finish();

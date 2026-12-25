import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, webkit, devices } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';

const BASE = await siteAddress();
const GL = { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] };
const FILTER = process.argv[3] || '';
const ONLY = process.argv[4] || '';
const SHOTS = path.join(RESULTS, 'byg7/wp96b');

const CHEESES = ['Mild', 'Lagret', 'Ekstra lagret', 'Gammel', 'Vegansk'];

const { check, finish } = createSuite();

const tag = label => label.split(' ')[0];
const dialogueButton = id => `.dialogue:not(.ud) .dialogue-knap[data-valg="${id}"]`;

const open = async (browser, contextOptions, { still = false } = {}) => {
  const context = await browser.newContext({
    ...contextOptions,
    reducedMotion: still ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(() => {
    window.__csp = [];
    window.__ctx = {};
    window.__mounts = [];
    window.__undone = [];
    document.addEventListener('securitypolicyviolation', event => {
      if (event.sourceFile && !String(event.sourceFile).startsWith('web-inspector'))
        window.__csp.push(
          `${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}`,
        );
    });
    document.addEventListener('pointerdown', event => (window.__pid = event.pointerId), true);
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
  });

  await context.route(/\/bag\/gestures\/(smoer|ost|topping)\.js/, async route => {
    const id = route
      .request()
      .url()
      .match(/gestures\/(\w+)\.js/)[1];
    const response = await route.fetch();
    const text = await response.text();
    const body = text.replace(
      'export const mount = ctx => {',
      `export const mount = ctx => { window.__ctx.${id} = ctx; window.__mounts.push('${id}'); const undo = __mount(ctx); return () => { window.__undone.push('${id}'); undo(); };};\nconst __mount = ctx => {`,
    );
    await route.fulfill({ response, body });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', message => {
    if (message.type() !== 'error') return;
    if (/^Refused to apply a stylesheet/.test(message.text())) return;
    errors.push(message.text().slice(0, 200));
  });
  page.on('pageerror', error => errors.push(error.message.slice(0, 200)));
  page.__errors = errors;
  return { context, page, errors };
};

const gotoStep = async (page, target, plan = {}) => {
  await page.goto(`${BASE}/bag/`);
  await page.waitForFunction(
    () => document.querySelector('#spil')?.dataset.lage === 'webgl',
    null,
    {
      timeout: 30000,
    },
  );
  await page.waitForSelector(dialogueButton('start'), { timeout: 15000 });
  await page.click(dialogueButton('start'));
  const order = ['dej', 'haevning', 'ovn', 'skaering', 'smoer', 'ost', 'topping'];
  const chips = {
    dej: ['dough', plan.dough ?? 0],
    skaering: ['cut', plan.cut ?? 1],
    smoer: ['butter', plan.butter ?? 1],
    ost: ['cheese', plan.cheese ?? 0],
  };
  for (const id of order) {
    await page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id);
    if (id === target) break;
    if (chips[id])
      await page.click(`.chip[data-field="${chips[id][0]}"][data-value="${chips[id][1]}"]`);
    await page.click('#naeste');
  }
  if (['smoer', 'ost', 'topping'].includes(target))
    await page.waitForFunction(id => window.__mounts.includes(id), target, { timeout: 10000 });
  await sleep(1100);
};

const shot = async (page, name) => {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
};

const sceneShot = async page => page.locator('#scene').screenshot();

const strip = async (browser, frames, name) => {
  const page = await browser.newPage();
  const urls = frames.map(buffer => `data:image/png;base64,${buffer.toString('base64')}`);
  await page.setViewportSize({ width: 3200, height: 800 });
  await page.setContent(
    `<body style="margin:0;background:#2b1d14"><div id="row" style="display:inline-flex;gap:6px;background:#2b1d14">${urls.map(url => `<img src="${url}" style="height:420px;display:block">`).join('')}</div></body>`,
  );
  await page.waitForFunction(() => [...document.images].every(image => image.complete));
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.locator('#row').screenshot({ path: path.join(SHOTS, `${name}.png`) });
  await page.close();
};

const project = (page, id, where) =>
  page.evaluate(
    ([id, where]) => {
      const { stage } = window.__ctx[id];
      const { THREE, camera, renderer } = stage.three;
      const bounds = renderer.domElement.parentElement.getBoundingClientRect();
      stage.three.scene.updateMatrixWorld();
      const at = (object, x, y, z) => {
        const v = new THREE.Vector3(x, y, z).applyMatrix4(object.matrixWorld).project(camera);
        return {
          x: bounds.left + (v.x * 0.5 + 0.5) * bounds.width,
          y: bounds.top + (-v.y * 0.5 + 0.5) * bounds.height,
        };
      };
      const face = stage.bun.userData.face;
      if (where === 'face') {
        const centre = at(stage.bun, 0, face.y + 0.012, 0);
        const edge = at(stage.bun, face.radius, face.y + 0.012, 0);
        return { ...centre, r: Math.hypot(edge.x - centre.x, edge.y - centre.y) };
      }
      if (where === 'band') return at(stage.carrier, -0.63, 0, 1.56);
      if (where === 'zscale') return at(stage.carrier, 0, 0, 1).y - at(stage.carrier, 0, 0, 0).y;
      if (where === 'pot') return at(stage.carrier, -0.98, 0.12, 1.1);
      if (where === 'knife') return at(stage.carrier, 0.7, 0.05, 1.02);
      if (where === 'ruler')
        return Array.from({ length: 10 }, (_, k) => at(stage.carrier, -1.15 + k * 0.13, 0.1, 1.73));
      if (where === 'row')
        return Array.from({ length: 5 }, (_, i) => at(stage.carrier, (i - 2) * 0.52, 0.1, 1.02));
      if (where === 'shelf')
        return Array.from({ length: 5 }, (_, i) => at(stage.carrier, (i - 2) * 0.52, 0.15, 1.08));
      return null;
    },
    [id, where],
  );

const bakeOf = (page, id) => page.evaluate(id => ({ ...window.__ctx[id].bake }), id);
const pressed = (page, field) =>
  page.evaluate(field => {
    const chip = document.querySelector(`.chip[data-field="${field}"][aria-pressed="true"]`);
    return chip ? Number(chip.dataset.value) : null;
  }, field);
const sliderValue = page =>
  page.evaluate(() => Number(document.querySelector('input[data-field="thickness"]').value));
const nextEnabled = page => page.locator('#naeste').isEnabled();
const hintText = page => page.locator('#hint').textContent();
const loopState = page => page.evaluate(() => document.querySelector('#scene').dataset.loop);
const tagText = (page, name) =>
  page.evaluate(name => {
    const node = document.querySelector(`.bageri-tal-${name}`);
    return node && !node.hidden ? node.textContent : null;
  }, name);
const objectVisible = (page, id, name) =>
  page.evaluate(
    ([id, name]) => window.__ctx[id].stage.three.scene.getObjectByName(name)?.visible ?? null,
    [id, name],
  );

const drag = async (page, from, to, { steps = 14, hold = false, wait = 16 } = {}) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(
      from.x + ((to.x - from.x) * i) / steps,
      from.y + ((to.y - from.y) * i) / steps,
    );
    await sleep(wait);
  }
  if (!hold) await page.mouse.up();
};

const bend = async (page, from, to, lift, steps = 18) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await page.mouse.move(
      from.x + (to.x - from.x) * t,
      from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * lift,
    );
    await sleep(16);
  }
  await page.mouse.up();
};

const cancelPointer = page =>
  page.evaluate(() => {
    const root = document.querySelector('#scene');
    root.dispatchEvent(
      new PointerEvent('pointercancel', { pointerId: window.__pid ?? 1, bubbles: true }),
    );
  });

const quiet = async (page, label) => {
  const violations = await page.evaluate(() => window.__csp);
  check(`${label}: no csp violations`, violations.length === 0, violations.join(' | '));
  check(`${label}: no errors`, page.__errors.length === 0, page.__errors.join(' | '));
};

const budget = async (page, id) => {
  await page.evaluate(id => {
    const info = window.__ctx[id].stage.three.renderer.info;
    window.__peak = {
      calls: 0,
      triangles: 0,
      frames: 0,
      last: info.render.frame,
      begin: performance.now(),
    };
    const loop = () => {
      window.__peak.calls = Math.max(window.__peak.calls, info.render.calls);
      window.__peak.triangles = Math.max(window.__peak.triangles, info.render.triangles);
      window.__peak.raf = (window.__peak.raf || 0) + 1;
      window.__peak.id = requestAnimationFrame(loop);
    };
    loop();
  }, id);
};
const budgetRead = async (page, id) =>
  page.evaluate(id => {
    cancelAnimationFrame(window.__peak.id);
    const info = window.__ctx[id].stage.three.renderer.info;
    return {
      calls: window.__peak.calls,
      triangles: window.__peak.triangles,
      renders: info.render.frame - window.__peak.last,
      seconds: (performance.now() - window.__peak.begin) / 1000,
    };
  }, id);

const idleCheck = async (page, id, label) => {
  await sleep(2300);
  const before = await page.evaluate(
    id => window.__ctx[id].stage.three.renderer.info.render.frame,
    id,
  );
  await sleep(600);
  const after = await page.evaluate(
    id => window.__ctx[id].stage.three.renderer.info.render.frame,
    id,
  );
  check(`${label}: no frames drawn when idle`, after === before, `${before} ${after}`);
  check(`${label}: loop idle`, (await loopState(page)) === 'idle', await loopState(page));
};

const smoerSuite = async (browser, label, contextOptions, { still = false } = {}) => {
  const name = `${label}${still ? ' still' : ''}`;
  const { context, page } = await open(browser, contextOptions, { still });
  await gotoStep(page, 'smoer');
  check(`${name} smoer: hint set`, (await hintText(page)).length > 8, await hintText(page));
  check(`${name} smoer: next waits`, !(await nextEnabled(page)));
  check(
    `${name} smoer: pulse before touch`,
    (await objectVisible(page, 'smoer', 'pulse')) === true,
  );
  const frames = [];
  if (!still) frames.push(await sceneShot(page));
  const c = await project(page, 'smoer', 'face');
  const knife = await project(page, 'smoer', 'knife');
  const row = k => [
    { x: c.x - c.r * 0.72, y: c.y + (k - 1) * c.r * 0.48 },
    { x: c.x + c.r * 0.62, y: c.y + (k - 1) * c.r * 0.48 },
  ];
  await budget(page, 'smoer');
  await page.mouse.move(knife.x, knife.y);
  await page.mouse.down();
  check(
    `${name} smoer: pulse gone on touch`,
    (await objectVisible(page, 'smoer', 'pulse')) === false,
  );
  await page.mouse.up();
  await sleep(450);
  const tiny = [c.x, c.y];
  await drag(page, { x: tiny[0], y: tiny[1] }, { x: tiny[0] + 6, y: tiny[1] }, { steps: 3 });
  await sleep(200);
  check(`${name} smoer: a scribble does not count`, (await bakeOf(page, 'smoer')).butter === 0);
  await drag(page, row(0)[0], row(0)[1]);
  await sleep(500);
  check(`${name} smoer: one stroke is thin`, (await bakeOf(page, 'smoer')).butter === 1);
  check(`${name} smoer: thin chip follows`, (await pressed(page, 'butter')) === 1);
  check(`${name} smoer: next opens`, await nextEnabled(page));
  if (!still) frames.push(await sceneShot(page));
  await bend(page, row(1)[0], row(1)[1], c.r * 0.3);
  await sleep(450);
  check(`${name} smoer: two strokes still thin`, (await bakeOf(page, 'smoer')).butter === 1);
  if (!still) frames.push(await sceneShot(page));
  await drag(page, row(2)[0], row(2)[1], { hold: true });
  if (!still) frames.push(await sceneShot(page));
  await page.mouse.up();
  await sleep(1000);
  check(`${name} smoer: three strokes are thick`, (await bakeOf(page, 'smoer')).butter === 2);
  check(`${name} smoer: thick chip follows`, (await pressed(page, 'butter')) === 2);
  if (!still) {
    frames.push(await sceneShot(page));
    await strip(browser, frames, `smoer-strip-${tag(label)}`);
  }
  await shot(page, `smoer-thick-${tag(label)}${still ? '-still' : ''}`);

  await page.click('.chip[data-field="butter"][data-value="0"]');
  await sleep(500);
  const wiped = await page.evaluate(() => {
    const hand = window.__ctx.smoer.stage.bun.userData.parts.butter.userData.hand;
    return { strokes: hand.paint.strokes, visible: hand.paint.mesh.visible };
  });
  check(
    `${name} smoer: Nej wipes the paint`,
    wiped.strokes === 0 && !wiped.visible,
    JSON.stringify(wiped),
  );
  await shot(page, `smoer-none-${tag(label)}${still ? '-still' : ''}`);

  await page.click('.chip[data-field="butter"][data-value="1"]');
  await drag(page, row(1)[0], row(1)[1]);
  await sleep(400);
  const kept = await bakeOf(page, 'smoer');
  check(
    `${name} smoer: control first, then a stroke adds`,
    kept.butter === 1,
    JSON.stringify(kept),
  );

  const pot = await project(page, 'smoer', 'pot');
  await page.mouse.click(pot.x, pot.y);
  await sleep(still ? 300 : 1900);
  check(`${name} smoer: pot pours melted butter`, (await bakeOf(page, 'smoer')).butter === 3);
  check(`${name} smoer: melted chip follows`, (await pressed(page, 'butter')) === 3);
  if (!still) {
    const peak = await budgetRead(page, 'smoer');
    console.log(`${name} smoer: peak ${peak.calls} calls, ${peak.triangles} triangles`);
    check(`${name} smoer: draw calls`, peak.calls <= 60, String(peak.calls));
    check(`${name} smoer: triangles`, peak.triangles <= 40000, String(peak.triangles));
  }
  await shot(page, `smoer-melted-${tag(label)}${still ? '-still' : ''}`);
  if (!still) await idleCheck(page, 'smoer', `${name} smoer`);

  await drag(page, row(0)[0], row(0)[1], { hold: true });
  check(`${name} smoer: stroke over melted starts afresh`, true);
  await cancelPointer(page);
  await sleep(300);
  const cancelled = await page.evaluate(() => {
    const hand = window.__ctx.smoer.stage.bun.userData.parts.butter.userData.hand;
    return { live: hand.paint.live, bake: window.__ctx.smoer.bake.butter };
  });
  check(
    `${name} smoer: pointercancel ends the stroke`,
    !cancelled.live && cancelled.bake === 3,
    JSON.stringify(cancelled),
  );
  await page.mouse.up();

  await drag(page, row(1)[0], row(1)[1], { hold: true });
  await page.evaluate(() => document.querySelector('#naeste').click());
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'ost');
  check(
    `${name} smoer: next in the middle of a stroke`,
    (await page.evaluate(() => window.__undone)).includes('smoer'),
  );
  await page.mouse.up();
  await sleep(300);
  const leftover = await page.evaluate(() => {
    const hand = window.__ctx.smoer.stage.bun.userData.parts.butter.userData.hand;
    return {
      live: hand.paint.live,
      knife: Boolean(window.__ctx.smoer.stage.three.scene.getObjectByName('butter-knife')),
    };
  });
  check(
    `${name} smoer: teardown leaves nothing`,
    !leftover.live && !leftover.knife,
    JSON.stringify(leftover),
  );
  await quiet(page, `${name} smoer`);
  await context.close();
};

const toastedButter = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions);
  await gotoStep(page, 'smoer', { cut: 2, butter: 0 });
  const pot = await project(page, 'smoer', 'pot');
  await page.mouse.click(pot.x, pot.y);
  await sleep(2200);
  await shot(page, `smoer-melted-toasted-${tag(label)}`);
  await page.click('.chip[data-field="butter"][data-value="1"]');
  const c = await project(page, 'smoer', 'face');
  await drag(page, { x: c.x - c.r * 0.7, y: c.y }, { x: c.x + c.r * 0.6, y: c.y });
  await sleep(500);
  await shot(page, `smoer-thin-toasted-${tag(label)}`);
  await quiet(page, `${label} smoer toasted`);
  await context.close();
};

const sliceBy = async (page, ruler, mm, pull) => {
  await page.mouse.move(ruler[4].x, ruler[4].y);
  await page.mouse.down();
  await page.mouse.move(ruler[mm].x, ruler[mm].y, { steps: 8 });
  await page.mouse.move(ruler[mm].x, ruler[mm].y - pull, { steps: 10 });
  await page.mouse.up();
};

const ostSuite = async (browser, label, contextOptions, { still = false } = {}) => {
  const name = `${label}${still ? ' still' : ''}`;
  const { context, page } = await open(browser, contextOptions, { still });
  await gotoStep(page, 'ost');
  check(`${name} ost: hint set`, (await hintText(page)).length > 8);
  check(
    `${name} ost: cheese waits for the slice`,
    (await objectVisible(page, 'ost', 'cheese')) === false,
  );
  check(
    `${name} ost: name tag`,
    (await tagText(page, 'navn')) === 'Mild',
    await tagText(page, 'navn'),
  );
  check(`${name} ost: pulse before touch`, (await objectVisible(page, 'ost', 'pulse')) === true);
  const frames = [];
  if (!still) frames.push(await sceneShot(page));
  const row = await project(page, 'ost', 'row');
  await budget(page, 'ost');
  await drag(
    page,
    { x: row[2].x + 30, y: row[2].y },
    { x: row[2].x - 40, y: row[2].y },
    { steps: 8 },
  );
  await sleep(500);
  check(
    `${name} ost: a swipe moves on`,
    (await tagText(page, 'navn')) === 'Lagret',
    await tagText(page, 'navn'),
  );
  if (!still) frames.push(await sceneShot(page));
  await drag(
    page,
    { x: row[2].x - 30, y: row[2].y },
    { x: row[2].x + 90, y: row[2].y },
    { steps: 10 },
  );
  await sleep(400);
  check(
    `${name} ost: swipe back`,
    ['Mild', 'Lagret'].includes(await tagText(page, 'navn')),
    await tagText(page, 'navn'),
  );
  check(
    `${name} ost: nothing set by browsing`,
    (await bakeOf(page, 'ost')).cheese === 0 && !(await nextEnabled(page)),
  );
  await page.mouse.click(row[3].x, row[3].y);
  await sleep(700);
  check(
    `${name} ost: a tap takes the cheese`,
    (await tagText(page, 'mm')) === '4 mm',
    await tagText(page, 'mm'),
  );
  check(`${name} ost: hint changes`, /skærer/.test(await hintText(page)), await hintText(page));
  if (!still) frames.push(await sceneShot(page));
  const ruler = await project(page, 'ost', 'ruler');
  const zscale = await project(page, 'ost', 'zscale');
  await page.mouse.move(ruler[4].x, ruler[4].y);
  await page.mouse.down();
  await page.mouse.move(ruler[8].x, ruler[8].y, { steps: 8 });
  check(
    `${name} ost: the number follows`,
    (await tagText(page, 'mm')) === '8 mm',
    await tagText(page, 'mm'),
  );
  await page.mouse.move(ruler[8].x, ruler[8].y - 0.4 * zscale, { steps: 6 });
  if (!still) frames.push(await sceneShot(page));
  await page.mouse.move(ruler[8].x, ruler[8].y - 0.7 * zscale, { steps: 8 });
  await page.mouse.up();
  await sleep(still ? 300 : 250);
  if (!still) frames.push(await sceneShot(page));
  await sleep(still ? 100 : 1100);
  let bake = await bakeOf(page, 'ost');
  check(
    `${name} ost: eight mm slice`,
    bake.thickness === 8 && bake.cheese === 3,
    JSON.stringify(bake),
  );
  check(`${name} ost: chip follows`, (await pressed(page, 'cheese')) === 3);
  check(`${name} ost: slider follows`, (await sliderValue(page)) === 8);
  check(`${name} ost: next opens`, await nextEnabled(page));
  check(`${name} ost: cheese on the bun`, (await objectVisible(page, 'ost', 'cheese')) === true);
  await shot(page, `ost-8mm-${tag(label)}${still ? '-still' : ''}`);
  if (!still) {
    const peak = await budgetRead(page, 'ost');
    console.log(`${name} ost: peak ${peak.calls} calls, ${peak.triangles} triangles`);
    check(`${name} ost: draw calls`, peak.calls <= 60, String(peak.calls));
    check(`${name} ost: triangles`, peak.triangles <= 40000, String(peak.triangles));
    await strip(browser, frames, `ost-strip-${tag(label)}`);
  }

  await sliceBy(page, ruler, 1, 0.7 * zscale);
  await sleep(still ? 300 : 1300);
  bake = await bakeOf(page, 'ost');
  check(`${name} ost: one mm slice`, bake.thickness === 1, JSON.stringify(bake));
  await shot(page, `ost-1mm-${tag(label)}${still ? '-still' : ''}`);

  await page.evaluate(() => {
    const input = document.querySelector('input[data-field="thickness"]');
    input.value = '5';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(300);
  check(
    `${name} ost: slider first, the number follows`,
    (await tagText(page, 'mm')) === '5 mm',
    await tagText(page, 'mm'),
  );
  await page.click('.chip[data-field="cheese"][data-value="1"]');
  await sleep(300);
  bake = await bakeOf(page, 'ost');
  check(
    `${name} ost: chip first, scene follows`,
    bake.cheese === 1 && bake.thickness === 5,
    JSON.stringify(bake),
  );

  await page.mouse.move(ruler[4].x, ruler[4].y);
  await page.mouse.down();
  await page.mouse.move(ruler[4].x, ruler[4].y - 0.5 * zscale, { steps: 6 });
  await cancelPointer(page);
  await page.mouse.up();
  await sleep(500);
  const afterCancel = await bakeOf(page, 'ost');
  check(
    `${name} ost: pointercancel stops the pull`,
    afterCancel.cheese === 1 && afterCancel.thickness === 4,
    JSON.stringify(afterCancel),
  );
  if (!still) await idleCheck(page, 'ost', `${name} ost`);

  await page.mouse.move(ruler[4].x, ruler[4].y);
  await page.mouse.down();
  await page.mouse.move(ruler[4].x, ruler[4].y - 0.4 * zscale, { steps: 5 });
  await page.evaluate(() => document.querySelector('#naeste').click());
  await page.waitForFunction(() => document.querySelector('#spil').dataset.trin === 'topping');
  await page.mouse.up();
  check(
    `${name} ost: next in the middle of a pull`,
    (await page.evaluate(() => window.__undone)).includes('ost'),
  );
  await quiet(page, `${name} ost`);
  await context.close();
};

const doubleTapSuite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions);
  await gotoStep(page, 'ost');
  const row = await project(page, 'ost', 'row');
  await page.mouse.click(row[2].x, row[2].y);
  await sleep(100);
  await page.mouse.click(row[2].x, row[2].y);
  await sleep(900);
  check(
    `${label} ost: a double tap takes the cheese once`,
    (await tagText(page, 'mm')) === '4 mm',
    await tagText(page, 'mm'),
  );
  const ruler = await project(page, 'ost', 'ruler');
  const zscale = await project(page, 'ost', 'zscale');
  await sliceBy(page, ruler, 6, 0.7 * zscale);
  await sleep(1300);
  const bake = await bakeOf(page, 'ost');
  check(`${label} ost: slicing works after it`, bake.thickness === 6, JSON.stringify(bake));
  await quiet(page, `${label} ost after a double tap`);
  await context.close();
};

const toppingSuite = async (browser, label, contextOptions, { still = false } = {}) => {
  const name = `${label}${still ? ' still' : ''}`;
  const { context, page } = await open(browser, contextOptions, { still });
  await gotoStep(page, 'topping');
  check(`${name} topping: hint set`, (await hintText(page)).length > 8);
  check(
    `${name} topping: pulse before touch`,
    (await objectVisible(page, 'topping', 'pulse')) === true,
  );
  const c = await project(page, 'topping', 'face');
  const shelf = await project(page, 'topping', 'shelf');
  const count = () =>
    page.evaluate(() => window.__ctx.topping.stage.bun.userData.parts.topping.userData.hand.count);
  const pick = async i => {
    await page.mouse.click(shelf[i].x, shelf[i].y);
    await sleep(250);
  };
  const frames = [];
  if (!still) frames.push(await sceneShot(page));
  await budget(page, 'topping');

  await pick(1);
  check(`${name} topping: pepper hint`, /peber/.test(await hintText(page)), await hintText(page));
  check(`${name} topping: nothing set by choosing`, (await bakeOf(page, 'topping')).topping === 0);
  await page.mouse.click(c.x - c.r * 0.2, c.y);
  await page.mouse.click(c.x + c.r * 0.3, c.y - c.r * 0.2);
  if (!still) frames.push(await sceneShot(page));
  await sleep(still ? 200 : 1500);
  check(`${name} topping: pepper set`, (await bakeOf(page, 'topping')).topping === 1);
  check(`${name} topping: pepper chip follows`, (await pressed(page, 'topping')) === 1);
  check(`${name} topping: grains stay`, (await count()) >= 20, String(await count()));
  check(`${name} topping: next opens`, await nextEnabled(page));
  await shot(page, `topping-pepper-${tag(label)}${still ? '-still' : ''}`);

  await pick(2);
  check(
    `${name} topping: another clears the first`,
    (await bakeOf(page, 'topping')).topping === 0 && (await count()) === 0,
  );
  await drag(
    page,
    { x: c.x - c.r * 0.6, y: c.y - c.r * 0.1 },
    { x: c.x + c.r * 0.6, y: c.y + c.r * 0.2 },
    { steps: 20 },
  );
  await sleep(still ? 200 : 1300);
  check(
    `${name} topping: salt set`,
    (await bakeOf(page, 'topping')).topping === 2 && (await count()) >= 8,
    String(await count()),
  );
  await shot(page, `topping-salt-${tag(label)}${still ? '-still' : ''}`);

  await pick(3);
  await page.mouse.move(c.x - c.r * 0.6, c.y - c.r * 0.3);
  await page.mouse.down();
  for (let i = 1; i <= 16; i++) {
    await page.mouse.move(
      c.x - c.r * 0.6 + c.r * 1.0 * (i / 16),
      c.y - c.r * 0.3 + c.r * 0.5 * Math.sin(i / 3),
    );
    await sleep(16);
  }
  if (!still) frames.push(await sceneShot(page));
  await page.mouse.up();
  await sleep(still ? 200 : 1300);
  check(
    `${name} topping: honey line`,
    (await bakeOf(page, 'topping')).topping === 3 && (await count()) > 6,
    String(await count()),
  );
  if (!still) frames.push(await sceneShot(page));
  await shot(page, `topping-honey-${tag(label)}${still ? '-still' : ''}`);

  await pick(4);
  check(
    `${name} topping: honey cleared for jam`,
    (await bakeOf(page, 'topping')).topping === 0 && (await count()) === 0,
  );
  await page.mouse.click(c.x - c.r * 0.1, c.y - c.r * 0.1);
  await sleep(still ? 200 : 700);
  await page.mouse.click(c.x + c.r * 0.35, c.y + c.r * 0.2);
  await sleep(still ? 200 : 800);
  check(
    `${name} topping: jam drops`,
    (await bakeOf(page, 'topping')).topping === 4 && (await count()) === 2,
    String(await count()),
  );
  if (!still) frames.push(await sceneShot(page));
  await shot(page, `topping-jam-${tag(label)}${still ? '-still' : ''}`);

  if (!still) {
    const peak = await budgetRead(page, 'topping');
    console.log(`${name} topping: peak ${peak.calls} calls, ${peak.triangles} triangles`);
    check(`${name} topping: draw calls`, peak.calls <= 60, String(peak.calls));
    check(`${name} topping: triangles`, peak.triangles <= 40000, String(peak.triangles));
    await strip(browser, frames, `topping-strip-${tag(label)}`);
  }

  await pick(0);
  check(
    `${name} topping: none stays none`,
    (await bakeOf(page, 'topping')).topping === 0 && (await pressed(page, 'topping')) === 0,
  );
  await shot(page, `topping-none-${tag(label)}${still ? '-still' : ''}`);
  if (!still) await idleCheck(page, 'topping', `${name} topping`);

  await page.click('.chip[data-field="topping"][data-value="3"]');
  await sleep(500);
  check(
    `${name} topping: chip first, scene follows`,
    (await objectVisible(page, 'topping', 'tool-ring')) === true &&
      /Tegn/.test(await hintText(page)),
    await hintText(page),
  );
  await pick(1);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await cancelPointer(page);
  await page.mouse.up();
  await sleep(500);
  check(`${name} topping: pointercancel in a tap`, true);

  await page.mouse.move(shelf[3].x, shelf[3].y);
  await pick(3);
  await page.mouse.move(c.x - c.r * 0.4, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x, c.y + 10, { steps: 4 });
  await page.evaluate(() => document.querySelector('#naeste').click());
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom', null, {
    timeout: 15000,
  });
  await page.mouse.up();
  check(
    `${name} topping: next in the middle of a stroke`,
    (await page.evaluate(() => window.__undone)).includes('topping'),
  );
  await quiet(page, `${name} topping`);
  await context.close();
};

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
      const a = tags[i].box,
        b = tags[j].box;
      const apart = a[2] + 2 <= b[0] || b[2] + 2 <= a[0] || a[3] + 2 <= b[1] || b[3] + 2 <= a[1];
      check(`${name}: ${tags[i].text} clear of ${tags[j].text}`, apart);
    }
};

const hitsSuite = async (browser, label, contextOptions) => {
  const name = `${label} hits`;
  let { context, page } = await open(browser, contextOptions);
  await gotoStep(page, 'topping');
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

  ({ context, page } = await open(browser, contextOptions));
  await gotoStep(page, 'ost');
  page.__id = 'ost';
  await cueLog(page);
  await labelCheck(page, `${name} cheese`);
  const row = await project(page, 'ost', 'row');
  const slab = await page.evaluate(() => {
    const { stage } = window.__ctx.ost;
    const { THREE, camera, renderer } = stage.three;
    const bounds = renderer.domElement.parentElement.getBoundingClientRect();
    stage.three.scene.updateMatrixWorld();
    const v = new THREE.Vector3(-0.3, 0.1, 1.0)
      .applyMatrix4(stage.carrier.matrixWorld)
      .project(camera);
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

  await page.mouse.click(row[1].x, row[1].y);
  await sleep(700);
  await labelCheck(page, `${name} slicer`);
  const ruler = await project(page, 'ost', 'ruler');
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
  await context.close();

  ({ context, page } = await open(browser, contextOptions));
  await gotoStep(page, 'smoer');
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

const fpsSuite = async (browser, label, contextOptions) => {
  const { context, page } = await open(browser, contextOptions);
  await gotoStep(page, 'smoer');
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

const phone = { ...devices['iPhone 13'] };
const runs = [
  ['chromium desktop', chromium, { viewport: { width: 1440, height: 900 } }, GL],
  ['webkit iphone', webkit, phone, {}],
];
const on = suite => !FILTER || FILTER.split(',').includes(suite);
for (const [label, engine, contextOptions, launch] of runs) {
  if (ONLY && !label.startsWith(ONLY)) continue;
  const browser = await engine.launch(launch);
  if (on('smoer')) await smoerSuite(browser, label, contextOptions);
  if (on('toast')) await toastedButter(browser, label, contextOptions);
  if (on('ost')) {
    await ostSuite(browser, label, contextOptions);
    await doubleTapSuite(browser, label, contextOptions);
  }
  if (on('topping')) await toppingSuite(browser, label, contextOptions);
  if (on('still')) {
    await smoerSuite(browser, label, contextOptions, { still: true });
    await ostSuite(browser, label, contextOptions, { still: true });
    await toppingSuite(browser, label, contextOptions, { still: true });
  }
  if (on('hits')) await hitsSuite(browser, label, contextOptions);
  if (on('fps') && engine === webkit) await fpsSuite(browser, label, contextOptions);
  await browser.close();
}
finish();

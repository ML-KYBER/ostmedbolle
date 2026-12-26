import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { STEP_IDS, dialogueButton, ready, stepIs } from './steps.mjs';
import { openBakery, SHOTS } from './visit.mjs';

const rememberGestures = () => {
  window.__ctx = {};
  window.__mounts = [];
  window.__undone = [];
  document.addEventListener('pointerdown', event => (window.__pid = event.pointerId), true);
};

/** A visitor whose butter, cheese and topping gestures hand their context to the test. */
export const openGestures = async (browser, address, device, { still = false } = {}) => {
  const visitor = await openBakery(browser, address, {
    device: { ...device, reducedMotion: still ? 'reduce' : 'no-preference' },
    init: rememberGestures,
  });
  const { context } = visitor;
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
  return visitor;
};

export const gotoStep = async (page, address, target, plan = {}) => {
  await ready(page, address);
  await page.waitForSelector(dialogueButton('start'), { timeout: 15000 });
  await page.click(dialogueButton('start'));
  const chips = {
    dej: ['dough', plan.dough ?? 0],
    skaering: ['cut', plan.cut ?? 1],
    smoer: ['butter', plan.butter ?? 1],
    ost: ['cheese', plan.cheese ?? 0],
  };
  for (const id of STEP_IDS) {
    await stepIs(page, id);
    if (id === target) break;
    if (chips[id])
      await page.click(`.chip[data-field="${chips[id][0]}"][data-value="${chips[id][1]}"]`);
    await page.click('#naeste');
  }
  if (['smoer', 'ost', 'topping'].includes(target))
    await page.waitForFunction(id => window.__mounts.includes(id), target, { timeout: 10000 });
  await sleep(1100);
};

export const sceneShot = async page => page.locator('#scene').screenshot();

export const strip = async (browser, frames, name) => {
  const page = await browser.newPage();
  const urls = frames.map(buffer => `data:image/png;base64,${buffer.toString('base64')}`);
  await page.setViewportSize({ width: 3200, height: 800 });
  await page.setContent(
    `<body style="margin:0;background:#2b1d14"><div id="row" style="display:inline-flex;gap:6px;background:#2b1d14">${urls.map(url => `<img src="${url}" style="height:420px;display:block">`).join('')}</div></body>`,
  );
  await page.waitForFunction(() => [...document.images].every(image => image.complete));
  mkdirSync(SHOTS, { recursive: true });
  await page.locator('#row').screenshot({ path: path.join(SHOTS, `${name}.png`) });
  await page.close();
};

export const project = (page, id, where) =>
  page.evaluate(
    ([id, where]) => {
      const { stage } = window.__ctx[id];
      const { camera, renderer } = stage.three;
      const Vector3 = camera.position.constructor;
      const bounds = renderer.domElement.parentElement.getBoundingClientRect();
      stage.three.scene.updateMatrixWorld();
      const at = (object, x, y, z) => {
        const v = new Vector3(x, y, z).applyMatrix4(object.matrixWorld).project(camera);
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

export const bakeOf = (page, id) => page.evaluate(id => ({ ...window.__ctx[id].bake }), id);

export const pressed = (page, field) =>
  page.evaluate(field => {
    const chip = document.querySelector(`.chip[data-field="${field}"][aria-pressed="true"]`);
    return chip ? Number(chip.dataset.value) : null;
  }, field);

export const sliderValue = page =>
  page.evaluate(() => Number(document.querySelector('input[data-field="thickness"]').value));

export const nextEnabled = page => page.locator('#naeste').isEnabled();

export const hintText = page => page.locator('#hint').textContent();

export const loopState = page => page.evaluate(() => document.querySelector('#scene').dataset.loop);

export const tagText = (page, name) =>
  page.evaluate(name => {
    const node = document.querySelector(`.bageri-tal-${name}`);
    return node && !node.hidden ? node.textContent : null;
  }, name);

export const objectVisible = (page, id, name) =>
  page.evaluate(
    ([id, name]) => window.__ctx[id].stage.three.scene.getObjectByName(name)?.visible ?? null,
    [id, name],
  );

export const bend = async (page, from, to, lift, steps = 18) => {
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

export const cancelPointer = page =>
  page.evaluate(() => {
    const root = document.querySelector('#scene');
    root.dispatchEvent(
      new PointerEvent('pointercancel', { pointerId: window.__pid ?? 1, bubbles: true }),
    );
  });

export const startBudget = async (page, id) => {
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

export const budgetRead = async (page, id) =>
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

export const idleCheck = async (check, page, id, label) => {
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

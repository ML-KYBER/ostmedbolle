import { setTimeout as sleep } from 'node:timers/promises';

export const screen = (page, name) =>
  page.evaluate(n => {
    const z = window.__stage.screenOf(n);
    return z && { x: z.x, y: z.y, width: z.width, height: z.height };
  }, name);

export const chipState = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.chip')].map(
      chip => chip.getAttribute('aria-pressed') === 'true',
    ),
  );

export const sliderValue = (page, field) =>
  page.evaluate(f => Number(document.querySelector(`input[data-field="${f}"]`).value), field);

export const outputText = (page, field) =>
  page.evaluate(f => document.querySelector(`output[data-output="${f}"]`).textContent, field);

export const readout = (page, name) =>
  page.evaluate(n => {
    const node = document.querySelector(`.bageri-tal-${n}`);
    return node && !node.hidden ? node.textContent : '';
  }, name);

export const sceneHas = (page, name) =>
  page.evaluate(n => {
    let found = false;
    window.__stage.three.scene.traverse(item => {
      if (item.name === n) found = true;
    });
    return found;
  }, name);

export const objectState = (page, name) =>
  page.evaluate(n => {
    let result = null;
    window.__stage.three.scene.traverse(item => {
      if (item.name === n) result = { visible: item.visible, rotation: item.rotation.x };
    });
    return result;
  }, name);

export const bunOffset = page =>
  page.evaluate(() => {
    const p = window.__stage.bun.position;
    return Math.hypot(p.x, p.y, p.z);
  });

export const cancelPointer = page =>
  page.evaluate(() => {
    const root = document.querySelector('.bageri');
    root.dispatchEvent(
      new PointerEvent('pointercancel', { pointerId: window.__pointer, bubbles: true }),
    );
  });

export const labelSize = (page, name) =>
  page.evaluate(n => {
    const node = document.querySelector(`.bageri-tal-${n}`);
    return node ? parseFloat(getComputedStyle(node).fontSize) : 0;
  }, name);

export const PROBE = 28;

export const probes = centre => [
  { x: centre.x - PROBE, y: centre.y },
  { x: centre.x + PROBE, y: centre.y },
  { x: centre.x, y: centre.y - PROBE },
  { x: centre.x, y: centre.y + PROBE },
];

export const frames = page => page.evaluate(() => window.__stage.three.renderer.info.render.frame);

export const hintText = page => page.locator('#hint').textContent();

export const centre = zone => ({ x: zone.x + zone.width / 2, y: zone.y + zone.height / 2 });

export const budget = async (check, page, label, ms = 900) => {
  const worst = { calls: 0, triangles: 0 };
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const info = await page.evaluate(() => {
      const { calls, triangles } = window.__stage.three.renderer.info.render;
      return { calls, triangles };
    });
    worst.calls = Math.max(worst.calls, info.calls);
    worst.triangles = Math.max(worst.triangles, info.triangles);
    await sleep(40);
  }
  check(`${label}: draw calls ${worst.calls} within 60`, worst.calls <= 60, worst.calls);
  check(`${label}: triangles ${worst.triangles} within 40000`, worst.triangles <= 40000);
};

export const quietAfter = async (check, page, label, wait = 4200) => {
  await sleep(wait);
  const before = await frames(page);
  await sleep(500);
  const after = await frames(page);
  check(`${label}: no frames drawn when still`, before === after, `${before} ${after}`);
};

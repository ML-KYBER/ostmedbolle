import { callAsMember } from '../../support/studio/client.mjs';
import { check, eventually, newPage, open, step } from './common.mjs';

const frameBoxes = (page, host) =>
  page.evaluate(selector => {
    const rect = node => {
      const box = node.getBoundingClientRect();
      return { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
    };
    const frame = document.querySelector(`${selector} .kortramme`);
    const surface = document.querySelector(`${selector} .kortflade`);
    const canvas = document.querySelector(`${selector} canvas.maplibregl-canvas`);
    if (!frame || !surface || !canvas) return null;
    return { frame: rect(frame), surface: rect(surface), canvas: rect(canvas) };
  }, host);

const inside = (inner, outer) =>
  inner.left >= outer.left - 0.5 &&
  inner.top >= outer.top - 0.5 &&
  inner.right <= outer.right + 0.5 &&
  inner.bottom <= outer.bottom + 0.5;

const fills = (canvas, surface) =>
  canvas.right - canvas.left >= surface.right - surface.left - 1.5 &&
  canvas.bottom - canvas.top >= surface.bottom - surface.top - 1.5;

export async function frameSuite(engine, server, browser) {
  const { page } = await newPage(browser, server);
  const places = (await callAsMember(server, 'steder')).steder;
  const longest = places.reduce((a, b) => (b.navn.length > a.navn.length ? b : a));
  const views = [
    {
      name: 'new place step',
      hash: '#ny',
      host: '#nyt-form .pin',
      prepare: () => page.getByRole('button', { name: 'Nyt sted' }).click(),
    },
    {
      name: 'place editor',
      hash: `#sted/${longest.id}`,
      host: '.sted-pin',
      prepare: async () => {},
    },
  ];
  const sizes = [
    ['computer', 1440, 900],
    ['narrow computer', 1100, 800],
    ['phone', 390, 844],
    ['computer again', 1440, 900],
  ];
  for (const view of views) {
    await step(`${engine}: the ${view.name} map frame`, async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, server, view.hash);
      await view.prepare();
      await page.locator(`${view.host} button`, { hasText: 'Vis kortet' }).click();
      await page.locator(`${view.host} .pin-knap`).waitFor({ timeout: 15000 });
      await eventually(() =>
        page.evaluate(
          selector => document.querySelector(`${selector} .pinvaelger`).map?.loaded() === true,
          view.host,
        ),
      );
      for (const [label, width, height] of sizes) {
        await page.setViewportSize({ width, height });
        const offer = page.locator(`${view.host} button`, { hasText: 'Vis kortet' });
        const settled = await eventually(async () => {
          if (await offer.isVisible()) await offer.click();
          const boxes = await frameBoxes(page, view.host);
          return (
            Boolean(boxes) &&
            fills(boxes.canvas, boxes.surface) &&
            inside(boxes.canvas, boxes.frame)
          );
        }, 8000);
        const boxes = await frameBoxes(page, view.host);
        check(
          `${engine}: ${view.name} at ${label}: the canvas lies inside the frame and fills it`,
          settled,
          JSON.stringify(boxes),
        );
      }
    });
  }
  await page.context().close();
}

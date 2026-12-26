import { check, drawn, eventually, newPage, open, step } from './common.mjs';

export async function previewSuite(engine, server, browser, places) {
  const { page, seen } = await newPage(browser, server);
  await step(`${engine}: the preview map`, async () => {
    await open(page, server, '#hjem');
    const shown = await page.evaluate(
      async ({ texts }) => {
        const { previewMap } = await import('/assets/js/places/studio-map.js');
        const host = document.createElement('div');
        host.id = 'preview';
        host.style.setProperty('margin', '20px');
        document.querySelector('#indhold').prepend(host);
        window.preview = previewMap(host, texts);
        await window.preview.node.ready;
        return true;
      },
      { texts: places.map(place => JSON.stringify(place)) },
    );
    check(`${engine}: the preview mounts`, shown);
    const result = await drawn(page, 'preview');
    check(`${engine}: the preview draws`, result.found, JSON.stringify(result.last));
    const features = await eventually(
      () =>
        page.evaluate(
          () =>
            window.preview.node.map.queryRenderedFeatures({ layers: ['boller', 'bunker'] }).length,
        ),
      10000,
    );
    check(`${engine}: the places show as pins`, features > 0, features);
    check(
      `${engine}: no card before a tap`,
      await page.locator('#preview .forhaandskort-kort').isHidden(),
    );
    await page.evaluate(() => window.preview.remove());

    await page.evaluate(
      async ({ one }) => {
        const { previewMap } = await import('/assets/js/places/studio-map.js');
        const host = document.createElement('div');
        host.id = 'single';
        host.style.setProperty('margin', '20px');
        document.querySelector('#indhold').prepend(host);
        window.single = previewMap(host, [one]);
        await window.single.node.ready;
      },
      { one: places[0] },
    );
    const spot = await eventually(
      () =>
        page.evaluate(
          ({ lat, lon }) => {
            const { map } = window.single.node;
            if (!map.queryRenderedFeatures({ layers: ['boller'] }).length) return null;
            const at = map.project([lon, lat]);
            const box = map.getCanvas().getBoundingClientRect();
            return { x: box.left + at.x + 6, y: box.top + at.y - 14 };
          },
          { lat: places[0].lat, lon: places[0].lon },
        ),
      10000,
    );
    check(`${engine}: one place shows as a pin`, Boolean(spot));
    if (spot) {
      await page.mouse.click(spot.x, spot.y);
      const name = await eventually(
        () =>
          page
            .locator('#single .forhaandskort-kort h3.o-navn')
            .innerText()
            .catch(() => ''),
        5000,
      );
      check(`${engine}: a tap opens the place card`, name === places[0].navn, name);
      await page.locator('#single .forhaandskort-kort button', { hasText: 'Luk' }).click();
      check(
        `${engine}: the card closes`,
        await page.locator('#single .forhaandskort-kort').isHidden(),
      );
    }
    check(
      `${engine}: the preview raised no violation`,
      (await page.evaluate(() => window.violations)).length === 0,
      JSON.stringify(await page.evaluate(() => window.violations)),
    );
    check(
      `${engine}: the preview raised no console error`,
      seen.problems.length === 0,
      seen.problems.slice(0, 3),
    );
  });
  await page.context().close();
}

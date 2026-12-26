import { check, eventually } from './common.mjs';

export async function pillsCheck(label, page, format) {
  const found = await page.evaluate(
    async ([name]) => {
      const { cardLayout } = await import('/assets/js/instagram/card-draw.js');
      const layout = cardLayout(name);
      const canvas = document.querySelector('#indhold > section[data-skaerm="instagram"] canvas');
      const ctx = canvas.getContext('2d');
      const { u } = layout;
      const rowsOf = (from, to) => {
        const top = Math.round(from);
        const height = Math.max(1, Math.round(to) - top);
        const data = ctx.getImageData(0, top, canvas.width, height).data;
        const rows = [];
        for (let row = 0; row < height; row += 1) {
          let dark = 0;
          for (let x = 0; x < canvas.width; x += 1) {
            const at = (row * canvas.width + x) * 4;
            if (data[at] < 110 && data[at + 1] < 110 && data[at + 2] < 110 && data[at + 3] === 255)
              dark += 1;
          }
          rows.push(dark);
        }
        return { top, rows };
      };
      const above = rowsOf(layout.logoBottom + 2 * u, layout.pillsTop - u);
      let lowest = -1;
      above.rows.forEach((dark, row) => {
        if (dark > 0) lowest = row;
      });
      const pills = rowsOf(layout.pillsTop + u, layout.pillsBottom - u);
      const gapZone = rowsOf(layout.pillsTop - 3 * u, layout.pillsTop - u);
      return {
        u,
        format: canvas.dataset.format,
        bunGap: lowest < 0 ? null : layout.pillsTop - (above.top + lowest),
        pillPixels: pills.rows.reduce((sum, value) => sum + value, 0),
        gapPixels: gapZone.rows.reduce((sum, value) => sum + value, 0),
        bunPixels: above.rows.reduce((sum, value) => sum + value, 0),
      };
    },
    [format],
  );
  check(`${label}: ${format} card is drawn in that format`, found.format === format, found.format);
  check(`${label}: ${format} pills are drawn`, found.pillPixels > 200, found.pillPixels);
  check(
    `${label}: ${format} pills sit on one row with nothing above them`,
    found.gapPixels === 0,
    found.gapPixels,
  );
  check(
    `${label}: ${format} bun is clear of the pills`,
    found.bunPixels > 500 && found.bunGap !== null && found.bunGap >= 3 * found.u,
    JSON.stringify(found),
  );
}

export async function heightsCheck(label, page) {
  const names = ['Vælg foto', 'Hent billede', 'Del billedet'];
  const heights = [];
  heights.push((await page.locator('.ig-to .seg').boundingBox()).height);
  for (const name of names) {
    const button = page.getByRole('button', { name });
    if ((await button.count()) > 0) heights.push((await button.boundingBox()).height);
  }
  check(
    `${label}: the switch and the buttons have one height`,
    heights.length >= 3 && Math.max(...heights) - Math.min(...heights) <= 1,
    heights.join('/'),
  );
}

export async function columnsCheck(label, page, wide) {
  const boxes = async () => {
    const cards = page.locator('section[data-skaerm="eksport"] .eksport-liste .kort');
    await cards.first().waitFor();
    return [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox()];
  };
  for (const width of wide) {
    await page.setViewportSize({ width, height: 900 });
    const [a, b] = await eventually(async () => {
      const pair = await boxes();
      return Math.abs(pair[0].y - pair[1].y) <= 1 ? pair : null;
    }, 3000).then(pair => pair || boxes());
    check(
      `${label}: at ${width} px the two cards sit side by side`,
      Math.abs(a.y - b.y) <= 1 && b.x >= a.x + a.width && Math.abs(a.height - b.height) <= 1,
      JSON.stringify([a, b]),
    );
    const buttons = [
      await page.getByRole('button', { name: 'Hent CSV' }).boundingBox(),
      await page.getByRole('button', { name: 'Hent JSON' }).boundingBox(),
    ];
    check(
      `${label}: at ${width} px the two buttons line up`,
      Math.abs(buttons[0].y - buttons[1].y) <= 1,
      JSON.stringify(buttons),
    );
    const pane = await page.locator('#indhold').boundingBox();
    const used = b.x + b.width - pane.x;
    check(
      `${label}: at ${width} px the cards fill most of the pane`,
      used >= Math.min(pane.width, 64 * 16) * 0.85,
      `${used} of ${pane.width}`,
    );
  }
}

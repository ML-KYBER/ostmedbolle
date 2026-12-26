import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '../../support/browsers.mjs';
import { RESULTS } from '../../support/paths.mjs';
import { screens } from './common.mjs';
import { MAP_VIEWS } from './screens-and-sizes.mjs';

const sheetFolder = path.join(RESULTS, 'studio-audit');

export async function writeSheets(shots) {
  fs.mkdirSync(sheetFolder, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    for (const screen of screens) {
      const cells = [
        ['phone', 'light'],
        ['phone', 'dark'],
        ['desktop', 'light'],
        ['desktop', 'dark'],
      ];
      const groups = MAP_VIEWS[screen]
        ? MAP_VIEWS[screen].map(view => `${screen}/${view.name}`)
        : [screen];
      const rows = groups.map(group =>
        cells
          .map(([kind, theme]) => ({ kind, theme, data: shots.get(`${group}|${kind}|${theme}`) }))
          .filter(cell => cell.data)
          .map(
            cell =>
              `<figure style="margin:0;font:600 14px sans-serif;color:#fff"><div style="margin-bottom:6px">${group} ${cell.kind} ${cell.theme}</div><img style="display:block;width:${cell.kind === 'phone' ? 292 : 1080}px" src="data:image/png;base64,${cell.data.toString('base64')}"></figure>`,
          )
          .join(''),
      );
      if (!rows.some(Boolean)) continue;
      const markup =
        groups.length > 1
          ? rows
              .map(row => `<div style="display:flex;gap:24px;align-items:flex-start">${row}</div>`)
              .join('')
          : rows[0];
      const direction = groups.length > 1 ? 'flex-direction:column;' : '';
      await page.setContent(
        `<body style="margin:0;padding:24px;background:#555;display:flex;${direction}gap:24px;align-items:flex-start">${markup}</body>`,
      );
      await page.waitForLoadState('load');
      await page.screenshot({ path: path.join(sheetFolder, `${screen}.png`), fullPage: true });
    }
  } finally {
    await browser.close();
  }
}

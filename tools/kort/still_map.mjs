import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '../../tests/support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8794').replace(/\/$/, '');
const OUT = path.join(import.meta.dirname, '../../site/kort');
const VIEW = { center: [12.574, 55.682], zoom: 12.7 };
const SIZE = { width: 1600, height: 1000 };
const QUALITY = process.argv[3] || '62';

(async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'still-'));
  const browser = await chromium.launch({
    args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  for (const [name, mode] of [
    ['dag', 'light'],
    ['nat', 'dark'],
  ]) {
    const page = await browser.newPage({ viewport: SIZE });
    await page.addInitScript(value => localStorage.setItem('bmo-mode', value), mode);
    await page.goto(`${BASE}/kort/`);
    await page.waitForSelector('html.klar', { timeout: 60000 });
    await page.evaluate(async view => {
      const { map } = await import('/kort/js/map/map.js');
      for (const node of document.body.children)
        if (node.id !== 'kort') node.style.display = 'none';
      for (const { id, type } of map.getStyle().layers)
        if (type === 'symbol' || type === 'circle') map.setLayoutProperty(id, 'visibility', 'none');
      map.jumpTo(view);
      await new Promise(resolve => map.once('idle', resolve));
    }, VIEW);
    await page.waitForTimeout(800);
    const png = path.join(work, `${name}.png`);
    await page.locator('#kort canvas').screenshot({ path: png });
    const webp = path.join(OUT, `stille-${name}.webp`);
    execFileSync('cwebp', ['-quiet', '-q', QUALITY, '-m', '6', png, '-o', webp]);
    console.log(webp, fs.statSync(webp).size);
    await page.close();
  }
  await browser.close();
})();

const { chromium } = require('playwright');
const path = require('path');
const [outDir] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 400, height: 1200 }, deviceScaleFactor: 3 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.join(__dirname, 'boller.html'));
  await p.waitForTimeout(500);
  const svgs = await p.$$('svg');
  for (let i = 0; i < svgs.length; i++)
    await svgs[i].screenshot({
      path: path.join(outDir, `bolle-${i + 1}.png`),
      omitBackground: true,
    });
  console.log(`rendered ${svgs.length}`, errs.length ? JSON.stringify(errs) : '');
  await b.close();
})();

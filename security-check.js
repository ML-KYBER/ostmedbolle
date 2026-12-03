const { chromium, webkit, devices } = require('playwright');
const URL = process.argv[2] || 'https://ostmedbolle.dk/';
const LOCAL = URL.startsWith('http://127');
const fs = require('fs'), crypto = require('crypto');
const ht = fs.readFileSync(require('path').join(__dirname, 'coming-soon/.htaccess'), 'utf8');
const html = fs.readFileSync(require('path').join(__dirname, 'coming-soon/index.html'), 'utf8');
const sha = b => `'sha256-${crypto.createHash('sha256').update(b).digest('base64')}'`;
const sh = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => sha(m[1])).join(' ');
const st = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => sha(m[1])).join(' ');
const HDR = {};
for (const m of ht.matchAll(/Header always set (\S+) "([^"]*)"/g)) if (!HDR[m[1]]) HDR[m[1]] = m[2].replace('SCRIPT_HASHES', sh).replace('STYLE_HASHES', st).replace('; upgrade-insecure-requests', '');
delete HDR['Strict-Transport-Security'];
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const out = [];
  for (const [id, eng, dev] of [['chromium', chromium, { viewport: { width: 1280, height: 800 } }], ['webkit-iphone', webkit, devices['iPhone 14']]]) {
    const b = await eng.launch();
    const ctx = await b.newContext(dev);
    await ctx.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile || ''}:${e.lineNumber || ''}`)); });
    if (LOCAL) await ctx.route('**/*', async route => { let r; try { r = await route.fetch(); } catch (e) { return route.abort(); } route.fulfill({ response: r, headers: { ...r.headers(), ...HDR } }); });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push('pageerror ' + e.message));
    p.on('console', m => { if (/security policy|refused|blocked|trusted|TrustedHTML|TrustedScript/i.test(m.text()) || m.type() === 'error') errs.push('console ' + m.text().slice(0, 160)); });
    const shut = async (id, knap) => p.click((await p.locator(`${id} .shut`).isVisible()) ? `${id} .shut` : knap);
    const vio = async tag => { const v = await p.evaluate(() => window.__csp.splice(0)); if (v.length) errs.push(`${tag}: ${v.join(' | ')}`); };
    await p.goto(URL, { referer: URL + 'pitch/' });
    await wait(1200);
    out.push(`${id} intro skipped from deck: ${await p.evaluate(() => document.querySelector('.space').hidden)}, coi=${await p.evaluate(() => self.crossOriginIsolated)}`);
    await p.waitForFunction(() => document.querySelector('.space').hidden, null, { timeout: 45000 });
    await vio('intro');
    out.push(`${id} no-space inline script ran: ${await p.evaluate(() => document.documentElement.classList.contains('no-space'))}`);
    out.push(`${id} api start: ${await p.evaluate(() => fetch('api/score.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'start', game: 'fang' }) }).then(r => r.status))}`);
    await p.click('main .song'); await p.waitForSelector('#sange[open]'); await wait(1000);
    await p.click('.track >> nth=0'); await wait(1800);
    out.push(`${id} song playing: ${await p.$eval('.track >> nth=0', e => e.getAttribute('aria-pressed'))}`);
    await p.click('.track >> nth=0'); await shut('#sange', 'main .song'); await wait(800);
    await vio('front+songs');
    for (const g of ['fang', 'slange', 'ost', 'vende', 'brud']) {
      if (!(await p.$('#spil[open]'))) { await p.click('main .play'); await p.waitForSelector('#spil[open]'); await wait(1000); }
      await p.click(`.gm[data-spil="${g}"]`);
      await p.waitForFunction(() => document.documentElement.classList.contains('playing'));
      await wait(900);
      await vio(g);
      out.push(`${id} ${g}: hint=${JSON.stringify(await p.evaluate(() => document.querySelector('.hint').innerHTML.slice(0, 40)))} vs=${await p.evaluate(() => { const v = document.querySelector('.vs'); return v ? getComputedStyle(v).display + ' cards=' + document.querySelectorAll('.vk svg, .vk img').length : '-'; })}`);
      if (await p.$('.over:not([hidden])')) { await p.click('.back'); continue; }
      await p.click('.hud .x'); await p.waitForSelector('.pause:not([hidden])'); await p.click('.quit'); await p.waitForSelector('#spil[open]');
    }
    await shut('#spil', 'main .play'); await wait(800);
    await p.keyboard.type('bmo'); await wait(1500);
    out.push(`${id} disco on: ${await p.evaluate(() => document.documentElement.classList.contains('disco'))}`);
    await vio('disco');

    out.push(`${id}: ${errs.length ? errs.join('\n  ') : 'no CSP violations, no page errors'}`);
    await b.close();
  }
  console.log(out.join('\n'));
})().catch(e => { console.error('FAILED', e.message.split('\n')[0]); process.exit(1); });

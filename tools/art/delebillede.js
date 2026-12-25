const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const site = path.resolve(__dirname, '..', '..', 'site');
const out = path.resolve(
  process.argv[2] ?? path.join(__dirname, '..', '..', 'previews', 'delebillede', 'og.jpg'),
);
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};
const HOUSES = [
  ['.h-horoskop', -30],
  ['.h-tek', 164],
  ['.h-kasino', 850],
  ['.h-boers', 1044],
];
const FOLK = [
  ['lulu', 266, 126, 32],
  ['herold', 362, 142, 46],
  ['holger', 784, 132, 36],
];

const server = http.createServer((request, response) => {
  const name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  const file = path.join(site, name.endsWith('/') ? `${name}index.html` : name);
  if (!file.startsWith(site) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
  });
  fs.createReadStream(file).pipe(response);
});

function compose({ houses, folk }) {
  const town = document.querySelector('.gade');
  const take = selector => town.querySelector(selector).cloneNode(true);
  const art = (name, box, style, kind = '') =>
    `<svg class="${kind}" viewBox="0 0 ${box}" style="${style}"><use href="assets/gade.svg#${name}"/></svg>`;
  const card = document.createElement('section');
  card.className = 'gade vaagen kort-motiv';
  card.append(take('.gade-skyline'), take('.gade-jord'));
  const street = document.createElement('ul');
  street.className = 'univers-kort';
  card.append(street);
  for (const [selector, left] of houses) {
    const house = town.querySelector(selector).closest('li').cloneNode(true);
    house.querySelectorAll('.npc').forEach(figure => figure.remove());
    house.style.left = `${left}px`;
    street.append(house);
  }
  const castle = take('li.borg');
  castle.querySelectorAll('.borg-have, .stemsk').forEach(part => part.remove());
  castle.querySelector('.borg-banner').textContent = 'Smagt, bedømt og sat på kort';
  street.append(castle);
  card.insertAdjacentHTML(
    'afterbegin',
    art('sol', '120 120', 'left:1040px;top:34px;width:112px', 'himmel') +
      art('sky-1', '200 90', 'left:74px;top:44px;width:168px', 'himmel') +
      art('sky-2', '200 90', 'left:936px;top:112px;width:132px', 'himmel') +
      art('sky-2', '200 90', 'left:-46px;top:132px;width:120px', 'himmel'),
  );
  for (const [name, left, height, drop] of folk)
    card.insertAdjacentHTML(
      'beforeend',
      art(
        name,
        '120 160',
        `left:${left}px;height:${height}px;bottom:calc(var(--jord) - ${drop}px)`,
        'figur',
      ),
    );
  const hero = take('.bollenaut');
  hero.className = 'bollenaut helt';
  card.append(hero);
  card.insertAdjacentHTML(
    'beforeend',
    '<div class="titel"><span class="maerke"><img src="assets/bmo-logo.webp" alt=""><small class="fan">Fanside</small></span><strong>Bollebyen</strong></div>',
  );
  document.body.replaceChildren(card);
  const style = document.createElement('style');
  style.textContent = `
    body { margin: 0; overflow: hidden; }
    .gade.kort-motiv { position: fixed; inset: 0; width: 1200px; height: 630px; --jord: 80px; --w: 186px; --bw: 488px; }
    .kort-motiv .himmel { position: absolute; height: auto; overflow: visible; }
    .kort-motiv .univers-kort { position: absolute; inset: 0; display: block; margin: 0; padding: 0; }
    .kort-motiv .univers-kort > li { position: absolute; bottom: var(--jord); margin: 0; }
    .kort-motiv .univers-kort > li.borg { left: 356px; }
    .kort-motiv .borg-banner { font-size: 7.6px; opacity: 1; animation: none; }
    .kort-motiv .figur { position: absolute; z-index: 5; width: auto; overflow: visible; }
    .kort-motiv .helt { left: 640px; bottom: 30px; width: 164px; z-index: 6; }
    .kort-motiv .titel { position: absolute; z-index: 7; top: 22px; left: 0; right: 0; display: flex; gap: 24px; align-items: center; justify-content: center; }
    .kort-motiv .titel strong { font: 400 134px/1 'Caveat Brush', cursive; color: var(--orange); -webkit-text-stroke: 7px var(--ink); paint-order: stroke fill; }
    .kort-motiv .maerke { position: relative; flex: none; width: 136px; height: 136px; }
    .kort-motiv .maerke img { display: block; width: 100%; height: 100%; border-radius: 50%; box-shadow: 0 8px 18px rgb(43 29 20 / 0.2); }
    .kort-motiv .maerke .fan { top: auto; right: auto; bottom: -9px; left: 50%; font-size: 21px; translate: -50% 0; rotate: -3deg; }
  `;
  document.head.append(style);
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
      locale: 'da-DK',
    });
    const page = await context.newPage();
    await page.clock.install({ time: new Date('2026-06-17T12:00:00+02:00') });
    await page.addInitScript(() => {
      localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
      localStorage.setItem('bmo-rum', '1');
      localStorage.setItem('bmo-by', '1');
      localStorage.setItem('bmo-mode', 'light');
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.clock.runFor(4000);
    await page.waitForTimeout(1000);
    await page.evaluate(compose, { houses: HOUSES, folk: FOLK });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const large = out.replace(/\.jpg$/, '-2x.png');
    await page.screenshot({ path: large });
    execFileSync('python3', [
      '-c',
      'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").resize((1200, 630), Image.LANCZOS).save(sys.argv[2], quality=88, subsampling=0, optimize=True, progressive=True)',
      large,
      out,
    ]);
    console.log(`${out} ${Math.round(fs.statSync(out).size / 1024)} KB`);
  } finally {
    await browser.close();
    server.close();
  }
})();
